-- Lua Studio V2: Einstellungen im Widget-Menü von Ethos. Was das Studio festlegt (Seiten, Farben), steht nicht hier.
local min, max = math.min, math.max
local SENS = {
  uGes = { "Gesamtspannung", "Pack voltage" }, zellen = { "Zellen (Zellensensor)", "Cells (cell sensor)" }, strom = { "Strom", "Current" },
  mah = { "Verbraucht (mAh)", "Used (mAh)" }, proz = { "Akku % (Regler)", "Battery % (ESC)" }, rpm = { "Drehzahl", "RPM" },
  temp = { "Reglertemperatur", "ESC temperature" }, bec = { "BEC / Empfängerakku", "BEC / receiver battery" }, hoehe = { "Höhe", "Altitude" },
  vario = { "Vario", "Vario" }, speed = { "Geschwindigkeit", "Speed" }, rssi = { "RSSI 2.4", "RSSI 2.4" }, lq = { "LQ", "LQ" },
  rssi2 = { "RSSI 900", "RSSI 900" }, vfr = { "VFR 2.4", "VFR 2.4" }, vfr2 = { "VFR 900", "VFR 900" }, rxvfr = { "RX VFR", "RX VFR" },
  tRpm = { "Turbine Drehzahl", "Turbine RPM" }, tWelle = { "Welle", "Shaft RPM" }, tEgt = { "EGT", "EGT" }, tEcu = { "ECU-Akku", "ECU battery" },
  tPumpe = { "Pumpe", "Pump" }, tStatus = { "Turbine Status", "Turbine status" }, tMl = { "Kraftstoff ml", "Fuel ml" }, tProz = { "Kraftstoff %", "Fuel %" },
  tFluss = { "Kraftstofffluss", "Fuel flow" }, tSchub = { "Schub", "Thrust" }, tStrom = { "ECU-Strom", "ECU current" }, tGas = { "Gas % (Xicoy)", "Throttle % (Xicoy)" },
  zellen2 = { "Zellen 2", "Cells 2" }, bec2 = { "Empfängerakku 2", "Receiver battery 2" }, rxNr = { "Aktiver Empfänger", "Active receiver" },
  zellen3 = { "Zellen 3", "Cells 3" }, rx2 = { "VFR Empfänger 2", "VFR receiver 2" }, rssiX = { "RSSI Empfänger 2", "RSSI receiver 2" },
  pid = { "PID-Profil", "PID profile" }, rate = { "Raten-Profil", "Rate profile" }, druck = { "Kraftstoffdruck", "Fuel pressure" }, ecuV = { "ECU-Akku", "ECU battery" },
  impulse = { "Kraftstoff-Impulse", "Fuel pulses" }, fluss = { "Kraftstofffluss", "Fuel flow" }, kopf = { "Kopfdrehzahl", "Head speed" },
  gps = { "GPS Position", "GPS position" }, gpsSat = { "GPS Satelliten", "GPS satellites" }, gpsKurs = { "GPS Kurs", "GPS course" }, trip = { "Trip", "Trip" },
}
for i = 1, 5 do SENS["cht" .. i] = { "Zylinder " .. i, "Cylinder " .. i } end
for i = 1, 8 do SENS["kanal" .. i] = { "Kanalstrom " .. i, "Channel current " .. i } end
-- Nur Felder, mit denen das Layout oder das Modell etwas anfängt
local function zeigt(w, k)
  local n = tonumber(k:match("^cht(%d)$"))
  if n and n > ((w.L and w.L.equipment.gas or {}).cylinders or 5) then return false end
  return w.L == nil or w.felder[k] == true
