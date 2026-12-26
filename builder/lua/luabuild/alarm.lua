-- Lua Builder: Alarme. Je Wert zählt nur die schwerste erreichte Grenze. Sie kommt nach 1 s (oder der Verzögerung aus dem Builder) und geht nach 3 s, damit sie
-- an der Grenze nicht flattert. Ein kurzer Aussetzer (bis 3 s) ändert nichts. Der Motorschalter schaltet nie einen Alarm stumm.
local M = {}
local AN_S, AUS_S, LUECKE_S = 1.0, 3.0, 3.0
local ABSTAND_S = 3.0     -- s zwischen zwei Ansagen
local RUHE_S = 60         -- s: so lange Lücke, dann beginnt die Verzögerung von vorn
local GUT_S = 1           -- s: so lange muss ein Wert wieder gut sein, damit eine längere Verzögerung von vorn beginnt
local AUSFALL_S = 2       -- s: kürzere Aussetzer melden sich nicht
local WIEDER_S = 10       -- s: ein Alarm meldet sich so oft wieder; Warnungen einmal
local WECHSEL_S = 3       -- s: mehrere gleich schwere Meldungen wechseln sich in der Alarmleiste ab
local floor, max, min = math.floor, math.max, math.min

-- Sprachdatei je Wert: { Datei, gilt nur bei «unter» (true) oder «über» (false), nil = beide }
local WAV = { batteryPct = { "akku" }, battery2Pct = { "akku2" }, cellVoltage = { "zelle_tief", true }, cell2Voltage = { "zelle2_tief", true }, cell3Voltage = { "zelle3_tief", true },
  cellDifference = { "zellen_ungleich", false }, escTemp = { "regler_heiss", false }, current = { "strom_hoch", false }, usedPct = { "kapazitaet" },
  usedMah = { "verbraucht" }, bec = { "bec_tief", true }, rxBattery = { "rx_akku", true }, rxBatteryPct = { "rx_akku", true }, rxBattery2 = { "bec2_tief", true }, altitude = { "hoehe" },
  egt = { "egt_hoch", false }, fuelPct = { "kraftstoff" }, fuelMl = { "kraftstoff" }, fuelPressure = { "kraftstoffdruck" }, ecuBattery = { "ecu_akku_tief", true },
  engineTime = { "laufzeit" }, flightTime = { "flugzeit" }, signalDb = { "empfang" }, signal2Db = { "empfang" }, signalPct = { "empfang" }, linkQuality = { "empfang" }, rxVfr = { "empfang" },
  rssi24 = { "empfang_24" }, vfr24 = { "empfang_24" }, rssi900 = { "empfang_900" }, vfr900 = { "empfang_900" },
  cylinderDifference = { "zyl_ungleich", false }, distance = { "distanz" }, trip = { "trip" }, satellites = { "satelliten" } }
-- Zylinder: eigene Datei je Zylinder für Warnung und Alarm; «Zylinder max» nennt den heissesten
local function wav(w, id, schwer)
  local i = id == "cylinderMax" and w.gs and w.gs.heiss or tonumber(id:match("^cylinder(%d)$"))
  if i then return { "zyl" .. i .. (schwer and "_alarm" or "_heiss"), false } end
  return WAV[id]
end
local EINHEIT = { V = "UNIT_VOLT", A = "UNIT_AMPERE", W = "UNIT_WATT", mAh = "UNIT_MILLIAMPERE_HOUR", ["%"] = "UNIT_PERCENT", ["°C"] = "UNIT_CELSIUS",
  m = "UNIT_METER", km = "UNIT_KILOMETER", ml = "UNIT_MILLILITER", ["ml/min"] = "UNIT_MILLILITER_PER_MINUTE", ["m/s"] = "UNIT_METER_PER_SECOND", ["km/h"] = "UNIT_KILOMETER_PER_HOUR", dB = "UNIT_DB", dBm = "UNIT_DBM", ["U/min"] = "UNIT_RPM", bar = "UNIT_BAR", min = "UNIT_MINUTE" }

-- erreichte Stufe: 0 = keine, 1 … n = Warnungen, n + 1 = Alarm
local function stufe(r, x)
  local function jenseits(s) if s.aus then return false end if r.below then return x < s.at end return x > s.at end
  if r.alarm and jenseits(r.alarm) then return #r.warns + 1 end
  local W = r.folge or r.warns                     -- folge: nach der Grenze geordnet, wenn sie im Widget-Menü über Kreuz geraten sind
  for i = #W, 1, -1 do if jenseits(W[i]) then return i end end
  return 0
