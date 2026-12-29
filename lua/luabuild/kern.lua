-- Lua Studio: Kern des Widgets. Lädt das Layout, lässt Werte und Alarme rechnen und zeichnet. Gerechnet wird nur im wakeup:
-- Jede Kachel, deren Inhalt sich geändert hat, wird dort in eine Liste fertiger Striche übersetzt. paint spielt die Listen nur ab,
-- darum bleibt es weit unter der Befehlsgrenze von Ethos (20'000 je Aufruf).
local K = {}
local floor, max, min, abs = math.floor, math.max, math.min, math.abs
local Z, WERTE, ALARM, TURB, FLUG
-- Rechenteile je Modellart: Datei, Feld des Moduls, Feld seines Zustands. Geladen nur, wenn das Layout sie braucht.
local TEILE = { { "segler.lua", "SEGL", "sg" }, { "dlg.lua", "DLG", "dl" }, { "heli.lua", "HELI", "he" }, { "gas.lua", "GAS", "gs" }, { "gps.lua", "GPS", "gp" }, { "geraet.lua", "GER", "ge" } }
local TEIL = {}
local WANN = { ["segler.lua"] = { "glider", "altitudeMax", "releaseHeight", "climbAverage", "thermalGain", "thermalTime", "phaseTime" },
  ["dlg.lua"] = { "dlg", "launchHeight", "launchBest", "launches", "workingTime" }, ["heli.lua"] = { "", "governor", "armed", "pidProfile", "rateProfile" },
  ["gas.lua"] = { "gas", "cylinder1", "cylinder2", "cylinder3", "cylinder4", "cylinder5", "cylinderMax", "cylinderDifference", "fuelUsed", "fuelPressure",
    "timeLeft", "channelCurrentMax", "engineState", "ignition" }, ["gps.lua"] = { "", "distance", "trip", "position", "course", "satellites" }, ["geraet.lua"] = { "device" } }
local TEST = nil  -- TESTHAKEN: der Simulator-Ablauf ersetzt genau diese Zeile

local DT = 0.2          -- s: Werte lesen
local ZEIT_BILD = 0.012 -- s: so lange darf ein wakeup an Kacheln rechnen, der Rest folgt im nächsten
local SLOP = 14         -- Pixel: ab hier gilt eine Bewegung als Wisch
local RAND, RUTSCH = 14, 40   -- Pixel: so weit neben einem Knopf zählt der Finger noch; so weit darf er dabei rutschen

local function lade(datei)
  local f, e = loadfile(datei)
  if not f then error(e, 0) end
  return f()
end

-- ===== Stift: aus Massen werden fertige Aufrufe mit ganzen Pixeln =====
local FARBE = {}
local function farbe(c)
  local f = FARBE[c]
  if f == nil then
    f = lcd.RGB(c >> 16, (c >> 8) & 255, c & 255)
    FARBE[c] = f
  end
  return f
end
-- L.k = Befehle, die paint für diese Liste braucht (eher zu hoch), L.kurve = der Teil davon für Kurven
local function stift(F, ox, oy, bilder)
  local L, P = { k = 25, kurve = 0 }, {}
  local function r(x) return floor(x + 0.5) end
  function P.rect(x, y, w, h, rad, c)
    local x1, y1 = r(ox + x), r(oy + y)
    local b, hh = r(ox + x + w) - x1, r(oy + y + h) - y1
    if b < 1 or hh < 1 then return end
    rad = min(floor(rad), b // 2, hh // 2)
    L.k = L.k + (rad >= 3 and 64 or 19)
    if rad >= 3 then L[#L + 1] = { 2, x1, y1, b, hh, farbe(c), rad } else L[#L + 1] = { 1, x1, y1, b, hh, farbe(c) } end
  end
  function P.text(x, y, t, i, c, seite, b)
    L.k = L.k + 21
    L[#L + 1] = { 3, r(ox + x - b * seite / 2), r(oy + y - F.base[i]), t, F.f[i], farbe(c) }
  end
  function P.bogen(x, y, rad, von, bis, c, breite)
    local a, e = math.deg(von) + 90, math.deg(bis) + 90
    local cx, cy, ri, ra = r(ox + x), r(oy + y), r(rad - breite / 2), r(rad + breite / 2)
    L.k = L.k + 66
    if a < 360 then L[#L + 1] = { 4, cx, cy, ri, ra, farbe(c), a, min(e, 360) } end
    if e > 360 then
      L[#L + 1] = { 4, cx, cy, ri, ra, farbe(c), max(a - 360, 0), e - 360 }
      if a < 360 then L[#L + 1] = { 1, cx - 1, cy - ra + 1, 2, ra - ri, farbe(c) } end   -- feine Naht oben schliessen
    end
  end
  function P.linie(p, c)
    local q = { 5, farbe(c) }
    for i = 1, #p, 2 do q[i + 2], q[i + 3] = r(ox + p[i]), r(oy + p[i + 1]) end
    L[#L + 1] = q
    L.k, L.kurve = L.k + 20, L.kurve + 13 * #p
  end
  function P.bild(x, y, w, h, name)
    local b = bilder[name]
    L.k = L.k + 20
    if not b then return end
    local bx, by = r(ox + x), r(oy + y)
    local bb, bh = r(ox + x + w) - bx, r(oy + y + h) - by
    -- Das PNG ist für 800 × 480 zugeschnitten: auf anderen Displays unverzerrt in die Mitte der Fläche
    local pb, ph = b.width and b:width() or 0, b.height and b:height() or 0
    if pb > 0 and ph > 0 and (abs(bb - pb) > 1 or abs(bh - ph) > 1) then
      local f = min(bb / pb, bh / ph)
      local zb, zh = r(pb * f), r(ph * f)
      bx, by, bb, bh = bx + (bb - zb) // 2, by + (bh - zh) // 2, zb, zh
    end
    L[#L + 1] = { 6, bx, by, bb, bh, b }
  end
  return P, L
end
-- Viele Kurven auf einer Seite kämen über die Befehlsgrenze von paint: dann zeichnet sie nur jeden 2., 4. oder 8. Punkt
local GRENZE_BILD = 16000
local function schrittweite(J)
  local fest, kurven, s = 200, 0, 1
  for i = 0, J.n do local L = J.t[i] fest, kurven = fest + L.k, kurven + L.kurve end
  while s < 8 and fest + kurven / s > GRENZE_BILD do s = s * 2 end
  return s
end
local function abspielen(L, schritt)
  local color, rect, font, text, kreis = lcd.color, lcd.drawFilledRectangle, lcd.font, lcd.drawText, lcd.drawFilledCircle
  for i = 1, #L do
    local o = L[i]
    local a = o[1]
    if a == 1 then
      color(o[6])
      rect(o[2], o[3], o[4], o[5])
    elseif a == 3 then
      font(o[5])
      color(o[6])
      text(o[2], o[3], o[4])
    elseif a == 2 then
      local x, y, b, h, r = o[2], o[3], o[4], o[5], o[7]
      color(o[6])
      rect(x + r, y, b - 2 * r, h)
      rect(x, y + r, b, h - 2 * r)
      local x2, y2 = x + b - r - 1, y + h - r - 1
      kreis(x + r, y + r, r) kreis(x2, y + r, r) kreis(x + r, y2, r) kreis(x2, y2, r)
    elseif a == 4 then
      color(o[6])
      lcd.drawAnnulusSector(o[2], o[3], o[4], o[5], o[7], o[8])
    elseif a == 5 then
      local linie = lcd.drawLine
      color(o[2])
      local x, y = o[3], o[4]
      for k = 3 + 2 * schritt, #o - 1, 2 * schritt do
        local x2, y2 = o[k], o[k + 1]
        linie(x, y, x2, y2)
        linie(x, y + 1, x2, y2 + 1)
        x, y = x2, y2
      end
    elseif a == 6 then lcd.drawBitmap(o[2], o[3], o[6], o[4], o[5]) end
  end
end

-- Fehler festhalten (main.lua): einmal je Stelle, ins Protokoll und in die Datei für den Fehlerbericht
local function melde(wo, f)
  if K.melde then K.melde(wo, f) else print("Lua Studio: Fehler in " .. wo .. ": " .. tostring(f)) end
end

-- ===== Layout laden =====
local function dateien()
  local ok, l = pcall(system.listFiles, "layouts")
  local r = {}
  if ok and type(l) == "table" then
    -- in einem Zug statt Datei für Datei: viele Bilder im Ordner kosten so keine Befehle (Grenze im Widget-Menü)
    local ok2, t = pcall(table.concat, l, "\n\n")
    local k = 0
    for n in ("\n" .. (ok2 and t or "") .. "\n"):gmatch("\n([%w%-]+)%.lua\n") do
      k = k + 1
      r[k] = n
      if k == 400 then break end                   -- mehr kostete im Menü zu viele Befehle
    end
  end
  table.sort(r)
  return r
end
-- Name aus der ersten Zeile der Datei. Nach dem Laden eines Layouts liest der wakeup die Namen nebenbei, einen je Durchgang: das Menü öffnet dann schnell
local NAMEN, NAMEN_OFFEN = {}, nil
local function kopf(pfad)
  local f = io.open(pfad, "r")
  if not f then return false end                   -- die Datei fehlt
  local s = f:read(120) or ""
  f:close()
  return s:match("^%-%- Lua Builder: ([^\r\n]+)")
end
local function nameVon(id)
  local ok, n = pcall(kopf, "layouts/" .. id .. ".lua")
  n = ok and n or id
  NAMEN[id] = n
  return n
end
local function namenHolen(l)                       -- l: neue Dateiliste
  if l then
    NAMEN, NAMEN_OFFEN = {}, {}
    for i = min(#l, 100), 1, -1 do NAMEN_OFFEN[#NAMEN_OFFEN + 1] = l[i] end
  elseif NAMEN_OFFEN and #NAMEN_OFFEN > 0 then nameVon(table.remove(NAMEN_OFFEN)) end
end
-- Texte, die noch nicht auf der Karte sind: Pfad -> Text (Modelldatei oder Flugliste). Sie gelten statt der Datei, und das nächste
-- Widget schreibt sie, auch wenn Ethos das alte inzwischen verworfen hat (main.lua hält die Tabelle fest).
local OFFEN = {}
-- Auf der SD-Karte dauert Schreiben länger als 50 ms: Ethos hält den wakeup dann mittendrin an und ruft Menü, write oder ein anderes Widget auf.
-- Schreibt dort noch jemand dieselbe Datei, kommt nil: später nochmals (X18RS, 25.12.2026). Nach 5 s gilt der erste als abgebrochen.
-- write wartet nie, danach kann die Funke aus sein: Es schreibt sofort, und der angehaltene Vorgang lässt das Neuere stehen.
local SCHREIBT = {}                                -- Pfad -> { Uhrzeit, der von write überholte Vorgang }, für jeden Vorgang eine neue Tabelle
local function belegt(p)                           -- dort steht noch jemand mitten im Schreiben
  local v, t = SCHREIBT[p], os.clock()
  return v ~= nil and t >= v[1] and t - v[1] < 5
end
local ETHOS                                        -- ausSpeicher und schreibe aus speicher.lua: read und write brauchen sie auch ohne Karte
local DEFEKT = {}                                  -- Pfad -> true: Die Datei ist beschädigt, das nächste Schreiben legt sie beiseite
local function SP()
  local F = lade("speicher.lua")
  local datei, hole = F.datei, F.hole
  F.datei = function(bilde, p, sofort)             -- bilde() macht den Text erst hier: vorher könnte ihn ein anderes Widget überholen
    local t, v = os.clock(), SCHREIBT[p]
    if not sofort and belegt(p) then return nil, "wartet" end   -- wer wartet, behält sein «offen» und kommt wieder
    local halt = sofort and v and (v[2] or v) or nil   -- steht noch mittendrin und kommt wieder
    v = { t, halt }
    SCHREIBT[p] = v
    local vor = OFFEN[p]
    local text, gut = bilde(), true
    if text then gut = datei(text, p, function()
      local s = SCHREIBT[p]
      if s == v then v[1] = os.clock() return true end   -- es geht voran, wenn auch langsam
      return false, s ~= nil and s[2] == v
    end, sofort, DEFEKT[p]) end
    if gut and text then DEFEKT[p] = nil end
    local s = SCHREIBT[p]
    if s ~= v then                                 -- überholt
      if s and s[2] == v then SCHREIBT[p] = nil end
      return nil
    end
    SCHREIBT[p] = halt and { halt[1], halt }       -- bis der Angehaltene zurück ist, rührt kein anderer wakeup seine Zwischendatei an
    if gut == nil or text == nil then return gut end
    if OFFEN[p] == vor then OFFEN[p] = not gut and text or nil end   -- sonst kam inzwischen Neueres dazu
    return gut
  end
  -- Umbenennen und Schreiben derselben Datei nie ineinander: nil, wenn dort gerade jemand arbeitet oder dazwischenkam
  local function allein(f) return function(p, x)
    if belegt(p) then return nil end
    local v = { os.clock() }
    SCHREIBT[p] = v
    local gut = f(p, x)
    if SCHREIBT[p] ~= v then return nil end
    SCHREIBT[p] = nil
    return gut
  end end
  F.beiseite, F.listeUm = allein(F.beiseite), allein(F.listeUm)
  F.hole = function(p)
    if OFFEN[p] then return OFFEN[p] end
    local t, fehler, kaputt = hole(p)
    if kaputt and not DEFEKT[p] then DEFEKT[p] = true melde("Datei beschädigt", p) end
    return t, fehler
  end
  return F
end
local function uebernehmen(w, L)
  w.L, w.D, w.meld, w.bilder, w.bildListe, w.bildSeite = L, {}, {}, {}, nil, nil
  w.l, w.touch = nil, nil                          -- Fenster und angefangene Berührung gehören zum alten Layout
  for wid, v in pairs(L.values) do w.D[wid] = { m = {}, n = 0, summe = 0, regel = L.rules[wid], v = v } end
  for _, id in ipairs(L.alarms) do if not (w.D[id] and L.rules[id]) then error("Alarm ohne Wert: " .. tostring(id), 0) end end
  for _, s in ipairs(L.pages) do
    for i = 1, #s.tiles do
      local t = s.tiles[i]
      local _ = t.x + t.y + t.w + t.h              -- beschädigte Datei: gleich hier als nicht lesbar melden
      if t.view == "curve" and w.D[t.value] then w.D[t.value].verlauf = {} end
    end
  end
  Z.fenster(L.screen, 800, 480)                    -- ebenso bei Alarmleiste und Phasenleiste
  ALARM.raenge(w.L)
  WERTE.anpassen(w)                                -- rechnet auch die Ausrüstung w.A
  local e = L.equipment.turbine or L.values.egt or L.values.turbineRpm or L.values.turbineState or L.values.shaftRpm or L.values.pump
    or L.values.thrust or L.values.ecuCurrent or L.values.turbineRuns
  TURB = e and (TURB or lade("turbine.lua")) or TURB
  w.TURB = e and TURB.braucht(L) and TURB or nil
  w.tu = w.TURB and (w.tu or TURB.neu()) or nil
  for _, x in ipairs(TEILE) do
    local ja = L.equipment[WANN[x[1]][1]] ~= nil
    for i = 2, #WANN[x[1]] do ja = ja or L.values[WANN[x[1]][i]] ~= nil end
    TEIL[x[1]] = ja and (TEIL[x[1]] or lade(x[1])) or TEIL[x[1]]
    w[x[2]] = ja and TEIL[x[1]] or nil
    w[x[3]] = ja and (w[x[3]] or TEIL[x[1]].neu()) or nil
  end
  w.basis = lade("bedarf.lua").basis(w)            -- Sensorfelder, die das Modell immer braucht
  local altFl = w.fl                               -- hält die Liste fest, bis die neue Gestaltung sie wieder nimmt
  w.fl = nil
  for _, s in ipairs(L.pages) do for _, t in ipairs(s.tiles) do if t.cols then w.flug = true end end end
  if w.flug then
    w.flug = nil
    if w.pfad == nil then w.pfad = SP().pfad() end
    local f = FLUG or lade("fluege.lua")
    FLUG = FLUG or f                               -- hielt Ethos beim Laden an, gilt das Modul des anderen Widgets: Es hält die offenen Listen
    FLUG.oeffne(w, SP())
  end
  if altFl and altFl ~= w.fl and (FLUG.offen(altFl) or altFl.neu) then w.flRest = w.flRest or {} w.flRest[#w.flRest + 1] = altFl end
  w.zeiger, w.flOben, w.flWahl = nil, 0, nil
  w.seite = min(w.seite or 1, #L.pages)
  if #L.pages < 1 or not (L.screen and L.header and L.colors and L.colors.tile) then error("unvollständig", 0) end
end
local function laden(w)
  local l = dateien()
  namenHolen(l)
  local id = nil
  for _, n in ipairs(l) do if n == w.layout then id = n end end
  if not id and w.layout == "" and #l == 1 then id = l[1] end
  if not id then
    w.leer = #l == 0 and "keins" or w.layout ~= "" and "fehlt" or "waehlen"
    return
  end
  local ok, L = pcall(lade, "layouts/" .. id .. ".lua")
  local zuNeu = ok and type(L) == "table" and type(L.format) == "number" and L.format > 1
  if ok and not zuNeu then
    local da = type(L) ~= "table" or type(L.equipment) ~= "table" or L.equipment.phases ~= nil
    for _, q in ipairs(not da and L.menu or {}) do da = da or q.id == "phaseCall" end
    if not da then                                 -- Layout vor 0.5.6: ansagen, und die Frage im Menü ergänzen
      L.menu, L.equipment.phases = L.menu or {}, true
      L.menu[#L.menu + 1] = { id = "phaseCall", de = "Flugphasen ansagen", en = "Announce flight modes", nowDe = "ja", nowEn = "yes", opts = { { k = "yes", de = "ja", en = "yes" }, { k = "no", de = "nein", en = "no", e = { phases = false } } } }
    end
    local ok2, e = pcall(uebernehmen, w, L)
    if not ok2 then ok, L = false, e end
  end
  if not ok then
    w.L, w.bildListe = nil, nil
    if w.leer ~= "kaputt" then melde("Layout " .. id, L) end
    w.leer = "kaputt"
    return
  end
  if zuNeu then w.leer = "zuNeu" return end
  w.leer = nil
  w.wahlOffen = true
  if w.layout == "" then w.layout, w.dateiOffen = id, true end   -- festhalten, damit ein zweites Layout diesem Modell nichts wegnimmt
end

-- Fotos nur für die sichtbare Seite: der Bildspeicher der Funke reicht für etwa vier Vollbilder. Erst die alten weg, dann die neuen laden.
local function fotos(w)
  w.bildSeite = w.seite
  local soll, weg = {}, false
  for _, t in ipairs(w.L.pages[w.seite].tiles) do if t.img then soll[t.img] = true end end
  for n, b in pairs(w.bilder) do if not soll[n] then weg = weg or b w.bilder[n] = nil end end
  w.bildListe = nil
  for n in pairs(soll) do if w.bilder[n] == nil then w.bildListe = w.bildListe or {} w.bildListe[#w.bildListe + 1] = n end end
  if weg then collectgarbage() end
end

-- Was gezeichnet wird. Ist das Modell aus oder fällt nur ein Sensor aus, steht statt des Strichs der letzte Wert da, grau (alt). Alarme,
-- Ansagen, Flugliste und Akku-Rechnung sehen ihn nie: sie lesen w.D. Bei laufender Telemetrie bleibt der Strich, wo er etwas sagt:
-- bei berechneten Werten, die gerade nicht gelten, und beim Akku, solange offen ist, ob ein neuer drin ist.
local NUR_AUS = { timeLeft = true, climbAverage = true, altitudeMax = true, releaseHeight = true, thermalGain = true, thermalTime = true, phaseTime = true,
  launchHeight = true, launchBest = true, launches = true, workingTime = true, engineTime = true, trip = true }
local AKKU = { batteryPct = true, usedMah = true, usedPct = true }
local function anzeige(w, id)
  local d = w.D[id]
  if d == nil or d.x ~= nil or d.text or d.rest == nil then return d end
  if w.tele and (NUR_AUS[id] or d.wart or AKKU[id] and (w.frage or w.dlg or w.frisch)) then return d end
  local a = d.zeig or {}
  d.zeig, a.x, a.v, a.m, a.regel, a.liste, a.verlauf, a.alt = a, d.rest, d.v, d.m, d.regel, d.restL, d.verlauf, true
  a.text, a.grau = d.restText, true
  return a
end

-- ===== Bild: welche Kachel hat sich geändert? =====
local function schluessel(w, t)
  if t.view == "photo" then return w.bilder[t.img] and "b" or "" end
  if t.view == "list" then return w.D.flights and w.D.flights.schl or "" end   -- Stand, der in malen() kopiert wurde
  local z, n = {}, 0
  local function dazu(id)
    local d = anzeige(w, id)
    if not d then return end
    if d.alt then n = n + 1 z[n] = "alt" end
    n = n + 1
    z[n] = d.text and d.text .. (d.grau and "g" or "") or d.x == nil and d.wart and d.wart[1] or Z.wert(d.v, d.x, w.de)
    n = n + 1
    z[n] = tostring(Z.lageFarbe(d.x, d.regel, w.L.colors))
    if t.stats or t.view == "link" then
      z[n + 1], z[n + 2], z[n + 3] = Z.wert(d.v, d.m.min, w.de), Z.wert(d.v, d.m.max, w.de), Z.wert(d.v, d.m.avg, w.de)
      n = n + 3
    end
    if (t.view == "ring" or t.view == "bar" or t.view == "column" or t.view == "tank") and d.x then n = n + 1 z[n] = floor((d.x - d.v.lo) / (d.v.hi - d.v.lo) * 200) end
    if t.view == "curve" then n = n + 1 z[n] = w.verlaufS or 0 end
    if (t.view == "cells" or t.view == "cylinders") and d.liste then for _, u in ipairs(d.liste) do n = n + 1 z[n] = u and floor(u * 100 + 0.5) or "-" end end
    n = n + 1
    z[n] = d.v.u or ""
  end
  dazu(t.value)
  if t.parts then for _, id in ipairs(t.parts) do dazu(id) end end
  if t.img then n = n + 1 z[n] = w.bilder[t.img] and "b" or "" end
  return table.concat(z, "|")
end
local function leistenSchluessel(w, S)
  local z = { S.rec and "r" or "", S.name, S.uhr, S.seite, S.phase or "-", S.meldung and S.meldung.t or "", S.meldung and S.meldung.c or "" }
  for i = 1, 4 do
    local f = w.L.header[i]
    local d = f and anzeige(w, f.s)
    if d then
      if d.alt then z[#z + 1] = "alt" end
      z[#z + 1] = (d.text or "") .. Z.wert(d.v, d.x, w.de) .. "/" .. tostring(Z.lageFarbe(d.x, d.regel, w.L.colors))
      if f.bar and d.x then z[#z + 1] = floor((d.x - d.v.lo) / (d.v.hi - d.v.lo) * 100) end
    end
  end
  return table.concat(z, "|")
end
local function uhrzeit()
  local ok, t = pcall(os.date, "%H:%M")
  return ok and type(t) == "string" and t or "--:--"
end

-- Ein Durchgang: geänderte Teile neu rechnen, am Ende alles auf einmal austauschen
local function hinweis(w, de, en, gut)
  if w.L == nil then return end
  w.hinweis = { t = w.de and de or en, c = gut and w.L.colors.ok or w.L.colors.warn, bis = os.clock() + 4 }
end
local function malen(w, now)
  local L, l = w.L, w.l
  local J = w.job
  if J == nil then
    local seite = L.pages[w.seite]
    local S = { name = w.modell or "", uhr = w.uhr or "", seite = w.seite, seiten = #L.pages, de = w.de, phase = w.phase, meldung = w.meldung, rec = w.rec == true,
      wert = function(id) return anzeige(w, id) end, regel = function(id) local d = w.D[id] return d and d.regel end }
    local alt = w.bild
    if alt and (alt.seite ~= w.seite or alt.l ~= l or alt.L ~= L or alt.de ~= w.de) then alt = nil end
    if w.fl and w.D.flights then                   -- neueste zuerst
      local g = w.D.flights.lage
      w.flOben = max(0, min(w.flOben or 0, #w.fl.liste - max(1, g and g.n or 1)))   -- nach dem Löschen bleibt die Liste voll
      -- Schlüssel vor dem Kopieren: ändert sich in einer Pause von wakeup etwas, malt der nächste Durchgang neu
      w.D.flights.schl = w.fl.rev .. "|" .. w.flOben .. "|" .. tostring(w.flWahl)
      local r, l = {}, w.fl.liste
      for i = #l, 1, -1 do r[#r + 1] = l[i] end
      w.D.flights.fluege, w.D.flights.oben = r, w.flOben
      w.D.flights.wahl, w.D.flights.laeuft = w.flWahl, not w.fl.ruht and w.fl.akt or nil
    end
    J = { seite = w.seite, l = l, L = L, de = w.de, i = 0, n = #seite.tiles, k = {}, t = {}, offen = {}, S = S }
    for i = 0, J.n do
      local k = i == 0 and leistenSchluessel(w, S) or schluessel(w, seite.tiles[i])
      J.k[i] = k
      if alt and alt.k[i] == k then J.t[i] = alt.t[i] else J.offen[#J.offen + 1] = i end
    end
    w.malNeu = nil
    if #J.offen == 0 then return end
    w.job = J
  end
  repeat
    J.i = J.i + 1
    local i = J.offen[J.i]
    if i == 0 then
      local P, liste = stift(w.F, 0, 0, w.bilder)
      Z.leisten(P, w.F, L, l, J.S)
      J.t[0] = liste
    else
      local t = L.pages[J.seite].tiles[i]
      local x, y, b, h = Z.box(l, t)
      local P, liste = stift(w.F, x + 3, y + 3, w.bilder)
      if t.view == "photo" then if t.img then P.bild(0, 0, b - 6, h - 6, t.img) end
      else Z.kachel(P, w.F, L, t, b - 6, h - 6, function(id) return anzeige(w, id) end, w.de) end
      J.t[i] = liste
    end
  until J.i >= #J.offen or os.clock() - now > ZEIT_BILD
  if J.i >= #J.offen then
    w.bild, w.job = J, nil
    J.S, J.offen, J.schritt = nil, nil, schrittweite(J)
    lcd.invalidate()
  end
end

-- ===== Leben des Widgets =====
local ALLE
local GELOESCHT = { "uGes", "zellen", "strom", "mah", "proz", "rpm", "temp", "bec", "hoehe", "vario", "speed", "rssi", "lq", "rssi2", "vfr", "vfr2",
  "rxvfr", "zellen2", "bec2", "rxNr", "tRpm", "tWelle", "tEgt", "tEcu", "tPumpe", "tStatus", "tMl", "tProz", "tFluss", "tSchub", "tStrom", "tGas",
  "cht1", "cht2", "cht3", "cht4", "cht5", "druck", "ecuV", "impulse", "fluss", "kanal1", "kanal2", "kanal3", "kanal4", "kanal5", "kanal6", "kanal7",
  "kanal8", "pid", "rate", "zellen3", "rx2", "rssiX", "kopf", "gps", "gpsSat", "gpsKurs", "trip" }
-- Nummer des letzten Flugs: ändert sie sich, verschieben sich die Zeilen der Liste unter dem Rahmen
local function letzterFlug(w) local l = w.fl and w.fl.liste return l and l[#l] and l[#l].n or 0 end
local function dreckig(w)
  w.dateiOffen = true
  if model and model.dirty then pcall(model.dirty) end
end
-- Feste Kennung eines Telemetriesensors: AppID, Physical ID, Teilwert, Band. Damit bekommt ein in Ethos gelöschter und neu
-- gesuchter Sensor sein Feld zurück, auch wenn er von Hand gewählt war (suche.lua). Berechnete Sensoren haben keine AppID: nil.
local function kennung(q)
  local function hol(f)
    if type(q[f]) ~= "function" then return -1 end
    local ok, x = pcall(q[f], q)
    return ok and type(x) == "number" and x == x and x >= 0 and x < 1e9 and floor(x) or -1
  end
  if CATEGORY_TELEMETRY_SENSOR and hol("category") ~= CATEGORY_TELEMETRY_SENSOR then return nil end
  local a = hol("appId")
  return a > 0 and string.format("%d:%d:%d:%d", a, hol("physId"), hol("subId"), hol("band")) or nil
end
-- Merken, welcher Sensor im Feld sitzt; eine Vertretung wird nicht gemerkt
local function merken(w, f)
  local ken = w.cfg[f] and not w.ersatz[f] and kennung(w.cfg[f])
  if not ken or w.idVor[f] == ken then return end
  w.idVor[f] = ken
  if w.ids[f] ~= ken then w.ids[f], w.dateiOffen = ken, true end
end
-- In Ethos gelöschter Sensor (Name «---», keine AppID): das Feld wird leer. Fehlt nur das Signal, bleibt es. Je Runde ein Feld.
local function geloeschtPruefen(w)
  if w.suchJob then return end                     -- die Suche merkt sich erst am Schluss, was nur Vertretung ist
  w.iGel = (w.iGel or 0) % #GELOESCHT + 1
  local f, c = GELOESCHT[w.iGel], w.cfg
  local q = c[f]
  if q == nil or type(q.name) ~= "function" then return end
  merken(w, f)
  local okN, n = pcall(q.name, q)
  local okA, id = true, nil
  if type(q.appId) == "function" then okA, id = pcall(q.appId, q) end
  if okN and n == "---" and okA and id == nil then
    c[f], w.ersatz[f] = nil, nil
    w.nSens = nil                                  -- gleiche Sensoren neu gesucht: die Liste sieht aus wie vorher, trotzdem suchen
    w.tFehlt, w.geloescht = os.clock() + 8, true
    if w.tu and f:find("^t%u") then w.tu.anFertig, w.tu.anN, w.tu.anOhne, w.tu.tOhne = nil, nil, nil, nil end   -- Turbinen-Sensoren wieder anlegen
    if f == "rssi" then w.rssiAuto = w.rssiAuto & ~1
    elseif f == "rssi2" then w.rssiAuto = w.rssiAuto & ~2
    elseif (f == "vfr" or f == "rxvfr") and c.rssi ~= nil and c.vfr == nil and c.rxvfr == nil then w.rssiAuto = w.rssiAuto | 1
    elseif f == "vfr2" and c.rssi2 ~= nil then w.rssiAuto = w.rssiAuto | 2 end
    dreckig(w)
  end
end

-- Turbinen-Sensoren von selbst anlegen, ohne Frage: sobald die ECU sendet und 4 s lang keine neue Kennung dazukam. Ist Xicoy im
-- Studio oder im Menü gewählt, auch ohne laufende ECU (JetCat sendet je nach Einstellung Standard-Sensoren, dort warten).
local function turbineAnlegen(w, now)
  local t = w.tu
  if t == nil or w.anlegen or w.suche or t.dreht or not t.gescannt and t.rahmen then return end
  if t.rahmen then
    local n = 0
    for _, e in pairs(t.diag) do if e[1] and e[5] >= 5 then n = n + 1 end end
    if n ~= t.anN then t.anN, t.tAnN = n, now return end
    if n <= (t.anFertig or 0) or now - t.tAnN < 4 then return end
    t.anFertig = n
  else
    if t.anOhne then return end
    t.tOhne = t.tOhne or now
    if now - t.tOhne < 6 then return end           -- zuerst die vorhandenen suchen lassen
    if w.TURB.hersteller(w) ~= 2 then return end   -- im Menü kann Xicoy auch später gewählt werden
    for _, f in pairs(w.TURB.FELD) do if w.cfg[f] then return end end
    t.anOhne = true
  end
  w.anlegen, w.anJob, w.anMarke = "los", nil, 1
end
-- Zeigt das Layout einen Wert, für den noch kein Sensor zugewiesen ist, sucht das Lua von selbst: nach dem Laden eines Layouts und
-- immer, wenn im Modell Sensoren dazugekommen sind. Belegte und im Menü geleerte Felder bleiben.
local function holen(w)
  w.holen = nil
  local offen = {}
  for f, k in pairs(w.ids) do if w.cfg[f] == nil and not w.ersatz[f] and not (w.leerF and w.leerF[f]) then offen[k] = offen[k] or {} table.insert(offen[k], f) end end
  local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
  for _, q in ipairs(next(offen) and ok and type(l) == "table" and l or {}) do
    local k = kennung(q)
    for _, f in ipairs(k and offen[k] or {}) do w.cfg[f] = q end
    if k then offen[k] = nil end
  end
end
-- Am PC gewählte Sensoren übernehmen, einmal je Datei (wahl.lua)
local function wahlHolen(w)
  w.wahlOffen = nil
  local name = w.pfad and w.pfad:match("^daten/(.+)$")
  local ok, f = pcall(io.open, "wahl/" .. tostring(w.layout) .. "_" .. tostring(name), "r")
  if not name or not ok or not f then return end
  local okr, s = pcall(function() local t = {} for i = 1, 12 do local x = f:read(512) if type(x) ~= "string" or x == "" then break end t[i] = x end return table.concat(t) end)
  pcall(f.close, f)
  local gibt = {}
  for _, k in ipairs(GELOESCHT) do gibt[k] = true end
  local n = okr and lade("wahl.lua")(w, s, gibt, ALLE, kennung, SP().OHNE)
  if n then
    if system.getSources and CATEGORY_TELEMETRY_SENSOR then holen(w) end
    w.neuAn = true
    dreckig(w)
    print("Lua Studio: " .. n .. " Sensoren vom PC übernommen")
  end
end
local function fehlendeSuchen(w, now)
  -- Kopfdrehzahl, GPS und Trip stehen nicht im Widget-Speicher (speicher.lua, OHNE): nach dem Einschalten gleich an ihrer Kennung holen.
  -- Die Suche käme erst nach rund 8 s: So lange fehlten im Flug Anzeige und Alarm, und ein laufender Flug ginge verloren.
  if w.holen and system.getSources and CATEGORY_TELEMETRY_SENSOR then holen(w) end
  if not w.tele then w.tFehlt = nil return end
  w.tFehlt = w.tFehlt or now + 6
  if now < w.tFehlt or w.suche or w.anlegen then return end
  w.tFehlt = now + 10
  local leer = false
  for _, d in pairs(w.D) do if d.x == nil then leer = true break end end
  for _, f in ipairs(w.basis or {}) do if w.cfg[f] == nil and not (w.leerF and w.leerF[f]) then leer = true end end
  if w.D.trip and w.cfg.trip == nil and not (w.leerF and w.leerF.trip) then leer = true end   -- ohne «Trip» rechnet das Lua selbst, der Sensor kann später dazukommen
  local fehlt = w.geloescht or next(w.ersatz) ~= nil   -- ein bekannter Sensor ist noch nicht wieder da
  for f in pairs(w.ids) do if w.cfg[f] == nil then leer, fehlt = true, true break end end   -- auch wenn ein anderes Widget das Feld geleert hat
  leer = leer or fehlt
  -- Kommt ein Sensor dazu, verteilt die Suche ihre eigenen Zuweisungen neu (suche.lua), aber nie im Flug: dann nach dem nächsten Akku, beim Jet mit stehender Turbine
  local sort = next(w.selbst) ~= nil and (not w.gezaehlt or w.tu and not w.tu.dreht and not w.gs and not w.L.equipment.electric) and not (w.sg and w.sg.f) and not (w.dl and w.dl.f)
  if not (leer or sort) or not (system.getSources and CATEGORY_TELEMETRY_SENSOR) then return end
  local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
  l = ok and type(l) == "table" and l or {}
  local n = #l
  for i = 1, n do                                  -- Prüfzahl über Namen und AppID: auch ein getauschter Sensor fällt auf
    local o1, a = pcall(l[i].appId, l[i])
    local o2, s = pcall(l[i].name, l[i])
    a, s = o1 and type(a) == "number" and floor(a) or 0, o2 and type(s) == "string" and s or ""
    n = (n * 33 + a + #s * 7 + (s:byte(1) or 0) + (s:byte(-1) or 0)) % 1000003
  end
  if fehlt and n ~= w.nSens and n ~= w.nKand then  -- sind alle gemerkten Sensoren schon da, gibt es nichts abzuwarten
    local da = {}
    for i = 1, #l do da[kennung(l[i]) or 0] = true end
    fehlt = w.geloescht
    for f, k in pairs(w.ids) do if not da[k] and (w.cfg[f] == nil or w.ersatz[f]) then fehlt = true break end end
  end
  if n == 0 then return end
  if leer and (n ~= w.nSens or w.sensL ~= w.L) then
    if fehlt and n ~= w.nSens and n ~= w.nKand then w.nKand, w.tFehlt = n, now + 3 return end   -- Ethos sucht vielleicht noch
    w.nSens, w.sensL, w.suche, w.geloescht, w.nKand = n, w.L, "fehlt", nil, nil
  elseif sort and n ~= w.nSort then
    if n ~= w.nKand then w.nKand, w.tFehlt = n, now + 3 return end
    w.nSort, w.nSens, w.suche, w.nKand, w.tFehlt = n, nil, "sort", nil, now + 1   -- danach noch einmal nach dem, was jetzt fehlt
  end
end
ALLE = setmetatable({}, { __mode = "k" })   -- offene Widgets: «Auf 0» und «Tank voll» gelten für alle desselben Modells
-- Zwei Widgets im selben Modell schreiben dieselbe Datei, zählen aber je nach Layout Verschiedenes. Darum gibt es je Modell einen
-- gemeinsamen Stand: Jedes Widget meldet nur, was es selbst geändert hat, und nur dieser Stand kommt in die Datei.
-- Flüge, Starts und Läufe zählt das erste Widget, das sie erkennt (zaehle); die Zähler sind danach in allen Widgets gleich.
local STAND, EREIGNIS = {}, {}                     -- EREIGNIS: Pfad -> so oft wurde je Zähler schon gezählt
local LESEN = {}                                   -- Pfad -> true: die Modelldatei war beim Einschalten nicht lesbar, vor dem Schreiben nachlesen
local ZAEHLER, GEMEINSAM = { "fluege", "starts", "laeufe" }, { fluege = true, starts = true, laeufe = true, wurfBest = true }
local function stand(w)
  local s = STAND[w.pfad] or {}
  STAND[w.pfad] = s
  local function melden(x)
    local g = x.gelesen or {}
    x.gelesen = g
    for k, v in pairs(x.dauer) do
      if g[k] ~= v then
        if GEMEINSAM[k] and v > (g[k] or 0) then s[k] = max(s[k] or 0, v) else s[k] = v end   -- kleiner nur durch Knopf oder Löschen
        g[k] = v
      end
    end
    for k in pairs(g) do if x.dauer[k] == nil then s[k], g[k] = nil, nil end end
  end
  for x in pairs(ALLE) do if x ~= w and x.pfad == w.pfad then melden(x) end end
  melden(w)
  for x in pairs(ALLE) do if x == w or x.pfad == w.pfad then
    -- zählte oder löschte inzwischen jemand (Ethos hielt hier an), bleibt das stehen und kommt beim nächsten Mal dazu
    for k in pairs(GEMEINSAM) do
      local d = x.dauer[k]
      if d ~= s[k] and d == x.gelesen[k] then x.dauer[k], x.gelesen[k] = s[k], s[k] end
    end
  end end
  return s
end
-- Ein Widget hat einen Flug, Start oder Lauf erkannt. Hat ein anderes Widget des Modells denselben schon gezählt, bleibt es dabei:
-- w.gez merkt sich je Zähler, bis zu welchem Ereignis dieses Widget mitgezählt hat.
local function zaehle(w, k)
  if w.pfad == nil then w.dauer[k] = (w.dauer[k] or 0) + 1 return end
  local s, e = stand(w), EREIGNIS[w.pfad] or {}
  EREIGNIS[w.pfad], w.gez = e, w.gez or {}
  local n = e[k] or 0
  if n > (w.gez[k] or 0) then w.gez[k] = n return end
  e[k], w.gez[k] = n + 1, n + 1
  w.dauer[k] = (s[k] or 0) + 1
  stand(w)
end
-- Neu dabei oder neues Layout: alles Bisherige ist gezählt; einen Flug oder Lauf, der gerade läuft, zählt dieses Widget nicht nochmals
local function einsteigen(w)
  local e = EREIGNIS[w.pfad] or {}
  w.gez = {}
  for _, k in ipairs(ZAEHLER) do
    local n = e[k] or 0
    local selbst = k == "fluege" and w.gezaehlt or k == "laeufe" and w.tu and w.tu.gezaehlt   -- hat dieses Widget ihn schon gezählt, bleibt es dabei
    for x in pairs(selbst and {} or ALLE) do
      if x ~= w and x.pfad == w.pfad and (k == "fluege" and x.gezaehlt or k == "laeufe" and x.tu and x.tu.gezaehlt) then n = max(0, (e[k] or 0) - 1) end
    end
    w.gez[k] = n
  end
end
-- Zähler und Merkwerte aus dem gemeinsamen Stand übernehmen
local function standUebernehmen(w, s)
  w.dauer, w.gelesen = {}, {}
  for k, v in pairs(s) do w.dauer[k], w.gelesen[k] = v, v end
end
function K.neu(alt)                                -- alt: Widget, dessen create misslang (main.lua)
  OFFEN, ETHOS = K.OFFEN or OFFEN, ETHOS or K.ETHOS or lade("speicher.lua")
  Z, WERTE, ALARM = Z or lade("zeichnen.lua"), WERTE or lade("werte.lua"), ALARM or lade("alarm.lua")
  local w = { cfg = { teiler = 1 }, dauer = {}, layout = "", rssiAuto = 0, D = {}, meld = {}, um = {}, halt = {}, aus = {}, da = {}, zn = {}, zn2 = {},
    seite = 1, alle = ALLE, stand = function(w) return w.pfad and stand(w) or w.dauer end, zaehle = zaehle, bilder = {}, kennung = kennung, laufStand = function(w) return WERTE.laufStand(w) end, timer = function(...) return WERTE.timer(...) end, klein = function(s) return Z.klein(s) end, FLUG = WERTE.FLUG, timerNr = function(w) return WERTE.timerNr(w) end, laufWeiter = function(...) WERTE.laufWeiter(...) end, wh = 0, zeit = 0, autoOffen = true, version = K.VERSION, name = K.NAME }
  local function quelle(kat, m)
    if kat == nil or m == nil then return nil end
    local ok, q = pcall(system.getSource, { category = kat, member = m })
    return ok and q or nil
  end
  w.qTele = quelle(CATEGORY_SYSTEM_EVENT, SYSTEM_EVENT_TELEMETRY_ACTIVE)
  w.qSender = quelle(CATEGORY_SYSTEM, MAIN_VOLTAGE)
  w.qPhase = quelle(CATEGORY_FLIGHT, FLIGHT_CURRENT_MODE or CURRENT_FLIGHT_MODE)
  local ok, sp = pcall(system.getLocale)
  w.de = ok and type(sp) == "string" and sp:sub(1, 2):lower() == "de"
  if alt then
    local c = w.cfg
    w.cfg = nil
    for k, v in pairs(w) do alt[k] = v end
    w, alt.cfg = alt, c                            -- cfg zuletzt: erst damit gilt das Widget als fertig
  end
  ALLE[w] = true
  return w
end

-- Namen der Flugphasen für das Studio: je Phase eine Quelle «FP1 (Thermik)», danach «---» (gemessen Ethos 26.2.1, 25.12.2026). Die Kategorie liegt
-- eins unter CATEGORY_FLIGHT und hat keinen eigenen Namen, darum gilt nur, was genau so aussieht. Je Aufruf vier Namen, alle 30 s von vorn.
local PHASEN = 20
local function phasenLesen(w, now)
  if CATEGORY_FLIGHT == nil or w.pfad == nil or w.roh or LESEN[w.pfad] or now < (w.tPhasen or 0) and now >= (w.tPhasen or 0) - 60 then return end
  local l = w.phasenL or {}
  for _ = 1, 4 do
    local ok, q = pcall(system.getSource, { category = CATEGORY_FLIGHT - 1, member = #l })
    local okn, n
    if ok and q then okn, n = pcall(q.name, q) end
    local nr, name
    if okn and type(n) == "string" then nr, name = n:match("^%a+(%d+) %((.*)%)$") end
    if tonumber(nr) == #l and name ~= "" then l[#l + 1] = name:gsub("%c", " ") end
    if tonumber(nr) ~= #l - 1 or #l >= PHASEN then
      local t, m = table.concat(l, "\t"), select(2, pcall(model.name))
      m = type(m) == "string" and m:gsub("%c", " ") or ""
      if #l > 0 and (t ~= w.phasen or m ~= w.modellN) then w.phasen, w.modellN, w.dateiOffen = t, m, true end
      w.phasenL, w.tPhasen = nil, now + 30
      return
    end
  end
  w.phasenL = l
end
local function rest(w, now)                        -- alle 2 s: Name, Uhr, Flugphase wechselt öfter und steht in lesen
  local ok, n = pcall(model.name)
  w.modell = ok and type(n) == "string" and n ~= "" and n or nil
  if TEST and TEST.modell then w.modell = TEST.modell end
  w.uhr = TEST and TEST.uhr or uhrzeit()
  phasenLesen(w, now)
end
-- Die Modelldatei war nicht lesbar: nachholen. Einstellungen gelten wieder, seither Gezähltes kommt dazu. Rückgabe false: immer noch nicht
-- In zwei Schritten: Ethos kann wakeup beim Lesen anhalten. Erst liest es eine eigene Tabelle, im nächsten wakeup bekommen sie alle Widgets auf einmal.
local NACH = {}
local VON = {}                                     -- Pfad -> bisheriger Pfad des Modells, solange dessen Datei nicht lesbar ist
local HAND = {}                                    -- Pfad -> Feld -> Wert (false: leer): im Menü gestellt, solange die Datei nicht lesbar war. Das geht ihr vor, auch nach einem Modellwechsel
local function nachlesen(w, F)
  local p, n = w.pfad, NACH[w.pfad]
  if n == nil then
    local text, fehler, _, fremd = F.quelle(p, VON[p])
    if fehler == true or fehler and LESEN[p] ~= 3 then LESEN[p] = fehler == true or (LESEN[p] == true and 1 or LESEN[p] + 1) return false end   -- dreimal leer: sie ist es
    if fremd then for x in pairs(ALLE) do if x.pfad == p then x.fremd = true end end end
    if text == nil then LESEN[p], HAND[p], VON[p] = nil, nil, nil return true end
    n = { cfg = {}, dauer = {}, layout = "", rssiAuto = 0, leerF = {}, saetze = { { ids = {}, ersatz = {}, selbst = {} } } }
    n.da = F.ausText(n, text)
    if LESEN[p] then NACH[p] = n end
    return "gleich"
  end
  local s, S, neu = stand(w), n.saetze, {}
  for k, v in pairs(n.dauer) do neu[k] = v end
  for _, k in ipairs(ZAEHLER) do if s[k] then neu[k] = (neu[k] or 0) + s[k] end end
  WERTE.grenzenDazu(n.cfg, w.cfg, w.empf)
  for k, x in pairs(HAND[p] or {}) do n.cfg[k] = x or nil end
  for x in pairs(ALLE) do if x.pfad == p then
    for _, f in ipairs(F.ZAHLEN) do if n.cfg[f[1]] then x.cfg[f[1]] = n.cfg[f[1]] end end
    for _, k in ipairs(F.KANAL) do x.cfg[k] = n.cfg[k] end
    for _, k in ipairs(F.OHNE) do x.cfg[k] = x.cfg[k] or n.cfg[k] end
    x.cfg.gasInv, x.cfg.uhrN, x.cfg.grenzen, x.cfg.wahl, x.rssiAuto, x.turbDa, x.leerF = n.cfg.gasInv, n.cfg.uhrN, n.cfg.grenzen, n.cfg.wahl, n.rssiAuto, n.turbDa, {}
    for f in pairs(n.leerF) do x.leerF[f] = true end
    x.herkunft, x.listeVon = n.herkunft, n.listeVon
    if x.fl and n.listeVon and x.fl.von ~= n.listeVon then x.fl.von, x.fl.unlesbar, x.fl.offen = n.listeVon, "leer", true end
    if x.layout == "" then x.layout = n.layout end
    if n.da then x.autoOffen = false end
    x.saetze, x.nr, x.idVor, x.dauer, x.gelesen = S, x.nr or 1, {}, {}, {}
    S[x.nr] = S[x.nr] or { ids = {}, ersatz = {}, selbst = {} }
    x.ids, x.ersatz, x.selbst = S[x.nr].ids, S[x.nr].ersatz, S[x.nr].selbst
    for k, v in pairs(neu) do x.dauer[k], x.gelesen[k] = v, v end
  end end
  STAND[p], LESEN[p], NACH[p], HAND[p], VON[p] = neu, nil, nil, nil, nil
  for x in pairs(ALLE) do if x.pfad == p and x.L then WERTE.anpassen(x) end end
  return true
end
local function karteGeht(p, now)                   -- wieder geschrieben: Wer nach einem Fehler noch 10 s wartet, darf früher, sonst ginge seine nächste Änderung beim Ausschalten verloren
  for x in pairs(ALLE) do if x.pfad == p and (x.tDatei or 0) > now + 2 then x.tDatei = now + 2 end end
end
local function speichern(w, now, sofort)            -- sofort: aus write
  local ok, F = pcall(SP)
  local p = next(OFFEN)
  if p and now >= (w.tOffen or 0) and not (p == w.pfad and w.dateiOffen) then   -- zuerst das verlassene Modell; geht es nicht, in 10 s nochmals
    local gut, warum
    if ok then gut, warum = F.datei(function() return OFFEN[p] end, p, sofort) else gut = false end
    if not gut then w.tOffen = now + (gut == nil and 1 or 10) else karteGeht(p, now) end
    if gut == nil and warum == nil then for x in pairs(ALLE) do if x.pfad == p then x.dateiOffen = true break end end end   -- überholt: der Text war vielleicht älter
    return
  end
  if not w.dateiOffen then return end
  w.dateiOffen = "läuft"                          -- bricht Ethos hier ab, bleibt es offen
  if ok and w.pfad == nil then w.pfad = F.pfad() end
  local pfad = w.pfad
  local nach = not (ok and LESEN[pfad]) or nachlesen(w, F)
  if nach ~= true then                             -- bis dahin wird nichts überschrieben
    w.dateiOffen, w.tDatei = true, now + (nach and 0 or 2)
    if not nach and LESEN[pfad] == true then hinweis(w, "Modelldatei nicht lesbar", "Model file not readable") end
    return
  end
  local gut, kaputt = ok, DEFEKT[pfad]
  if gut and (w.fremd or w.mpAlt and w.listeVon and w.listeVon ~= "-" and not F.da(pfad)) then                          -- unter diesem Pfad lief bisher ein anderes Modell: Seine Dateien bleiben, vielleicht ist es nur umgezogen
    gut = F.beiseite(pfad)
    if w.pfad ~= pfad then return end
    if gut then for x in pairs(ALLE) do if x.pfad == pfad then x.fremd, x.mp = nil, F.marke(x.mp) if model.dirty then pcall(model.dirty) end end end end
  end
  if gut then
    gut = F.datei(function()
      if w.pfad ~= pfad then return nil end
      local t = F.text(w, stand(w))
      w.lang = #t
      return w.pfad == pfad and t or nil
    end, pfad, sofort)
    if w.pfad ~= pfad then return end              -- inzwischen ein anderes Modell
  end
  if gut == nil then w.dateiOffen, w.tDatei, w.tOffen = true, now + 1, now + 1 return end
  if gut then
    local d = w.dauer
    w.mahDatei, w.volDatei, w.tMahDatei = (d.mahP or 0) + (d.mahR or 0), d.mahV, now
    if w.dateiOffen == "läuft" then w.dateiOffen = false end
    if w.mpAlt then for x in pairs(ALLE) do if x.pfad == pfad and x.mpAlt then x.mpAlt = nil if model.dirty then pcall(model.dirty) end end end end
    if w.fehler == "Datei schreiben" then w.fehler = nil end
    if kaputt then for x in pairs(ALLE) do if x.pfad == pfad then x.defekt = true end end end
  else w.dateiOffen, w.fehler = true, "Datei schreiben" melde("Datei schreiben", w.pfad) end
  w.tDatei = now + (gut and 2 or 10)
  if not gut then w.tOffen = now + 10 else karteGeht(pfad, now) end
end

-- Zustand von Segler und Verbrenner: der schwerste Alarm, den das Layout gerade meldet
local function zustaende(w)
  local g = w.D.gliderState
  if not (g or w.D.engineState) then return end
  local s = 0
  for _, m in pairs(w.meld) do if m.s > 0 then s = max(s, m.s > #w.L.rules[m.id].warns and 2 or 1) end end
  if g then g.x = not w.tele and 0 or s + 1 end
  if w.gs then w.GAS.zustand(w, s) end
end
-- Flüge verlassener Modelle oder Layouts sichern. Rückgabe true: hatte zu tun
local function flReste(w, now)
  local l = w.flRest
  if l == nil then return false end
  local B = l[1]
  if B == nil then w.flRest = nil return false end
  if B == w.fl then table.remove(l, 1) return true end
  if now < (w.tFlRest or 0) then return false end
  table.remove(l, 1)
  local gut = FLUG.sichern(B, SP())
  if not gut then
    if not OFFEN[B.pfad] then l[#l + 1] = B end    -- der Text wartet sonst schon in OFFEN
    local s = gut == nil and 1 or 10
    w.tFlRest, w.tOffen = now + s, now + s
    if gut == false then hinweis(w, "Flugliste nicht gespeichert", "Flight list not saved") end
  end
  return true
end
-- Neuer Akku oder derselbe? Nur wenn weder Spannung noch Pause es zeigen, und nie im Flug. Eine Frage je Modell, sie gilt für alle seine Widgets.
local function akkuFrage(w, now)
  local g = w.dlg
  local sicher = w.sicher and now - w.sicher < 10  -- ein anderes Widget hat den neuen Akku an der Spannung erkannt
  if g then
    if now - g.t > 0.5 then w.dlg = nil            -- mit RTN geschlossen: es bleibt derselbe
    elseif sicher then pcall(function() g.d:close() end) w.sicher = nil g.fertig(true)
    elseif WERTE.ruhig(w, now) == false then pcall(function() g.d:close() end) w.dlg = nil
    elseif w.unterwegs and g.h and w.hJetzt and math.abs(w.hJetzt - g.h) > 15 then   -- ohne Motor gestartet: weg damit, nach der Landung nochmals
      pcall(function() g.d:close() end)
      w.dlg, w.frage, w.frH, w.frLauf = nil, now, nil, g.lauf
    end
    return
  end
  if sicher and w.frage then
    w.sicher, w.frage = nil, nil
    WERTE.akkuNeu(w, w.frLauf)
    return dreckig(w)
  end
  if not w.frage or now - w.frage < 1 then return end
  local ruhig = WERTE.ruhig(w, now)
  if ruhig == false then w.frage = nil return end   -- der Motor läuft schon wieder: es bleibt derselbe
  if not ruhig then return end                      -- in der Luft warten
  local D, de, pfad = w.dauer, w.de, w.pfad
  local lauf = w.frLauf
  local dlg = { t = now + 1, u = os.clock() + 1, h = w.hJetzt, lauf = lauf }
  for x in pairs(ALLE) do if x.pfad == pfad then x.frage, x.akkuFr = nil, dlg end end   -- akkuFr: solange die Frage offen ist, schweigt der Verbrauch (werte.lua)
  local function fertig(neu)
    w.dlg = nil
    if neu and w.dauer == D then for x in pairs(ALLE) do if x.pfad == pfad and x.L then pcall(WERTE.akkuNeu, x, lauf) dreckig(x) end end end
    return true
  end
  dlg.fertig = fertig
  local ok, d = pcall(form.openDialog, { title = de and "Neuer Akku?" or "New battery?",
    message = (de and "Aus diesem Akku bisher: %d mAh" or "Used from this battery: %d mAh"):format(floor(max(0, (w.mahHoch or 0) - (D.mahNull or 0)) + 0.5)),
    wakeup = function() dlg.t, dlg.u = w.zeitU or now, os.clock() end,
    buttons = { { label = de and "Neu, auf 0" or "New, to 0", action = function() return fertig(true) end }, { label = de and "Derselbe" or "Same one", action = function() return fertig(false) end } } })
  if ok and d then dlg.d, w.dlg = d, dlg end
end
-- Ein neues Modell mit dem Namen eines gelöschten fände dessen Kapazität und Flüge vor. Unterscheiden lässt sich das nicht von einem Widget,
-- das im selben Modell neu eingesetzt wurde: also fragen. Ohne Antwort bleiben sie.
-- Was seit dem Einlesen im Menü gestellt wurde (vor: der Stand davor), gehört schon zum neuen Modell
local function selbstGestellt(w, vor)
  local c, alt = w.cfg, vor.cfg
  local n = { cfg = {}, dauer = {}, layout = w.layout, autoOffen = true, leerF = {} }
  for f in pairs(w.leerF or {}) do if not vor.leer[f] then n.leerF[f] = true end end
  for k, v in pairs(c) do if k ~= "grenzen" and k ~= "wahl" and v ~= alt[k] then n.cfg[k] = v end end
  for id, k in pairs(c.wahl or {}) do if k ~= vor.wahl[id] then n.cfg.wahl = n.cfg.wahl or {} n.cfg.wahl[id] = k end end
  for lay, g in pairs(c.grenzen or {}) do
    if type(g) == "table" then
      local s, l = ";" .. (type(vor.grenzen[lay]) == "string" and vor.grenzen[lay] or "") .. ";", {}
      for k, x in pairs(g) do
        local z = string.format(x[3] and ";%s=%.9g>%.9g>%.9g;" or ";%s=%.9g>%.9g;", k, x[1], x[2], x[3])
        if not s:find(z, 1, true) then l[k] = x end
      end
      if next(l) then n.cfg.grenzen = n.cfg.grenzen or { ab = c.grenzen.ab } n.cfg.grenzen[lay] = l end
    end
  end
  return n
end
-- Läuft im wakeup, nicht im Knopf: Ethos bricht auch den nach 20'000 Befehlen ab (gemessen 26.12.2026), und mit zwei Widgets reichten sie nicht
local function neuBeginnen(w, a, F)
  local pfad = w.pfad
  local text = F.text(selbstGestellt(w, a.vor), {})
  local gut = F.beiseite(pfad)
  if not gut then if gut == false then hinweis(w, "Karte nicht beschreibbar", "Card not writable") end return false end
  for x in pairs(ALLE) do if x.pfad == pfad and x.fl then FLUG.leeren(x) break end end   -- alle Widgets teilen sich die Liste
  OFFEN[pfad], w.tOffen = text, 0
  for x in pairs(ALLE) do if x.pfad == pfad then   -- neu einlesen wie nach read, die Sensoren bleiben
    local r = { cfg = {}, da = false, layout = x.layout ~= "" and x.layout or nil, nr = x.nr, mp = x.mp }
    for f, q in pairs(x.cfg) do if F.istTelemetrie(q) then r.cfg[f], r.da = q, true end end
    x.roh, x.bereit, x.liest, x.pfad, x.dateiOffen, x.L, x.tLade = r, nil, nil, nil, false, nil, 0
  end end
  if model.dirty then pcall(model.dirty) end
  return true
end
local function beantwortet(w)                      -- gilt für alle Widgets des Modells
  w.altDa, w.altDlg = nil, nil
  for x in pairs(ALLE) do if x.pfad == w.pfad then x.fragt, x.dateiOffen = nil, true end end
end
local function altFrage(w, now)
  local a, de, D, pfad = w.altDa, w.de, w.altDlg, w.pfad
  if D and D.neu then                              -- mit «Neu beginnen» beantwortet
    if now < D.neu or WERTE.ruhig(w, now) == false then return end
    if neuBeginnen(w, a, SP()) then w.altDa, w.altDlg = nil, nil else D.neu = now + 5 end
    return
  end
  if D then
    if now - D.t > 0.5 then beantwortet(w)   -- mit RTN geschlossen: sie bleiben
    elseif WERTE.ruhig(w, now) == false then pcall(function() D.d:close() end) w.altDlg, a.t = nil, 0 end   -- im Flug weg damit, nach der Landung nochmals
    return
  end
  if not form.openDialog then return beantwortet(w) end
  if lcd.isVisible and not lcd.isVisible() or WERTE.ruhig(w, now) == false then a.t = 0 return end
  if a.t == 0 then a.t = now end
  if now - a.t < 1.5 then return end
  local l = {}
  if a.mah > 0 then l[1] = string.format("%d mAh", a.mah) end
  if a.fl > 0 then l[#l + 1] = string.format(de and "%d Flüge" or "%d flights", a.fl) end
  local was = #l > 0 and " (" .. table.concat(l, ", ") .. ")" or ""
  local dlg = { t = now + 1 }
  local ok, d = pcall(form.openDialog, { title = de and "Frühere Einstellungen?" or "Earlier settings?",
    message = (de and "Zu diesem Modellnamen gibt es schon\nEinstellungen%s." or "This model name already has\nsettings%s."):format(was),
    wakeup = function() dlg.t = w.zeitU or now end,
    buttons = { { label = de and "Neu beginnen" or "Start new", action = function() if w.pfad == pfad then w.altDa, w.altDlg, dlg.neu = a, dlg, 0 end return true end },
      { label = de and "Behalten" or "Keep", action = function() if w.altDlg == dlg then beantwortet(w) end return true end } } })
  if ok and d then dlg.d, w.altDlg = d, dlg else beantwortet(w) end
end
local vorlesen, einsetzen                          -- stehen weiter unten
-- Ein Schritt je wakeup. Kommt mittendrin ein neues read oder das Menü, gilt das Vorgelesene nicht mehr.
-- Alle Widgets haben den neuen Pfad des Modells gespeichert: Die Marke «herkunft» hat ausgedient. Schrieb eben eines noch den alten, bleibt sie.
-- (Beim Klonen legt Ethos kurz Widgets an, die nie einen wakeup bekommen. Sie schreiben früher und zählen hier nicht.)
local function markeWeg(w)
  local t, alle = w.tGeschr, true
  w.tGeschr = nil
  if not w.herkunft or w.roh or LESEN[w.pfad] then return end
  for x in pairs(ALLE) do if x ~= w and (x.roh or x.pfad == nil) and x.tGeschr and math.abs(x.tGeschr - t) < 1 then alle = false end end
  if alle then for x in pairs(ALLE) do if x.pfad == w.pfad then x.herkunft, x.dateiOffen = nil, true end end end
end
-- Vom Lua in diesem Modell angelegte Sensoren: Pfad -> { [AppID * 64 + Physical ID] = Sensor }. Ethos zeigt sie erst nach dem Neuladen des Modells.
local function angelegt(w)
  local A = K.ANGELEGT or {}
  K.ANGELEGT, A[w.pfad] = A, A[w.pfad] or {}
  return A[w.pfad]
end
local function einlesen(w, now)
  local F = SP()
  local pfad, n = F.pfad(), w.bereit
  if n and n.roh == w.roh and n.pfad == pfad then return einsetzen(w, n, F) end
  if w.pfad and w.dateiOffen and w.altSich ~= w.roh then w.altSich = w.roh return speichern(w, now) end   -- zuerst Ungesichertes des bisherigen Modells, einmal
  local ich = {}
  w.bereit, w.liest = nil, ich
  n = vorlesen(w, true)
  if w.liest == ich and w.roh == n.roh then w.bereit, w.liest = n, nil end
end
function K.wecke(w)
  local now = os.clock()
  if w.tL == nil then w.tL, w.tR = now - DT, now - DT end
  if w.pfad == nil or w.roh then return einlesen(w, now) end   -- nach read, oder frisch eingesetzt: dann ruft Ethos read nicht auf, die Zahlen und Zähler des Modells gelten trotzdem
  if w.L == nil then
    if next(OFFEN) and now >= (w.tOffen or 0) or w.dateiOffen and now >= (w.tDatei or 0) then speichern(w, now) end   -- auch wenn dieses Modell kein Layout hat
    flReste(w, now)
    phasenLesen(w, now)                            -- auch ohne Layout: das Studio kennt das Modell dann schon
    if now >= (w.tLade or 0) then
      w.tLade = now + 2
      local vor = w.leer
      laden(w)
      collectgarbage()
      if w.leer ~= vor then lcd.invalidate() end
    else namenHolen() end
    return
  end
  if w.wahlOffen and not LESEN[w.pfad] then return wahlHolen(w) end   -- ist die Modelldatei gerade nicht lesbar, später: sie bringt eigene Zuweisungen
  if w.neuAn then w.neuAn = nil WERTE.anpassen(w) end   -- zuerst löschen: hält Ethos hier an, darf eine neue Änderung nicht verloren gehen; im Menü eines anderen Widgets geändert
  if w.bildListe then                              -- Bilder einzeln laden
    local n = table.remove(w.bildListe)
    if n == nil then w.bildListe = nil
    elseif w.bilder[n] == nil then
      local ok, b = pcall(lcd.loadBitmap, "layouts/" .. n)
      if ok and b and b.width and b:width() < 1 then b = nil end   -- fehlt die Datei, liefert Ethos ein Bild ohne Breite (gemessen 24.12.2026)
      w.bilder[n], w.malNeu = ok and b or false, true
      if not w.bilder[n] then melde("Bild " .. n, ok and "fehlt oder ist nicht lesbar" or b) end
    end
    return
  end
  if now < w.tL then w.tL, w.tR = now - DT, now end  -- die Uhr sprang zurück
  if now - w.tL >= DT and not w.leseRunde then       -- nach dem Lesen kommt immer zuerst die übrige Arbeit, auch wenn Ethos selten weckt
    w.leseRunde = true
    w.tL, w.malNeu = now, true
    local dt = max(0, now - w.tR)
    w.tR = now
    w.zeitU = (w.zeitU or now) + min(dt, 1)        -- Uhr für Entprellungen: eine Lücke zählt höchstens 1 s
    if now - (w.tRest or -10) >= 2 then w.tRest = now rest(w, now) end
    w.phase = nil
    if (w.L.screen.phase or w.sg or w.dl or w.D.flightPhase or ALARM.phasen(w)) and w.qPhase then
      local ok, t = pcall(w.qPhase.stringValue, w.qPhase)
      if ok and type(t) == "string" and t ~= "" then w.phase = t end
    end
    if TEST and TEST.phase then w.phase = TEST.phase end
    if w.pfad then stand(w) end
    if w.ge then w.GER.lesen(w, now) end
    WERTE.lesen(w, w.zeitU, dt)
    if TEST and TEST.werte then TEST.werte(w, w.zeitU) end
    ALARM.alle(w, w.zeitU, Z)
    ALARM.ansagen(w)
    zustaende(w)
    if w.defekt then                               -- die Modelldatei war beschädigt: nach dem Start 20 s in der Alarmleiste
      w.defekt = nil
      hinweis(w, "Datei defekt: Menü prüfen", "File damaged: check menu")
      w.hinweis.bis = now + 20
    end
    if w.hinweis then                              -- Ergebnis von «Sensoren anlegen», kurz in der Alarmleiste
      if now > w.hinweis.bis then w.hinweis = nil
      elseif w.meldung == nil or w.hinweis.vor then w.meldung = w.hinweis end
    end
    local q = w.nullM                              -- Verbrauch vom Regler auf 0 gesetzt: gelb, nach jedem Alarm
    if q then
      if q.neu then
        q.neu, q.c, q.bis = nil, w.L.colors.warn, not q.flug and now + 8 or nil
        q.t = string.format(q.teil and (w.de and "Verbrauch vom Regler gesenkt, vorher %d mAh" or "ESC lowered used mAh, was %d") or w.de and "Verbrauch vom Regler auf 0, vorher %d mAh" or "ESC reset used mAh to 0, was %d", q.vor)
        q.wach = q.wach and not q.flug and w.hJetzt == nil and now + 30 or nil
        if q.flug then ALARM.genullt(w) end
      elseif q.wach and w.unterwegs then           -- ohne Höhe sah der Gleitflug aus wie am Boden: der Motor läuft wieder, also flog er
        q.wach, q.bis = nil, nil
        ALARM.genullt(w)
      end
      if q.bis and now > q.bis then if not q.wach or now > q.wach then w.nullM = nil end elseif w.meldung == nil then w.meldung = q end
    end
    if w.fl then FLUG.lauf(w, w.zeitU) end
    if w.lausch then                               -- unbekannte Sensoren suchen (lauschen.lua)
      w.lausch.f = w.lausch.f or lade("lauschen.lua")
      local ok, n = pcall(w.lausch.f, w, now, angelegt(w))
      if not ok then melde("Mithören", n) end
      if not ok or n ~= nil then
        w.lausch = nil
        if ok and n and n > 0 then hinweis(w, n == 1 and "1 unbekannter Sensor: am PC ansehen" or n .. " unbekannte Sensoren: am PC ansehen", n == 1 and "1 unknown sensor: see PC" or n .. " unknown sensors: see PC") w.hinweis.bis = now + 10 end
      end
    end
    if w.nrNeu then w.nrNeu = nil dreckig(w) end
    if w.dateiOffen and OFFEN[w.pfad] and now >= (w.tText or 0) then   -- die Karte klemmt: der wartende Text bleibt aktuell, falls das Modell wechselt
      w.tText = now + 1
      OFFEN[w.pfad] = SP().text(w, stand(w))
    end
    geloeschtPruefen(w)
    if w.altDlg then altFrage(w, w.zeitU) elseif w.frage or w.dlg then akkuFrage(w, w.zeitU) elseif w.altDa then altFrage(w, w.zeitU) end
    if w.L == nil then return end                  -- eben neu begonnen: zuerst einlesen
    if w.grNach then w.grNach = nil for x in pairs(ALLE) do if x.pfad == w.pfad then x.neuAn = true end end end   -- Grenzen in dBm nachgerückt
    if TEST and TEST.nach then TEST.nach(w, now) end
    -- Ethos findet Sensoren nacheinander: erst suchen, wenn 3 s lang keiner dazukam
    if w.tele and w.suche == nil and next(w.ids) == nil and (w.autoOffen or w.tu and not w.turbDa) and now >= (w.tAuto or 0) then
      local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
      l = ok and type(l) == "table" and #l or 0
      if l ~= w.nListe then w.nListe, w.tAuto = l, now + 3 end
    end
    if w.autoOffen and w.tele and w.suche == nil and now >= (w.tAuto or 0) then
      w.tAuto, w.nAuto, w.suche = now + 5, (w.nAuto or 0) + 1, "auto"
    elseif w.tu and not w.turbDa and w.tele and w.suche == nil and not w.autoOffen and now >= (w.tAuto or 0) then
      w.tAuto, w.nAuto, w.suche = now + 5, (w.nAuto or 0) + 1, "turb"   -- Modell schon eingerichtet, Turbine kam dazu
    end
    -- einmal je Modell: vorhandene Sensoren von Xicoy und JetCat suchen, damit sie die Werte der Rahmen bekommen
    if w.tu and w.tu.rahmen and not w.tu.gescannt and not w.anlegen then w.tu.gescannt, w.anlegen = true, "scan" end
    turbineAnlegen(w, now)
    if not w.autoOffen and not (w.tu and not w.turbDa) then fehlendeSuchen(w, now) end
    return
  end
  w.leseRunde = nil
  if w.tGeschr and now >= w.tGeschr + 1 then markeWeg(w) end
  if w.altWeg and w.listeVon and w.listeVon ~= "-" and not w.dateiOffen and not w.fl and not next(OFFEN) and now >= (w.tListe or 0) then
    w.tListe = now + 5
    local frei = true                              -- zeigt ein Widget des Modells die Flugliste, zieht fluege.lua sie um
    for x in pairs(ALLE) do if x.pfad == w.pfad and (x.fl or x.L == nil) then frei = false end end
    if frei and SP().listeUm(w.pfad, w.listeVon) then for x in pairs(ALLE) do if x.pfad == w.pfad then x.listeVon, x.dateiOffen = nil, true end end return end
  end
  if w.altWeg and not w.herkunft and not w.listeVon and not w.dateiOffen and not next(OFFEN) then SP().altWeg(w, w.altWeg) w.altWeg = nil return end
  if w.dateiOffen and now >= (w.tDatei or 0) and not belegt(w.pfad) or next(OFFEN) and now >= (w.tOffen or 0) then return speichern(w, now) end
  if flReste(w, now) then return end
  if w.fl and FLUG.offen(w.fl) and now >= (w.tFlug or 0) and not belegt(w.fl.pfad) then
    local B = w.fl
    local gut = FLUG.sichern(B, SP())
    if w.fl ~= B then return end
    local leer = B.unlesbar == "leer"           -- noch zwei Versuche (fluege.lua)
    if gut == false and not leer then hinweis(w, "Flugliste nicht gespeichert", "Flight list not saved") end
    w.tFlug = now + ((gut or leer) and 2 or gut == nil and 1 or 10)
    if not gut then w.tOffen = now + (gut == nil and 1 or 10) end
    return
  end
  if w.anlegen and not w.tu then w.anlegen = nil end
  local dran = w.anlegen ~= nil                    -- zwei Widgets nie gleichzeitig, sonst entstehen Doppelte
  for x in pairs(ALLE) do if x ~= w and x.pfad == w.pfad and x.anJob and x.anlegen == "los" then dran = false end end
  if dran then                                     -- K.ANGELEGT (main.lua): Pfad -> { [AppID * 64 + Physical ID] = Sensor }
    w.angelegt = angelegt(w)
    w.ANLEGEN = w.ANLEGEN or lade("anlegen.lua")
    local ok, t, n = pcall(w.ANLEGEN, w)
    if ok and t == nil then return end
    w.anlegen, w.anJob, w.ANLEGEN = nil, nil, nil
    collectgarbage()
    if not ok then
      melde("Sensoren anlegen", t)
      t = w.de and "Sensoren anlegen nicht möglich" or "Cannot create sensors"
    end
    if t and (not ok or (n or 0) > 0) then           -- «schon da» oder «noch keine Werte» ist keine Meldung wert
      print("Lua Studio: " .. t)
      w.hinweis = { t = t, c = (ok and (n or 0) > 0) and w.L.colors.ok or w.L.colors.warn, bis = now + 8 }
    end
    if ok and (n or 0) > 0 then w.turbDa = true dreckig(w) end
    return
  end
  if w.ge and w.suche == nil and w.pfad then       -- Flugregler und Zusatzsensoren (geraet.lua)
    local n = w.GER.pflegen(w, now, angelegt(w))
    if n == "voll" then hinweis(w, "Ethos nimmt keinen Sensor mehr an", "Ethos accepts no more sensors")
    elseif n then
      if n > 0 then hinweis(w, n == 1 and "1 Sensor angelegt" or n .. " Sensoren angelegt", n == 1 and "1 sensor created" or n .. " sensors created", true) end
      dreckig(w)
    end
    if n ~= nil then return end
  end
  w.sucheDran = w.suche ~= nil and not w.sucheDran
  if w.sucheDran then                              -- Sensorsuche in Schritten; jedes zweite Mal wird gezeichnet, sonst steht das Bild so lange still
    w.SUCHE = w.SUCHE or lade("suche.lua")
    if w.suchJob == nil then for _, f in ipairs(GELOESCHT) do merken(w, f) end end   -- zuerst alle eigenen, sonst gilt ein eigener als Vertretung
    local L, ok, n = w.L, nil, nil
    for _ = 1, 6 do                                -- die Regeln am Schluss sind kurz: mehrere auf einmal
      ok, n = pcall(w.SUCHE, w)
      if not ok or n ~= nil or w.suchJob == nil or w.suchJob.schritt ~= "rueckfall" or os.clock() - now > ZEIT_BILD then break end
    end
    if ok and n == nil or w.L ~= L then return end -- mitten darin kam ein anderes Modell
    local auto, turb, fehlt = w.suche ~= "menue", w.suche == "turb", w.suche == "fehlt" or w.suche == "sort"
    w.suche, w.suchJob, w.SUCHE = nil, nil, nil
    collectgarbage()
    if ok then
      print("Lua Studio: Suche fertig, " .. tostring(n) .. " Sensoren neu zugewiesen")
      if n > 0 or not auto then dreckig(w) end
      if fehlt then
      elseif turb and (n > 0 or w.nAuto >= 10) then w.turbDa = true dreckig(w)
      elseif auto and not turb and (n > 0 or w.nAuto >= 10) then
        w.autoOffen = false
        if w.tu then w.turbDa = true end
      end
    else
      w.autoOffen, w.turbDa = false, true
      w.fehler = "Suche: " .. tostring(n)
      melde("Sensorsuche", n)
    end
    return
  end
  if w.zeiger and (now > w.zeiger.bis or w.zeiger.fl ~= letzterFlug(w)) then w.zeiger = nil lcd.invalidate() end
  if lcd.isVisible and not lcd.isVisible() then return end
  local W, H = lcd.getWindowSize()
  if type(W) ~= "number" or W < 1 or H < 1 then return end
  if w.l == nil or w.l.w ~= W or w.l.h ~= H then
    w.F = w.F or Z.schriften()
    w.l, w.job = Z.fenster(w.L.screen, W, H), nil
    w.malNeu = true
  end
  if w.job or w.malNeu or not w.bild or w.bild.seite ~= w.seite then malen(w, now) end   -- ohne neue Werte gibt es nichts zu zeichnen
  if w.bild and w.bild.seite == w.seite and w.bildSeite ~= w.seite then fotos(w) end
  if not w.job then namenHolen() end
end

local TEXTE = { keins = { "Kein Layout auf der Funke", "No layout on the radio" }, fehlt = { "Das gewählte Layout fehlt", "The chosen layout is missing" },
  waehlen = { "Layout im Widget-Menü wählen", "Choose a layout in the widget menu" }, kaputt = { "Layout nicht lesbar", "Layout not readable" },
  zuNeu = { "Layout ist neuer als dieses Lua", "Layout is newer than this Lua" } }
function K.zeichne(w)
  local B = w.bild
  local W, H = lcd.getWindowSize()
  lcd.color(farbe(B and B.L.colors.background or 0x0f151b))
  lcd.drawFilledRectangle(0, 0, W, H)
  if not B then
    local t = w.leer and TEXTE[w.leer]
    if t then
      lcd.font(FONT_S)
      lcd.color(farbe(0xffffff))
      lcd.drawText(W // 2, H // 2 - 10, w.de and t[1] or t[2], CENTERED)
    end
    return
  end
  for i = 0, B.n do abspielen(B.t[i], B.schritt) end
  local z = w.zeiger                               -- mit ENTER und Drehrad gewähltes Element
  if z and z.x and lcd.drawRectangle then
    lcd.color(farbe(B.L.colors.text))
    lcd.drawRectangle(z.x, z.y, z.w, z.h, 2)
  end
end

-- ===== Bedienen: Knöpfe und Fluglisten der sichtbaren Seite, mit dem Finger oder mit ENTER und Drehrad =====
local function frage(w, titel, text, ja, tat)
  if not form.openDialog then return end
  local L, D = w.L, w.dauer                        -- wechselt das Modell oder das Layout bei offener Frage, passiert nichts mehr
  pcall(form.openDialog, { title = titel, message = text, buttons = {
    { label = ja, action = function()
      local h = w.hinweis
      if w.L == L and w.dauer == D then
        local gut, f = pcall(tat)
        if not gut then melde("Knopf", f) end
      end
      if w.hinweis ~= h and w.hinweis then w.hinweis.vor = true end   -- Antwort auf den Knopf: kurz auch vor einem Alarm, sonst sähe man sie nie
      return true
    end },
    { label = w.de and "Abbrechen" or "Cancel", action = function() return true end } } })
end
local function tun(w, e)
  local de = w.de
  if e.wahl then w.flWahl, w.job = e.flug, nil     -- Zeile der Flüge-Seite: diesen Flug links zeigen
  elseif e.knopf == "zurueck" then w.seite, w.job, w.zeiger, w.flOben, w.flWahl = 1, nil, nil, 0, nil
  elseif e.knopf == "liste" then
    frage(w, de and "Ganze Liste löschen?" or "Clear the whole list?", de and "Alle Flüge gehen verloren, der Zähler beginnt bei 0." or "All flights are lost, the counter starts at 0.", de and "Löschen" or "Delete", function()
      FLUG.leeren(w)
      w.flOben, w.flWahl = 0, nil
      dreckig(w) hinweis(w, "Flugliste gelöscht", "Flight list cleared", true)
    end)
  elseif e.flug then
    local n = string.format("%d", e.flug.n)
    frage(w, de and "Flug " .. n .. " löschen?" or "Delete flight " .. n .. "?", de and "Spätere Nummern rücken nach." or "Later numbers move up.", de and "Löschen" or "Delete", function()
      if FLUG.loeschen(w, e.flug) then w.zeiger = nil dreckig(w) end   -- der Rahmen stünde sonst auf dem nächsten Knopf
    end)
  elseif e.t.reset == "starts" then
    frage(w, de and "Starts auf 0?" or "Reset launches?", de and "Zahl der Starts und beste Wurfhöhe beginnen neu." or "Launch count and best height start over.", de and "Auf 0" or "Reset", function()
      WERTE.zurueck(w, "starts") dreckig(w) hinweis(w, "Starts auf 0", "Launches reset", true)
    end)
  elseif e.t.reset == "pilot" then
    frage(w, de and "Startpunkt setzen?" or "Set start point?", de and "Die Distanz zählt ab der Stelle,\nan der das Modell jetzt ist." or "The distance counts from where\nthe model is now.", de and "Startpunkt" or "Start point", function()
      if WERTE.zurueck(w, "pilot") then dreckig(w) hinweis(w, "Startpunkt gesetzt", "Start point set", true) else hinweis(w, "GPS noch nicht bereit", "GPS not ready yet") end
    end)
  elseif e.t.reset == "trip" then
    frage(w, de and "Trip Reset?" or "Reset trip?", de and "Die Flugdistanz beginnt wieder bei 0." or "The flight distance starts again from 0.", de and "Auf 0" or "Reset", function()
      if WERTE.zurueck(w, "trip") then dreckig(w) hinweis(w, "Trip Reset", "Trip reset", true) else hinweis(w, "Kein Trip-Wert", "No trip value") end
    end)
  elseif e.t.reset == "time" then                  -- Arbeitszeit: starten sofort, beenden nur mit Frage
    if not w.dl then return end
    local function los() for x in pairs(ALLE) do if x.pfad == w.pfad and x.dl and x.dl ~= w.dl then x.dl.az = w.dl.az and { an = w.dl.az.an, rest = w.dl.az.rest, t0 = w.dl.az.t0, tT = w.dl.az.tT, zeit = w.dl.az.zeit } x.dauer.azU, x.dauer.azR, x.dauer.azC, x.dauer.azT, x.dauer.azZ = w.dauer.azU, w.dauer.azR, w.dauer.azC, w.dauer.azT, w.dauer.azZ end end end
    if w.dl.az and w.dl.az.an then
      frage(w, de and "Arbeitszeit beenden?" or "Stop working time?", de and "Die Zeit bleibt stehen." or "The time stops.", de and "Beenden" or "Stop", function() if w.dl.az.an then w.DLG.arbeitszeit(w) los() end end)
    else w.DLG.arbeitszeit(w) los() end
  elseif e.t.reset == "tank" then
    local p = w.TURB and w.tu and w.TURB.stand(w)
    p = p and p < 95 and string.format("%d", floor(p + 0.5))
    frage(w, de and "Tank voll?" or "Tank full?", p and (de and "Die ECU steht noch auf " .. p .. " %.\nIst sie bei 0, zeigt auch die Anzeige 0.\nBesser zuerst die ECU zurücksetzen." or "The ECU still reads " .. p .. " %.\nWhen it reaches 0, the display shows 0 too.\nBetter reset the ECU first.")
      or de and "Die Anzeige beginnt wieder bei vollem Tank." or "The display starts again with a full tank.", de and "Voll" or "Full", function()
      local ok, grund = WERTE.zurueck(w, "tank")
      if ok then dreckig(w) end
      if ok and not grund then hinweis(w, "Tank voll", "Tank full", true)
      elseif grund == "ecu" then hinweis(w, "Zuerst die ECU zurücksetzen", "Reset the ECU first")
      elseif grund == "marke" then hinweis(w, "Hersteller im Widget-Menü wählen", "Choose the brand in the widget menu")
      elseif grund == "art" then hinweis(w, "«Kraftstoff ml ist» im Widget-Menü wählen", "Set “Fuel ml is” in the widget menu")
      elseif grund == "groesse" then hinweis(w, "Tankgrösse im Widget-Menü eingeben", "Enter the tank size in the widget menu")
      else hinweis(w, "Kein Kraftstoffwert", "No fuel value") end
    end)
  else
    frage(w, de and "Verbrauch auf 0?" or "Reset used mAh?", de and "Die verbrauchten mAh beginnen wieder bei 0." or "The used mAh start again from 0.", de and "Auf 0" or "Reset", function()
      if WERTE.zurueck(w, "mah") then dreckig(w) hinweis(w, "Verbrauch auf 0", "Used mAh reset", true) else hinweis(w, "Kein Verbrauchswert", "No used mAh value") end
    end)
  end
end
-- Bedienbares der Seite: Knöpfe und die sichtbaren Zeilen der Liste
local function elemente(w)
  local r = {}
  if not (w.L and w.l) then return r end
  for i, t in ipairs(w.L.pages[w.seite].tiles) do
    if t.reset or t.cols then
      local x, y, b, h = Z.box(w.l, t)
      x, y, b, h = floor(x + 3), floor(y + 3), floor(b - 6), floor(h - 6)
      if t.reset then r[#r + 1] = { t = t, i = i, x = x, y = y, w = b, h = h }
      else
        local d = w.D.flights
        local g, l = d and d.lage, d and d.fluege or {}
        if g then
          for k = 1, min(g.n, #l - (d.oben or 0)) do
            r[#r + 1] = { t = t, i = i, flug = l[k + (d.oben or 0)], x = x + 8, y = floor(y + g.y + g.rh * (k - 1)), w = b - 14, h = floor(g.rh), liste = true, erste = k == 1, letzte = k == g.n }
            if g.x then local e = r[#r] e.wahl, e.x, e.w = true, floor(x + g.x + 6), floor(g.w - 12) end
          end
          for _, k in ipairs(g.knoepfe or {}) do
            r[#r + 1] = { t = t, i = i, knopf = k.art, flug = k.art == "flug" and g.sel or nil, x = floor(x + k.x), y = floor(y + k.y), w = floor(k.w), h = floor(k.h) }
          end
        end
      end
    end
  end
  return r
end
-- Was liegt unter dem Finger? Genau getroffen geht vor, sonst der nächste Knopf bis RAND Pixel daneben.
-- Zweiter Wert: der Finger ist auf einem Knopf oder in der Fluglisten-Kachel, dort öffnet sich nie das Menü von Ethos.
local function treffer(w, E, x, y)
  for _, e in ipairs(E) do
    if x >= e.x and x <= e.x + e.w and y >= e.y and y <= e.y + e.h then return e, true end
  end
  local best, weit
  for _, e in ipairs(E) do
    local d = max(e.x - x, x - e.x - e.w, e.y - y, y - e.y - e.h)
    local start = e.t.reset == "time" and not (w.dl and w.dl.az and w.dl.az.an)   -- startet ohne Rückfrage: nur genau getroffen
    if d <= RAND and not start and (weit == nil or d < weit) then best, weit = e, d end
  end
  if best then return best, true end
  for _, t in ipairs(w.L.pages[w.seite].tiles) do
    local kx, ky, kb, kh = Z.box(w.l, t)
    if t.cols and x >= kx and x <= kx + kb and y >= ky and y <= ky + kh then return nil, true end
  end
  return nil, false
end
local function rollen(w, k)
  local n = w.fl and #w.fl.liste or 0
  local g = w.D.flights and w.D.flights.lage
  local neu = max(0, min((w.flOben or 0) + k, n - (g and g.n or 1)))
  if neu == (w.flOben or 0) then return false end
  w.flOben, w.job = neu, nil
  return true
end
local function zeige(w, e, nr)
  w.zeiger = e and { nr = nr, fl = letzterFlug(w), x = e.x, y = e.y, w = e.w, h = e.h, bis = os.clock() + 15 } or nil
  lcd.invalidate()
end

-- Wisch nach links/rechts, Drehrad und PAGE blättern. Bei nur einer Seite bleibt alles bei Ethos.
function K.ereignis(w, kat, wert, x, y)
  local n = w.L and #w.L.pages or 1
  if w.L == nil then return false end
  w.malNeu = true
  -- Neben einem leeren Bildschirm bekommt das Widget Tasten auch dann, wenn es nicht zu sehen ist
  if kat == EVT_KEY and lcd.isVisible and not lcd.isVisible() then return false end
  -- «Verbrauch auf 0» steht in der Leiste, bis man sie antippt oder ENTER drückt
  local q, b, t0 = w.nullM, w.l and w.l.alarm, w.touch
  local function gesehen() for x in pairs(ALLE) do if x.pfad == w.pfad then if x.meldung == x.nullM then x.meldung = nil end x.nullM = nil end end end
  if q and w.meldung == q then
    if kat == EVT_KEY and wert == KEY_ENTER_FIRST then return true end
    if kat == EVT_KEY and wert == KEY_ENTER_BREAK then gesehen() return true end
    if kat == EVT_TOUCH and wert == TOUCH_START and b and type(y) == "number" and x >= b.x and x <= b.x + b.w and y >= b.y and y <= b.y + b.h then
      w.touch = { x = x, y = y, leiste = true }
      return false
    end
  end
  if kat == EVT_TOUCH and t0 and t0.leiste then
    if wert == TOUCH_END or TOUCH_LONG and wert == TOUCH_LONG then
      w.touch = nil
      gesehen()
    end
    return true
  end
  local E = elemente(w)
  if w.zeiger and w.zeiger.fl ~= letzterFlug(w) then zeige(w, nil) end
  if kat == EVT_KEY and #E > 0 then
    local z = w.zeiger
    if wert == KEY_ENTER_FIRST then return true end
    if wert == KEY_ENTER_BREAK then
      if z and E[z.nr] then
        zeige(w, E[z.nr], z.nr)
        tun(w, E[z.nr])
      else zeige(w, E[1], 1) end
      return true
    end
    if z then
      if wert == KEY_ROTARY_RIGHT or wert == KEY_ROTARY_LEFT then
        local k = wert == KEY_ROTARY_RIGHT and 1 or -1
        local e = E[z.nr]
        if e and ((k > 0 and e.letzte) or (k < 0 and e.erste)) and rollen(w, k) then z.bis = os.clock() + 15 return true end
        local nr = max(1, min(#E, z.nr + k))
        zeige(w, E[nr], nr)
        return true
      end
      if wert == KEY_RTN_FIRST or wert == KEY_RTN_BREAK then
        if wert == KEY_RTN_BREAK then zeige(w, nil) end
        return true
      end
    end
  end
  if kat == EVT_TOUCH and w.l and type(x) == "number" and type(y) == "number" then
    local t = w.touch
    if wert == TOUCH_START then
      w.touch = { x = x, y = y, unten = y }
      w.touch.e, w.touch.knopf = treffer(w, E, x, y)
      if w.zeiger then zeige(w, nil) end
      return false
    elseif TOUCH_LONG and wert == TOUCH_LONG and t and (t.rollt or t.mein) then return true   -- mitten im Ziehen: weiter wie bisher
    elseif TOUCH_LONG and wert == TOUCH_LONG and t and t.knopf then
      w.touch = nil                                -- lange gedrückt: danach meldet Ethos das Loslassen nicht mehr, darum hier auslösen
      if t.e then tun(w, t.e) end
      return true
    elseif wert == TOUCH_MOVE and t and not t.mein and not t.ethos then
      local dx, dy = x - t.x, y - t.y
      if t.e and t.e.liste and not t.rollt and abs(dy) > SLOP and abs(dy) > abs(dx) then t.rollt = t.e.h end   -- senkrecht über die Liste ziehen: rollen
      if t.rollt then
        local k = floor((t.unten - y) / t.rollt)
        if k ~= 0 then rollen(w, k) t.unten = t.unten - k * t.rollt end
        return true
      end
      if t.e then                                  -- der Finger darf auf dem Knopf rutschen
        if abs(dx) <= RUTSCH and abs(dy) <= RUTSCH then return true end
        t.e = nil
      end
      if t.knopf then
        if abs(dx) <= RUTSCH then return true end
        t.knopf = nil                              -- weit zur Seite: ein Wisch, wie neben dem Knopf
      end
    elseif wert == TOUCH_END and t and t.knopf and not (t.mein or t.ethos) then
      w.touch = nil
      if t.e and not t.rollt and abs(x - t.x) <= RUTSCH and abs(y - t.y) <= RUTSCH then tun(w, t.e) end
      return true                                  -- sonst öffnet Ethos sein Menü «Widget konfigurieren»
    end
  end
  if n < 2 then return false end
  local function blaettern(k)
    local neu = max(1, min(n, w.seite + k))
    if neu == w.seite then return end              -- am Rand bleibt alles stehen, auch der gewählte Flug
    w.seite = neu
    w.job, w.zeiger, w.flOben, w.flWahl = nil, nil, 0, nil
    if w.touch then w.touch.e = nil end            -- der Knopf der alten Seite zählt nicht mehr
  end
  if kat == EVT_KEY and (wert == KEY_ROTARY_RIGHT or wert == KEY_ROTARY_LEFT) then
    blaettern(wert == KEY_ROTARY_RIGHT and 1 or -1)
    return true
  end
  -- PAGE kurz: nächste Seite, lang: zurück. Am Rand geht die Taste an Ethos (nächster Bildschirm), damit niemand festhängt.
  if kat == EVT_KEY and wert == KEY_PAGE_FIRST then w.pageLang = nil return false end
  if kat == EVT_KEY and wert == KEY_PAGE_LONG then
    w.pageLang = w.seite > 1 and "lua" or "ethos"
    if w.pageLang == "ethos" then return false end
    blaettern(-1)
    return true
  end
  if kat == EVT_KEY and wert == KEY_PAGE_REPEAT then return w.pageLang == "lua" end
  if kat == EVT_KEY and wert == KEY_PAGE_BREAK then
    local lang = w.pageLang
    w.pageLang = nil
    if lang then return lang == "lua" end
    if w.seite < n then blaettern(1) return true end
    w.seite, w.job, w.zeiger, w.flOben, w.flWahl = 1, nil, nil, 0, nil   -- beim Zurückkommen wieder vorne beginnen
    return false
  end
  if kat ~= EVT_TOUCH or type(x) ~= "number" or type(y) ~= "number" then return false end
  local t = w.touch
  if wert == TOUCH_MOVE and t then
    local dx, dy = x - t.x, y - t.y
    if not t.mein and not t.ethos and abs(dx) > SLOP and abs(dx) > abs(dy) then
      if (dx < 0 and w.seite < n) or (dx > 0 and w.seite > 1) then t.mein = true else t.ethos = true end
    end
    t.dx = dx
    return t.mein == true
  end
  if wert == TOUCH_END and t then
    w.touch = nil
    if t.mein and abs(t.dx or 0) >= 50 then blaettern(t.dx < 0 and 1 or -1) end
    return t.mein == true
  end
  return false
end

function K.menue(w)
  local frisch = w.pfad == nil or w.roh
  if frisch then K.lies(w, true, true) end               -- Ethos öffnet das Menü eines neuen Widgets noch vor dem ersten wakeup
  local F, liste = SP(), {}
  local zuvor
  if w.pfad and LESEN[w.pfad] then zuvor = { gasInv = w.cfg.gasInv or false } for _, f in ipairs(F.ZAHLEN) do zuvor[f[1]] = w.cfg[f[1]] or false end for _, k in ipairs(F.KANAL) do zuvor[k] = w.cfg[k] or false end end
  local l, neu, meins, drin = dateien(), 0, w.layout, w.layout == ""
  -- Gleich nach dem Einsetzen fehlen noch Namen: höchstens 5 hier lesen, später 15, sonst reichen die 20'000 Befehle nicht. Beim nächsten Öffnen stehen alle da.
  for i = 1, min(#l, 100) do
    local id = l[i]
    local n = NAMEN[id]
    if id == meins then drin = true end
    if n == nil and (neu < (frisch and 5 or 15) or id == meins) then n, neu = nameVon(id), neu + 1 end
    liste[i] = { id, n or id }
  end
  if not drin then
    local ok, n = pcall(kopf, "layouts/" .. meins .. ".lua")
    if ok and n ~= false then liste[#liste + 1] = { meins, n or meins } end
  end
  lade("menue.lua")(w, F, liste, {
    fertig = function(eine, bleibt)                -- eine: nur diese Angabe der Alarme ist neu; bleibt: ändert keine Werte
      if not (eine or bleibt) then for x in pairs(ALLE) do if x == w or x.pfad == w.pfad then WERTE.ohneRest(x) end end end
      if zuvor and w.pfad and LESEN[w.pfad] then
        local h = HAND[w.pfad] or {}
        HAND[w.pfad] = h
        for k, x in pairs(zuvor) do if h[k] ~= nil or (w.cfg[k] or false) ~= x then h[k] = w.cfg[k] or false end end
      end
      if eine then WERTE.einzeln(w, eine) elseif w.L then WERTE.anpassen(w) end
      for x in pairs(ALLE) do                      -- die Angaben gehören zum Modell: für alle seine Widgets gleich
        if x ~= w and x.pfad == w.pfad and w.pfad then
          for _, f in ipairs(F.ZAHLEN) do x.cfg[f[1]] = w.cfg[f[1]] end
          for _, k in ipairs(F.KANAL) do x.cfg[k] = w.cfg[k] end
          x.cfg.gasInv, x.cfg.uhrN, x.cfg.grenzen, x.cfg.wahl = w.cfg.gasInv, w.cfg.uhrN, w.cfg.grenzen, w.cfg.wahl
          if x.L and eine then if x.layout == w.layout then WERTE.einzeln(x, eine) end else x.neuAn = true end   -- alle auf einmal wären zu viele Befehle
        end
      end
      dreckig(w)
    end,
    geteilt = function(werte, mal)                 -- neuer Teiler: Min, Max und Ø rechnen mit
      for x in pairs(ALLE) do if x == w or x.pfad == w.pfad then for _, id in ipairs(werte) do
        local d = x.D[id]
        if d then
          for _, k in ipairs({ "min", "max", "avg", "vorO" }) do d.m[k] = d.m[k] and d.m[k] * mal end
          for _, k in ipairs({ "summe", "l", "rest", "rest1" }) do d[k] = d[k] and d[k] * mal end
        end
      end end end
    end,
    grenzeVon = WERTE.grenzeVon, grenzeSetzen = WERTE.grenzeSetzen, meldungVon = WERTE.meldungVon, meldungSetzen = WERTE.meldungSetzen, warteSetzen = WERTE.warteSetzen, prioSetzen = WERTE.prioSetzen, wahlVon = WERTE.wahlVon,
    suchen = function()
      w.suche, w.suchJob, w.lausch = "menue", nil, {}
      for x in pairs(ALLE) do if x == w or x.pfad == w.pfad then x.leerF = {} end end
    end,
    tankVoll = function() if WERTE.zurueck(w, "tank") then dreckig(w) end end,
    auf0 = function()
      for x in pairs(ALLE) do if x == w or x.pfad == w.pfad and x.L then   -- eben ein anderes Layout gewählt: w.L fehlt kurz
        if x.mahHoch then x.dauer.mahNull = floor(x.mahHoch + 0.5) elseif x.frisch or x.cfg.mah then x.nullWunsch = true end   -- noch kein Wert: gilt ab dem ersten. Ohne eigenen Sensor gilt der Nullpunkt der anderen
        local lief = x.tu and x.tu.dreht and x.tu.gezaehlt
        WERTE.neu(x)
        if lief then x.tu.gezaehlt = true end      -- die Turbine läuft weiter: derselbe Lauf zählt nicht nochmals
        x.whAlt, x.whDa, x.dauer.whP = nil, nil, nil
        WERTE.ankerMit(x)
        WERTE.flugNull(x)
        if x.rec ~= nil and x.sg then x.SEGL.beginnt(x) elseif x.sg and x.L and x.L.equipment.glider and not x.L.equipment.dlg then x.SEGL.null(x) end
        if x.dl then WERTE.zurueck(x, "starts") end
        dreckig(x)
      end end
    end,
    layout = function(id)
      w.layout, w.L, w.leer, w.bild, w.job, w.tLade, w.seite = id, nil, nil, nil, nil, 0, 1
      w.nSort = nil                                -- das neue Layout braucht vielleicht andere Felder: Selbstgefundenes neu verteilen
      if w.pfad then                               -- das neue Layout zählt vielleicht anderes: vom Stand des Modells aus
        standUebernehmen(w, stand(w))
        if not w.gezaehlt then einsteigen(w) end
      end
      dreckig(w)
    end,
    hand = function(f)
      local bit = (f == "rssi" or f == "vfr" or f == "rxvfr") and 1 or (f == "rssi2" or f == "vfr2") and 2 or 0
      w.autoOffen, w.rssiAuto = false, w.rssiAuto & ~bit
      local ohne = false
      for _, k in ipairs(F.OHNE) do ohne = ohne or k == f end
      for x in pairs(ALLE) do                      -- steht in der Modelldatei, gilt also für alle Widgets des Modells
        if x == w or x.pfad == w.pfad then x.leerF = x.leerF or {} x.leerF[f] = w.cfg[f] == nil or nil end
        if (x == w or x.pfad == w.pfad) and (x == w or x.cfg[f] == nil) then x.ids[f], x.idVor[f], x.ersatz[f], x.selbst[f] = nil, nil, nil, nil end   -- wird gleich neu gemerkt
        -- Berechnete Sensoren ohne Kennung stehen nur einmal in der Datei (F.OHNE): alle Widgets gleich, sonst löscht das nächste Schreiben die Wahl
        if ohne and x ~= w and x.pfad == w.pfad and x.ids[f] == nil and (x.cfg[f] ~= nil or w.cfg[f] and not kennung(w.cfg[f])) then x.cfg[f], x.selbst[f], x.ersatz[f] = w.cfg[f], nil, nil end
      end
      merken(w, f)                                 -- sofort: Ohne Kennung gälte die Wahl nach einem Neustart als von der Suche gefunden
    end,
  })
end

-- Einlesen in drei Schritten, denn Ethos bricht read nach 20'000 Befehlen ab (Simulator, 25.12.2026) und hält wakeup nach 50 ms an:
-- 1. K.lese (Rückruf read): nur der Speicher des Widgets, nach w.roh. Bis Schritt 3 gehört das Widget noch ganz zum bisherigen Modell.
-- 2. vorlesen (wakeup): die Modelldatei in eine eigene Tabelle. Wird es angehalten, sieht niemand etwas Halbes.
-- 3. einsetzen (am Anfang des nächsten wakeup, kurz): alles auf einmal ins Widget.
function K.lese(w)
  local offen = w.pfad and w.dateiOffen and not w.roh and not LESEN[w.pfad]
  w.letzte = ETHOS.ausSpeicher()                       -- einsetzen merkt daran, ob genau zwischen seinem Vergleich und dem Löschen ein read kam
  w.roh, w.bereit, w.liest = w.letzte, nil, nil
  w.touch, w.L, w.tLade = nil, nil, 0
  if offen then OFFEN[w.pfad] = SP().text(w, stand(w)) end   -- noch nicht Gesichertes: falls Ethos das Widget gleich verwirft
end
local function nachbar(w, pfad) for x in pairs(ALLE) do if x ~= w and x.pfad == pfad then return x end end end
function vorlesen(w, neu, kurz)              -- kurz: im Menü zählt jeder Befehl, die Sätze hält schon ein anderes Widget
  collectgarbage()                                 -- eben gelöschte Widgets zählen nicht mehr mit
  local F, n = SP(), { letzte = w.letzte }
  local ziel, roh = F.pfad(), w.roh
  n.da, n.fehler = F.lies(n, neu and roh == nil, OFFEN[ziel], roh, kurz and nachbar(w, ziel) ~= nil)
  n.roh, n.neu = roh, neu and roh == nil
  return n
end
function einsetzen(w, n, F)
  -- Alles entsteht in n, das Widget bleibt solange ganz beim bisherigen Modell. ich: kommt das Menü oder ein neues read dazwischen, hört dieser Lauf auf.
  local vor, pfad, ich = w.pfad, n.pfad, {}
  w.liest, w.touch, w.L = ich, nil, nil
  local mit = nachbar(w, pfad)                     -- läuft schon ein Widget dieses Modells, ist sein Stand neuer als die Datei
  if n.fehler and not mit and not LESEN[pfad] then LESEN[pfad], VON[pfad] = true, n.roh and n.roh.mp melde("Modelldatei lesen", pfad)
  elseif not n.fehler and not mit then LESEN[pfad], NACH[pfad], VON[pfad] = nil, nil, nil end
  -- jedes Widget darf andere Sensoren haben: eigener Satz unter der eigenen Nummer, alle Widgets schreiben alle Sätze
  local nr, neuStand = n.nr, nil
  if mit then
    local S, voll = mit.saetze, {}
    for x in pairs(ALLE) do if x ~= w and x.pfad == pfad and x.nr then voll[x.nr] = true end end
    if nr == nil or nr > F.WIDGETS or voll[nr] then nr = 1 while voll[nr] and nr < F.WIDGETS do nr = nr + 1 end end
    n.nrNeu = nr ~= n.nr or nil
    if n.neu or n.nrNeu or S[nr] == nil then
      local x = { ids = {}, ersatz = {}, selbst = {} }
      for f, k in pairs(mit.ids) do x.ids[f] = k end
      for f in pairs(mit.selbst) do x.selbst[f] = true end
      S[nr] = x
    end
    n.saetze = S
    for _, f in ipairs(F.ZAHLEN) do n.cfg[f[1]] = mit.cfg[f[1]] end   -- im Menü eben geändert und vielleicht noch nicht auf der Karte
    for _, k in ipairs(F.KANAL) do n.cfg[k] = mit.cfg[k] end
    n.cfg.gasInv, n.cfg.uhrN, n.cfg.grenzen, n.cfg.wahl, n.leerF = mit.cfg.gasInv, mit.cfg.uhrN, mit.cfg.grenzen, mit.cfg.wahl, {}
    for f in pairs(mit.leerF or {}) do n.leerF[f] = true end
    n.herkunft, n.listeVon, n.geholt = mit.herkunft, mit.listeVon, nil
    standUebernehmen(n, stand(mit))
  else
    nr = nr or 1
    for k, x in pairs(HAND[pfad] or {}) do n.cfg[k] = x or nil end   -- vor dem Modellwechsel gestellt und noch nicht in der Datei
    n.saetze[nr] = n.saetze[nr] or { ids = {}, ersatz = {}, selbst = {} }
    n.gelesen, neuStand = {}, {}
    for k, v in pairs(n.dauer) do n.gelesen[k], neuStand[k] = v, v end
    if nachbar(w, pfad) then return einsetzen(w, n, F) end   -- eben kam ein zweites dazu: mit ihm nochmals
  end
  local x, offen = n.saetze[nr], OFFEN[pfad] ~= nil or LESEN[pfad] ~= nil or HAND[pfad] ~= nil or n.geholt ~= nil or DEFEKT[pfad] ~= nil
  if w.liest ~= ich then return end
  if neuStand then STAND[pfad] = neuStand end
  w.pfad = nil                                     -- ohne Pfad sehen die anderen Widgets es nicht; er kommt als Letztes
  w.cfg, w.layout, w.rssiAuto, w.turbDa, w.leerF, w.saetze, w.nr, w.nrNeu, w.idVor = n.cfg, n.layout, n.rssiAuto, n.turbDa, n.leerF, n.saetze, nr, n.nrNeu, {}
  w.ids, w.ersatz, w.selbst, w.dauer, w.gelesen, w.dateiOffen, w.autoOffen, w.nAuto, w.tAuto = x.ids, x.ersatz, x.selbst, n.dauer, n.gelesen, offen, not n.da, 0, 0
  w.mp, w.herkunft, w.listeVon = n.mp, n.herkunft, n.listeVon
  w.phasen, w.modellN, w.phasenL, w.tPhasen = n.phasen, n.modellN, nil, nil
  w.pfad = pfad
  if not LESEN[pfad] then HAND[pfad] = nil end     -- steht jetzt im Widget und kommt mit ihm in die Datei
  for p in pairs(STAND) do if p ~= pfad and not nachbar(w, p) then STAND[p], EREIGNIS[p] = nil, nil end end
  if w.fehler == "Datei schreiben" and not offen then w.fehler = nil end   -- gehörte zum vorigen Modell, ein anderes Widget hat es gesichert
  einsteigen(w)
  w.um, w.halt, w.aus, w.da, w.holen = {}, {}, {}, {}, true
  w.L, w.leer, w.bild, w.job, w.tLade, w.meldung, w.bildListe = nil, nil, nil, nil, 0, nil, nil
  if w.fl and (FLUG.offen(w.fl) or w.fl.neu) and vor ~= w.pfad then w.flRest = w.flRest or {} w.flRest[#w.flRest + 1] = w.fl end   -- gesichert wird im wakeup
  if vor ~= w.pfad then
    w.fl, w.flHalt = nil, nil
    w.tu, w.anlegen, w.anJob, w.hinweis, w.suche, w.suchJob = nil, nil, nil, nil, nil, nil
    w.nSens, w.sensL, w.tFehlt, w.nSort, w.nKand, w.nListe = nil, nil, nil, nil, nil, nil
    w.D, w.mahHoch, w.tFall, w.tTeleWeg, w.zN, w.zT, w.seite = {}, nil, nil, nil, nil, nil, 1
    w.hStart, w.tTeleDa, w.boden, w.prozJetzt = nil, nil, nil, nil
    w.mahPlus, w.rohFall, w.mahRueck, w.uA, w.uB, w.uJetzt, w.tLast, w.uZuletzt, w.mahSens, w.tMahR, w.tSprung, w.mahRoh, w.mahSpr = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
    w.tMah, w.tMahDa, w.mahWeg, w.mahAus, w.tLauf, w.uRuhe, w.hBoden, w.frisch, w.ruhte, w.frage, w.gibtGas, w.tStrom = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
    w.z2N, w.z2T, w.falsch2, w.weg2, w.tWeg2, w.tZahl2 = nil, nil, nil, nil, nil, nil
    w.unterwegs, w.tMot, w.motS, w.lage, w.tAus, w.ausfall, w.regWeg, w.sicher = nil, nil, nil, nil, nil
    w.tGas, w.mahTakt, w.vorPause, w.pruefU, w.nullWunsch, w.mahDatei, w.volDatei, w.tMahDatei, w.liefVor, w.frH, w.frLauf, w.tLeer, w.stromlos = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
    w.tUweg, w.tUneu, w.imFlug = nil, nil, nil
    w.whAlt, w.whDa, w.nullM, w.mahZeigt = nil, nil, nil, nil
    if w.dlg then pcall(function() w.dlg.d:close() end) w.dlg = nil end
    w.hGps, w.gpsH, w.hFort, w.hFrag, w.liegtH, w.neuWunsch, w.hArt = nil, nil, nil, nil, nil, nil, nil
    w.sg, w.dl, w.he, w.gs, w.gp, w.anVor, w.phaseAlt = nil, nil, nil, nil, nil, nil, nil
    WERTE.neu(w)
  end
  w.bereit, w.liest = nil, nil
  if n.geholt or F.pfadFehlt(n) then dreckig(w) end   -- damit Ethos den neuen Pfad gleich speichert, siehe K.schreibe
  w.altWeg = n.geholt
  if mit then w.fremd = mit.fremd else w.fremd = n.fremd end
  w.mpAlt = (n.geholt or mit and mit.mpAlt) and n.roh and n.roh.mp or nil   -- bis die neue Datei auf der Karte ist, behält Ethos den bisherigen Pfad
  if w.altDlg then if w.altDlg.d then pcall(function() w.altDlg.d:close() end) end w.altDlg = nil end
  -- Frisch eingesetztes Widget, aber zu diesem Modellnamen gibt es schon Zahlen oder Flüge: gehören sie wirklich zu diesem Modell? (altFrage)
  local r, c = n.roh, n.cfg
  local da = c.gasInv or c.uhrN or c.grenzen or c.wahl or next(n.leerF or {}) or (n.dauer.fluege or 0) > 0
  for _, f in ipairs(F.ZAHLEN) do da = da or (c[f[1]] or f[2]) ~= f[2] end   -- f[2]: Grundwert
  for _, k in ipairs(F.KANAL) do da = da or c[k] ~= nil end
  if da and not mit and not n.geholt and (n.fragt or r == nil or r.layout == nil and not r.da and (r.fmt or 0) == 0) then
    local v = { cfg = {}, grenzen = {}, wahl = {}, leer = {} }
    for f in pairs(n.leerF or {}) do v.leer[f] = true end
    for k, x in pairs(c) do v.cfg[k] = x end
    for k, x in pairs(c.grenzen or {}) do v.grenzen[k] = x end
    for k, x in pairs(c.wahl or {}) do v.wahl[k] = x end
    if not n.fragt then w.dateiOffen = true end    -- die offene Frage übersteht so auch das Ausschalten
    w.altDa = { mah = c.kapaz or 0, fl = n.dauer.fluege or 0, t = 0, vor = v }
  else w.altDa = nil end
  w.fragt = w.altDa ~= nil or mit and mit.fragt or nil
  if w.roh == n.roh then w.roh = nil end           -- sonst kam inzwischen ein neues read
  if w.letzte ~= n.letzte then w.roh = w.letzte end
end
-- Alles auf einmal: für das Menü, das Ethos vor dem ersten wakeup öffnen kann. neu: ohne den Speicher von Ethos, ausser read hat ihn schon geholt
function K.lies(w, neu, kurz)
  if w.pfad and w.dateiOffen and not w.roh and not LESEN[w.pfad] then OFFEN[w.pfad] = SP().text(w, stand(w)) end   -- noch nicht Gesichertes des vorigen Modells
  einsetzen(w, vorlesen(w, neu, kurz), SP())
end
function K.schreibe(w)
  if w.pfad == nil or w.roh then                   -- noch nicht eingelesen: nur zurückgeben, was in Ethos stand; die Datei bleibt, wie sie ist
    local r = w.roh or { cfg = {} }
    ETHOS.schreibe(r)
    w.tGeschr = os.clock()
    if w.pfad and w.dateiOffen and not LESEN[w.pfad] then speichern(w, os.clock(), true) end   -- noch vom vorigen Modell
    return
  end
  local weg = ETHOS.schreibe(w, VON[w.pfad] or w.mpAlt)                     -- zuerst der Speicher von Ethos: der geht nur hier, die Dateien auch später
  if LESEN[w.pfad] then return end                 -- Nachlesen ist zu viel für write, das macht der wakeup
  if w.herkunft and not w.mpAlt then w.tGeschr = os.clock() end
  local fremd = next(OFFEN)
  w.lang = 0
  for _ = 1, 2 do                                  -- zuerst kommt, was von einem verlassenen Modell noch offen ist; klemmt die Karte, übernimmt der wakeup
    local now = os.clock()
    if next(OFFEN) or w.dateiOffen and now >= (w.tDatei or 0) - 2 then speichern(w, now, true) end
    if (w.tOffen or 0) > now then break end
  end
  -- Auch die Flugliste, wenn sie wartet oder ihr Schreiben gerade angehalten ist: Danach kann die Funke aus sein. Die Modelldatei
  -- kostet rund 1,6 Befehle je Zeichen. Reicht es zusammen nicht unter 16'000, macht die Liste der wakeup.
  local B = w.fl
  if B and FLUG and not fremd and not B.unlesbar and (FLUG.offen(B) or B.neu) and (w.tOffen or 0) <= os.clock() + 1 then   -- 1 s: jemand schrieb gerade; länger: die Karte klemmt
    if w.lang * 1.6 + FLUG.aufwand(B) < 16000 then FLUG.sichern(B, SP(), true) end
  end
  if weg and weg > 0 and w.L then
    melde("Speicher von Ethos", "voll, " .. weg .. " Sensoren nicht gespeichert")
    hinweis(w, weg .. " Sensoren zu viel zum Speichern", weg .. " sensors too many to save")
  end
end

return K