end
local STUFE = { ["U/min"] = 100, mAh = 50, ml = 10, W = 10 }
local ZEILEN = 38                -- mehr Grenzen kosten zu viele Befehle (20'000 je Aufruf); den Rest ändert das Studio
local function ganz(x) return (x + 0.5) // 1 | 0 end
-- Eine Grenze: zeigt, was gerade gilt. ab: dBm rechnen intern um 140 höher
local function grenze(w, a, zeile, id, i, f, ab, alt, lo, hi)
  local lay, pfad = w.layout, w.pfad
  return form.addNumberField(zeile, nil, lo, hi, function()
    local s = w.pfad == pfad and a.grenzeVon(w, lay, id, i)
    alt = s and s.at or alt
    return ganz((alt - ab) * f)
  end, function(x)
    if w.pfad ~= pfad then return end
    local s, vom = a.grenzeVon(w, lay, id, i)
    if not s or x == ganz((s.at - ab) * f) then return end
    local neu = x / f + ab
    if x == ganz((vom - ab) * f) then neu = nil end
    a.fertig(a.grenzeSetzen(w, lay, id, i, neu))
  end)
end
local BREIT = 800                                  -- Breite der Anzeige, wird beim Öffnen gelesen
local KURZ = { ["Battery and motor of this model"] = "Battery and motor", ["Akku und Motor dieses Modells"] = "Akku und Motor", ["Poker target time (0 = PC)"] = "Poker target (0 = PC)" }
-- Grenzen der Alarme: je Warnung und Alarm des Layouts eine Zeile. Es gelten jene des Studios, bis hier jemand etwas ändert
local function alarme(w, a, t, frage)
  local L, lay, pfad, k, mehr = w.L, w.layout, w.pfad, 0, false
  if L == nil or #L.alarms == 0 then return end
  local p = form.addExpansionPanel(t("Alarme", "Alarms"))
  pcall(p.open, p, false)
  local zeilen = w.tu and (L.equipment.glider or L.equipment.dlg or #(L.menu or {}) > 1) and ZEILEN - 10 or ZEILEN   -- Turbine und Segler in einem: das übrige Menü ist länger
  local liste, stufen = {}, {}                     -- für «Einstellen»: { Name, Nummer }, { id, Stufe }
  local warnung, alarm = t(" Warnung", " warning"), t(" Alarm", " alarm")
  for _, id in ipairs(L.alarms) do
    if mehr then break end
    local r, v = L.rules[id], L.values[id]
    local d, n, ab, u = v.d or 0, #r.warns, v.ab or 0, v.t and "s" or not w.de and v.ue or v.u
    local f, name, seite, stufe = 10 ^ d, w.de and v.de or v.en, r.below and "<" or ">", v.t and 5 or STUFE[v.u] or 1
    local schmal = BREIT <= 480
    local lang = schmal and #name >= 18            -- «Kraftstoff verbraucht W2 <»
    local kurz = lang and " W" or (schmal or #name >= 17) and " Warn." or nil   -- links ist am X18RS nur Platz für 360 Pixel, sonst fehlten Nummer und Zeichen
    local frei = v.u == "%" and 1 or (v.u == "V" or v.u == "°C") and 2 or 5   -- mehr, als der Bereich der Kachel zeigt: grösserer Akku, längerer Flug
    local lo, hi = min(0, v.lo) * frei, max(v.hi, 1) * frei
    u = u and u ~= "" and " " .. u or nil
    for i = 1, n + (r.alarm and 1 or 0) do
      if k == zeilen then mehr = true break end
      k = k + 1
      local i, art = i <= n and i or "a", i > n and (lang and " A" or alarm) or (kurz or warnung) .. (n > 1 and (lang and "" or " ") .. i or "")
      local s, vom = a.grenzeVon(w, lay, id, i)
      local titel = name .. art .. (kurz and i ~= "a" and "" or " ") .. seite
      -- im Auswahlfeld ist noch weniger Platz: dort steht die Stufe vorn, damit man sieht, welche gewählt ist
      liste[k], stufen[k] = { BREIT <= 640 and (i == "a" and "Alarm " or "Warn. " .. (n > 1 and i .. " " or "")) .. name or titel, k }, { id, i }
      local feld = grenze(w, a, form.addLine(titel, p), id, i, f, ab, s.at, ganz((min(lo, s.at * frei, vom * frei) - ab) * f), ganz((max(hi, s.at * frei, vom * frei) - ab) * f))
      if feld then
        if d > 0 then pcall(feld.decimals, feld, d) end
        if u then pcall(feld.suffix, feld, u) end
        if stufe > 1 then pcall(feld.step, feld, stufe) end
        pcall(feld.default, feld, ganz((vom - ab) * f))
      end
    end
  end
  if mehr then form.addStaticText(form.addLine(t("Weitere Grenzen", "More limits"), p), nil, "in Lua Studio V2") end
  -- Melden: oben die Warnung wählen, die Zeilen darunter zeigen und ändern sie (Ethos frischt sie auf, gemessen 26.2.1)
  local x = stufen[1]
  local function schalten(name, bit, um)           -- um: das Bit heisst «aus», die Zeile «ein»
    form.addBooleanField(form.addLine(name, p), nil, function() local m = w.pfad == pfad and a.meldungVon(w, lay, x[1], x[2]) or 0 return (m & bit > 0) ~= um end, function(v)
      if w.pfad ~= pfad then return end
      a.fertig(a.meldungSetzen(w, lay, x[1], x[2], bit, v ~= um))
    end)
  end
  form.addChoiceField(form.addLine(t("Einstellen", "Set up"), p), nil, liste, function() for i, s in ipairs(stufen) do if s == x then return i end end end, function(v) x = stufen[v] or x end)
  schalten(t("Eingeschaltet", "Switched on"), 8, true)
  schalten(t("Ton", "Sound"), 1, false)
  schalten(t("Ansage", "Speech"), 2, false)
  schalten(t("Vibration", "Vibration"), 4, false)
  local f = form.addNumberField(form.addLine(t("Verzögerung (ganzer Wert)", "Delay (whole value)"), p), nil, 0, 60, function() local _, s = a.meldungVon(w, lay, x[1], x[2]) return w.pfad == pfad and s or 0 end, function(v)
    if w.pfad ~= pfad then return end
    a.fertig(a.warteSetzen(w, lay, x[1], x[2], v))
  end)
  if f then pcall(f.suffix, f, " s") end
  form.addChoiceField(form.addLine(t("Priorität (ganzer Wert)", "Priority (whole value)"), p), nil, { { t("Hoch", "High"), 1 }, { t("Normal", "Normal"), 2 }, { t("Niedrig", "Low"), 3 } }, function() local _, _, _, r = a.meldungVon(w, lay, x[1], x[2]) return w.pfad == pfad and r or 2 end, function(v)
    if w.pfad ~= pfad then return end
    a.fertig(a.prioSetzen(w, lay, x[1], x[2], v))
  end)
  form.addButton(form.addLine(t("Alle Alarme", "All alarms"), p), nil, { text = t("Wie am PC", "As on PC"), press = function()
    frage(t("Alarme zurücksetzen?", "Reset alarms?"), t("Grenzen, Meldungen, Verzögerungen und\nPrioritäten gelten wieder wie am PC.", "Limits, alerts, delays and priorities\napply again as on the PC."), t("Zurücksetzen", "Reset"), function()
      if w.pfad ~= pfad or w.layout ~= lay then return end
      if w.cfg.grenzen then w.cfg.grenzen[lay] = nil end
      a.fertig(nil, true)
    end)
  end })
end
-- a: { fertig(Schlüssel nach grenzeSetzen, meldungSetzen, warteSetzen, prioSetzen), grenzeVon, grenzeSetzen, meldungVon, meldungSetzen, warteSetzen, prioSetzen, wahlVon, suchen, auf0, tankVoll, layout(id), hand(feld) }, liste: { { id, Name }, … }
return function(w, F, liste, a)
  local c, de = w.cfg, w.de
  w.felder = w.L and loadfile("bedarf.lua")().felder(w) or {}
  local okv, ver = pcall(system and system.getVersion)
  BREIT = okv and type(ver) == "table" and type(ver.lcdWidth) == "number" and ver.lcdWidth or 800
  -- 480 Pixel breit (X18, Twin X Lite): links ist nur Platz für 216 Pixel
  local function t(d, e)
    local x = de and d or e
    return BREIT <= 480 and (KURZ[x] or x:gsub("%(0 = wie am PC%)", "(0 = PC)"):gsub("%(0 = as on PC%)", "(0 = PC)")) or x
  end
  local function frage(titel, text, ja, tat)
    if not form.openDialog then return tat() end
    pcall(form.openDialog, { title = titel, message = text, buttons = {   -- Ethos zeigt den letzten Knopf links und wählt ihn vor
      { label = ja, action = function()
        local gut, f = pcall(tat)
        if not gut and w.kern and w.kern.melde then w.kern.melde("Knopf im Menü", f) end
        return true
      end }, { label = t("Abbrechen", "Cancel"), action = function() return true end } } })
  end
  local pfad = w.pfad                              -- eine Frage gilt nur für das Modell, bei dem sie aufging
  local function auf0() if w.pfad == pfad then a.auf0() end end
  form.addStaticText(form.addLine("Lua Studio V2"), nil, "Version " .. tostring(w.version))
  local wahl, jetzt = { { #liste > 1 and t("bitte wählen", "please choose") or t("automatisch", "automatic"), 0 } }, 0
  for i, l in ipairs(liste) do
    wahl[i + 1] = { l[2], i }
    if l[1] == w.layout then jetzt = i end
  end
  if jetzt == 0 and w.layout ~= "" then
    wahl[#wahl + 1] = { w.layout .. " (" .. t("fehlt", "missing") .. ")", #liste + 1 }
    jetzt = #liste + 1
  end
  form.addChoiceField(form.addLine("Layout"), nil, wahl, function() return jetzt end, function(v)
    if v == #liste + 1 then return end             -- «… (fehlt)» nochmals gewählt: nichts ändern
    jetzt = v
    a.layout(liste[v] and liste[v][1] or "")
  end)
  -- Ethos baut das Menü nur beim Öffnen auf: bis dahin stehen hier die Zeilen des alten Layouts
  if #wahl > 2 then form.addStaticText(form.addLine(t("Nach dem Wechsel", "After a change")), nil, t("Menü neu öffnen", "reopen this menu")) end
  form.addButton(form.addLine(t("Sensoren suchen", "Find sensors")), nil, { text = t("Suchen", "Search"), press = a.suchen })
  -- Xicoy und JetCat findet die Sensorsuche von Ethos nicht: das Lua legt sie selbst an (kern.lua). Hier steht nur, wie weit es ist.
  if w.tu then
    local h, da = w.tu.rahmen or w.TURB.hersteller(w), next(w.tu.sensoren or {}) ~= nil or next(w.angelegt or {}) ~= nil
    form.addStaticText(form.addLine(t("Turbinen-Sensoren", "Turbine sensors")), nil, (h == 3 or h == 4) and t("Ethos: Sensoren suchen", "Ethos: discover sensors")
      or da and t("angelegt", "created") or (BREIT < 800 and t("wenn die ECU sendet", "when the ECU sends") or t("automatisch, sobald die ECU sendet", "automatic once the ECU sends")))
  end
  if w.ge then
    local name, da = w.GER.stand(w)
    if name then form.addStaticText(form.addLine(t("Sensoren von %s", "Sensors of %s"):format(name)), nil, da and t("angelegt", "created") or t("wenn er sendet", "when it sends")) end
  end
  form.addButton(form.addLine(t("Verbrauch, Flugzeit, Min/Max", "Used, flight time, min/max")), nil, { text = t("Auf 0", "To 0"), press = function()
    local dl = w.dl                                -- «Auf 0» gilt für alle Widgets des Modells, auch für einen Wurfgleiter nebenan
    for x in pairs(w.alle or {}) do if x.pfad == w.pfad and x.L then dl = dl or x.dl end end
    frage(t("Auf 0 setzen?", "Set to 0?"), dl and t("Verbrauch, Flugzeit, Min/Max, Starts\nund beste Wurfhöhe beginnen neu.", "Used capacity, flight time, min/max,\nlaunches and best launch height start over.")
      or t("Verbrauch, Flugzeit und Min/Max beginnen neu.", "Used capacity, flight time and min/max start over."), t("Auf 0", "To 0"), auf0)
  end })
  if w.gs and w.felder.impulse then                -- Verbrenner: auch ohne die Kachel «Tank voll»
    form.addButton(form.addLine("Tank"), nil, { text = t("Tank voll", "Tank full"), press = function()
      local ohne = w.L and (w.cfg.tank or 0) <= 0 and (w.L.equipment.tank or 0) <= 0   -- ohne Tankgrösse zählt nur der Verbrauch
      frage(t("Tank voll?", "Tank full?"), ohne and t("Der Verbrauch beginnt wieder bei 0.\nFür Rest und % die Tankgrösse eingeben.", "The fuel used starts again from 0.\nFor remaining fuel and % enter the tank size.")
        or t("Die Anzeige beginnt wieder bei vollem Tank.", "The display starts again with a full tank."), t("Voll", "Full"), function() if w.pfad == pfad then a.tankVoll() end end)
    end })
  end

  -- Schalterstellung (SF↑), nicht Quelle: bei einem ganzen Schalter wüsste niemand, welche Seite gilt. Umlegen am Sender wählt sie aus
  local function schalter(p, name, feld) form.addSwitchField(p and form.addLine(name, p) or form.addLine(name), nil, function() return c[feld] end, function(v) c[feld] = F.istQuelle(v) and v or nil a.fertig(nil, true) end) end
  -- Aufzeichnung per Schalter: nur, wo das Layout etwas davon zeigt oder schon einer gewählt ist. Der Wurfgleiter hat eigene Schalter für Start und Landung.
  local D0, zeit = w.D or {}, w.fl ~= nil
  for _, s in ipairs(w.L and w.L.pages or {}) do for _, x in ipairs(s.tiles) do if x.stats then zeit = true end end end
  for id in pairs(w.FLUG) do if D0[id] then zeit = true end end
  if w.L and not w.L.equipment.dlg and (zeit or D0.flightTime or D0.flights or c.swAufz) then
    schalter(nil, t("Aufzeichnung bei", "Record at"), "swAufz")
  end
  if D0.stopwatch then
    local l = { { t("keine", "none"), 0 } }
    for i = 1, 32 do
      local n = w.timer(i, "name")
      if n then l[#l + 1] = { type(n) == "string" and n ~= "" and n or "Timer " .. i, i } end
    end
    local FEHLT = 99                               -- der gewählte Timer ist in Ethos gelöscht
    if (c.uhr or 0) > 0 and not w.timerNr(w) then l[#l + 1] = { (c.uhrN or "Timer " .. c.uhr) .. t(" (fehlt)", " (missing)"), FEHLT } end
    form.addChoiceField(form.addLine(t("Stoppuhr", "Stopwatch")), nil, l, function() return (c.uhr or 0) > 0 and (w.timerNr(w) or FEHLT) or 0 end, function(v)
      if v == FEHLT then return end
      local n = v > 0 and w.timer(v, "name")
      c.uhr, c.uhrN, c.uhrZ = v, type(n) == "string" and n ~= "" and n or nil, 0
      while w.timer(c.uhrZ + 1, "name") and c.uhrZ < 32 do c.uhrZ = c.uhrZ + 1 end
      a.fertig(nil, true)
    end)
  end

  local p = form.addExpansionPanel(t("Sensoren", "Sensors"))
  pcall(p.open, p, false)
  local tp = w.tu and form.addExpansionPanel(t("Turbine", "Turbine"))
  if tp then pcall(tp.open, tp, false) end
  for _, k in ipairs(F.FELDER) do
    local s, turb = SENS[k], k:find("^t%u") ~= nil
    local p = turb and tp or p
    if turb and not tp or not turb and not zeigt(w, k) then goto weiter end
    form.addSourceField(form.addLine(de and s[1] or s[2], p), nil, function() return c[k] end, function(v)
      c[k] = F.istTelemetrie(v) and v or nil       -- nur Telemetrie; eine andere Quelle leert die Zeile
      a.hand(k)
      a.fertig()
    end)
    local h = w.suchHinweis and w.suchHinweis[k]
    if h then form.addStaticText(form.addLine("", p), nil, string.format(t("%s (von %s)", "%s (of %s)"), tostring(h[2]), tostring(h[1]))) end
    ::weiter::
  end
  local wie = t("wie am PC", "as on PC")
  if tp then
    local V, name = w.TURB.VS_NAMEN, w.TURB.NAMEN
    local h, vs = w.TURB.hersteller(w)
    local text = h == 5 and t("von Hand", "manual") or h and name[h] or t("noch nichts", "nothing yet")
    if h == 4 then text = text .. " - " .. (V[vs or 0] or t("ECU unten wählen", "choose ECU below")) end
    form.addStaticText(form.addLine(t("Hersteller erkannt", "Manufacturer detected"), tp), nil, text)
    local wahl = { { wie, 0 }, { t("automatisch", "automatic"), 1 }, { "JetCat", 2 }, { "Xicoy", 3 }, { "SportECU", 4 }, { t("SportECU (Hornet-Texte)", "SportECU (Hornet texts)"), 13 } }
    for i, n in ipairs(V) do wahl[#wahl + 1] = { n .. " (VSpeak)", 4 + i } end
    wahl[#wahl + 1] = { t("von Hand", "manual"), 12 }
    form.addChoiceField(form.addLine(t("Hersteller", "Manufacturer"), tp), nil, wahl, function() return c.hersteller or 0 end, function(v) c.hersteller, w.nSort = v, nil a.fertig() end)   -- nSort: Sensoren neu verteilen, 0x0600 ist je nach ECU ml oder %
    local function zahl(n, feld, hi, stufe, einheit)
      local f = form.addNumberField(form.addLine(n, tp), nil, 0, hi, function() return c[feld] or 0 end, function(v) c[feld] = v a.fertig() end)
      if f then pcall(f.step, f, stufe) if einheit then pcall(f.suffix, f, einheit) end pcall(f.default, f, 0) end
    end
    zahl(t("Tankgrösse (0 = wie am PC)", "Tank size (0 = as on PC)"), "tank", 50000, 50, " ml")
    if w.L and w.L.ecu then
      form.addChoiceField(form.addLine(t("ECU-Akkuart", "ECU battery type"), tp), nil, { { wie, 0 }, { "LiPo", 1 }, { "LiFe", 2 }, { "Li-Ion", 3 }, { "NiMH", 4 } }, function() return c.ecuart or 0 end, function(v) c.ecuart = v a.fertig() end)
      zahl(t("ECU-Zellen (0 = wie am PC)", "ECU cells (0 = as on PC)"), "ecuzellen", 6, 1, " S")
    end
    form.addChoiceField(form.addLine(t("Kraftstoff ml ist", "Fuel ml is"), tp), nil, { { t("nach Hersteller", "by manufacturer"), 0 }, { t("Rest im Tank", "remaining"), 1 }, { t("verbraucht", "used"), 2 } },
      function() return c.kraftArt or 0 end, function(v) c.kraftArt = v a.fertig() end)
    zahl(t("Leerlauf ab (0 = 10000)", "Idle from (0 = 10000)"), "leerlauf", 200000, 500, t(" U/min", " rpm"))
    form.addChoiceField(form.addLine(t("Drehzahl mal", "RPM times"), tp), nil, { { "1", 1 }, { "10", 10 }, { "100", 100 } }, function() return c.rpmMal or 1 end, function(v) c.rpmMal = v a.fertig() end)
  end

  alarme(w, a, t, frage)

  local eg, ed = w.L and w.L.equipment.glider, w.L and w.L.equipment.dlg
  local E = {}                                     -- Schalter von Segler, DLG und Verbrenner: nur, was das Modell braucht
  if eg and ((eg.release or 1) <= 2) then E[#E + 1] = { t("Schleppkupplung offen bei", "Tow release open at"), "swAus" } end
  if ed and ed.start == 2 then E[#E + 1] = { t("Start bei", "Launch at"), "swStart" } end
  if ed and ed.throwEnd == 2 then E[#E + 1] = { t("Wurf läuft bei", "Throw active at"), "swWurf" } end
  if ed and ed.land == 2 then E[#E + 1] = { t("Landung bei", "Landing at"), "swLand" } end
  if w.gs and w.D.ignition then E[#E + 1] = { t("Choke bei", "Choke at"), "swChoke" } end
  local tank = w.gs and not tp and w.felder.impulse
  local poker = ed and ed.poker and w.D.workingTime ~= nil
  -- Fragen des Studios mit fertig gerechneten Antworten: Empfängerakku, BEC, Aufgabe; «Flugphasen ansagen» gibt es bei jeder Modellart, darum ausserhalb des Bereichs
  local fragen = {}
  local function frageZeile(p, q)
    local l = { { wie .. " (" .. (de and q.nowDe or q.nowEn) .. ")", 0 } }
    for i, o in ipairs(q.opts) do l[i + 1] = { de and o.de or o.en, i } end
    form.addChoiceField(form.addLine(de and q.de or q.en, p), nil, l, function() return a.wahlVon(w, q.id) or 0 end, function(v)
      if w.pfad ~= pfad then return end
      c.wahl = c.wahl or {}
      c.wahl[q.id] = v > 0 and q.opts[v].k or ""
      a.fertig()
    end)
  end
  for _, q in ipairs(w.L and w.L.menu or {}) do if q.id == "phaseCall" then frageZeile(nil, q) else fragen[#fragen + 1] = q end end
  if #E > 0 or tank or poker or #fragen > 0 then
    p = form.addExpansionPanel(eg and ed and t("Segler", "Glider") .. " / " .. t("Wurfgleiter", "DLG") or eg and t("Segler", "Glider") or ed and t("Wurfgleiter", "DLG") or t("Verbrenner", "Gas engine"))
    pcall(p.open, p, false)
    for _, q in ipairs(fragen) do frageZeile(p, q) end
    for _, x in ipairs(E) do schalter(p, x[1], x[2]) end
    if poker then
      local f = form.addNumberField(form.addLine(t("Poker Zielzeit (0 = PC)", "Poker target time (0 = PC)"), p), nil, 0, 900, function() return c.pokerZiel or 0 end, function(v) c.pokerZiel = v a.fertig() end)
      if f then pcall(f.step, f, 5) pcall(f.suffix, f, " s") pcall(f.default, f, 0) end
    end
    if tank then
      local f = form.addNumberField(form.addLine(t("Tankgrösse (0 = wie am PC)", "Tank size (0 = as on PC)"), p), nil, 0, 50000, function() return c.tank or 0 end, function(v) c.tank = v a.fertig() end)
      if f then pcall(f.step, f, 50) pcall(f.suffix, f, " ml") pcall(f.default, f, 0) end
      f = form.addNumberField(form.addLine(t("ml je Impuls (0 = 0,100)", "ml per pulse (0 = 0.100)"), p), nil, 0, 10000, function() return c.mlImp or 0 end, function(v) c.mlImp = v a.fertig() end)
      if f then pcall(f.decimals, f, 3) pcall(f.suffix, f, " ml") pcall(f.default, f, 0) end
    end
  end
  -- Akku und Motor nur, wo es sie gibt
  local D, eq = w.D or {}, w.L and w.L.equipment or {}
  local function eins(...) for _, id in ipairs({ ... }) do if D[id] then return true end end return w.L == nil end
  local akku = eins("batteryPct", "battery2Pct", "usedPct", "cellVoltage", "cell2Voltage", "cellDifference", "packVoltage", "pack2Voltage")
  local kap = akku or eins("usedMah")              -- die Kapazität bestimmt auch den Bereich von «Verbraucht»
  local dreh, gas = eins("rpm") or D.headSpeed ~= nil and not w.gs, eins("throttle")   -- ohne Verbrenner kommt die Kopfdrehzahl aus der Drehzahl
  local motor = c.swMotor ~= nil or c.gas ~= nil or gas or eins("motorState", "ignition") or eq.gas ~= nil or w.tu == nil and not eq.dlg and not (eq.glider and (eq.glider.kind or 1) == 1)
  if not (kap or dreh or motor) then return end
  p = form.addExpansionPanel(t("Akku und Motor dieses Modells", "Battery and motor of this model"))
  pcall(p.open, p, false)
  if akku then
  if not eq.onePack then form.addChoiceField(form.addLine(t("Akkuart", "Battery type"), p), nil, { { wie, 0 }, { "LiPo", 1 }, { "LiHV", 2 }, { "LiFe", 3 }, { "Li-Ion", 4 }, { "NiMH", 5 } },
    function() return c.akkuart or 0 end, function(v) c.akkuart = v a.fertig() end) end   -- sonst steht der Akku schon beim Segler
  if D.batteryPct then form.addChoiceField(form.addLine(t("Akku % aus", "Battery % from"), p), nil, { { wie, 0 }, { t("automatisch", "automatic"), 1 }, { t("Sensor", "sensor"), 2 }, { t("Verbrauch (mAh)", "used mAh"), 3 }, { t("Zellenspannung", "cell voltage"), 4 } },
    function() return c.prozArt or 0 end, function(v) c.prozArt = v a.fertig() end) end
  end
  local function nummer(name, feld, lo, hi, stufe, einheit, vorgabe)
    local f = form.addNumberField(form.addLine(name, p), nil, lo, hi, function() return c[feld] or vorgabe end, function(v) c[feld] = v a.fertig() end)
    if f then
      if stufe then pcall(f.step, f, stufe) end
      if einheit then pcall(f.suffix, f, einheit) end
      pcall(f.default, f, vorgabe)
    end
  end
  if akku then if not (eq.onePack and eq.cells) then nummer(t("Zellenzahl (0 = wie am PC)", "Cell count (0 = as on PC)"), "zellenzahl", 0, 14, nil, " S", 0) end end
  if kap then nummer(t("Kapazität (0 = wie am PC)", "Capacity (0 = as on PC)"), "kapaz", 0, 50000, 100, " mAh", 0) end
  if w.L and w.L.second then
    form.addChoiceField(form.addLine(t("Akkuart Akku 2", "Battery type battery 2"), p), nil, { { wie, 0 }, { "LiPo", 1 }, { "LiHV", 2 }, { "LiFe", 3 }, { "Li-Ion", 4 }, { "NiMH", 5 } },
      function() return c.akkuart2 or 0 end, function(v) c.akkuart2 = v a.fertig() end)
    nummer(t("Zellen Akku 2 (0 = PC)", "Cells battery 2 (0 = PC)"), "zellenzahl2", 0, 14, nil, " S", 0)
  end
  local function teiler(name, feld, werte)         -- Übersetzung mit zwei Kommastellen, zum Beispiel 8,70
    local f = form.addNumberField(form.addLine(name, p), nil, 100, 3000, function() return ganz((c[feld] or 1) * 100) end, function(v)
      local alt = c[feld] or 1
      if v == ganz(alt * 100) then return end
      c[feld] = v / 100
      a.geteilt(werte, alt / c[feld])
      a.fertig()
    end)
    if f then pcall(f.decimals, f, 2) pcall(f.default, f, 100) end
  end
  if dreh then teiler(t("Drehzahl teilen durch", "Divide RPM by"), "teiler", { "rpm", not w.gs and "headSpeed" or nil }) end
  if w.gs and D.headSpeed then teiler(t("Kopfdrehzahl teilen durch", "Divide head speed by"), "kopfT", { "headSpeed" }) end
  if not motor then return end
  schalter(p, t("Motor aus bei", "Motor off at"), "swMotor")
  form.addSourceField(form.addLine(t("Gaskanal", "Throttle channel"), p), nil, function() return c.gas end, function(v) c.gas = F.istQuelle(v) and v or nil a.fertig() end)
  form.addBooleanField(form.addLine(t("Gas umkehren", "Reverse throttle"), p), nil, function() return c.gasInv == true end, function(v) c.gasInv = v a.fertig() end)
end