end
M.stufe = stufe
local function schritt(r, s) return (r.folge or r.warns)[s] or r.alarm end

-- Eine Regel führen; Rückgabe true, wenn eine höhere Stufe neu gilt
function M.fuehre(m, r, x, now)
  if x == nil then
    m.fehlt = m.fehlt or now
    if now - m.fehlt >= LUECKE_S then                -- die Anzeige geht aus; war die Grenze schon erreicht, meldet sie sich danach nach 1 s wieder
      if m.s > 0 then m.war = m.s end
      m.s, m.ab, m.h = 0, nil, nil
      if now - m.fehlt >= RUHE_S then m.seit, m.gut, m.war = nil, nil, nil end
    end
    return false
  end
  if m.fehlt then                                  -- die Lücke zählt nicht für die Entprellung
    local p = now - m.fehlt
    if m.seit then for i, t in pairs(m.seit) do m.seit[i] = t + p end end
    if m.gut then for i, t in pairs(m.gut) do m.gut[i] = t + p end end
    if m.war and m.seit then for i, t in pairs(m.seit) do if i <= m.war then m.seit[i] = now end end end
    if m.ab then m.ab = m.ab + p end
    m.fehlt, m.t = nil, now
  end
  local dt = now - (m.t or now)
  m.t = now
  local ziel = stufe(r, x)
  m.x = x
  -- seit wann ist jede Stufe erreicht? So kommt auch der Alarm nach seiner Zeit, nicht erst nach jener der Warnung. Bei längerer
  -- Verzögerung zählt gute Zeit zurück statt gleich alles zu löschen: ein guter Messwert hält den Alarm nicht auf, kurze Gasstösse lösen keinen aus
  local S, G, warte = m.seit, m.gut, r.wait or AN_S
  if S == nil then S, G = {}, {} m.seit, m.gut = S, G end
  for i = 1, #r.warns + 1 do
    if i <= ziel then S[i], G[i] = S[i] or now, nil
    elseif S[i] then
      G[i] = G[i] or now
      if warte > AN_S then S[i] = min(now, S[i] + 2 * dt) end
      if now - G[i] >= (warte > AN_S and GUT_S or 0) or S[i] >= now and not (m.war and i <= m.war) then S[i], G[i] = nil, nil if m.war and i <= m.war then m.war = i > 1 and i - 1 or nil end end
    end
  end
  if ziel > m.s then
    m.ab, m.h = nil, nil
    for i = ziel, m.s + 1, -1 do                   -- eine ausgeschaltete Warnung dazwischen meldet sich nicht
      if not schritt(r, i).aus and now - S[i] >= (m.war and i <= m.war and min(warte, AN_S) or warte) then
        m.s, m.tAns, m.war = i, nil, nil
        return true
      end
    end
  elseif ziel < m.s then
    m.ab, m.h = m.ab or now, max(m.h or ziel, ziel)
    if now - m.ab >= AUS_S then m.s, m.ab, m.h = m.h, ziel < m.h and now or nil, ziel < m.h and ziel or nil end   -- noch weiter unten: gleich weiter, ohne Ansage
  else m.ab, m.h = nil, nil end
  return false
end

local function ton(schwer) if system.playTone then pcall(system.playTone, schwer and 2200 or 1200, schwer and 180 or 120, schwer and 60 or 0) end end
local DA = {}
local function sage(w, name)
  if not (name and system.playFile) then return false end
  local p = "audio/" .. (w.de and "de" or "en") .. "/" .. name .. ".wav"
  if DA[p] == nil then
    local ok, f = pcall(io.open, p, "r")
    DA[p] = (ok and f ~= nil) or false
    if DA[p] then pcall(f.close, f) end
  end
  if DA[p] then pcall(system.playFile, p) end
  return DA[p]
end
local function zahlSagen(v, x)
  if not system.playNumber or x == nil then return end
  if v.t then
    local s = max(0, floor(x + 0.5))
    if s >= 60 then pcall(system.playNumber, s // 60, UNIT_MINUTE or 0, 0) end
    pcall(system.playNumber, s % 60, UNIT_SECOND or 0, 0)
    return
  end
  local f = 10 ^ (v.d or 0)
  x = x - (v.ab or 0)
  pcall(system.playNumber, floor(x * f + 0.5) / f, _ENV[EINHEIT[v.u] or ""] or 0, v.d or 0)
end

local GESAGT = {}                                  -- mehrere Widgets desselben Modells: nur eines spricht
local function einmal(w, was, frei)                -- frei: so viele s bleibt es für die anderen gesagt
  local k, t = tostring(w.pfad) .. was, os.clock()
  if GESAGT[k] and t >= GESAGT[k] and t - GESAGT[k] < (frei or 1) then return false end
  GESAGT[k] = t
  return true
end
-- Dasselbe für die Werte: Was ein anderes Widget eben gemeldet hat, meldet dieses nicht noch einmal. Seine eigenen Wiederholungen bremst es nicht.
local VON = setmetatable({}, { __mode = "v" })
local function meine(w, was)
  local k, t = tostring(w.pfad) .. was, os.clock()
  local g = GESAGT[k]
  if g and t >= g and t - g < WIEDER_S - 1 and VON[k] ~= w and VON[k] ~= nil then return false end
  GESAGT[k], VON[k] = t, w
  return true
end

-- Werte, die nach dem Flug, dem Lauf oder dem Bart stehen bleiben: Der Alarm wiederholt sich, solange sie sich bewegen, danach noch zweimal
local BLEIBT = { flightTime = true, engineTime = true, thermalTime = true, thermalGain = true, phaseTime = true, altitudeMax = true, releaseHeight = true, launchHeight = true, launchBest = true, trip = true }

local function melde(w, m, now)
  local r, v = w.L.rules[m.id], w.L.values[m.id]
  local s, schwer = schritt(r, m.s), m.s > #r.warns
  if BLEIBT[m.id] then m.oft = not m.neu and m.x == m.xAns and (m.oft or 1) + 1 or 1 m.xAns = m.x end
  m.tAns, m.neu = now, false
  local was = "a" .. m.id .. (schwer and "a" or m.s)
  local ton_, sagt, vib = s.sound and meine(w, was .. "t"), s.speech and meine(w, was .. "s"), s.vib and meine(w, was .. "v")
  if not (ton_ or sagt or vib) then return false end
  local a = wav(w, m.id, schwer)
  local datei = a and (a[2] == nil or a[2] == (r.below == true)) and a[1] or nil
  if ton_ then ton(schwer) end
  if sagt then
    if not sage(w, datei) and not s.sound then ton(schwer) end   -- ohne Sprachdatei: Ton und Zahl
    zahlSagen(v, m.x)
  end
  if vib and system.playHaptic then pcall(system.playHaptic, schwer and "- . -" or ".") end
  return true
end

-- Abschaltung der Turbine mit Fehlercode: kommt immer, auch ohne die Kachel «Turbine Status»
local GRUND = { "flammabriss", "kraftstoff_leer", "ecu_akku_tief", "uebertemperatur", "failsafe", "stoerung" }
local function abschaltung(w, now)
  local a = w.tu and w.tu.absch
  if not a then return nil end
  if a.neu or now - a.t >= WIEDER_S and a.n < 3 then
    a.neu, a.t, a.n, w.tAnsage = nil, now, (a.n or 0) + 1, now
    if meine(w, "absch") then
      ton(true)
      sage(w, GRUND[a.ansage] or "stoerung")
    end
    if system.playHaptic and meine(w, "abschV") then pcall(system.playHaptic, "- . -") end
  end
  return { t = "Turbine  " .. tostring(a.text or (w.de and "Fehler" or "fault")), c = w.L.colors.alarm }
end

-- Telemetrie im Flug weg oder die ECU verstummt im Lauf: rote Leiste, bis wieder Daten da sind, und höchstens drei Ansagen.
-- Layouts von früher kennen die Angabe «lost» nicht, dort bleibt es still.
local function ausfall(w, now)
  local e, t, art = w.L.lost, w.tu, nil
  if e == nil then return nil end
  if w.tele == false and w.teleDa then
    w.tAus = w.tAus or now
    if w.unterwegs and now - w.tAus >= AUSFALL_S then art = "telemetrie_weg" end
  else
    w.tAus = nil
    if t and t.dreht and now - (t.tDaten or now) >= AUSFALL_S then art = "ecu_weg"
    elseif w.gs and w.gs.tot and (w.D.fuelPct or w.D.fuelMl or w.D.fuelUsed or w.D.timeLeft) then art = "kraftstoff_weg"
    elseif w.tAkkuWeg and now - w.tAkkuWeg >= 5 then art = "akkudaten_weg" end
  end
  local a = w.ausfall
  if art == nil then                               -- Wackelkontakt: erst nach 10 s am Stück mit Daten beginnt das Zählen neu
    if a then a.da = a.da or now if now - a.da >= WIEDER_S then w.ausfall = nil end end
    return nil
  end
  if a == nil then a = {} w.ausfall = a end
  a.da = nil
  local z = a[art]                                 -- gezählt wird je Meldung: beim Jet wechseln sich Telemetrie und ECU ab
  if z == nil then z = { n = 0, t = -100 } a[art] = z end
  if z.n < 3 and now - z.t >= WIEDER_S and now - (w.tAnsage or -100) >= ABSTAND_S and (e.sound or e.speech or e.vib) then
    z.n, z.t, w.tAnsage = z.n + 1, now, now
    -- je Meldeart einzeln: ein zweites Widget, das nur vibriert, nimmt dem ersten die Ansage nicht weg
    if e.sound and einmal(w, art .. "t", WIEDER_S - 1) then ton(true) end
    if e.speech and einmal(w, art, WIEDER_S - 1) and not sage(w, art) and not e.sound then ton(true) end
    if e.vib and system.playHaptic and einmal(w, art .. "v", WIEDER_S - 1) then pcall(system.playHaptic, "- . -") end
  end
  return { t = art == "akkudaten_weg" and (w.de and "Akkudaten fehlen" or "No battery data") or art == "kraftstoff_weg" and (w.de and "Kraftstoffsensor fehlt" or "No fuel sensor") or art == "ecu_weg" and (w.de and "Keine ECU-Daten" or "No ECU data") .. (t.stumm and " T" .. t.stumm or "") or w.de and "Keine Telemetrie" or "No telemetry", c = w.L.colors.alarm }
end

-- Ansagen des Wurfgleiters (aus DLG): Wechsel der Flugphase und Zielzeit beim Wurf. Sie bremsen keinen Alarm.
local PHASEN = { { "phase_start", "start", "launch" }, { "phase_zoom", "zoom" }, { "phase_speed", "speed", "schnell" }, { "phase_thermik", "therm" },
  { "phase_strecke", "strecke", "cruise", "reise" }, { "phase_landung", "land" }, { "phase_normal", "normal" } }
local function phaseSagen(w, name)
  local klein, wahl, wav = name:lower(), 0, nil
  for _, p in ipairs(w.L.phases) do if p[1]:lower() == klein then wahl = p[3] or 0 break end end
  if wahl == 8 or not einmal(w, "p" .. klein) then return end
  if PHASEN[wahl] then wav = PHASEN[wahl][1] end
  for _, p in ipairs(wav and {} or PHASEN) do
    for i = 2, #p do if klein:find(p[i], 1, true) then wav = p[1] break end end
    if wav then break end
  end
  if wav then sage(w, wav) return end
  local ok, n = pcall(w.qPhase.value, w.qPhase)    -- Name ohne feste Ansage: «Flugphase» und ihre Nummer, die erste heisst «Normal»
  n = ok and type(n) == "number" and floor(n + 0.5) + 1 or nil
  if n == 1 then sage(w, "phase_normal")
  elseif n and sage(w, "flugphase") and system.playNumber then pcall(system.playNumber, n, 0, 0) end
end
function M.ansagen(w)
  local t, e = w.dl, w.L.equipment.dlg
  if t == nil or e == nil then return end
  if t.sage then
    if einmal(w, "ziel") and sage(w, "zielzeit") and system.playNumber then pcall(system.playNumber, t.sage, UNIT_SECOND or 0, 0) end
    t.sage = nil
  end
  if w.phase then
    if e.phases and t.phaseAlt and t.phaseAlt ~= w.phase then phaseSagen(w, w.phase) end
    t.phaseAlt = w.phase
  end
end

-- alle Regeln prüfen, höchstens eine Ansage, Text für die Alarmleiste in w.meldung = { t, c }
function M.alle(w, now, zeichnen)
  local L, C = w.L, w.L.colors
  local hoechst, gleiche, wahl = 0, {}, nil
  -- Auch nach einer Abschaltung: Ohne Telemetrie zeigt die Leiste den Ausfall, er ist neuer
  local aus = ausfall(w, now)
  -- Mit zwei Turbinen kann eine stumm sein und die andere abstellen: dann wechseln sich beide Meldungen ab
  local sturz = (aus == nil or w.tele ~= false) and abschaltung(w, now) or nil
  local ab = aus and sturz and floor(now / WECHSEL_S / 2) % 2 == 1 and sturz or aus or sturz
  for _, id in ipairs(L.alarms) do
    local d, r = w.D[id], L.rules[id]
    local m = w.meld[id]
    if m == nil then m = { id = id, s = 0 } w.meld[id] = m end
    local x = d.alarm
    if x == nil then x = d.x elseif x == false then x = nil end
    if m.neuA ~= w.neuA then m.neuA, m.seit, m.gut, m.war = w.neuA, nil, nil, nil end   -- neuer Akku: die Verzögerung beginnt von vorn
    if M.fuehre(m, r, x, now) then m.neu, m.tNeu = true, now end
    if m.s > 0 then
      local schwer = m.s > #r.warns
      local rang = schwer and 100 or 1             -- Warnungen verschiedener Werte sind gleich wichtig, ihre Nummer sagt nur, die wievielte es ist
      if rang > hoechst then hoechst, gleiche = rang, {} end
      if rang == hoechst then gleiche[#gleiche + 1] = m end
      local faellig = m.ab == nil and m.fehlt == nil and (m.neu or (schwer and now - (m.tAns or -100) >= WIEDER_S and not (m.x == m.xAns and (m.oft or 0) >= 3)))
      if faellig then
        -- Reihenfolge der Ansagen: neuer Alarm, dann eine Warnung, die schon lange wartet, dann Wiederholungen. Sonst kämen Warnungen neben vier Alarmen nie dran.
        local r2 = rang
        if m.neu and schwer then r2 = 300 elseif m.neu and now - (m.tNeu or now) >= WIEDER_S then r2 = 200 end
        if wahl == nil or r2 > wahl.rang or (r2 == wahl.rang and (m.tAns or -1) < (wahl.tAns or -1)) then
          m.rang = r2
          wahl = m
        end
      end
    else m.neu = false end
  end
  if wahl and now - (w.tAnsage or -100) >= ABSTAND_S and melde(w, wahl, now) then w.tAnsage = now end
  if ab and (hoechst < 100 or floor(now / WECHSEL_S) % 2 == 0) then w.meldung = ab return end
  -- Zellenzahl oder Akkuart falsch: dreimal ansagen, danach nur noch in der Leiste
  local e = L.lost
  if w.tZahl == nil or w.tele == false then w.zAns = nil
  elseif e and wahl == nil and now - w.tZahl >= 3 and (w.zAns == nil or w.zAns[1] < 3 and now - w.zAns[2] >= WIEDER_S) and now - (w.tAnsage or -100) >= ABSTAND_S and (e.sound or e.speech or e.vib) then
    w.zAns, w.tAnsage = { (w.zAns and w.zAns[1] or 0) + 1, now }, now
    local was = w.zText == 2 and "akkuart" or "zellenzahl"
    if e.sound and einmal(w, was .. "t", WIEDER_S - 1) then ton(true) end
    if e.speech and einmal(w, was, WIEDER_S - 1) and not sage(w, was) and not e.sound then ton(true) end
    if e.vib and system.playHaptic and einmal(w, was .. "v", WIEDER_S - 1) then pcall(system.playHaptic, "- . -") end
  end
  if hoechst < 100 and w.tZahl and w.tele ~= false and now - w.tZahl >= 3 and floor(now / WECHSEL_S) % (hoechst > 0 and 2 or 1) == 0 then   -- mehr Volt, als so viele volle Zellen haben
    w.meldung = { t = w.zText == 2 and (w.de and "Akkuart prüfen" or "Check battery type") or w.de and "Zellenzahl prüfen" or "Check cell count", c = C.alarm } return
  end
  if #gleiche == 0 then w.meldung = nil return end
  local m = gleiche[floor(now / WECHSEL_S) % #gleiche + 1]
  local r, v = L.rules[m.id], L.values[m.id]
  local e = v.t and "" or zeichnen.einheit(v, w.de)
  local s = schritt(r, m.s)
  w.meldung = { t = (w.de and v.de or v.en) .. "  " .. zeichnen.wert(v, m.x, w.de) .. (e ~= "" and " " .. e or ""), c = s.color or (m.s > #r.warns and C.alarm or C.warn) }
end

return M
