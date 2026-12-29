-- Lua Studio: Messwerte lesen und rechnen. Übernommen aus Electric 0.15.1 (kern.lua): Prüfung jeder Quelle, Zellen,
-- Akku %, Verbrauch ab null, Empfang, Flugzeit. Ergebnis ist w.D[Kennung] = { x, m = { min, max, avg }, … } mit den
-- Kennungen des Studios. x = nil heisst «kein Wert».
local M = {}
local floor, max, min, abs = math.floor, math.max, math.min, math.abs

local LUECKE_S = 3.0     -- s: kurzer Aussetzer
local LUFT_S = 180        -- s: so lange darf der Empfang in der Luft fehlen, ohne dass ein neuer Flug beginnt
local SEGELN_S = 1800     -- s: dasselbe bei Segler und DLG
local PAUSE_S = 1800      -- s: stand das Lua im Flug so lange still (Menü), zählt die Zeit trotzdem
local SPRUNG_MAH = 200    -- mAh: mehr auf einmal ist ein Ausreisser oder eine lange Lücke
local AKKU_WEG_S = 30    -- s: so lange ohne Telemetrie gilt als Akkuwechsel
local GROSS = 1e7
local BEREICH = { uGes = { 0, 200 }, strom = { -20, 2000 }, mah = { 0, 5e6 }, proz = { 0, 100 }, rpm = { 0, 500000 },
  temp = { -60, 300 }, bec = { 0, 30 }, bec2 = { 0, 30 }, hoehe = { -1000, 20000 }, vario = { -200, 200 }, speed = { 0, 1500 },
  tEgt = { -60, 1300 }, rssi = { -150, 150 }, rssi2 = { -150, 150 }, lq = { 0, 100 }, vfr = { 0, 100 }, vfr2 = { 0, 100 }, rxvfr = { 0, 100 } }
-- Kennlinie Ruhespannung je Zelle -> Akku % je Akkuart (LiPo, LiHV, LiFe, Li-Ion, NiMH)
local KENNLINIE = {
  { 3.30, 0, 3.60, 8, 3.70, 20, 3.75, 35, 3.80, 50, 3.85, 60, 3.90, 70, 4.00, 82, 4.10, 93, 4.20, 100 },
  { 3.30, 0, 3.60, 8, 3.70, 18, 3.78, 35, 3.85, 50, 3.92, 62, 4.00, 72, 4.10, 84, 4.25, 95, 4.35, 100 },
  { 2.80, 0, 3.00, 5, 3.20, 15, 3.25, 30, 3.28, 50, 3.30, 70, 3.33, 90, 3.40, 98, 3.60, 100 },
  { 2.80, 0, 3.20, 8, 3.40, 25, 3.60, 45, 3.70, 55, 3.80, 65, 3.90, 75, 4.00, 85, 4.10, 94, 4.20, 100 },
  { 1.00, 0, 1.10, 8, 1.18, 25, 1.22, 50, 1.26, 70, 1.30, 85, 1.35, 95, 1.40, 100 },
}
-- Bereich je Zelle: leer, voll, Säule von bis
local ZELLE = { { 3.3, 4.2, 3, 4.2 }, { 3.3, 4.35, 3, 4.35 }, { 2.8, 3.6, 2.5, 3.6 }, { 2.8, 4.2, 2.5, 4.2 }, { 1, 1.4, 0.9, 1.45 } }
-- Mehr hat eine Zelle nie, auch frisch geladen und bei ungenauem Sensor (LiPo bis LiHV): Dann stimmt die Zellenzahl oder die Akkuart nicht
-- 4 % über der vollen Zelle: So viel zeigen Regler und Spannungssensoren gelegentlich zu viel an
local HOECHST = { 4.42, 4.54, 3.8, 4.4, 1.6 }
local function zuHoch(u, typ, kenn) return u ~= nil and u > max(HOECHST[typ] or 4.42, type(kenn) == "table" and (kenn[#kenn - 1] or 0) * 1.045 or 0) end
local function klammer(x, a, b) return max(a, min(b, x)) end
local function gut(v)
  if type(v) ~= "number" or v ~= v or v > GROSS or v < -GROSS then return nil end
  return v
end
M.gut = gut
-- Gelöschter Telemetriesensor (gemessen 26.2): die Quelle heisst «---» und liefert 0
local function geloescht(q)
  local ok, n = pcall(q.name, q)
  return ok and n == "---"
end
local function zahl(q, opt)
  if q == nil then return nil end
  local ok, v
  if opt ~= nil then ok, v = pcall(q.value, q, { options = opt }) else ok, v = pcall(q.value, q) end
  if not ok then return nil end
  v = gut(v)
  if v == 0 and geloescht(q) then return nil end
  return v
end
M.zahl = zahl
-- Ausgefallener Sensor: Ethos lässt den letzten Wert stehen und meldet nach etwa 5 s state() == false (gemessen 26.2.0)
local function ausgefallen(q)
  local ok, s = pcall(q.state, q)
  if not ok or s ~= false or CATEGORY_TELEMETRY_SENSOR == nil then return false end
  local okK, k = pcall(q.category, q)
  return okK and k == CATEGORY_TELEMETRY_SENSOR
end
for i = 1, 5 do BEREICH["cht" .. i] = { -60, 1300 } end
for i = 1, 8 do BEREICH["kanal" .. i] = { -50, 500 } end
for k, b in pairs({ druck = { -100, 5000 }, ecuV = { 0, 40 }, impulse = { 0, 1e7 }, fluss = { 0, 10000 }, pid = { 0, 20 }, rate = { 0, 20 }, kopf = { 0, 50000 }, rx2 = { 0, 100 }, rssiX = { -150, 150 }, trip = { 0, 1e5 }, gpsSat = { 0, 60 }, gpsKurs = { -180, 360 } }) do BEREICH[k] = b end
local UM = {}
for _, e in ipairs({ { "temp", "UNIT_FAHRENHEIT", 5 / 9, -160 / 9 }, { "tEgt", "UNIT_FAHRENHEIT", 5 / 9, -160 / 9 }, { "tStatus", "UNIT_FAHRENHEIT", 5 / 9, -160 / 9 }, { "hoehe", "UNIT_FOOT", 0.3048 },
  { "strom", "UNIT_MILLIAMPERE", 0.001 }, { "uGes", "UNIT_MILLIVOLT", 0.001 }, { "bec", "UNIT_MILLIVOLT", 0.001 }, { "bec2", "UNIT_MILLIVOLT", 0.001 }, { "ecuV", "UNIT_MILLIVOLT", 0.001 },
  { "vario", "UNIT_FOOT_PER_SECOND", 0.3048 }, { "vario", "UNIT_FOOT_PER_MINUTE", 0.00508 }, { "vario", "UNIT_KNOT", 0.514444 },
  { "vario", "UNIT_MILE_PER_HOUR", 0.44704 }, { "vario", "UNIT_KILOMETER_PER_HOUR", 1 / 3.6 },
  { "speed", "UNIT_METER_PER_SECOND", 3.6 }, { "speed", "UNIT_KNOT", 1.852 }, { "speed", "UNIT_MILE_PER_HOUR", 1.609344 },
  { "speed", "UNIT_FOOT_PER_SECOND", 1.09728 }, { "speed", "UNIT_FOOT_PER_MINUTE", 0.018288 },
  { "trip", "UNIT_METER", 0.001 }, { "trip", "UNIT_FOOT", 0.0003048 }, { "trip", "UNIT_MILE", 1.609344 }, { "trip", "UNIT_NAUTICAL_MILE", 1.852 }, { "trip", "UNIT_CENTIMETER", 0.00001 },
  { "hoehe", "UNIT_CENTIMETER", 0.01 }, { "hoehe", "UNIT_KILOMETER", 1000 }, { "hoehe", "UNIT_MILE", 1609.344 }, { "hoehe", "UNIT_NAUTICAL_MILE", 1852 }, { "vario", "UNIT_CENTIMETER_PER_SECOND", 0.01 }, { "vario", "UNIT_METER_PER_MINUTE", 1 / 60 },
  { "speed", "UNIT_CENTIMETER_PER_SECOND", 0.036 }, { "speed", "UNIT_METER_PER_MINUTE", 0.06 }, { "mah", "UNIT_AMPERE_HOUR", 1000 },
  { "druck", "UNIT_PSI", 0.0689476 }, { "druck", "UNIT_KPA", 0.01 }, { "druck", "UNIT_PA", 0.00001 }, { "druck", "UNIT_MPA", 10 },
  { "tStrom", "UNIT_MILLIAMPERE", 0.001 }, { "kanal1", "UNIT_MILLIAMPERE", 0.001 }, { "tEcu", "UNIT_MILLIVOLT", 0.001 }, { "tPumpe", "UNIT_MILLIVOLT", 0.001 } }) do
  local k = _ENV[e[2]]
  if k ~= nil then
    UM[e[1]] = UM[e[1]] or {}
    UM[e[1]][k] = { e[3], e[4] or 0 }
  end
end
for i = 1, 5 do UM["cht" .. i] = UM.temp end
for i = 2, 8 do UM["kanal" .. i] = UM.kanal1 end
-- Einheit, die am Sender eingestellt ist (Grad F, Fuss, Knoten …), auf jene des Studios umrechnen; alle 2 s nachsehen
local function umgerechnet(w, feld, q, x, now)
  if x == nil then return nil end
  local e = w.um[feld]
  if e == nil or e.q ~= q or now - e.t >= 2 then
    e = e or {}
    w.um[feld] = e
    local ok, u = pcall(q.unit, q)
    e.q, e.t, e.f = q, now, ok and u ~= nil and UM[feld] and UM[feld][u] or nil
  end
  if e.f then return x * e.f[1] + e.f[2] end
  return x
end
-- Letzter Wert über einen kurzen Aussetzer hinweg (nur für Entscheide, nie für Anzeige und Alarm)
local function halte(w, k, x, now)
  local h = w.halt[k]
  if x ~= nil then
    if h then h[1], h[2] = x, now else w.halt[k] = { x, now } end
    return x
  end
  if h and now - h[2] < LUECKE_S then return h[1] end
  return nil
end
local function grenzen(q)
  local ok1, lo = pcall(q.minimum, q)
  local ok2, hi = pcall(q.maximum, q)
  lo, hi = ok1 and gut(lo), ok2 and gut(hi)
  if lo and hi and hi > lo then return lo, hi end
  return -1024, 1024
end
local SCHALTERART = {}
for _, k in ipairs({ "CATEGORY_SWITCH_POSITION", "CATEGORY_LOGIC_SWITCH", "CATEGORY_FUNCTION_SWITCH", "CATEGORY_ALWAYS_ON" }) do   -- «EIN»: state ist wahr, value aber 0
  if _ENV[k] ~= nil then SCHALTERART[_ENV[k]] = true end
end
-- Schalterstellung an? nil = keine Quelle
local function aktiv(q)
  if q == nil then return nil end
  local okK, kat = pcall(q.category, q)
  if okK and kat ~= nil and SCHALTERART[kat] and type(q.state) == "function" then
    local okS, s = pcall(q.state, q)
    if okS and type(s) == "boolean" then return s end
    if okS and type(s) == "number" and s == s then return s ~= 0 end
  end
  local v = zahl(q)
  if v == nil then return nil end
  local lo, hi = grenzen(q)
  return v > (lo + hi) / 2
end
local function zelleProzent(u, k)                  -- k: Akkuart oder eigene Tabelle
  k = type(k) == "table" and k or KENNLINIE[k] or KENNLINIE[1]
  if u <= k[1] then return 0 end
  for i = 3, #k, 2 do
    if u <= k[i] then return k[i - 1] + (k[i + 1] - k[i - 1]) * (u - k[i - 2]) / (k[i] - k[i - 2]) end
  end
  return 100
end
-- Zellen eines Zellensensors in die Liste z lesen, Rückgabe Anzahl. Ein reiner Spannungssensor liefert auf jede Abfrage
-- die Gesamtspannung und zählt nicht.
local function liesZellen(q, z)
  for i = #z, 1, -1 do z[i] = nil end
  if q == nil or OPTION_CELL_COUNT == nil or OPTION_CELL_INDEX == nil or ausgefallen(q) then return 0 end
  local n = zahl(q, OPTION_CELL_COUNT)
  if n == nil or n < 1 or n ~= floor(n) or n > 14 then return 0 end
  local ges = n > 1 and zahl(q) or nil
  local gleich = ges ~= nil and ges > 0.5
  for i = 1, n do
    local ok, opt = pcall(OPTION_CELL_INDEX, i)
    local u = ok and zahl(q, opt) or nil
    if u == nil or u > 5 or u < 0 then gleich = true break end
    z[i] = u
    if u ~= ges then gleich = false end
  end
  if gleich then
    for i = #z, 1, -1 do z[i] = nil end
    return 0
  end
  return #z
end
local function spanne(z)
  local lo, hi, s = nil, nil, 0
  for _, u in ipairs(z) do
    s = s + u
    if lo == nil or u < lo then lo = u end
    if hi == nil or u > hi then hi = u end
  end
  return lo, hi, s
end

-- Timer von Ethos: Nummer 1 = der erste. Rückgabe Sekunden, nil = keiner gewählt oder gelöscht
function M.timer(nr, was)
  if not nr or nr < 1 or not model.getTimer then return nil end
  local ok, t = pcall(model.getTimer, nr - 1)
  if not ok or t == nil then return nil end
  local ok2, x = pcall(t[was or "value"], t)
  return ok2 and x or nil
end
-- Welcher Timer die Stoppuhr ist: Nummer, Name und wie viele es gab. Wird davor einer gelöscht, rücken die Nummern nach, dann gilt der Name.
-- Gleich viele und der Name fehlt: umbenannt. nil = keiner gewählt oder gelöscht.
function M.timerNr(w)
  local c = w.cfg
  local nr, n, zahl = c.uhr or 0, c.uhrN, 0
  if nr < 1 then return nil end
  local da = M.timer(nr, "name")
  if n ~= nil and da == n then                     -- kam einer dazu oder ging einer weg, gilt ab jetzt die neue Anzahl
    local z = c.uhrZ or 0
    if z > 0 and (M.timer(z, "name") == nil or M.timer(z + 1, "name") ~= nil) then
      z = nr
      while z < 32 and M.timer(z + 1, "name") do z = z + 1 end
      if z ~= c.uhrZ then c.uhrZ, w.dateiOffen = z, true end
    end
    return nr
  end
  local tief, hoch                                 -- der nächste mit diesem Namen, zuerst davor
  for i = 1, 32 do
    local x = M.timer(i, "name")
    if x == nil then break end
    zahl = i
    if n ~= nil and x == n then if i <= nr then tief = i else hoch = hoch or i end end
  end
  local neu = tief or hoch or (n == nil or zahl == c.uhrZ) and da and nr or nil
  if neu and (neu ~= nr or zahl == c.uhrZ and (da ~= "" and da or nil) ~= n) then
    local x = M.timer(neu, "name")
    c.uhr, c.uhrN, c.uhrZ, w.dateiOffen = neu, x ~= "" and x or nil, zahl, true
  end
  return neu
end
function M.telemetrie(w)
  local q = w.qTele
  if q == nil then return true end
  local ok, v = pcall(q.value, q)
  if ok and type(v) == "number" then return v > 0 end
  if ok and type(v) == "boolean" then return v end
  return true
end

-- Im Menü ein anderer Sensor oder andere Angaben: der graue letzte Wert gilt nicht mehr
function M.ohneRest(w) for _, d in pairs(w.D) do d.rest, d.rest1, d.restL, d.restL1 = nil, nil, nil, nil end end

-- Alles neu: Min/Max/Ø, Verlauf, Flugzeit, Akku-Rechnung (neuer Akku oder Knopf «Auf 0»)
function M.neu(w)
  for _, d in pairs(w.D) do d.m, d.n, d.summe, d.l, d.vorX, d.vorN, d.verlauf = {}, 0, 0, nil, nil, nil, d.verlauf and {} or nil d.rest, d.rest1, d.restL, d.restL1, d.warte = nil, nil, nil, nil, nil end
  w.mahStill, w.mahFalte, w.mahDa = 0, 0, nil
  w.mahVor, w.mahBis, w.flugW, w.flugAb, w.oeAus, w.ruheProz, w.whAb = nil, nil, nil, nil, nil, nil, nil   -- whAb: Wh bei Flugbeginn, nil = 0
  w.anker, w.ankerAlt, w.tRuhe, w.wh, w.zVoll, w.zeit, w.gezaehlt, w.zFalsch, w.zGes = nil, nil, nil, 0, nil, 0, nil, nil, nil
  w.neuA = (w.neuA or 0) + 1                        -- neuer Akku (alarm.lua), neuS zählt auch die Flüge
  w.neuS, w.anWeg, w.leistVor, w.vorstart, w.start, w.geflogen = (w.neuS or 0) + 1, nil, nil, nil, nil, nil
  if w.gs then w.gs.flug, w.gs.lz = 0, 0 end
  if w.gp then w.gp.trip, w.gp.vorT, w.gp.tSich = 0, nil, w.gp.tSich and -99 end   -- im Flug gleich sichern, sonst käme der alte Trip nach einem Neustart zurück
  if w.sg and w.L and not w.L.equipment.glider then w.sg.letzt = w.sg.f end   -- ohne Segler gehört die höchste Höhe zum Akku
  if w.tu then w.tu.absch, w.tu.zeit, w.tu.vorher, w.tu.gezaehlt, w.tu.tZaehl, w.tu.lief = nil, 0, 0, nil, nil, nil end
end
local function sekunden()
  local ok, u = pcall(os.time)
  return ok and type(u) == "number" and floor(u) % 1000000 or nil
end
-- Akkuart, Zellenzahl und Tabelle als Zahl: Mit ihnen entstand der Startwert für Akku % in der Modelldatei
local function ankerArt(A)
  local n = 0
  for _, x in ipairs(type(A.kenn) == "table" and A.kenn or {}) do n = (n * 7 + floor(x * 100 + 0.5)) % 9000 end
  return n * 1000 + A.typ * 100 + (A.zellen or 0)
end
-- Der Startwert für Akku % kommt in die Modelldatei: startet die Funke im Flug neu, geht die Rechnung dort weiter
local function ankerMerken(w)
  local a, d = w.anker, w.dauer
  if a and a[2] and w.mahHoch and not w.ankerAlt then d.ankP, d.ankM, w.dateiOffen = floor(a[1] * 10 + 0.5), max(0, floor((d.mahNull or 0) + a[2] + 0.5)), true end
end
-- Verbrauch, den der mAh-Sensor verpasst hat, geht in den Startwert ein: so übersteht er Pausen und einen Neustart der Funke, und ein
-- neuer Startwert löst ihn ab. n negativ: zurücknehmen, der Sensor hat seinen Teil selbst nachgeholt
local function falte(w, n)
  if w.A.kapaz <= 0 or n == 0 then return end
  local a, d = w.anker, w.dauer
  if a == nil then a = { 100, 0 } w.anker, w.ankerAlt = a, true end   -- noch nie in Ruhe gemessen: das holt die nächste Ruhe nach
  a[1] = a[1] - n / w.A.kapaz * 100
  if w.mahHoch then d.ankP, d.ankM, w.dateiOffen = max(0, floor(a[1] * 10 + 0.5)), max(0, floor((d.mahNull or 0) + (a[2] or 0) + 0.5)), true end
end
local function ankerHolen(w, roh, laeuft)
  local d = w.dauer
  if w.anker or not (d.ankP and d.ankM) or w.ankGelesen then return end
  -- Zähler tot: läuft der Motor gleich nach dem Einschalten der Funke, ist es derselbe Akku
  if laeuft and w.ruheProz == nil and roh >= d.ankM and roh < d.ankM + 10 then w.anker = { min(100, d.ankP / 10), roh - (d.mahNull or 0) } end
  w.ankGelesen = true
  -- nur wenn der Zähler seither weitergelaufen ist: ein neuer Akku beginnt bei 0. In Ruhe wird ohnehin neu gemessen.
  if roh >= d.ankM + 10 then w.anker, w.ankerAlt = { min(100, d.ankP / 10), d.ankM - (d.mahNull or 0) }, nil end
end

-- «Auf 0», bevor die Landung feststeht (Segler, DLG): die gemerkte Zeit des Aufsetzens gilt nicht mehr. Ruht es schon am Boden, ist es gelandet
function M.flugNull(w)
  for _, t in ipairs({ w.sg or {}, w.dl or {} }) do
    local f = t.f
    if f then
      f.zeitB, f.lZ, f.tRuhe, f.landT, f.auf0, t.merk = 0, 0, 0, f.landT and 0, true, true
      f.bZ, f.lueV = 0, nil
      if f.ruhig > 0 then f.ruhig = 10 end         -- reicht für RUHIG_S in segler.lua und dlg.lua
    end
  end
end

-- Akku % nach «Auf 0»: vom bisherigen Stand weiter, bis die Ruhespannung neu gemessen ist (sonst stünden plötzlich 100 % da)
function M.ankerMit(w)
  local p = w.prozJetzt
  w.anker, w.ankerAlt, w.tRuhe, w.mahStill, w.mahFalte = p and { p, 0 } or nil, p and true or nil, nil, 0, 0
  w.mahDa = 0                                     -- auch wenn der mAh-Sensor gerade fehlt, geht es von hier weiter
end
-- Neuer Flug mit demselben Akku: der mAh-Zähler läuft weiter, also auch Wh, Zellenzahl und der Startwert für Akku % samt seinem mAh-Stand
local function gleicherAkku(w)
  local wh, a, alt, t, z, f, s, n = w.wh, w.anker, w.ankerAlt, w.tRuhe, w.zVoll, w.mahFalte, w.mahStill, w.neuA
  M.neu(w)
  w.neuA = n
  w.wh, w.whAb, w.anker, w.ankerAlt, w.tRuhe, w.zVoll, w.mahFalte, w.mahStill = wh, wh, a, alt, t, z, f, s
end
-- Knopf einer Kachel: «mah» setzt den Verbrauch auf 0, «tank» meldet den Tank als voll. Flugzeit und die übrigen Min/Max bleiben.
-- Rückgabe false = kein Sensor, nichts gemacht
local einzeln
function M.zurueck(w, was)
  -- gilt für das Modell, also auch für seine anderen Widgets
  for x in pairs(w.alle or {}) do if x ~= w and x.pfad == w.pfad and x.L and einzeln(x, was) then x.dateiOffen = true end end
  return einzeln(w, was)
end
function einzeln(w, was)
  if was == "tank" then
    if w.gs and w.tu then w.GAS.voll(w) end          -- beide Antriebe: beide Tanks
    if w.tu then return w.TURB.voll(w) end         -- false, Grund
    if w.gs then return w.GAS.voll(w) end
    return false
  end
  if was == "pilot" then return w.gp ~= nil and w.GPS.hier(w) end
  if was == "trip" then return w.gp ~= nil and w.GPS.tripNull(w) end
  if was == "starts" then
    w.dauer.starts, w.dauer.wurfBest = 0, 0
    if w.dl then w.dl.wurf = nil end
    for _, id in ipairs({ "launches", "launchBest", "launchHeight" }) do local d = w.D[id] if d then d.m, d.n, d.summe, d.l, d.rest, d.rest1 = {}, 0, 0, nil, nil, nil end end
    return true
  end
  if w.tSprung and w.mahRoh then w.mahHoch, w.tSprung = w.mahRoh, nil end   -- ein Sprung wird eben geprüft: der Knopf meint den neuen Stand
  if w.mahHoch == nil and w.frisch then w.nullWunsch = true return true end   -- gleich nach dem Einschalten: gilt, sobald der Stand da ist
  if w.mahHoch == nil then return false end
  if w.gezaehlt then w.mahVor = (w.mahVor or 0) + max(0, w.mahHoch - max(w.dauer.mahNull or 0, w.mahPlus or 0)) end   -- nur im laufenden Flug
  w.dauer.mahNull = floor(w.mahHoch + 0.5)
  if w.fl then w.fl.merk = true end                -- die mAh davor gleich mit sichern, falls die Funke neu startet
  M.ankerMit(w)
  for _, id in ipairs({ "usedMah", "usedPct" }) do local d = w.D[id] if d then d.m, d.n, d.summe, d.l, d.rest, d.rest1 = {}, 0, 0, nil, nil, nil end end
  return true
end

-- Angaben des Menüs zu Akku 1 und 2. Es gelten nur jene, nach denen es bei diesem Layout auch fragt: eine früher gestellte wirkte sonst unsichtbar.
local function akkus(w)
  local e, c, L = w.L and w.L.equipment or {}, w.cfg, w.L or {}
  local art, zahl, art2, zahl2 = c.akkuart or 0, c.zellenzahl or 0, c.akkuart2 or 0, c.zellenzahl2 or 0
  if e.onePack then art = 0 if e.cells then zahl = 0 end end
  if not L.second then art2, zahl2 = 0, 0 end      -- ältere Layouts haben keine Grenzen je Akkuart für Akku 2
  return art, zahl, art2, zahl2
end
-- Ausrüstung: Angabe des Modells im Menü, sonst jene des Studios
function M.ausruestung(w)
  local e, c, V = w.L and w.L.equipment or {}, w.cfg, w.L and w.L.values or {}
  local art, zahl, art2, zahl2 = akkus(w)
  -- Eigene Tabelle Zellenspannung -> % vom PC: sie gehört zu dessen Akkuart. prozArt: 1 automatisch, 2 Sensor, 3 Verbrauch, 4 Zellenspannung
  local vom, typ2, zellen2 = e.type or 1, art2 > 0 and art2 or e.type2 or nil, zahl2 > 0 and zahl2 or e.cells2 or nil
  local typ, eigen = art > 0 and art or vom, type(e.curve) == "table" and #e.curve >= 4 and e.curve or nil
  return { typ = typ, kenn = typ == vom and eigen or typ, kenn2 = (typ2 or typ) == vom and eigen or typ2 or typ, prozArt = (c.prozArt or 0) > 0 and c.prozArt or e.percent or 1, zellen = zahl > 0 and zahl or e.cells or w.ge and w.ge.zellen or nil,
    typ2 = typ2, zellen2 = zellen2, kapaz = (c.kapaz or 0) > 0 and c.kapaz or e.capacity or 0, eigen2 = (e.batteries or 1) > 1 or e.rxPack and e.rxPack.from == 2 or V.cell2Voltage ~= nil or V.pack2Voltage ~= nil or V.battery2Pct ~= nil }
end

-- Je Akkuart und Zelle (LiPo, LiHV, LiFe, Li-Ion, NiMH): leer, voll, Fuss und Kopf der Säulen; wie im Studio (catalog.ts)
-- Alarme, im Widget-Menü geändert: cfg.grenzen[Layout]["packVoltage:1u"] = { Grenze des Studios, eigene }. 1 … 5 Warnung, a Alarm, u unter, o über.
-- "packVoltage:1m" (über: 1n) = { Meldung des Studios, eigene, Grenze des Studios }: Ton 1, Ansage 2, Vibration 4, aus 8. "packVoltage:wz" (über: wy) = Verzögerung, "packVoltage:pz" (über: py) = Priorität 1 bis 3.
-- Stellt das Studio (oder die Akkuart) die Angabe später um, gilt seine: die eigene war für die alte gedacht.
local function schrittVon(r, i) return i == "a" and r.alarm or r.warns[tonumber(i)] end
local function eigeneGrenzen(w)
  local g = w.cfg.grenzen
  local t = g and g[w.layout]
  if type(t) ~= "string" then return t end
  local l = {}
  for k, a, b, c in t:gmatch("(%w+:%w%l)=([^>;]+)>([^>;]+)>?([^>;]*)") do
    a, b, c = tonumber(a), tonumber(b), tonumber(c)
    if a and b and abs(a) < 1e7 and abs(b) < 1e7 then l[k] = { a, b, c } end
  end
  g[w.layout] = l
  return l
end
local function speicher(w, lay)
  local g = w.cfg.grenzen or { ab = "140" }
  w.cfg.grenzen = g
  local t = eigeneGrenzen(w) or {}
  g[lay] = t
  return t
end
local function gleich(a, b) return b ~= nil and abs(a - b) <= 1e-4 * max(1, abs(a)) end
local function meldung(s) return (s.sound and 1 or 0) | (s.speech and 2 or 0) | (s.vib and 4 or 0) | (s.aus and 8 or 0) end
-- Der Schritt einer Regel und die Grenze ohne eigene Angabe; nil, wenn das Widget gerade ein anderes oder kein Layout hat
function M.grenzeVon(w, lay, id, i)
  local r = w.L and w.layout == lay and w.L.rules[id]
  local s = r and schrittVon(r, i)
  if not s then return nil end
  return s, w.L.vorher and w.L.vorher.um[s] or s.at
end
-- Wie ein Schritt sich meldet (Summe aus TON, ANSAGE, VIB, AUS) die Verzögerung seines Werts, jene des Studios, die Priorität und jene des Studios
function M.meldungVon(w, lay, id, i)
  local s = M.grenzeVon(w, lay, id, i)
  if not s then return nil end
  local r = w.L.rules[id]
  local o = w.L.vorher
  return meldung(s), r.wait or 1, o and o.wart[r] or r.wait or 1, r.prio or 2, o and o.prio[r] or r.prio or 2
end
-- Die Modelldatei war lange nicht lesbar: was seither im Menü gestellt wurde, geht dem Stand der Datei vor
function M.grenzenDazu(alt, neu, empf)
  -- zuerst beide auf denselben Stand, sonst rückte das eben Gestellte nochmals nach
  if empf and neu.grenzen and neu.grenzen.ab ~= "120" and alt.grenzen and alt.grenzen.ab == "120" then M.ruecken(alt, empf) end
  for lay, t in pairs(neu.grenzen or {}) do
    if type(t) == "table" and next(t) then
      alt.grenzen = alt.grenzen or { ab = neu.grenzen.ab }
      local z = eigeneGrenzen({ cfg = alt, layout = lay }) or {}
      alt.grenzen[lay] = z
      for k, x in pairs(t) do z[k] = x end
    end
  end
  if neu.wahl then alt.wahl = alt.wahl or {} for id, k in pairs(neu.wahl) do alt.wahl[id] = k end end
end
-- at == nil: wieder wie im Studio. Alle vier geben den Schlüssel der Angabe zurück, für M.einzeln
function M.grenzeSetzen(w, lay, id, i, at)
  local s, vom = M.grenzeVon(w, lay, id, i)
  if not s then return end
  local k = id .. ":" .. i .. (w.L.rules[id].below and "u" or "o")
  local t = speicher(w, lay)
  local x = t[k]
  -- Marke 140: neu gestellt, während die alten Grenzen noch auf den Empfänger warten; sie rückt nicht nach. Eine geänderte alte schon, das Menü zeigte sie ja im alten Mass
  t[k] = at and { vom, at, w.cfg.grenzen.ab == "120" and (x == nil or x[3]) and 140 or nil } or nil
  return k
end
function M.meldungSetzen(w, lay, id, i, bit, ein)
  local s = M.grenzeVon(w, lay, id, i)
  if not s then return end
  local o = w.L.vorher
  local vom, jetzt = o and o.meld[s] or meldung(s), meldung(s)
  jetzt = ein and jetzt | bit or jetzt & ~bit
  local k = id .. ":" .. i .. (w.L.rules[id].below and "m" or "n")
  speicher(w, lay)[k] = jetzt ~= vom and { vom, jetzt, o and o.roh[s] or s.at } or nil
  return k
end
function M.warteSetzen(w, lay, id, i, x)
  local _, _, vom = M.meldungVon(w, lay, id, i)
  if not vom then return end
  local k = id .. (w.L.rules[id].below and ":wz" or ":wy")
  speicher(w, lay)[k] = x ~= vom and { vom, x } or nil
  return k
end
function M.prioSetzen(w, lay, id, i, x)
  local _, _, _, _, vom = M.meldungVon(w, lay, id, i)
  if not vom then return end
  local k = id .. (w.L.rules[id].below and ":pz" or ":py")
  speicher(w, lay)[k] = x ~= vom and { vom, x } or nil
  return k
end
-- Eine Frage des Studios, im Menü beantwortet: cfg.wahl[Frage] = Antwort, "" oder nil = wie im Studio. Was sie ändert, steht fertig im Layout (menu).
function M.wahlVon(w, id)
  local k = (w.cfg.wahl or {})[id]
  if k == nil or k == "" then return nil end
  for _, q in ipairs(w.L and w.L.menu or {}) do if q.id == id then
    for i, o in ipairs(q.opts) do if o.k == k then return i, o end end
  end end
end
local function setze1(o, t, k, x) if t[k] ~= x then o.log[#o.log + 1] = { t, k, t[k] } t[k] = x end end
local function melden(o, s, m) setze1(o, s, "sound", m & 1 > 0) setze1(o, s, "speech", m & 2 > 0) setze1(o, s, "vib", m & 4 > 0) setze1(o, s, "aus", m & 8 > 0) end
-- Eine eigene Angabe der Alarme anwenden; false = sie war für eine frühere des Studios gedacht, nil = das Layout hat den Wert gerade nicht. x == nil: wieder wie im Studio
local function eigene(L, o, k, x)
  local id, i, art = k:match("^(%w+):(%w)(%l)$")
  local r = id and L.rules[id]
  if id and not r then return nil end
  local s = r and ((i == "w" or i == "p") and r or schrittVon(r, i))
  if not s then return false end
  if i == "w" then
    if art ~= (r.below and "z" or "y") then return false end
    if o.wart[r] then setze1(o, r, "wait", o.wart[r]) o.wart[r] = nil end
    local vom = r.wait or 1
    if x and vom == x[1] and x[2] >= 0 and x[2] <= 60 then o.wart[r] = vom setze1(o, r, "wait", x[2]) return true end
  elseif i == "p" then
    if art ~= (r.below and "z" or "y") then return false end
    if o.prio[r] then setze1(o, r, "prio", o.prio[r]) o.prio[r] = nil end
    local vom = r.prio or 2
    if x and vom == x[1] and (x[2] == 1 or x[2] == 2 or x[2] == 3) then o.prio[r] = vom setze1(o, r, "prio", floor(x[2])) return true end
  elseif art == (r.below and "m" or "n") then      -- dreht das Studio die Seite um, gilt nichts Eigenes mehr
    if o.meld[s] then melden(o, s, o.meld[s]) o.meld[s] = nil end
    local vom = meldung(s)
    -- auch die Grenze muss noch die des Studios sein: sonst schwiege eine Warnung, die inzwischen dazwischen gesetzt wurde
    if x and vom == x[1] and gleich(o.roh[s] or s.at, x[3]) and x[2] >= 0 and x[2] <= 15 then o.meld[s] = vom melden(o, s, floor(x[2])) return true end
  elseif art == (r.below and "u" or "o") then
    if o.um[s] then setze1(o, s, "at", o.um[s]) o.um[s] = nil end
    if o.roh[s] == nil then o.roh[s] = s.at end
    if x and gleich(s.at, x[1]) then o.um[s] = s.at setze1(o, s, "at", x[2]) return true end
  end
  return false
end
-- Kam im Studio eine Warnung dazu oder fiel eine weg, haben die übrigen andere Nummern: Eigene Angaben gehen mit ihrer Grenze mit.
-- Rückgabe: neue Tabelle, weil dabei zwei die Nummer tauschen können; nil = alles steht noch am Platz
local function nachruecken(L, o, g)
  local l, neu = {}, false
  for k, x in pairs(g) do
    local id, i, art = k:match("^(%w+):([1-5])([uomn])$")
    local r, m = id and L.rules[id], art == "m" or art == "n"
    local at = m and x[3] or not m and x[1] or nil
    local function ist(s) return s ~= nil and gleich(m and o.roh[s] or s.at, at) end
    if r and at and not ist(r.warns[tonumber(i)]) then
      neu, k = true, nil
      for j, s in ipairs(r.warns) do if ist(s) then k = id .. ":" .. j .. art break end end
    end
    if k then l[k] = x end
  end
  return neu and l or nil
end
-- Im Menü eben eine Angabe der Alarme geändert (Schlüssel wie in cfg.grenzen): nur sie anwenden, alles neu zu rechnen wäre bei vielen zu teuer
local function ordne(L, o, id)
  local r = L.rules[id]
  local W, u, gut = r and r.warns or {}, r and r.below, true
  for i = 2, #W do local a, b = W[i - 1].at, W[i].at if u and a < b or not u and a > b then gut = false break end end
  if gut then if r then r.folge = nil end return end
  local f = table.move(W, 1, #W, 1, {})
  table.sort(f, function(a, b) if u then return a.at > b.at end return a.at < b.at end)
  r.folge, o.folge[r] = f, true
end
function M.einzeln(w, k)
  if w.L == nil or w.L.vorher == nil then return end
  eigene(w.L, w.L.vorher, k, (eigeneGrenzen(w) or {})[k])
  if k:find(":[1-5][uo]$") then ordne(w.L, w.L.vorher, k:match("^%w+")) end
  w.bild, w.job = nil, nil
end
-- Andere Angaben im Widget-Menü als am PC: Bereiche, Säulen und Vorgabe-Grenzen folgen, 0 stellt jene vom PC wieder her.
-- Die Grenzen je Akkuart (rules.cellVoltage.types) rechnet das Studio; bei eigenen Grenzen und in alten Layouts fehlen sie, dann bleibt es dabei.
function M.anpassen(w)
  local L, c, o = w.L, w.cfg, w.L.vorher
  if o then for i = #o.log, 1, -1 do local x = o.log[i] x[1][x[2]] = x[3] end for r in pairs(o.folge) do r.folge = nil end end   -- zuerst alles zurück auf den Stand des Studios
  -- log: was der Reihe nach geändert wurde; um, meld, wart, prio: Angabe vor der eigenen; roh: Grenze, wie sie im Layout steht
  o = { log = {}, um = {}, meld = {}, wart = {}, prio = {}, roh = o and o.roh or {}, folge = {} }
  L.vorher = o
  local e, V, R = L.equipment, L.values, L.rules
  local function setz(t, k, x) setze1(o, t, k, x) end
  local function grenze(s, at) if o.roh[s] == nil then o.roh[s] = s.at end setz(s, "at", at) end
  local function bereich(id, lo, hi) local v = V[id] if v then setz(v, "lo", lo) setz(v, "hi", hi) end end
  local saeulen
  local function kacheln(id, scale, slots)         -- Zellensäulen eines Werts
    if saeulen == nil then saeulen = {} for _, s in ipairs(L.pages) do for _, t in ipairs(s.tiles) do if t.scale then saeulen[#saeulen + 1] = t end end end end
    for _, t in ipairs(saeulen) do if t.value == id then if scale then setz(t, "scale", scale) end if slots then setz(t, "slots", slots) end end end
  end
  for _, q in ipairs(L.menu or {}) do
    local _, x = M.wahlVon(w, q.id)
    for k, y in pairs(x and x.e or {}) do
      if type(y) == "table" and #y == 0 and type(e[k]) == "table" then for k2, z in pairs(y) do setz(e[k], k2, z) end else setz(e, k, y) end
    end
    for id, y in pairs(x and x.v or {}) do
      local v, r = V[id], R[id]
      if v and y.lo then setz(v, "lo", y.lo) end
      if v and y.hi then setz(v, "hi", y.hi) end
      for i, at in ipairs(r and y.at or {}) do local s = r.warns[i] or i == #r.warns + 1 and r.alarm if s then grenze(s, at) end end
      kacheln(id, y.scale, y.slots)
    end
  end
  w.A = M.ausruestung(w)
  -- Antriebsakku 1 und 2: Art, Zellen
  local function akku(typ, art, zahl, zellen, lipo, zelle, pack)
    local r, Z = R[zelle], nil
    if typ > 0 and typ ~= art then
      Z = ZELLE[typ]
      local b = typ == 1 and lipo or Z             -- LiPo: der Bereich der Modellart, wie im Studio
      bereich(zelle, b[1], b[2])
      kacheln(zelle, { Z[3], Z[4] }) kacheln(pack, { Z[3], Z[4] })
      if r and r.types and #r.warns == 1 and r.alarm then grenze(r.warns[1], r.types[typ][1]) grenze(r.alarm, r.types[typ][2]) end
    end
    zahl = zahl > 0 and zahl or nil
    if zahl then kacheln(zelle, nil, zahl) kacheln(pack, nil, zahl) end
    local n = zahl or zellen
    if n and (Z or zahl) then Z = Z or ZELLE[art] bereich(pack, Z[1] * n, Z[2] * n) end
  end
  local art, zahl, art2, zahl2 = akkus(w)
  akku(art, e.cellType or e.type or 1, zahl, e.cells, e.lipo, "cellVoltage", "packVoltage")
  akku(art2, e.type2 or 1, zahl2, e.cells2, e.lipo2, "cell2Voltage", "pack2Voltage")
  if (c.kapaz or 0) > 0 then bereich("usedMah", 0, c.kapaz) end
  if zahl > 0 or zahl2 > 0 or art > 0 or (c.kapaz or 0) > 0 then   -- Leistung und Energie nach dem Akku, wie im Studio
    local A, Z = w.A, ZELLE[art > 0 and art or e.cellType or e.type or 1]
    local n = A.zellen and A.zellen + ((e.batteries or 1) > 1 and (A.zellen2 or A.zellen) or 0) or 0
    bereich("power", 0, max(e.electric and 3000 or 5000, 500 * n))
    bereich("energy", 0, max(100, floor(A.kapaz * n * (Z[1] + Z[2]) / 2000 + 0.5)))
  end
  if (c.tank or 0) > 0 then bereich("fuelMl", 0, c.tank) bereich("fuelUsed", 0, c.tank) end
  -- ECU-Akku der Turbine: je Zelle Warnung, Alarm, leer, voll; bei eigener Regel im Studio bleiben die Grenzen
  local E, n = L.ecu, c.ecuzellen or 0
  art = c.ecuart or 0
  if E and (art > 0 or n > 0) then
    local Z, r = E.table[art > 0 and art or E.type], R.ecuBattery
    n = n > 0 and n or E.cells
    local function volt(x) return floor(x * n * 100 + 0.5) / 100 end
    bereich("ecuBattery", volt(Z[3]), volt(Z[4]))
    if r and not E.own and #r.warns == 1 and r.alarm then grenze(r.warns[1], volt(Z[1])) grenze(r.alarm, volt(Z[2])) end
  end
  local g = eigeneGrenzen(w)
  local l = g and nachruecken(L, o, g)
  if l then g, c.grenzen[w.layout], w.dateiOffen = l, l, true end
  local ids = {}
  for k, x in pairs(g or {}) do
    local gilt = eigene(L, o, k, x)
    if gilt then ids[k:match("^%w+")] = true elseif gilt == false then g[k], w.dateiOffen = nil, true end   -- nil: bleibt, bis die Kachel wieder da ist
  end
  for id in pairs(ids) do ordne(L, o, id) end
  w.bild, w.job = nil, nil
end

local STILL = { cellVoltage = 0.5, cell2Voltage = 0.5, packVoltage = 0.5, pack2Voltage = 0.5, bec = 0.5, rxBattery = 0.5, rxBattery2 = 0.5, ecuBattery = 0.5 }
-- Beim Abstecken fallen sie über Zwischenwerte auf 0, und Ethos lässt den letzten davon noch 5 s stehen: Steht der Motor, gelten Min und
-- letzter Wert erst nach 6 bis 8 s
local FAELLT = { batteryPct = true, battery2Pct = true, rxBatteryPct = true, cell3Voltage = true, pack3Voltage = true }
for id in pairs(STILL) do FAELLT[id] = true end
-- Werte eines ganzen Flugs: mit «Aus» bleibt stehen, was zuletzt da stand (w.flugW, unabhängig vom Layout)
M.FLUG = { engineTime = true, altitudeMax = true, releaseHeight = true, thermalGain = true, thermalTime = true, phaseTime = true, trip = true }
-- Nach dem Ausschalten des Modells oder dem Ausfall eines Sensors bleibt der letzte Wert grau stehen (kern.lua, anzeige). Nicht beim Empfang: ohne Verbindung täuschte er
local OHNE_REST = { activeReceiver = true }
for _, id in ipairs({ "signalDb", "signal2Db", "signalPct", "linkQuality", "rssi24", "rssi900", "vfr24", "vfr900", "rxVfr", "rx1SignalPct", "rx2SignalPct" }) do OHNE_REST[id] = true end
local function setze(w, id, x, nurJetzt)          -- nurJetzt: anzeigen, aber nicht in Min, Max, Ø
  local d = w.D[id]
  if M.FLUG[id] then
    local h = w.flugW or {}
    w.flugW = h
    if w.rec ~= false then h[id] = x else x = h[id] or id == "engineTime" and x and 0 or nil end
  end
  if d == nil then return end                      -- dieses Layout zeigt den Wert nicht
  local war = d.x
  d.x = x
  if x ~= nil and w.tele and not d.v.st and not OHNE_REST[id] and not (d.v.u == "V" and STILL[id] and x <= STILL[id]) then
    -- 2 bis 4 s alt: beim Abstecken fällt die Spannung erst auf 0, bevor die Telemetrie weg ist
    if d.rest == nil or war == nil then d.rest, d.rest1 = x, nil elseif w.restTakt then d.rest = d.rest1 or x end
    if w.restTakt then d.rest1 = x end
  end
  if w.rec == false then return end                -- Aufzeichnung per Schalter ist aus: Min, Max, Ø und der letzte Wert bleiben stehen
  if x == nil or nurJetzt or d.still or (STILL[id] and x <= STILL[id]) or x == 0 and d.v.ab then d.warte = nil return end   -- still: Kraftstoffdruck bei stehendem Motor (gas.lua)
  local m, tief, letzt = d.m, x, x
  if FAELLT[id] then
    local q = d.warte                              -- je 2 s: { tiefster, letzter Wert }
    if w.anVor or m.min == nil then
      for _, e in ipairs(q or {}) do tief = min(tief, e[1]) end
      d.warte = nil
    else
      if q == nil then d.warte = { { x, x } } q = d.warte
      elseif w.restTakt then q[#q + 1] = { x, x }
      else local e = q[#q] e[1], e[2] = min(e[1], x), x end
      local e = #q > 4 and table.remove(q, 1) or {}
      tief, letzt = e[1], e[2]
    end
  end
  d.l = letzt or d.l                               -- letzter Wert, für die Flugliste
  if d.vorX then m.max, d.vorX = d.vorX, nil end   -- aus der Flugliste, vor einem Neustart im Flug
  if d.vorN then m.min, d.vorN = d.vorN, nil end
  if tief and (m.min == nil or tief < m.min) then m.min = tief end
  if m.max == nil or x > m.max then m.max = x end
  if not (w.oeAus and d.n > 0) then                -- Ø ohne die Zeit am Boden nach dem Flug
    d.n, d.summe = d.n + 1, d.summe + x
    m.avg = d.summe / d.n
    if m.vorO then                                 -- der Teil vor Neustart oder Layoutwechsel (fluege.lua), gewichtet mit der Flugzeit
      local z = max(0, (w.zeit or 0) - m.vorZ)
      m.avg = (m.avg * z + m.vorO * m.vorZ) / (z + m.vorZ)
    end
  end
  local v = w.sg and w.sg.vorM                     -- Segler, Motor läuft schon am Boden: gehört zum nächsten Flug
  if v then
    local e = v[id]
    if e == nil then e = { x, x, 0, 0 } v[id] = e end
    e[1], e[2], e[3], e[4] = min(e[1], x), max(e[2], x), e[3] + 1, e[4] + x
  end
end

-- dBm-Empfänger (ELRS, Crossfire) melden negative Zahlen. Intern laufen sie um 140 höher: Die Vorgabe 45/40 dB von FrSky heisst dann -95/-100 dBm
local DBM = 140
-- Bis 0.4.0 waren es 120: auf der Funke gestellte Grenzen (cfg.grenzen, Marke «ab») rücken einmal nach, sonst warnte es 20 dB zu spät
function M.ruecken(c, empf)                        -- empf: { 2,4 GHz in dBm, 900 MHz in dBm }
  local g, an = c.grenzen, { rssi24 = empf[1], rssi900 = empf[2], signalDb = empf[1] or empf[2], signal2Db = empf[1] or empf[2] }
  if an.signalDb then
    local l = {}
    for lay in pairs(g) do if lay ~= "ab" then l[#l + 1] = lay end end
    for _, lay in ipairs(l) do
      for k, x in pairs(eigeneGrenzen({ cfg = c, layout = lay }) or {}) do
        local id, art = k:match("^(%w+):%w(%l)$")
        if art == "u" or art == "o" then
          if x[3] then x[3] = nil elseif an[id] then x[2] = x[2] + DBM - 120 end   -- x[3]: Marke aus grenzeSetzen
        end
      end
    end
  end
  g.ab = "140"
  return an.signalDb or nil
end
-- a, b: Rohwerte 2,4 und 900 MHz. Eine 0 sagt nichts über die Einheit; auf den zweiten Sensor wird 10 s gewartet
local function grenzenNach(w, now, a, b)
  local e, g = w.empf or {}, w.cfg.grenzen
  w.empf = e
  if a and a ~= 0 then e[1] = a < 0 end
  if b and b ~= 0 then e[2] = b < 0 end
  if e[1] == nil and e[2] == nil then w.empf = nil return end
  e.t = e.t or now
  if e[1] == nil and now - e.t >= 10 then e[1] = e[2] elseif e[2] == nil and now - e.t >= 10 then e[2] = e[1] end   -- das andere kommt später, vom selben System
  if g == nil or g.ab ~= "120" or now - e.t < 10 and (e[1] == nil and w.cfg.rssi or e[2] == nil and w.cfg.rssi2) then return end
  local a1, b1 = e[1], e[2]                        -- ein Band ohne Sensor wie das andere
  if a1 == nil then a1 = b1 elseif b1 == nil then b1 = a1 end
  w.grNach, w.dateiOffen = M.ruecken(w.cfg, { a1, b1 }), true
end
-- Anzeige und Ansage in dBm, wenn der Sensor dBm liefert (v.ab wird beim Schreiben der Zahl abgezogen)
local function alsDbm(w, id, an)
  local d = w.D[id]
  if d and d.v then d.v.u, d.v.ab = an and "dBm" or "dB", an and DBM or nil end
end
-- Welcher Sensor dBm liefert, steht in der Modelldatei (d_dbm: 1 = 2,4 GHz, 2 = 900 MHz, 4 = Empfänger 2): Flugliste und Menü brauchen es auch ohne Modell
local function dbmMerken(w, bit, x)
  if x == nil or x == 0 then return end
  local n = w.dauer.dbm or 0
  local z = x < 0 and n | bit or n & ~bit
  if z ~= n then w.dauer.dbm, w.dateiOffen = z, true end
end
local function dbmOhneModell(w)
  local n = w.dauer.dbm or 0
  if n == 0 then return end
  alsDbm(w, "rssi24", n & 1 ~= 0) alsDbm(w, "rssi900", n & 2 ~= 0)
  alsDbm(w, "signalDb", n & (w.cfg.rssi and 1 or 3) ~= 0) alsDbm(w, "signal2Db", n & 4 ~= 0)
end
-- Neuer Flug bei Segler, DLG und Verbrenner, der Akku ist derselbe: Verbrauch, Wh und Akku % laufen weiter.
-- ende: Flugzeit des vorigen Flugs bis zum Aufsetzen, falls der neue Wurf ihn erst jetzt abschliesst
local function neuerFlug(w, ende)
  if not (w.gezaehlt or (w.zeit or 0) > 0) then return end
  local e = ende and w.fl and w.fl.akt
  if e and e["flightTime.last"] then e["flightTime.last"] = ende end
  gleicherAkku(w)
end
-- Segler: was seit dem Anlassen am Boden gelaufen ist, gehört zum neuen Flug
local function mitVorlauf(w, f)
  if w.gp then w.gp.trip, w.gp.vorT = 0, nil end   -- die Strecke des vorigen Flugs, nach Funke aus/ein aus der Modelldatei geholt
  w.zeit = f.vor or 0
  if w.gs then w.gs.flug = f.sprit end
  -- nach einem neuen Akku standen bis hierher noch die Werte des vorigen Flugs da: sie zählen nicht zu diesem
  for id in pairs(M.FLUG) do local d = w.D[id] if d then d.m, d.n, d.summe, d.l = {}, 0, 0, nil end end
  for id, e in pairs(f.vorM or {}) do
    local d = w.D[id]
    w.flugAb = true                                -- der Ø des Flugs beginnt mit dem Anlassen
    if d and e[3] > 0 and not M.FLUG[id] then d.m.min, d.m.max, d.n, d.summe, d.m.avg = e[1], e[2], e[3], e[4], e[4] / e[3] end
  end
  f.vorM = nil
end
-- Lange ohne Telemetrie: ein angefangener Flug gilt als beendet
local function abbruch(w)
  if w.sg then w.sg.f, w.sg.boden, w.sg.null = nil, nil, nil end
  if w.dl then w.dl.f, w.dl.null = nil, nil end
end
-- Akku ein- oder umgesteckt: das Modell steht am Boden, auch wenn es höher liegt als der Start
local function steht(w)
  local h = w.hBoden
  abbruch(w)
  if h and h > 0.5 then
    if w.sg then w.sg.null, w.dauer.sgB, w.dateiOffen = h, floor(h), true end
    if w.dl then w.dl.null = h end
  end
  w.hStart = nil
end
local SAUST = 10                                 -- km/h; aus der Position gerechnet das Doppelte
local function gpsHoehe(q, ab)
  if q == nil or type(q.appId) ~= "function" then return false end
  local ok, a = pcall(q.appId, q)
  return ok and type(a) == "number" and a & 0xFFF0 == (ab or 0x0820)
end
-- Wh seit dem letzten Sichern: mit der mittleren Leistung des Flugs weitergerechnet. ab: Wh bei Flugbeginn, die Wh gelten je Akku
function M.whNach(wh, zeit, s, ab) return wh + ((zeit or 0) >= 10 and max(0, wh - (ab or 0)) / zeit * s or 0) end
-- Ohne Flüge-Seite: der laufende Flug kommt jede Minute in die Modelldatei und geht nach einem Neustart im Flug weiter.
-- Mit Flüge-Seite macht das fluege.lua, beim Segler segler.lua.
-- Laufzeit von Turbine oder Verbrenner und ob er gerade läuft (0 = nein, 1 = ja, 2 = ja und der Lauf ist gezählt); nach einem Neustart im Flug geht sie dort weiter
function M.laufStand(w)
  if w.tu then return w.tu.zeit or 0, not w.tu.dreht and 0 or w.tu.gezaehlt and 2 or 1
  elseif w.rec ~= nil and w.sg and w.L.equipment.glider then return w.sg.motR or 0, w.sg.mVor and 1 or 0   -- Segler mit Schalter: segler.lua
  elseif w.gs then return w.gs.lz or 0, w.gs.lauf and 1 or 0 end
end
function M.laufWeiter(w, zeit, a, s)
  if w.rec and w.sg then w.sg.hR = w.dauer.reH end   -- höchste Höhe der laufenden Aufzeichnung
  if zeit == nil then return end
  local alt, laeuft, t = zeit, a ~= 0, w.tu
  if laeuft then zeit = zeit + s end
  if t then
    t.imFlug = w.sg ~= nil
    if laeuft then t.zeit, t.vorher, t.gezaehlt, t.dreht, w.drehVor = zeit, alt < 30 and 0 or alt, a ~= 1 or nil, true, true
    elseif t.dreht then t.zeit, t.vorher = zeit + (t.zeit or 0) - (t.vorher or 0), zeit   -- seither schon wieder angelassen
    else t.zeit, t.vorher = zeit, 0 end
  elseif w.rec ~= nil and w.sg and w.L.equipment.glider then w.sg.motR = zeit + (w.sg.motR or 0)
  elseif w.gs then w.gs.lz = zeit end
end
local function flugMerken(w, now, tele, an)
  local d = w.dauer
  if not w.fortDa and w.rec == false then          -- mit dem Schalter auf «Aus» gestartet: der alte Flug ist zu Ende, auch ohne Modell
    w.fortDa = true
    if d.flU and not w.gezaehlt then d.flU, w.dateiOffen = nil, true end
  end
  if not w.fortDa and tele then                    -- läuft der Motor beim ersten Telemetriewert schon, ist es derselbe Flug
    w.tFort = w.tFort or now
    local u = d.flU and sekunden()
    local seit = u and (u - d.flU) % 1000000
    if d.flU == nil or w.gezaehlt or seit == nil or seit > LUFT_S or now - w.tFort > 8 then w.fortDa = true if d.flU and not w.gezaehlt then d.flU, w.dateiOffen = nil, true end
    elseif an or d.flA == 3 and w.hochAn then      -- flA 3: der Motor war im Gleiten aus, die Pause zählt nicht
      if d.flA == 3 then seit = 0 end
      if w.hochAn then w.hStart, w.gleitet = 0, not an end
      if d.flW then w.wh, w.whAlt, w.whDa = max(0, (w.wh or 0) - (w.whDa or 0)), nil, nil end   -- flW enthält die Wh der Flüge davor schon
      w.fortDa, w.geflogen, w.zeit, w.wh, w.gezaehlt, w.tFlug0 = true, true, (w.zeit or 0) + (d.flT or 0) + seit, (w.wh or 0) + M.whNach((d.flW or 0) / 100, d.flT, seit, (d.flB or 0) / 100), true, nil
      w.whAb = (d.flB or 0) / 100
      M.laufWeiter(w, d.flL or w.tu and w.zeit - seit or nil, d.flA ~= 3 and d.flA or nil, seit)
    end
  end
  if not w.gezaehlt then return end
  if an and tele then
    local lz, la = M.laufStand(w)
    if w.tFlug0 == nil or now - w.tFlug0 >= 60 or la and la ~= d.flA or d.flA == 3 then   -- auch sobald Turbine oder Verbrenner an- oder abstellt
      if la then d.flL, d.flA = floor(lz), la elseif d.flA == 3 then d.flA = nil end
      d.flT, d.flU, d.flW, d.flB, w.tFlug0, w.dateiOffen = floor(w.zeit or 0), sekunden(), floor((w.wh or 0) * 100), floor((w.whAb or 0) * 100), now, true
    end
  elseif tele and d.flU and not w.anVor then       -- Motor aus: abgeschlossen, ausser er gleitet; w.gleitet steht erst nach der ersten Runde
    if not w.gleitet then d.flU, w.tFlug0, w.dateiOffen = nil, nil, true
    elseif d.flA ~= 3 or w.tFlug0 == nil or now - w.tFlug0 >= 60 then
      d.flL, d.flA, d.flT, d.flU, d.flW, d.flB, w.tFlug0, w.dateiOffen = nil, 3, floor(w.zeit or 0), sekunden(), floor((w.wh or 0) * 100), floor((w.whAb or 0) * 100), now, true
    end
  end
end
local VFR_F = { vfr = true, vfr2 = true, rxvfr = true, rssi = false, rssi2 = false, rssiX = false }
local function D_st(w, id) local v = w.L.values[id] return v and v.st end
-- «Aufzeichnung bei»: der Schalter bestimmt allein, wann ein Flug beginnt und endet. nil = kein Schalter, das Lua erkennt den Flug selbst
local function aufzeichnung(w)
  local r = nil
  if not w.L.equipment.dlg then r = aktiv(w.cfg.swAufz) end
  local vor = w.rec
  w.rec = r
  if r ~= nil and vor == nil and w.sg then w.sg.motR = w.sg.letzt and w.sg.letzt.mot or 0 end   -- im Flug zugewiesen: die Motorzeit läuft weiter
  if r and vor == false then                       -- eingeschaltet: neuer Flug mit demselben Akku
    gleicherAkku(w)
    if w.sg then w.SEGL.beginnt(w) end
  end
  if w.tu and (r ~= nil or vor ~= nil) then w.tu.imFlug = r ~= nil or nil end   -- weitere Läufe der Turbine zählen zum selben Flug
  return r
end
-- Ist es noch derselbe Akku? Beginnt der Zähler des Reglers von vorn, entscheidet zuerst die Spannung: ein frischer Akku steht deutlich höher
-- als der alte. Sagt sie nichts Klares (LiFe, NiMH, unter Last, alter Akku noch fast voll), entscheidet die Pause: ein Regler ist in wenigen
-- Sekunden zurück, ein Akkuwechsel dauert mindestens 20 s.
local PAUSE_AKKU_S, STUMM_S = 15, 5              -- s; so lange lässt Ethos bei einem stummen Sensor den letzten Wert stehen
local FLACH = { [3] = true, [5] = true }         -- LiFe, NiMH
-- Stand des Akkus in Prozent. Nach dem Flug ist die Spannung noch eingebrochen, bei Kälte und alten Akkus minutenlang: Der gezählte
-- Verbrauch gilt, wenn er mehr anzeigt. Sonst sähe die Erholung wie ein frischer Akku aus.
local function akkuStand(w, now, mittel)
  local z = w.A.kapaz > 0 and w.prozJetzt or nil
  if now - (w.tLauf or -99) < 5 then return z end
  return max(z or 0, zelleProzent(mittel, w.A.kenn))
end
local function akkuBlick(w, now, sensor, aus, mittel, strom, rpm, null)   -- null: die Spannung steht auf 0
  if sensor then
    local weg = now - (w.tMah or now)
    if weg > 1 then w.mahWeg, w.tMahDa = weg + (w.mahAus and STUMM_S or 0), now
    elseif w.tMahDa and not w.tFall and now - w.tMahDa > 6 then w.tMahDa = nil end
    w.tMah, w.mahAus = now, nil
  elseif aus and (w.tTeleDa or -99) <= (w.tMah or 0) then w.mahAus = true end   -- nach einer Lücke im Empfang zählt die ganze Zeit schon
  if strom == nil and rpm == nil and sensor then   -- ohne Strom und Drehzahl zeigt der Verbrauch, ob der Motor läuft: ab rund 3 A
    local b = w.mahTakt
    if b == nil then w.taktT0 = now end
    if b == nil or sensor < b[1] then w.mahTakt = { sensor, now }
    elseif now - b[2] >= 3 then if sensor - b[1] >= 3 then w.tLauf = now if sensor - b[1] >= 9 then w.tGas = now end end b[1], b[2] = sensor, now end
  end
  if (strom or 0) >= 3 or (rpm or 0) >= 300 then w.tLauf = now end
  if (strom or 0) >= 3 then w.tStrom = w.tStrom or now else w.tStrom = nil end   -- ein Servostoss ist kürzer als 3 s
  if (strom or 0) >= 10 or (rpm or 0) >= 300 then w.tGas = now end   -- so viel ziehen Servos und Regler allein nie
  local A = w.A
  -- ohne Strom und Drehzahl sieht das Lua den Motor nur alle 3 s am Zähler: Ruhe gilt erst nach 4 s
  local blind = strom == nil and rpm == nil
  w.uUnklar = blind and now - (w.taktT0 or now) < 4 or nil
  w.uJetzt, w.uRuhe, w.uFlach = nil, w.tLauf ~= now and (not blind or now - (w.tLauf or -99) > 4), FLACH[A.typ] and (mittel or 0) >= 0.5 and mittel or nil
  w.gibtGas = w.tGas == now or w.tLauf == now and (strom == nil or w.tStrom ~= nil and now - w.tStrom >= 3)
  -- Stromsensor am Empfänger: Er zählt weiter, seine Spannung fällt beim Umstecken aber auf 0
  if sensor and null then w.tLeer = w.tLeer or now
  elseif sensor and mittel and w.tLeer then
    if now - w.tLeer >= STUMM_S and w.mahHoch and not w.tFall then w.tMahDa, w.mahWeg, w.stromlos = now, max(PAUSE_AKKU_S, now - w.tLeer), true end
    w.tLeer = nil
  end
  if mittel == nil or mittel < 0.5 or FLACH[A.typ] then return end
  w.uJetzt = mittel
  -- alle 3 s merken: Spannung und Akkustand von vor 3 bis 6 s. In Ruhe zählt die Spannung, nach Last der mitgezählte Verbrauch.
  -- Solange der Entscheid offen ist, bleibt der Stand des alten Akkus stehen
  if w.tFall or w.pruefU or w.tUneu or w.tMahDa and (w.mahWeg or 0) >= PAUSE_AKKU_S or w.uA and now - w.uA[3] < 3 then return end
  w.uB, w.uA = w.uA, { mittel, akkuStand(w, now, mittel), now }
end
-- true: sicher ein frischer Akku. Zweiter Wert true: sicher der alte
local function neueSpannung(w)
  local alt = w.uB or w.uA
  if not (alt and alt[2] and w.uJetzt) then return false, false end
  local p = zelleProzent(w.uJetzt, w.A.kenn)
  -- Ohne Rückfrage gilt nur ein fast voller Akku als neu: Ist die Kapazität zu klein eingestellt oder fehlt sie, sieht der alte nach der
  -- Erholung auch frischer aus. Unter Last steht ein voller tiefer.
  if p >= (w.A.kapaz <= 0 and 97 or w.tGas == w.tLauf and w.uRuhe == false and 85 or 95) and p >= alt[2] + 15 and w.uJetzt >= alt[1] + 0.05 then return true, false end   -- auch unter Last: die drückt nur nach unten
  if not w.uRuhe then return false, false end
  -- Nach der Landung erholt sich ein alter oder kalter Akku um 20 % und mehr. Unter 80 % startet niemand mit einem frischen.
  return false, p < 80 and p < alt[2] + 30 or alt[2] <= 80 and p < alt[2] + 12 or alt[2] <= 92 and p < 95 and p <= alt[2] + 5
end
-- Der Entscheid wartet bis 8 s, wenn die Spannung noch fehlt oder die Servos gerade ziehen. Läuft der Motor, bringt Warten nichts
local function wartet(w, now)
  local a = w.uB or w.uA
  if FLACH[w.A.typ] then return now - w.tFall < 8 and not w.uRuhe and not w.gibtGas and (w.frisch or w.tMahDa and w.mahWeg >= PAUSE_AKKU_S) and true or false end
  if now - w.tFall >= 8 or w.tGas == now or not (a and a[2]) then return false end
  if not w.frisch and (not w.tMahDa or w.mahWeg < PAUSE_AKKU_S) then return false end
  return w.uJetzt == nil or not w.uRuhe and not neueSpannung(w)
end
-- Nach einer Pause doch derselbe Akku: Wh laufen weiter, Akku % auch, ausser die Spannung zeigt weniger
local function weiter(w, mah, aus)                 -- aus: die Funke war aus, der Zähler lief weiter
  local v = w.vorPause
  w.vorPause = nil
  if w.whAlt then w.wh, w.whDa, w.whAlt = (w.wh or 0) + w.whAlt, w.whAlt, nil end   -- die Funke war aus: Wh aus der Modelldatei
  local d, kap, h = w.dauer, w.A.kapaz, w.anker
  if v == nil then                                 -- halbvoller Akku eingesteckt: zeigt die Spannung deutlich weniger, gilt sie
    mah = mah or w.mahHoch and max(0, w.mahHoch - (d.mahNull or 0))
    local b, m = h and h[1] or d.ankP and d.ankP / 10, h and h[2] or not h and d.ankM and d.ankM - (d.mahNull or 0)
    -- LiFe und NiMH verraten erst fast leer etwas
    local u = w.uJetzt or w.uFlach and zelleProzent(w.uFlach, w.A.kenn) < 30 and w.uFlach or nil
    if b and m and mah and kap > 0 and u and w.uRuhe and w.zeitU - (w.tLauf or -99) > 4 and not w.uUnklar and (aus or w.frisch or (w.mahWeg or 0) >= PAUSE_AKKU_S) then
      local p = zelleProzent(u, w.A.kenn)
      if p < b - (mah - m) / kap * 100 - 8 then w.anker, w.ankerAlt, w.ankGelesen, w.mahStill, w.mahFalte = { p, mah }, nil, true, 0, 0 ankerMerken(w) end
    end
    return
  end
  w.wh, w.whAb = (w.wh or 0) + v.wh, (w.whAb or 0) + v.wh
  local a, k = v.anker, w.A.kapaz
  local flach = w.uJetzt == nil and w.uFlach and zelleProzent(w.uFlach, w.A.kenn) or 100
  if a and a[2] and k > 0 and mah and (w.uJetzt == nil and (flach >= 30 or a[1] - (mah - a[2]) / k * 100 <= flach + 8) or w.uJetzt and a[1] - (mah - a[2]) / k * 100 <= zelleProzent(w.uJetzt, w.A.kenn)) then w.anker, w.ankerAlt, w.mahStill, w.mahFalte = a, nil, v.still, v.falte
  elseif w.uJetzt == nil and not (a and a[2] and k > 0 and mah) then return
  elseif w.uJetzt == nil then                      -- LiFe und NiMH fast leer: in Ruhe gilt die Spannung, nach der Erholung höchstens der gezählte Stand
    if w.uRuhe and not w.uUnklar and w.zeitU - (w.tLauf or -99) > 4 then w.anker, w.ankerAlt, w.ankGelesen, w.mahStill, w.mahFalte = { flach, mah, klammer(a[1] - (mah - a[2]) / k * 100, 0, 100) }, nil, true, 0, 0 ankerMerken(w)
    else w.anker, w.ankerAlt, w.mahStill, w.mahFalte = a, nil, v.still, v.falte end
  elseif w.uRuhe and w.zeitU - (w.tLauf or -99) > 4 then w.anker, w.ankerAlt, w.ankGelesen = nil, nil, true   -- die Spannung zeigt weniger: neu messen
  elseif w.uJetzt and a and a[2] then w.anker, w.ankerAlt, w.mahStill, w.mahFalte = a, true, v.still, v.falte end   -- unter Last sagt sie nichts: bis zur nächsten Ruhe zählt der alte Startwert
end
-- Nicht klar: bis zur Antwort läuft der Verbrauch weiter, so warnt es höchstens zu früh. false: ohne Rückfrage ein neuer Akku
local function fraglich(w, mah, lauf)              -- lauf: der Zähler lief über den Wechsel weiter
  if not (form and form.openDialog) then return false end
  if (mah or 0) - (w.dauer.mahNull or 0) < 30 then   -- für so wenig fragt niemand: Zeigt die Spannung kaum mehr als vorher, bleibt es derselbe
    if FLACH[w.A.typ] then return w.uFlach ~= nil and zelleProzent(w.uFlach, w.A.kenn) < 95 end   -- LiFe und NiMH zeigen nur, wenn sie ganz voll sind
    local a = w.uB or w.uA                         -- alter Stand unbekannt: unter 80 % startet niemand mit einem frischen
    return w.uJetzt ~= nil and zelleProzent(w.uJetzt, w.A.kenn) < (a and a[2] and a[2] + 10 or 80)
  end
  w.frage, w.frH, w.frLauf = w.zeitU, nil, lauf
  return true
end
-- Steht die Antwort noch aus? Gefragt hat vielleicht ein anderes Widget des Modells
local function fragtNoch(w)
  for x in pairs(w.alle or {}) do if x.pfad == w.pfad and (x.frage or x.dlg) then return true end end
  return w.frage ~= nil or w.dlg ~= nil
end
-- Die Spannung zeigt den neuen Akku: Das gilt für alle Widgets des Modells, auch wo die Zellenzahl fehlt (akkuFrage in kern.lua)
local function sicherNeu(w)
  w.frage = nil
  for x in pairs(w.alle) do if x.pfad == w.pfad and (x ~= w or x.dlg) then x.sicher = x.zeitU end end
end
-- Der Startwert für Akku % gehört zum alten Akku
local function neuerAnker(w) local d = w.dauer d.ankP, d.ankM, d.mahV, d.whP, w.whAlt, w.ankGelesen, w.dateiOffen = nil, nil, nil, nil, nil, true, true end
-- Der Regler begann im laufenden Flug von vorn: was die Kachel verliert, behält der Eintrag in der Flugliste (mahVor, fluege.lua)
local function flugMah(w, plus)
  local n = w.dauer.mahNull or 0
  if w.gezaehlt then w.mahVor = max(0, (w.mahVor or 0) + max(n, plus or 0) - max(n, w.mahPlus or 0)) end
end
-- Regler oder Sensor zählen wieder ab 0: das steht in der Alarmleiste, im Flug bis zum Antippen und mit Ansage (nullung in kern.lua)
-- teil: der Sensor fiel nur ein Stück, kurz: gleicher Akku und nur Sekunden still. Dann zählt auch der tiefe Gleitflug als Flug: die Höhe ändert sich noch
local function genullt(w, teil, kurz)
  local vor, h, l = w.mahZeigt, w.hJetzt, w.lage
  local flug = w.unterwegs == true or kurz and h ~= nil and l ~= nil and w.zeitU - l[3] < 6 and h - (w.hStart or h) > 5
  w.mahZeigt = nil
  if vor and vor >= 50 and (w.D.usedMah or w.D.usedPct) then w.nullM = { vor = floor(vor + 0.5), flug = flug, neu = true, teil = teil, wach = kurz } end
end
-- Antwort «Neu» auf die Rückfrage
function M.akkuNeu(w, lauf)
  if w.mahHoch == nil then w.neuWunsch = w.frisch ~= nil or nil return end   -- dieses Widget wartet noch auf die Spannung: die Antwort gilt auch dort
  local d = w.dauer
  neuerAnker(w)
  if lauf then d.mahNull, d.flU, d.sgU, w.tLast, w.uA, w.uB, w.dateiOffen = floor(w.mahHoch + 0.5), nil, nil, nil, nil, nil, true
  else w.mahHoch, w.mahPlus, w.mahRueck, w.tFall, w.tLast, w.uA, w.uB = w.mahSens or 0, nil, nil, nil, nil, nil, nil
  d.mahNull, d.mahP, d.mahR, d.mahV, d.flU, d.sgU, w.dateiOffen = 0, nil, nil, nil, nil, nil, true end
  steht(w)
  if w.gp then w.GPS.akku(w, true) end
  M.neu(w)
  if w.rec ~= nil and w.sg then w.SEGL.beginnt(w) end
end
-- Zeit für die Rückfrage? false: ein Motor läuft oder das Modell ist unterwegs, nil: vielleicht noch in der Luft
function M.ruhig(w, now)
  if w.gibtGas or w.saust or w.tu and w.tu.dreht or w.gs and w.gs.lauf then return false end
  local f, h, r = w.sg and w.sg.f or w.dl and w.dl.f, w.hJetzt, w.frH
  local hoch = (w.hBoden or 0) > 15
  if f and f.unten and not hoch or not f and h == nil then return true end
  if h == nil then return nil end
  -- Lücke mitten im Flug und der Zähler lief weiter: es bleibt derselbe Akku. Am Hang fliegt ein Segler lange gleich hoch
  if f and w.frage and w.frLauf and (w.hBoden or 0) > 50 then return false end
  -- Die Landung ist noch nicht erkannt (GPS-Höhe, Hang): 6 s lang gleich hoch genügt, mehr als 15 m über dem Start 20 s, ab 50 m 60 s, ohne Segler 3 s
  if r == nil or max(h, r[2]) - min(h, r[1]) > ((f or hoch) and 4 or 1.2) * (w.gpsH and 2 or 1) then w.frH = { h, h, now } return nil end
  r[1], r[2] = min(h, r[1]), max(h, r[2])
  return now - r[3] >= ((w.hBoden or 0) > 50 and 60 or hoch and 20 or f and 6 or 3) or nil
end
local function gleicherAkkuNoch(w)                 -- läuft der Motor schon wieder, war es eine Lücke im Flug: niemand steckt um und gibt sofort Gas
  local weg = w.tMahDa and w.mahWeg or 0
  w.kurzStill = weg < 10
  if weg < 4 and w.tLast and w.tFall - w.tLast < 4 then return true end   -- der Motor lief bis eben
  local neu, alt = neueSpannung(w)
  if neu then sicherNeu(w) return false end
  if alt or not w.uRuhe and weg < LUFT_S or weg < PAUSE_AKKU_S then return true end
  return fraglich(w, w.mahHoch) and nil                -- nil: das Lua fragt nach
end
-- Drehzahl und Speed mit einer Grenze «unter»: Vor dem Start und nach der Landung stehen sie auf 0, das ist kein Alarm. Er gilt, sobald die
-- Grenze einmal überschritten war oder das Modell nachweislich fliegt, und endet erst, wenn es 5 s lang am Boden steht
local function nurImFlug(w, id, now)
  local e, r = w.D[id], w.L.rules[id]
  if not (e and r and r.below) then return end
  -- ob: ab hier gilt er. Drehzahl: die höchste Grenze, sonst warnt es beim Hochlaufen. Speed: die tiefste, sonst schwiege er bei Reiseflug unter der Warnung
  local dreh, x, f, ob = id ~= "speed", e.x, w.imFlug or {}, r.alarm and not r.alarm.aus and r.alarm.at or nil
  w.imFlug = f
  if x == nil then
    if w.tTeleWeg and now - w.tTeleWeg >= AKKU_WEG_S then f[id] = nil end   -- vielleicht umgesteckt
    e.alarm = nil
    return
  end
  for _, s in ipairs(r.warns) do if not s.aus then ob = (dreh and max or min)(ob or s.at, s.at) end end
  if ob == nil then return end
  local g = f[id] or {}                            -- da: der Alarm gilt, t: seit wann steht es
  f[id] = g
  local l, h = w.lage, w.hBoden or 0
  local liegt = not w.unterwegs or l and now - l[3] >= 6 and math.abs(h) < 15
  if x >= ob then g.da, g.t = true, nil
  elseif not liegt then g.t = nil if l and h > 15 or (dreh or x >= 10) and (w.motS or 0) >= 30 then g.da = true end
  elseif x < min(dreh and 300 or 10, ob / 2) then
    g.t = g.t or now
    if now - g.t >= 5 then g.da = nil end
  else g.t = nil end
  if g.da then e.alarm = nil else e.alarm = false end
end
function M.lesen(w, now, dt)
  local c, d, A = w.cfg, w.dauer, w.A
  local rec = aufzeichnung(w)
  local tele = M.telemetrie(w)
  if tele then
    -- Segler und DLG in der Luft: der Flug endet erst mit der Landung, auch nach langer Lücke
    local q = w.L.equipment
    local luft = (q.dlg and w.dl and w.dl.f or q.glider and not q.dlg and w.sg and w.sg.f) and c.hoehe and SEGELN_S or LUFT_S
    local tief = q.glider and not q.dlg and w.sg and w.sg.f and w.unterwegs   -- am Hang unter dem Start zählt die Höhe als Boden, er fliegt aber noch
    if w.tTeleWeg and now - w.tTeleWeg > AKKU_WEG_S and (w.boden ~= false and not tief or now - w.tTeleWeg > luft) then w.hStart = nil abbruch(w) if w.gp then w.GPS.akku(w) end w.tUweg, w.tUneu = nil, nil w.vorPause = w.mahHoch and { anker = w.anker, wh = w.wh or 0, still = w.mahStill, falte = w.mahFalte } or nil M.neu(w) if rec ~= nil and w.sg then w.SEGL.beginnt(w) end end   -- in der Luft nur eine Lücke im Empfang
    if w.tTeleWeg then w.tTeleDa = now end
    w.tTeleWeg = nil
  elseif w.tTeleWeg == nil then w.tTeleWeg, w.anWeg = now, w.anVor end
  w.tele = tele
  if tele then w.teleDa = true end
  w.restTakt = tele and (w.tRestT == nil or now - w.tRestT >= 2 or now < w.tRestT) or false
  if w.restTakt then w.tRestT = now end
  local aus, da = w.aus, w.da
  -- Wert eines Sensorfelds; aus[k] = der Sensor hat schon gesendet und ist ausgefallen: dann gilt kein Ersatzwert
  local function s(k)
    local q = c[k]
    aus[k] = nil
    if not tele or q == nil then return nil end
    if ausgefallen(q) then aus[k] = da[k] == q or nil return nil end
    local x = zahl(q)
    local e = VFR_F[k]
    if x ~= nil and (e == nil or (x ~= 0 and (not e or (x > 0 and x <= 100)))) then da[k] = q end
    x = umgerechnet(w, k, q, x, now)
    local b = BEREICH[k]
    if x == nil or (b and (x < b[1] or x > b[2])) then return nil end
    return x
  end
  local uGes, strom, roh, prozS, rpm = s("uGes"), s("strom"), s("mah"), s("proz"), s("rpm")
  local kopf = s("kopf")
  if rpm then rpm = rpm / max(1, c.teiler or 1) end
  if kopf then kopf = kopf / max(1, c.kopfT or 1) end
  local strom3, rpm3 = halte(w, "strom", strom, now), halte(w, "rpm", rpm, now)

  -- Zellen: Zellensensor (tiefste Zelle, Differenz), sonst Gesamtspannung durch Zellenzahl. Eine unbekannte Zellenzahl wird
  -- nie geschätzt. Zweiter Zellensensor: eigener Akku (zwei Akkus im Studio) oder dieselbe Reihe.
  local z, z2 = w.zn, w.zn2
  if not tele then for _, l in ipairs({ z, z2 }) do for i = #l, 1, -1 do l[i] = nil end end end
  local nz, nz2 = tele and liesZellen(c.zellen, z) or 0, tele and liesZellen(c.zellen2, z2) or 0
  if nz > 0 then da.zellen = c.zellen end
  if nz2 > 0 then da.zellen2 = c.zellen2 end
  local function weg(k, n) return tele and n == 0 and c[k] ~= nil and da[k] == c[k] and ausgefallen(c[k]) end
  local aus1, aus2 = weg("zellen", nz), weg("zellen2", nz2)
  local zelle2, u2, proz2, zDiff2
  -- Ein Antriebsakku, zwei Zellensensoren: Hängen sie in einer Reihe (2 × 6S = 12S), oder misst einer den Empfängerakku? In einer Reihe nur,
  -- wenn beide zusammen in die Zellenzahl passen oder gleich viele haben. Sonst zählt der mit mehr Zellen, der andere gar nicht.
  local reihe, quelle, parallel, fremd = false, 1, false, false   -- fremd: nur der Empfängerakku misst; quelle: welcher Sensor den Antriebsakku misst
  if not A.eigen2 and c.zellen and c.zellen2 then
    local h = w.zHoch
    if h == nil or h[3] ~= c.zellen or h[4] ~= c.zellen2 then h = { 0, 0, c.zellen, c.zellen2 } w.zHoch = h end
    h[1], h[2] = max(h[1], nz), max(h[2], nz2)
    local a, b = h[1], h[2]
    if a == 0 and b > 0 then quelle = 2 end
    if a == 0 or b == 0 then
      reihe = true
      -- Der andere Sensor sendete noch nie, der Motor lief nie, und die Zellen passen nicht zur Angabe: Der Antriebsakku fehlt noch
      fremd = A.zellen ~= nil and a + b > 0 and a + b < A.zellen and (a + b) * 2 ~= A.zellen and w.tLauf == nil
    elseif a == b then reihe = a >= 3 or A.zellen == nil or a + b <= A.zellen
    elseif A.zellen then reihe = a + b <= A.zellen
    else reihe = min(a, b) >= 4 end
    parallel = a == b and a >= 3 and a == A.zellen -- jeder misst schon die ganze angegebene Zellenzahl: zwei Akkus parallel
    local misst = not reihe and b > a and 2 or quelle
    -- Zuerst war nur der Empfängerakku angesteckt: seine Werte gehören nicht in Min, Max und Ø
    if w.quelleVor and w.quelleVor ~= misst and not w.gezaehlt then
      for _, id in ipairs({ "batteryPct", "cellVoltage", "cellDifference", "packVoltage" }) do local e = w.D[id] if e then e.m, e.n, e.summe, e.l, e.warte = {}, 0, 0, nil, nil end end
    end
    w.quelleVor = misst
    if not reihe then
      if b > a then
        for i = max(nz, nz2), 1, -1 do z[i] = z2[i] end
        nz, aus1, quelle = nz2, aus2, 2
      end
      nz2, aus2 = 0, false
    end
  end
  if A.eigen2 then                                 -- fehlen kurz einzelne Zellen, gilt der Wert nicht (wie bei Akku 1)
    if nz2 >= (w.z2N or 0) or now - w.z2T >= LUECKE_S then w.z2N, w.z2T = nz2, now else nz2 = 0 end
  end
  local typ2 = A.typ2 or A.typ
  if w.falsch2 and w.falsch2 ~= typ2 then w.falsch2 = nil end
  local hoch2 = false
  if nz2 > 0 then
    local lo, hi, summe = spanne(z2)
    if summe < 0.5 then nz2 = 0
    elseif A.eigen2 then
      zelle2, u2, zDiff2 = lo, summe, hi - lo
      local u = summe / nz2                        -- gemessene Zellen gelten vor der Angabe
      hoch2 = zuHoch(u, typ2, A.kenn2)
      if w.weg2 and not w.unterwegs then w.falsch2, w.weg2 = nil, nil end   -- umgesteckt
      proz2 = not hoch2 and not w.falsch2 and zelleProzent(u, A.kenn2) or nil
    else
      for i = 1, nz2 do z[nz + i] = z2[i] end
      nz = nz + nz2
    end
  end
  -- Zwei Antriebsakkus in Reihe, der Regler misst beide zusammen: Der Bereich der Gesamtspannung wächst mit, sonst steht der Balken immer auf voll
  local pv = w.L.values.packVoltage
  if pv and uGes and A.zellen and (w.L.equipment.batteries or 1) > 1 and uGes > pv.hi * 1.15 then
    local k = 1 + (nz2 > 0 and nz2 or A.zellen2 or A.zellen) / A.zellen
    if uGes <= pv.hi * k * 1.05 then pv.lo, pv.hi = pv.lo * k, pv.hi * k end
  end
  -- In Reihe, aber nur einer der beiden misst (der andere noch nicht angesteckt oder ohne Werte): die halbe Reihe ist nicht der Akku
  local halb = reihe and nz > 0 and nz < max(A.zellen or 0, w.zHoch[1] + w.zHoch[2]) and (nz2 == 0 or nz == nz2)
  -- Akkuart von Akku 2 falsch: wie bei Akku 1 bleibt es stehen, bis sie geändert oder umgesteckt ist. Der Empfängerakku hat eine eigene Art
  if u2 then w.tWeg2 = nil else w.tWeg2 = w.tWeg2 or now if now - w.tWeg2 >= LUECKE_S then w.weg2 = true end end
  local rx2 = w.L.equipment.rxPack
  if (w.L.equipment.batteries or 1) > 1 and not (rx2 and rx2.from == 2) and (hoch2 or w.falsch2) then
    w.tZahl2 = w.tZahl2 or now
    if now - w.tZahl2 >= 3 then w.falsch2 = typ2 end
  else w.tZahl2 = nil end
  local zAus = aus1 or (aus2 and not A.eigen2) or halb
  local luecke, n = false, A.zellen
  -- Meldet der Sensor auf einmal weniger Zellen, ohne dass er weg war, fehlt eine Zelle (zFehlt: so viele waren es): kein anderer Akku
  if zAus then w.zFehlt, w.zAb = nil, nil          -- vielleicht umgesteckt
  elseif nz > 0 and nz >= (w.zN or 0) then
    if w.zN == nil or nz >= (w.zFehlt or 0) then w.zFehlt = nil end
    if w.zAb == nil or nz > (w.zN or 0) then w.zAb = now end
    w.zN, w.zT = nz, now
  elseif w.zT and now - w.zT < LUECKE_S then luecke = true
  elseif nz > 0 then
    if w.zAb and w.zT - w.zAb >= 10 then w.zFehlt = w.zFehlt or w.zN end   -- beim Einstecken schwankt die Zahl kurz
    w.zN, w.zT, w.zAb = nz, now, now
  else w.zN, w.zT, w.zFehlt, w.zAb = nil, nil, nil, nil end
  local zelle, mittel, zDiff, zelleA
  if zAus then                                     -- tiefste Zelle unbekannt: Strich, der Alarm rechnet mit dem Mittelwert weiter
    local lo = spanne(z)
    for i = #z, 1, -1 do z[i] = nil end
    n = n or w.zVoll
    if n and w.zGes and w.zGes > n * 1.25 then n = w.zGes end   -- zwei Akkus in Reihe: uGes misst mehr Zellen als angegeben
    mittel = (uGes and uGes >= 1 and n) and uGes / n or nil
    if fremd then lo = nil end
    zelleA = mittel and lo and min(lo, mittel) or mittel or lo
  elseif luecke then
    for i = #z, 1, -1 do z[i] = nil end
  elseif nz > 0 then
    local lo, hi, summe = spanne(z)
    w.zVoll = nz
    uGes = uGes or (parallel and nz2 > 0 and summe / 2 or summe)
    zelle, zDiff, mittel = lo, hi - lo, summe / nz
    if uGes >= 1 and mittel >= 0.5 then w.zGes = (w.zGes or uGes / mittel) * 0.98 + uGes / mittel * 0.02 end   -- so viele Zellen misst uGes
  elseif uGes and n then
    zelle = uGes / n
    mittel = zelle
  end
  -- Mehr, als eine volle Zelle haben kann: Zellenzahl oder Akkuart stimmt nicht. Dann lieber keine Angabe als «100 %» bei leerem Akku, und zwar
  -- bis die Angabe geändert oder umgesteckt ist: Unter Last sinkt die Spannung wieder in den Bereich, richtig wird sie davon nicht.
  local ohneProz, angabe = false, (A.typ or 1) * 100 + (nz > 0 and 0 or A.zellen or 0)
  if w.zFalsch and w.zFalsch ~= angabe then w.zFalsch = nil end
  -- Umgesteckt wird nur am Boden. Sicher ist das, wenn die Höhe es zeigt, oder wenn seit dem Einstecken nachweislich kein Motor lief. Sonst bleibt
  -- der Strich: Nach einem Aussetzer im Flug sähe die Spannung unter Last richtig aus.
  local lief = w.gibtGas or (strom3 or 0) >= 3 or (rpm3 or 0) >= 300
  if w.zFalsch == nil then w.zLief = nil elseif lief then w.zLief = true end
  local boden = not w.unterwegs and (w.hJetzt ~= nil and w.lage ~= nil and now - w.lage[3] >= 6 or not w.zLief and not (w.L.equipment.glider or w.L.equipment.dlg) and (strom3 or rpm3 or w.cfg.gas) ~= nil)
  if w.zFalsch == nil then w.tUlos, w.tUda, w.uAlt = nil, nil, nil
  elseif mittel == nil or mittel < 0.5 then w.tUab, w.tUlos, w.tUda, w.uTief, w.uHoch = (w.tUlos == nil or w.tUda) and now or w.tUab, w.tUlos or now, nil, nil, nil
  elseif w.tUlos then                              -- der Akku war ab. Passt der neue 2 s lang und läuft kein Motor, gilt die Angabe wieder
    w.tUda = w.tUda or now
    -- Weiss niemand, ob es fliegt (nur Spannung): Ein anderer Akku ist es, wenn mindestens eine fast volle Zelle fehlt und die Spannung 8 s ruhig steht.
    -- Ab 7 Zellen fällt sie unter Last ähnlich tief, dort muss der neue zudem fast voll sein
    if uGes and nz == 0 then w.uTief, w.uHoch = min(w.uTief or uGes, uGes), max(w.uHoch or uGes, uGes) end
    if not boden and not w.unterwegs and w.uAlt and w.uTief and now - w.tUda >= 8 and w.uHoch - w.uTief <= max(0.11, w.uHoch * 0.004)
      -- Bei LiPo bis 3 Zellen und fast vollem neuem Akku genügt die halbe Zelle, wenn der alte 10 s ab war: Der falsche hatte vielleicht nur Lagerspannung
      and w.uAlt - w.uHoch >= ((A.typ or 1) == 1 and n <= 3 and w.tUda - w.tUab >= 10 and mittel >= 0.92 * HOECHST[1] and 0.5 or 0.75) * HOECHST[A.typ or 1] and mittel <= 0.962 * HOECHST[A.typ or 1] and (n <= 6 or mittel >= 0.92 * HOECHST[A.typ or 1]) then boden = true end
    if lief or zuHoch(mittel, A.typ, A.kenn) or now - w.tUlos < 2 then w.tUlos = nil
    elseif boden and now - w.tUda >= 2 then w.zFalsch, w.tUlos = nil, nil end
  elseif uGes and nz == 0 then w.uAlt = uGes end
  -- Stimmte die Spannung schon 10 s lang und springt sie dann ohne Lücke um mehr als 30 %, spinnt der Sensor: Das gilt nur, solange es dauert
  local spinnt = false
  if zuHoch(mittel, A.typ, A.kenn) then
    local g = w.uGut
    spinnt = nz == 0 and g ~= nil and g.a == angabe and g.t - g.ab >= 10 and mittel > 1.3 * g.u
  elseif mittel and zelleProzent(mittel, A.kenn) > 0 then
    local g = w.uGut
    if g == nil or g.a ~= angabe then g = { a = angabe, ab = now } w.uGut = g end
    g.u, g.t = mittel, now
  else w.uGut = nil end
  if zuHoch(mittel, A.typ, A.kenn) then
    w.tZahl, ohneProz = w.tZahl or now, true
    if now - w.tZahl >= 3 and not spinnt then w.zFalsch = angabe end
  elseif w.zFalsch then w.tZahl, ohneProz = w.tZahl or now, true
  -- Nur Gesamtspannung und keine Zellenzahl: Akku % und Zelle bleiben leer, ihre Alarme auch. Nach 10 s sagen, was fehlt
  elseif tele and uGes and uGes >= 1 and n == nil and nz == 0 and c.zellen == nil and w.prozJetzt == nil and (w.D.batteryPct or w.D.cellVoltage) then w.tZahl = w.tZahl or now + 7
  else w.tZahl = w.zFehlt and (w.tZahl or now) or nil end
  w.zText = ohneProz and nz > 0 and 2 or 1         -- bei gemessenen Zellen liegt es an der Akkuart
  if ohneProz and nz == 0 then zelle, mittel, zelleA, zDiff = nil, nil, nil, nil end
  if uGes and uGes < 1 and not zAus and not (nz > 0 and mittel and mittel * nz >= 1) then zelle, mittel, zDiff = nil, nil, nil end
  zelleA = zelleA or zelle
  if zDiff2 and not (w.L.equipment.rxPack and w.L.equipment.rxPack.from == 2) then zDiff = max(zDiff or 0, zDiff2) end   -- zwei Antriebsakkus: der schlechtere zählt

  -- Verbrauch ab dem Nullpunkt; beginnt der Sensor selbst von vorn (2 s am Stück geglaubt), ist es ein neuer Akku
  if strom3 and strom3 >= 3 then w.tLast = now end
  local sensor = roh                               -- Stand des Sensors selbst
  if roh and w.mahHoch == nil and w.stand and not w.mahPlus then
    -- Die Funke war aus. Steht der Regler höher als damals, lief er weiter. Sonst beginnt er von vorn: dann entscheidet die Spannung,
    -- ob es derselbe Akku ist. Der Verbrauch läuft bei demselben Akku weiter, wie ein Timer, der das Ausschalten übersteht.
    local s = w.stand(w)
    d.mahP, d.mahR, d.mahV = s.mahP, s.mahR, s.mahV
    -- beschädigte Datei. Ein Zähler, der nie auf 0 geht, darf hoch stehen: Es zählt, was seit dem Nullpunkt dazukam
    if (d.mahP or 0) - max(0, s.mahNull or 0) > 2e5 or (d.mahP or 0) > 5e6 or (d.mahR or 0) > 5e6 then d.mahP, d.mahR = nil, nil end
    local r, u = d.mahR, sekunden()
    w.mahDatei, w.volDatei = (d.mahP or 0) + (r or 0), d.mahV
    d.whP = s.whP
    w.whAlt = c.strom and r and (d.mahP or 0) + r > 5 and (d.whP or 0) > 0 and d.whP / 100 or nil   -- gilt, sobald derselbe Akku feststeht
    if r and roh >= r - 5 and r > 5 then w.mahPlus, w.pruefU = d.mahP and d.mahP > 0 and d.mahP or nil, now w.uA, w.uB = d.mahV and { 0, d.mahV, now } or nil, nil
    elseif r and (d.mahP or 0) + r > 5 then
      w.mahPlus, w.frisch = (d.mahP or 0) + r, r <= 5 and u and (s.flU and (u - s.flU) % 1000000 <= LUFT_S or s.sgU and (u - s.sgU) % 1000000 <= LUFT_S) and "flug" or "aus"
      w.uA, w.uB = d.mahV and { 0, d.mahV, now } or nil, nil
      w.mahZeigt = max(0, min(r, w.mahPlus - max(0, s.mahNull or 0)))   -- das zeigte die Kachel vor dem Ausschalten
    end
  end
  local zurueck = w.mahRueck                       -- der Sensor meldete nur kurz 0 und steht in einem Sprung wieder wie zuvor: kein Neustart des Reglers
  if zurueck and now - zurueck.t > 120 then w.mahRueck = nil
  elseif zurueck and roh and roh >= zurueck.roh - 1 and roh - (w.mahSens or 0) > max(20, zurueck.roh / 2) and (w.mahSens or 0) <= zurueck.ab + 5 then
    flugMah(w, zurueck.plus)
    w.mahPlus, w.mahHoch, w.mahRueck, w.dateiOffen, w.nullM = zurueck.plus, roh + (zurueck.plus or 0), nil, true, nil
    d.mahP, d.mahR = floor((zurueck.plus or 0) + 0.5), floor(roh)
  end
  akkuBlick(w, now, sensor, aus.mah, mittel, strom3, rpm3, uGes and uGes < 1)
  -- Ohne mAh-Sensor, der Empfänger hat eigenen Strom: Fehlte die Akkuspannung am Boden lange und ist sie danach fast voll, ist es ein neuer Akku
  if c.mah ~= nil or w.anVor or w.unterwegs then w.tUweg, w.tUneu = nil, nil
  elseif mittel == nil or mittel < 0.5 then w.tUweg, w.tUneu = w.tUweg or now, nil
  elseif w.tUweg then
    w.tUneu = w.tUneu or now
    if w.tUneu - w.tUweg < PAUSE_AKKU_S or now - w.tUneu > 8 then w.tUweg, w.tUneu = nil, nil
    elseif now - w.tUneu >= 2 and neueSpannung(w) then
      w.tUweg, w.tUneu, w.uA, w.uB = nil, nil, nil, nil
      steht(w)
      if w.gp then w.GPS.akku(w, true) end
      M.neu(w)
      if rec ~= nil and w.sg then w.SEGL.beginnt(w) end
    end
  end
  if roh and w.mahPlus then
    roh = roh + w.mahPlus
  end
  if sensor then w.mahSens = sensor end
  -- Der geglaubte Sprung war ein falscher Messwert: Der Zähler steht wieder dort, wo er vorher war, und zählt von dort weiter
  local sp = w.mahSpr
  if sp and (not tele or now - sp.t > (sp.klein and 10 or 120) or sp.null ~= (d.mahNull or 0)) then w.mahSpr = nil
  elseif sp and roh and roh >= sp.alt - 1 and roh < (sp.alt + sp.neu) / 2 then
    w.mahHoch, w.mahSpr = roh, nil
    falte(w, -(w.mahFalte or 0))
    w.mahStill, w.mahFalte, w.zaehlerX = 0, 0, sensor
    for _, id in ipairs({ "usedMah", "usedPct", "batteryPct" }) do local e, m = w.D[id], sp[id] if e and m then e.m.min, e.m.max = m[1], m[2] end end
  end
  if roh and w.mahHoch and roh > w.mahHoch + SPRUNG_MAH then   -- Sprung nach oben: erst nach 2 s am Stück geglaubt
    w.tSprung, w.mahRoh = w.tSprung or now, roh
    if now - w.tSprung < 2 then roh = w.mahHoch
    else
      w.mahSpr = { alt = w.mahHoch, neu = roh, t = now, null = d.mahNull or 0 }
      for _, id in ipairs({ "usedMah", "usedPct", "batteryPct" }) do local e = w.D[id] if e then w.mahSpr[id] = { e.m.min, e.m.max } end end
    end
  elseif roh then
    w.tSprung = nil
    -- Auch ein kleiner Sprung kann ein falscher Messwert sein. Er gilt sofort, fällt der Zähler aber gleich zurück, war es kein Neustart des Reglers
    if w.mahHoch and w.mahSpr == nil and sensor >= 30 and roh > w.mahHoch + 20 and roh - w.mahHoch < sensor then
      w.mahSpr = { alt = w.mahHoch, neu = roh, t = now, null = d.mahNull or 0, klein = true }
      for _, id in ipairs({ "usedMah", "usedPct", "batteryPct" }) do local e = w.D[id] if e then w.mahSpr[id] = { e.m.min, e.m.max } end end
    end
  end
  if roh then
    if w.mahHoch == nil and w.stand then           -- erster Wert: Nullpunkt und Startwert des Modells, vielleicht hat sie ein anderes Widget gesetzt
      local s = w.stand(w)
      d.mahNull, d.ankP, d.ankM = s.mahNull, s.ankP, s.ankM
    end
    local hoch = w.mahHoch or ((d.mahNull or 0) > 0 and d.mahNull or nil)
    local tief = hoch and roh < hoch - 5
    -- Nach einem Neustart im Flug steht der Zähler noch auf 0: ein neuer Akku zeigt sich nur an der Pause oder der Spannung
    local null = not tief and w.mahPlus and (w.frisch or sensor <= 5 and (w.tMahDa or neueSpannung(w)))
    if tief or null then
      if w.tFall == nil then w.tFall, w.rohFall = now, sensor end
      if w.frisch then                             -- gleich nach dem Einschalten: bis zum Entscheid steht ein Strich da
        roh = nil
        if w.neuWunsch or now - w.tFall >= 2 and not wartet(w, now) then
          local neu, alt = neueSpannung(w)
          if w.neuWunsch then neu, alt = true, false
          elseif w.nullWunsch then neu, alt = false, false
          elseif w.frisch == "flug" and w.tGas == now then neu, alt = false, true end   -- eben geflogen und der Motor läuft: niemand steckt um und gibt sofort Gas
          if not neu and not w.nullWunsch and (alt or not w.uRuhe and w.frisch == "flug" or fraglich(w, w.mahPlus)) then
            w.mahHoch = sensor + w.mahPlus
            weiter(w)
            if w.frisch == "aus" and w.uRuhe then d.flU, d.sgU = nil, nil steht(w) neuerFlug(w) end   -- ausgesteckt, also gelandet
          else
            w.mahHoch, w.mahPlus, w.tLast = sensor, nil, nil
            d.mahP, d.mahR, d.mahV, w.dateiOffen = nil, nil, nil, true
            if (d.mahNull or 0) > 0 then d.mahNull = 0 end
            neuerAnker(w)
            if neu then sicherNeu(w) d.flU, d.sgU = nil, nil steht(w) M.neu(w) if rec ~= nil and w.sg then w.SEGL.beginnt(w) end end
          end
          if not w.nullWunsch then genullt(w) end
          roh, w.frisch, w.tFall, w.uA, w.uB, w.nullWunsch, w.neuWunsch = w.mahHoch, nil, nil, nil, nil, nil, nil
        end
      elseif now - w.tFall < 2 or wartet(w, now) then if tief then roh = w.mahHoch or roh end
      elseif w.mahHoch and gleicherAkkuNoch(w) ~= false then
        if tief then
          local vor = hoch - (w.mahPlus or 0)
          w.mahRueck = { ab = w.rohFall, roh = vor, plus = w.mahPlus, t = now }
          local plus = w.rohFall <= vor / 2 and hoch or hoch - w.rohFall   -- nur ein Stück gefallen: von dort weiter
          flugMah(w, plus)
          w.mahPlus = plus
          d.mahP, d.mahR, w.tMahR, w.dateiOffen = floor(w.mahPlus + 0.5), floor(sensor), now, true if w.fl then w.fl.merk = true end
          roh = sensor + w.mahPlus
          w.mahHoch = roh
          if w.rohFall <= vor / 2 then genullt(w, w.rohFall > vor / 5, w.kurzStill) end
        end
        if w.tMahDa and w.mahWeg > AKKU_WEG_S and w.uRuhe then steht(w) neuerFlug(w) end   -- länger ausgesteckt: ein neuer Flug mit demselben Akku
        weiter(w, max(0, w.mahHoch - (d.mahNull or 0)))
        w.tFall, w.tMahDa = nil, nil
      else
        if tief then genullt(w) end
        roh = sensor
        w.mahHoch, w.tFall, w.mahPlus, w.tLast, w.mahRueck, w.tMahDa, w.uA, w.uB = roh, nil, nil, nil, nil, nil, nil, nil
        if (d.mahNull or 0) > 0 then d.mahNull, w.dateiOffen = 0, true end
        if d.mahR then d.mahP, d.mahR, d.mahV, w.dateiOffen = nil, nil, nil, true end
        w.vorPause = nil
        neuerAnker(w)
        steht(w)
        if w.gp then w.GPS.akku(w, true) end
        M.neu(w)
        if rec ~= nil and w.sg then w.SEGL.beginnt(w) end
      end
    else
      w.mahHoch, w.tFall = roh, nil
      if w.nullWunsch then d.mahNull, w.nullWunsch, w.dateiOffen = floor(roh + 0.5), nil, true end   -- «Auf 0» noch vor dem ersten Wert, der Zähler lief weiter
      -- Der Zähler lief über die Pause weiter, etwa mit eigener Versorgung: auch dann zeigt die Spannung den neuen Akku
      local t = w.tMahDa and w.mahWeg >= PAUSE_AKKU_S and w.tMahDa or w.pruefU
      if t and now - t >= 2 then
        local gas = w.tGas == now                  -- der Zähler läuft weiter und der Motor auch: mitten im Flug
        local neu = not gas and neueSpannung(w)
        if neu or gas or w.uRuhe and not w.uUnklar and (w.uJetzt or FLACH[A.typ]) or now - t > 5.5 then
          local alt, weg, leer = w.uB or w.uA, w.pruefU and 0 or w.mahWeg, w.stromlos or w.pruefU   -- leer: ausgesteckt, oder die Funke war aus
          w.tMahDa, w.pruefU, w.stromlos = nil, nil, nil
          if neu then
            d.mahNull, w.vorPause, w.uA, w.uB, w.dateiOffen = floor(roh + 0.5), nil, nil, nil, true
            neuerAnker(w)
            sicherNeu(w)
            steht(w)
            if w.gp then w.GPS.akku(w, true) end
            M.neu(w)
            if rec ~= nil and w.sg then w.SEGL.beginnt(w) end
          else
            -- Fast voll, aber kaum mehr als vorher, halbvoll und deutlich mehr, oder der alte Stand fehlt. LiFe, NiMH und ohne Spannung zeigt es sich gar nicht
            local p, v = w.uJetzt and zelleProzent(w.uJetzt, A.kenn), alt and alt[2]
            if not w.gibtGas and (p and (v and (p >= 95 and p >= v + 5 or p >= 80 and p >= v + 12 or p >= v + 30) or not v and leer and p >= 95) or (FLACH[A.typ] or p == nil) and (leer or weg >= 20)) then fraglich(w, roh, true) end
            if w.vorPause or weg >= PAUSE_AKKU_S or leer then weiter(w, max(0, roh - (d.mahNull or 0)), leer) end
          end
        end
      end
    end
  end
  -- Stand für das nächste Einschalten. Geschrieben wird er beim Abstellen des Motors, wenn die Telemetrie abreisst, und sonst selten
  -- Nicht, solange der Entscheid offen ist: die anderen Widgets lesen hier noch den Stand des alten Akkus
  if roh and not w.tFall and not w.pruefU and not w.tMahDa and (w.mahPlus or sensor > 5) then
    local lief = now - (w.tLauf or -99)
    if now - (w.tMahR or -99) >= 2 or lief >= 0.5 and w.liefVor or lief >= 6 and not w.ruhte then
      d.mahP, d.mahR, w.tMahR = floor((w.mahPlus or 0) + 0.5), floor(sensor), now
      if (w.wh or 0) > 0 then d.whP = floor(w.wh * 100 + 0.5) end
      -- bis zur Antwort bleibt der Stand des alten Akkus: Geht die Funke vorher aus, fragt das Lua nach dem Einschalten nochmals
      local fragt = fragtNoch(w)
      local p = (lief < 5 or w.uJetzt) and not fragt and akkuStand(w, now, w.uJetzt)
      if fragt then w.fragte = true end
      if p then
        if d.mahV == nil and lief >= 5 or w.fragte then w.dateiOffen, w.fragte = true, nil end   -- der erste Stand nach dem Flug oder der Antwort: gleich sichern, falls die Funke bald ausgeht
        d.mahV = floor(p + 0.5)
      end
      local mehr, seit = d.mahP + d.mahR - (w.mahDatei or 0), now - (w.tMahDatei or -99)
      if lief >= 0.5 and (mehr >= 40 and seit >= 5 or (mehr >= 5 or mehr < 0 or math.abs((d.mahV or 0) - (w.volDatei or 0)) >= 3) and seit >= 30) or lief < 0.5 and mehr >= 20 and seit >= 60 then w.dateiOffen = true end
    end
    w.liefVor, w.ruhte = lief < 0.5, lief >= 6
  elseif sensor == nil and w.mahHoch and w.mahSens and w.mahSens > 5 and not w.tFall and not w.frisch and (w.mahPlus or 0) + w.mahSens >= (w.mahDatei or 0) + 5 and now - (w.tMahDatei or -99) >= 3 then
    d.mahP, d.mahR, w.dateiOffen = floor((w.mahPlus or 0) + 0.5), floor(w.mahSens), true
    if (w.wh or 0) > 0 then d.whP = floor(w.wh * 100 + 0.5) end
  end
  local mah = roh and max(0, roh - (d.mahNull or 0)) or nil
  local kap = (mah and A.kapaz > 0) and mah / A.kapaz * 100 or nil

  -- Akkuart, Zellenzahl oder Tabelle eben geändert: der Startwert von vorher gilt nicht mehr
  local V = w.akkuVor
  local kenn = type(A.kenn) == "table" and table.concat(A.kenn, " ") or A.kenn   -- jedes Laden des Layouts bringt eine neue Tabelle mit
  if V == nil then
    w.akkuVor = { A.typ, A.zellen, kenn }
    if w.D.batteryPct then                         -- auch im Studio geändert und neu geladen
      local art = ankerArt(A)
      if d.ankA and d.ankA ~= art then neuerAnker(w) end
      if d.ankA ~= art then d.ankA, w.dateiOffen = art, true end
    end
  elseif V[1] ~= A.typ or V[2] ~= A.zellen or V[3] ~= kenn then
    V[1], V[2], V[3] = A.typ, A.zellen, kenn
    neuerAnker(w)
    if w.D.batteryPct then d.ankA = ankerArt(A) end
    -- Bei laufendem Motor lässt sich nicht neu messen: bis zur nächsten Ruhe zählt der alte Startwert weiter, nie wieder von 100 % an
    w.ankerAlt, w.tRuhe, w.ruheProz, w.uA, w.uB = w.anker and true or nil, nil, nil, nil, nil
  end
  -- Der Startwert kam vom Empfängerakku, der zuerst angesteckt war
  if w.ankerQ and w.ankerQ ~= quelle then
    if w.anker then w.anker = nil neuerAnker(w) end
    w.ankerQ, w.ruheProz, w.tRuhe = nil, nil, nil
  end
  -- Akku %: Wert vom Regler, sonst Startwert aus der Ruhespannung und danach mit den mAh heruntergezählt, sonst die Zellenspannung allein.
  -- Diese gilt immer jetzt: ein festgehaltener Wert stünde nach einem vollen Akku noch da, solange der Motor läuft oder ein Sensor fehlt.
  local proz, zaehlt
  -- Bleibt der mAh-Sensor stehen, obwohl Strom fliesst, zählt das Lua für Akku % aus dem Strom weiter (mahStill) und legt es alle 5 % in den
  -- Startwert (mahFalte: so viel davon). Ein Sensor mit groben Schritten holt seinen Teil selbst nach, dann wird es zurückgenommen.
  -- Der kleinste Strom seit dem Einschalten gilt als Nullpunktfehler des Sensors, bei kleinen Akkus höchstens 2 C.
  local klein = min(A.kapaz > 0 and A.kapaz / 500 or 3, 5)
  if strom then w.stromNull = min(w.stromNull or klein, max(0, strom)) end
  if sensor and w.zaehlerX and sensor ~= w.zaehlerX then
    if not (w.tSprung and now - w.tSprung < 2) then
      local da, falt = max(0, sensor - w.zaehlerX), w.mahFalte or 0
      local offen = (w.mahStill or 0) + falt
      falte(w, (offen > 2 * da + klammer(A.kapaz * 0.02, 8, 30) and offen - da or 0) - falt)
      w.mahStill, w.mahFalte, w.zaehlerX = 0, 0, sensor
    end
  elseif sensor then
    if w.zaehlerX and strom and strom >= w.stromNull + min(3, klein) then w.mahStill = (w.mahStill or 0) + strom * min(dt, 1) / 3.6 end
    w.zaehlerX = sensor
    local n = w.mahStill or 0
    if mah and n > max(15, A.kapaz * 0.05) then w.mahStill, w.mahFalte = 0, (w.mahFalte or 0) + n falte(w, n) end
  elseif aus.mah and w.mahDa and strom and strom >= w.stromNull + min(3, klein) then w.mahStill = (w.mahStill or 0) + strom * min(dt, 1) / 3.6 end
  -- Fällt der mAh-Sensor ganz aus, bleibt sein letzter Stand (mahDa) die Grundlage. Ohne Strom gibt es nichts zu zählen: dann gilt die Spannung.
  if mah then w.mahDa = mah elseif aus.mah and strom3 == nil then w.mahDa = nil end
  local mahL = mah or aus.mah and w.mahDa or nil
  local mahP = mahL and mahL + (w.mahStill or 0) or nil
  local kapP = (mahP and A.kapaz > 0) and mahP / A.kapaz * 100 or nil
  local function anker(p) local d3 = w.anker and w.anker[3] w.anker, w.mahStill, w.mahFalte, w.ankerQ = { d3 and min(p, d3) or p, mahL, d3 }, 0, 0, quelle end
  -- auch ohne Spannung: der Startwert steht in der Modelldatei
  if roh then ankerHolen(w, roh, strom3 and strom3 >= (w.stromNull or 0) + 3) end
  local tabelle = not ohneProz and mittel and mittel > 0.5 and zelleProzent(mittel, A.kenn) or nil
  -- ELRS-Empfänger, die nur die Spannung messen, senden Akku % und mAh immer als 0: Solange nie etwas anderes kam, ist das kein Messwert
  if (prozS or 0) > 0 or (sensor or 0) > 0 then w.prozEcht = c.proz elseif prozS == 0 and tabelle and w.prozEcht ~= c.proz then prozS = nil end
  local prozS3, mah3 = halte(w, "proz", prozS, now), halte(w, "mah", mah, now)
  if tabelle then
    local ruhe = (strom3 == nil or strom3 < (w.tLast == nil and 3 or 2)) and   -- lief der Motor schon, ist die Spannung bei 2 bis 3 A noch eingebrochen
      (rpm3 == nil or rpm3 < 300) and (strom3 ~= nil or rpm3 ~= nil or not (aus.strom or aus.rpm) and now - (w.tLauf or -99) > 4)   -- ohne beide zeigt es der Verbrauch, alle 3 s
    local ak = w.anker
    if ak and ak[2] == nil then
      if not ruhe then ak[2] = 0 elseif mahL then ak[2] = mahL end
      ankerMerken(w)
    end
    -- Motor an, bevor die Ruhespannung 2 s lang stand: die höchste bis dahin gilt, nicht «voll»
    if ruhe and w.anker == nil then w.ruheProz, w.ankerQ = max(w.ruheProz or 0, tabelle), quelle
    elseif not ruhe and w.anker == nil and w.ruheProz then w.anker, w.ruheProz = { w.ruheProz, mahL or 0 }, nil ankerMerken(w) end
    ak = w.anker
    if not ruhe then w.tRuhe = nil
    -- noch fast nichts verbraucht und die Spannung zeigt mehr: der erste Wert war zu tief, etwa beim Einschalten des Reglers
    elseif ak == nil or w.ankerAlt or mahL and ak[2] and mahL - ak[2] < max(10, A.kapaz * 0.005) and min(tabelle, ak[3] or 100) > ak[1] + 2 then
      w.tRuhe = w.tRuhe or now
      if now - w.tRuhe >= 2 then anker(tabelle) w.ankerAlt, w.tRuhe = nil, nil ankerMerken(w) end
    else w.tRuhe = nil end
    -- Am Boden zeigt die Spannung klar weniger als gezählt: Kapazität zu gross eingestellt oder ein angebrauchter Akku. Dann gilt sie,
    -- und solange der Motor steht, folgt der Startwert ihr weiter (sie erholt sich noch)
    -- In der ersten Minute nach dem Motorlauf ist sie noch eingebrochen und zeigt leicht 20 % zu wenig: bis dahin zählt erst ein grosser Unterschied
    if ruhe and kapP and ak and ak[2] and not w.ankerAlt and (not FLACH[A.typ] or tabelle < 30 and not w.uUnklar) and ak[1] - (mahP - ak[2]) / A.kapaz * 100 > tabelle + (now - (w.tLauf or -99) < 60 and 30 or 15) then
      w.tTiefer = w.tTiefer or now
      if now - w.tTiefer >= 10 then
        if FLACH[A.typ] then ak[3] = klammer(ak[1] - (mahP - ak[2]) / A.kapaz * 100, 0, 100) end   -- erholt sie sich, gilt höchstens der gezählte Stand: halbvoll sieht dort wie voll aus
        w.ankerAlt, w.tTiefer = true, nil
      end
    else w.tTiefer = nil end
    w.tOhneU = nil
    -- Ohne Ruhewert (Strom steht am Boden, Funke erst im Lauf eingeschaltet) gilt nicht «voll»: Unter Last zeigt die Spannung höchstens zu
    -- wenig, mit dem Verbrauch dazu war also mindestens so viel im Akku. Der höchste Wert davon ist der Start.
    if kapP and w.anker == nil and not ruhe then w.mindest = min(100, max(w.mindest or 0, tabelle + kapP)) zaehlt = w.mindest - kapP else w.mindest = nil end
  elseif kapP and uGes == nil and nz == 0 then     -- es kommt gar keine Spannung: 10 s warten, dann vom vollen Akku an
    w.tOhneU = w.tOhneU or now
    if now - w.tOhneU >= 10 then zaehlt = 100 - kapP end
  end
  if w.zFalsch then zaehlt = nil                   -- auch der Startwert des vorigen Akkus sagt dann nichts
  elseif kapP and w.anker then zaehlt = w.anker[1] - (mahP - (w.anker[2] or mahL)) / A.kapaz * 100 end   -- auch wenn die Spannung ausfällt
  local mitZaehler = A.kapaz > 0 and (mah3 or mahL)   -- fällt der %-Sensor oder der Zähler aus, gilt die nächste Quelle: sonst käme kein Alarm mehr
  if prozS3 then proz = prozS elseif mitZaehler then proz = zaehlt else proz = tabelle end
  local zeigt = proz
  if A.prozArt == 2 then zeigt = prozS elseif A.prozArt == 3 and A.kapaz > 0 and (mitZaehler or not aus.mah) then zeigt = zaehlt elseif A.prozArt == 3 then zeigt = tabelle elseif A.prozArt == 4 then zeigt = tabelle end
  zeigt = zeigt and klammer(zeigt, 0, 100)
  if proz then proz = klammer(proz, 0, 100) end
  if tele then w.prozJetzt = A.prozArt == 3 and zeigt or proz end   -- «Verbrauch» gewählt: auch «Auf 0» geht davon aus

  local leistung = (uGes and strom) and uGes * max(0, strom) or nil
  if leistung then
    local s = dt + (w.leistVor and w.leistAus or 0)   -- leistAus: so lange fehlte der Wert (Empfangslücke)
    if s > 0 and s <= 5 then w.wh = (w.wh or 0) + leistung * s / 3600
    elseif s <= PAUSE_S and strom >= 3 and w.leistVor then w.wh = (w.wh or 0) + (leistung + w.leistVor) / 2 * s / 3600 end   -- vorher und nachher lief der Motor
    w.leistVor, w.leistAus, w.uZuletzt = strom >= 3 and leistung or nil, 0, uGes
  else w.leistAus = (w.leistAus or 0) + dt end

  -- Empfang: dBm (negativ, ELRS/Crossfire) läuft intern um DBM höher. Eine 0, bevor der Sensor je gesendet hat, zählt nicht, sobald ein
  -- anderer Empfangssensor schon Werte liefert.
  local e24, e900, v24, v900, rxv, lq = s("rssi"), s("rssi2"), s("vfr"), s("vfr2"), s("rxvfr"), s("lq")
  grenzenNach(w, now, e24, e900)
  if tele then dbmMerken(w, 1, e24) dbmMerken(w, 2, e900) else dbmOhneModell(w) end
  local function hat(k) return c[k] ~= nil and da[k] == c[k] end
  if e900 == 0 and not hat("rssi2") then e900 = nil end
  -- Sendet ein dBm-Sensor 0, ist die Verbindung weg: Das gilt als tiefster Wert (-140 dBm), damit der Alarm kommt
  local em = w.empf or {}
  local dbm = e24 ~= nil and (e24 < 0 or e24 == 0 and em[1] == true)
  if dbm and e24 < 0 then e24 = e24 + DBM end
  local dbm9 = e900 ~= nil and (e900 < 0 or e900 == 0 and em[2] == true)
  if dbm9 and e900 < 0 then e900 = e900 + DBM end
  if e24 then alsDbm(w, "rssi24", dbm) end
  if e900 then alsDbm(w, "rssi900", dbm9) end
  if e24 or e900 then alsDbm(w, "signalDb", e24 and dbm and (e900 == nil or dbm9 or e24 >= e900) or e900 ~= nil and dbm9 and (e24 == nil or e900 > e24) or false) end
  if hat("vfr") or hat("rssi") or hat("vfr2") or hat("rssi2") or hat("rxvfr") or hat("lq") then
    if v24 == 0 and not hat("vfr") then v24 = nil end
    if v900 == 0 and not hat("vfr2") then v900 = nil end
    if rxv == 0 and not hat("rxvfr") then rxv = nil end
    if e24 == 0 and not hat("rssi") then e24 = nil end
  end
  local r1h, r9h = halte(w, "r1", e24, now), halte(w, "r9", e900, now)
  local besser = nil                               -- setzt ein Band kurz aus, bleibt die Wahl des besseren stehen
  if e24 or e900 then besser = max(r1h or -1, r9h or -1) end
  -- Empfang %: VFR (bei zwei Bändern das bessere), sonst RX VFR; ein ausgefallener VFR zählt als da
  local v1h, v9h, rxh = halte(w, "v24", v24, now), halte(w, "v9", v900, now), halte(w, "rx", rxv, now)
  local vfrDa = v1h ~= nil or v9h ~= nil or aus.vfr or aus.vfr2
  local prozE = nil
  if v24 or v900 then prozE = max(v1h or -1, v9h or -1)
  elseif not vfrDa then prozE = rxv or (rxh == nil and not aus.rxvfr and lq) or nil end

  local bec, bec2 = s("bec"), s("bec2")
  -- Unter 0,5 V ist kein zweiter Empfängerakku da. Hatte er schon Spannung, ist er ausgefallen: dann gelten auch 0 V
  if bec2 and bec2 >= 3 then da.bec2U = c.bec2 elseif bec2 and bec2 < 0.5 and da.bec2U ~= c.bec2 then bec2 = nil end
  -- Motor an? Schalter «Motor aus» geht vor, sonst Strom ab 3 A oder Gas ab 10 %
  local motorAus, gas = aktiv(c.swMotor), nil
  if c.gas then
    local g = zahl(c.gas)
    if g then
      local lo, hi = grenzen(c.gas)
      gas = klammer((g - lo) / (hi - lo) * 100, 0, 100)
      if c.gasInv then gas = 100 - gas end
    end
  end
  local an
  local eq, treibt = w.L.equipment, nil            -- treibt: Segler, DLG und Verbrenner bestimmen selbst, wann geflogen wird
  local frei = not eq.glider and not eq.dlg        -- sonst bestimmt der Segler den Flug
  -- Jet und Turbinen-Heli: geflogen wird, solange die Turbine läuft, ein neuer Start am Boden ist ein neuer Flug. Strom, Gas und Schalter zählen
  -- nur, solange die ECU noch keinen Zustand gemeldet hat.
  local nurTurbine = w.tu and frei and rec == nil and not eq.electric and not eq.gas and (w.tu.g ~= nil or c.swMotor == nil and c.gas == nil and c.strom == nil)
  -- zwei Antriebe: wann ein neuer Flug beginnt, steht unten bei «start»
  local kombi = frei and rec == nil and (w.tu and (eq.electric or eq.gas) or eq.gas and eq.electric) and true or false
  if w.tu then
    if nurTurbine then                             -- auch nach einem kurzen Fehlstart von vorn; in der Luft neu gestartet zählt zum selben Flug
      if not w.tu.dreht then w.tu.imFlug = w.boden == false or nil
      elseif not w.drehVor and not w.tu.imFlug and (w.gezaehlt or (w.zeit or 0) > 0) then M.neu(w) end
    end
    if w.tu.dreht ~= w.drehVor and w.sg and w.sg.f then w.sg.merk = true end   -- An- und Abstellen gleich sichern
    w.drehVor = w.tu.dreht
    if kombi then w.tu.imFlug = true end           -- die Laufzeit beginnt hier nur mit dem neuen Flug von vorn
  end
  local function ab(id, x) setze(w, id, x) end
  local hoehe, speed, vario = s("hoehe"), s("speed"), s("vario")
  local turbo = w.tu ~= nil and w.tu.dreht == true
  w.hJetzt = hoehe
  -- Beim Segler bleibt der Schalter im Gleitflug oft scharf: ob der Motor läuft, sagen dann Strom, Gas oder Drehzahl, wenn es sie gibt
  local scharf = motorAus == false and eq.glider and (c.strom or c.gas or c.rpm) ~= nil
  if motorAus ~= nil and not scharf then an = not motorAus else an = (strom3 or 0) >= 3 or (gas or 0) >= 10 end
  -- Der Schalter sagt «aus», es fliesst aber Motorstrom: falsch zugewiesen. Die Flugzeit zählt trotzdem, sonst schwiege ihr Alarm
  if frei and motorAus and (strom or 0) >= 5 then w.tTrotz = w.tTrotz or now an = now - w.tTrotz >= 3 elseif strom3 == nil or strom3 < 5 then w.tTrotz = nil end
  local dreh3 = max(rpm3 or 0, halte(w, "kopf", kopf, now) or 0)
  -- nur die Drehzahl ist da, oder der Regler meldete seit dem Einstecken nie 3 A (keine Strommessung)
  if (motorAus == nil or scharf) and (strom3 == nil or w.tLast == nil) and gas == nil and not w.tu and not w.gs then an = dreh3 >= 300 end
  -- Stromsensor im Flug ausgefallen und nichts anderes zeigt den Motor: der Flug läuft weiter, bis die Höhe die Landung zeigt
  if frei and rec == nil and motorAus == nil and strom3 == nil and gas == nil and dreh3 < 300 and aus.strom and not (w.tu or w.gs) and w.anVor and w.unterwegs then an = true end
  local anE = an                                   -- der Elektromotor allein, für «Motor»; neben Turbine oder Verbrenner zählt nur sein Strom
  if (w.tu or eq.gas and eq.electric) and strom3 then anE = strom3 >= 3 end
  if nurTurbine then an = turbo elseif turbo then an = true end   -- FES und Turbine: geflogen wird, solange einer von beiden läuft
  local gps = hoehe and gpsHoehe(c.hoehe)          -- GPS: Höhe über Meer, vor dem ersten Fix eine glatte 0
  if gps then                                      -- die 0 ohne Fix ist keine Höhe; am Meer (zuletzt um 0 m) ist sie es doch
    if hoehe == 0 and math.abs(w.hGps or 1e9) > 20 then hoehe = nil else w.hGps = hoehe end
  end
  w.gpsH = gps or nil
  -- Andere Höhenquelle (GPS statt Vario oder umgekehrt): die Höhe über dem Start bleibt, der Nullpunkt gilt neu
  if hoehe and tele then
    if w.hArt ~= nil and w.hArt ~= gps and w.hStart then
      local hoch = w.hBoden or 0
      w.hStart, w.hFort, w.hFrag, w.lage, w.hFolgt = hoehe - hoch, gps and hoch > 15 or nil, true, nil, nil
    end
    w.hArt = gps
  end
  if gps and hoehe and tele and w.hStart == nil then
    if w.sg and not w.hFrag then w.hStart = w.SEGL.startHoehe(w) end   -- nur gleich nach dem Einschalten
    local u = not w.hFrag and w.hStart == nil and d.hsN and d.hsU and sekunden()
    if u and (u - d.hsU) % 1000000 <= LUFT_S and hoehe - (d.hsN - 1000) > 15 then w.hStart = d.hsN - 1000 end   -- im Flug neu gestartet: der Boden von vorher gilt weiter
    w.hFort, w.hFrag = w.hStart ~= nil, true
  end
  if hoehe and tele and w.hStart == nil then w.hStart, w.hFolgt = hoehe, gps and {} or nil end
  -- ohne GPS-Kachel (sonst gps.lua): der erste Fix liegt oft weit daneben, darum folgt der Nullpunkt 10 s verzögert, bis zum ersten Mal ein Antrieb läuft
  local fo = gps and hoehe and tele and not (w.gp or w.sg or w.dl) and w.hFolgt
  if fo then
    if an or dreh3 >= 300 or w.gs and w.gs.lauf then w.hFolgt = nil
    elseif (speed or 0) > 20 then w.hFolgt = {}
    elseif (w.tu and w.tu.g ~= nil or not w.tu and (motorAus ~= nil or (strom3 or gas or rpm3) ~= nil)) and (#fo == 0 or now - fo[#fo][2] >= 1) then
      fo[#fo + 1] = { hoehe, now }
      if #fo > 10 then w.hStart = table.remove(fo, 1)[1] end
    end
  end
  if gps and hoehe and w.gp and not w.gp.hOk and not w.hFort then w.hStart = hoehe end   -- mit wenig Satelliten liegt die Höhe weit daneben
  local hS = gps and hoehe and hoehe - (w.hStart or hoehe) or hoehe
  if hS then w.hBoden = hS end
  local g = w.gp                                   -- laut GPS unterwegs, auch tief am Hang: nicht gelandet
  w.saust = speed ~= nil and speed > SAUST and gpsHoehe(c.speed, 0x0830)
    or g ~= nil and (g.tempo or 0) * 3.6 > 2 * SAUST and now - (g.tNeu or -9) < 3 and (g.sat or 7) >= 7
  if w.gs then
    local lauf, start = w.GAS.lesen(w, now, dt, rpm or c.rpm == nil and kopf or nil, motorAus, aktiv(c.swChoke), s, ab)
    if lauf == nil and w.GAS.weiter(w, dt, hoehe and hoehe - (w.hStart or hoehe) > 15 and w.lage and now - w.lage[3] < 6) then lauf = true end   -- Drehzahlsensor im Lauf ausgefallen
    if eq.gas and lauf ~= nil then
      -- Hybrid: geflogen wird auch, wenn nur der Elektromotor läuft; springt der Verbrenner dann an, bleibt es derselbe Flug
      local mitE = eq.electric and strom3 and strom3 >= 3
      if start and frei and not kombi and rec == nil and not (hoehe and w.unterwegs) then neuerFlug(w) end   -- in der Luft bleibt es derselbe Flug
      an, treibt = lauf or mitE or turbo, "gas"
    end
  end
  -- Zwei Antriebe: Springt am Boden einer an, während beide standen, beginnt vielleicht ein neuer Flug. Sicher ist es, sobald Turbine
  -- oder Verbrenner läuft oder das Modell abhebt; er zählt dann ab dem ersten Start. Rollen mit dem Elektromotor gehört noch zum alten.
  if kombi and tele then
    if not an then if (w.ruheT or 0) >= 10 then w.start = nil end   -- kurz vom Gas beim Rollen: der erste Start gilt weiter
    elseif not w.anVor and w.ruhe and not w.start then w.start = { zeit = w.geflogen and w.zeit or 0, lz = w.gs and w.gs.lz, flug = w.gs and w.gs.flug, t = now } end
    local v = w.start
    local los = v and (turbo or treibt == "gas" and w.gs.lauf or hoehe and hoehe - (w.hStart or hoehe) > 15)
    if los and v.zeit == 0 then w.start = nil         -- der allererste Start: das Rollen davor gehört schon zu diesem Flug
    elseif los then
      local z, tz, tg = (w.zeit or 0) - v.zeit, turbo and (w.tu.zeit or 0) - (w.tu.vorher or 0) or 0, turbo and w.tu.gezaehlt or nil
      local lz, fl = w.gs and w.gs.lz - v.lz, w.gs and w.gs.flug - v.flug
      neuerFlug(w, v.zeit)                         -- der alte Eintrag endet, wo er am Boden stand
      w.zeit = z
      if w.tu then w.tu.zeit, w.tu.gezaehlt = tz, tg end
      if w.gs then w.gs.lz, w.gs.flug = lz, fl end
    end
    -- Schon geflogen? Nur Gerolltes gehört zum kommenden Flug, egal wie lange es dazwischen stand. Ohne Höhe lässt sich das nicht sagen.
    if an and not hoehe or turbo or w.gs and w.gs.lauf or hoehe and hoehe - (w.hStart or hoehe) > 6 then w.geflogen = true end
    -- bis das feststeht, bleibt der Eintrag des vorigen Flugs stehen (fluege.lua)
    w.vorstart = w.start ~= nil and w.start.zeit > 0 and w.gezaehlt and (hoehe ~= nil or now - w.start.t < 30) or nil
  end
  local da2 = motorAus ~= nil or strom ~= nil or gas ~= nil or rpm ~= nil or w.tu ~= nil and w.tu.g ~= nil   -- weiss das Lua schon, ob einer läuft?
  local antrieb = an                               -- läuft ein Motor? Beim Segler und Wurfgleiter heisst an ab hier «fliegt»
  local motorzeit
  if w.sg then
    local motor = nil                              -- nil = Segler ohne Motor
    if treibt == "gas" then motor = an
    elseif (eq.glider or {}).kind ~= 1 and (c.swMotor or c.gas or c.strom) then motor = an or turbo
    elseif w.tu then motor = turbo end
    -- Regler stumm: Ob der Motor läuft, weiss niemand. Lief er und steigt das Modell weiter, gilt er als laufend, sonst wäre die Ausklinkhöhe zu tief und der Rest des Steigflugs Thermik
    w.motU = motor == false and tele and motorAus == nil and gas == nil and strom3 == nil and rpm3 == nil and (aus.strom or aus.rpm) and true or nil
    if w.motU and w.sg.mVor and (vario or 0) > 0.5 then motor = true end
    local fliegt, ende, neu, mot, fort = w.SEGL.lesen(w, now, dt, hS, vario, motor, aktiv(c.swAus), w.zeit or 0, ab)
    motorzeit = motor ~= nil and (mot or 0) or nil
    if eq.glider and not eq.dlg and rec ~= nil then
      if treibt == "gas" and not eq.electric then w.motorAn = an else w.motorAn = anE end
    elseif eq.glider and not eq.dlg then
      if treibt == "gas" and not eq.electric then w.motorAn = an else w.motorAn = anE end
      if neu then
        local lauf, zaehlt = turbo and (w.tu.zeit or 0) - (w.tu.vorher or 0) or 0, turbo and w.tu.gezaehlt   -- am Boden angelassen: die Turbine läuft schon eine Weile
        neuerFlug(w) mitVorlauf(w, neu)
        if w.tu then w.tu.zeit, w.tu.gezaehlt, w.tu.imFlug = lauf, zaehlt, nil end
      end
      if w.tu then w.tu.imFlug = w.sg.f ~= nil and (w.tu.imFlug or turbo) end   -- turbine.lua: weitere Läufe im selben Flug zählen dazu
      if fort and (not w.fl or (d.sgT or 0) < 30) then   -- mit Flugliste setzt sie den Flug fort, sobald er dort steht (ab 30 s)
        w.zeit, w.gezaehlt = fort, (d.sgT or 0) >= 30 or nil
        if w.vorPause == nil then w.wh = max(w.wh or 0, (d.sgW or 0) / 100) end   -- sonst zählt weiter() die Wh dazu
        if w.tu then M.laufWeiter(w, d.sgL, d.sgA or 0, fort - (d.sgT or 0)) w.tu.imFlug = true end
      end
      -- wieder angelassen, aber noch nicht abgehoben: der Eintrag des vorigen Flugs bleibt stehen (fluege.lua)
      if w.tu then w.vorstart = w.sg.f == nil and w.gezaehlt and (w.vorstart or turbo or anE) or nil end
      if ende then w.zeit = ende end
      an, treibt = fliegt, "segler"
    end
  end
  if w.dl then
    local fliegt, ende, neu, fort, vor = w.DLG.lesen(w, now, dt, hS, vario, { start = aktiv(c.swStart), land = aktiv(c.swLand), wurf = aktiv(c.swWurf) }, w.zeit or 0, ab)
    if eq.dlg then
      if neu then
        neuerFlug(w, ende) if (vor or 0) > 0 then w.zeit = vor end
        local m, v = w.D.vario and w.D.vario.m, w.dl.vMax   -- das stärkste Steigen fällt oft in die ersten Werte des Wurfs
        if m and v then m.max = max(m.max or v, v) end
      elseif ende then w.zeit = ende if w.fl then w.fl.t = -1e9 end   -- gleich in die Flugliste, der nächste Wurf kommt oft sofort
      elseif fort then                             -- mit Flugliste setzt sie den Flug fort
        if not (w.fl and w.fl.fort) then w.zeit, w.gezaehlt = fort, true end
        if not gps then w.hStart = 0 end           -- der Boden, nicht die Höhe beim Einschalten: sonst fehlte der Alarm bei Telemetrieausfall
      end
      if neu and w.sg then w.sg.f, w.sg.letzt, w.sg.th, w.sg.kand, w.sg.thT = nil, nil, nil, nil, 0 end   -- höchste Höhe, Thermik und Phase gelten je Wurf
      an, treibt = fliegt, "dlg"
    end
  end
  if w.he then w.HELI.lesen(w, now, zahl, s, ab) end
  local anM = an                                   -- läuft der Motor? Mit Schalter ist das nicht mehr «fliegt»
  if rec ~= nil then an, treibt, w.vorstart = rec, "schalter", nil end
  -- Lief der Motor vor und gleich nach einer Empfangslücke, zählt die Lücke zur Flugzeit
  if tele and w.anWeg and w.tTeleDa and w.tZaehl then
    if an and (w.zeit or 0) > 0 and now - w.tTeleDa < 3 then
      local f = treibt == "segler" and w.sg.f
      if f and now - w.tZaehl > 60 then f.lueV, f.lueN = w.zeit, w.zeit + now - w.tZaehl end   -- steht er gleich danach am Boden, zählt die Lücke nicht (segler.lua)
      w.zeit = (w.zeit or 0) + max(0, now - w.tZaehl - dt)
    end
    if an or now - w.tTeleDa >= 3 then w.anWeg = nil end
  end
  -- Dasselbe, wenn nur der Regler verstummt, der Empfang aber steht und kein Schalter und kein Gas den Motor zeigt
  if tele and frei and rec == nil and not w.tu and not w.gs and motorAus == nil and gas == nil then
    if strom == nil and rpm == nil and kopf == nil and (aus.strom or aus.rpm or aus.kopf) then
      if w.regWeg == nil then w.regWeg = w.anVor or false end
    elseif w.regWeg ~= nil then
      if w.regWeg and an and w.tZaehl and (w.zeit or 0) > 0 and now - w.tZaehl <= LUFT_S then w.zeit = w.zeit + max(0, now - w.tZaehl - dt) end
      w.regWeg = nil
    end
  end
  if an and tele and w.teleDa then w.tZaehl = now end
  if an and w.anVor and dt <= PAUSE_S and tele and w.teleDa then   -- ohne Modell zählt Knüppelbewegen nicht als Flug
    w.zeit = (w.zeit or 0) + dt
    -- Mit Schalter gleich nach dem Einstecken: erst muss feststehen, ob es ein neuer Akku ist, sonst zählte der Flug doppelt
    local offen = rec and w.zeit < 10 and (w.tFall or w.pruefU or w.frisch or w.tMahDa or c.mah and now - (w.tTeleDa or -99) < 3)
    if not w.gezaehlt and not offen and w.zeit >= ((treibt == "dlg" or rec) and 1 or 30) and (not nurTurbine or w.tu.lief) then   -- beim Wurfgleiter zählt jeder Wurf
      w.gezaehlt = true
      w.zaehle(w, "fluege")
      w.dateiOffen = true
      if treibt == "segler" then w.SEGL.sichern(w, now, w.zeit) end   -- damit er nach einem Neustart als gezählt gilt
    end
  end
  if an and tele and w.teleDa then
    w.tFlieg, w.oeAus = now, nil
    if not w.flugAb then w.flugAb = true for _, x in pairs(w.D) do x.n, x.summe = 0, 0 end end   -- Ø ab hier: ohne die Zeit am Boden davor
  elseif w.flugAb and w.boden ~= false and now - (w.tFlieg or now) > 5 then w.oeAus = true end
  -- Elektromodell nach dem Einschalten schon in der Luft? Der Höhensensor lief weiter und zählt vom Boden an
  w.hochAn = hoehe and not gps and hoehe > 15 and rec == nil and treibt ~= "segler" and treibt ~= "dlg" and M.laufStand(w) == nil
  if not w.fl and treibt ~= "segler" and treibt ~= "dlg" then flugMerken(w, now, tele, an) end
  w.anVor = an

  if w.tu then                                      -- Turbine (turbine.lua): eigene Rahmen und Sensorfelder
    local h, sp, g = w.TURB.lesen(w, now, dt, s, function(id, x) setze(w, id, x) end)
    if c.hoehe == nil then hoehe = h end
    if c.speed == nil then speed = sp end
    if gas == nil then gas = g end
  end
  -- Zuletzt am Boden? In der Luft heisst: Motor an oder mehr als 15 m über dem Start
  if tele then
    if hoehe and w.hStart == nil and not gps then w.hStart = hoehe end
    local f = treibt == "segler" and w.sg.f or treibt == "dlg" and w.dl.f or nil
    w.gleitet = nil                                -- Elektromodell mit Motor aus in der Luft
    if rec ~= nil then w.boden = not rec
    elseif treibt == "segler" or treibt == "dlg" then w.boden = f == nil or f.unten == true
    else
      local hoch, laeuft = hoehe and hoehe - (w.hStart or hoehe) > 15, an or w.tu and w.tu.dreht
      -- höher gelandet: eine halbe Minute ohne Motor gleich hoch ist nicht geflogen
      if not hoch or laeuft or math.abs(hoehe - (w.liegtH or 1e9)) > 2 then w.liegtH, w.tLiegt = hoch and hoehe or nil, now end
      w.boden = not (laeuft or hoch and now - w.tLiegt < 30)
      w.gleitet = not laeuft and not w.boden and M.laufStand(w) == nil
    end
    -- Höhe vom GPS: der Boden kommt im Flug in die Modelldatei, damit er einen Neustart der Funke in der Luft übersteht (Segler: segler.lua)
    if gps and hoehe and w.hStart and treibt ~= "segler" then
      local n = not w.boden and max(0, floor(w.hStart + 1000.5)) or nil
      if n ~= d.hsN or n and now - (w.tHs or -99) >= 60 then d.hsN, d.hsU, w.tHs, w.dateiOffen = n, n and sekunden() or nil, now, true end
    end
    -- Zwei Antriebe: am Boden steht es erst, wenn 10 s lang keiner lief und die Höhe gleich blieb. Ein tiefer Überflug ohne Gas ist keine Landung.
    if kombi and (an or not (w.tu and w.tu.dreht)) then   -- die Turbine meldet sich eine Runde früher
      if not w.boden or hoehe and math.abs(hoehe - (w.ruheH or -1e9)) > 2.5 then w.ruheT, w.ruheH = 0, hoehe else w.ruheT = (w.ruheT or 0) + min(dt, 1) end
      -- einmal gestanden, gilt das, bis es fliegt: auch über Rollen mit Gaspausen hinweg
      if w.ruheT >= 10 then
        w.ruhe = true
        if hoehe and not gps then w.hStart = hoehe end   -- der Boden, auch nach einem Neustart in der Luft
      elseif (w.tu and w.tu.dreht) or (w.gs and w.gs.lauf) or (hoehe and hoehe - (w.hStart or hoehe) > 15) then w.ruhe = nil end
    end
  end
  -- Unterwegs? Reisst die Telemetrie dann ab, meldet es alarm.lua. Am Boden ausgesteckt ist kein Ausfall: dort steht der Motor, und die
  -- Höhe bleibt gleich. Ein Motor zählt ab 3 s, so lange ziehen Servos allein nie am Stück.
  if tele then
    local r, hoch = w.lage, hoehe and hoehe - (w.hStart or hoehe) or 0
    if hoehe == nil then w.lage = nil
    elseif r == nil or max(hoehe, r[2]) - min(hoehe, r[1]) > (gps and 3 or 1) then w.lage = { hoehe, hoehe, now }
    else r[1], r[2] = min(hoehe, r[1]), max(hoehe, r[2]) end
    -- Hoch über dem Start fliegt ein Segler auch lange fast gleich hoch: dort gilt es erst nach einer Minute als gelandet
    local ruht = w.lage and now - w.lage[3] >= (math.abs(hoch) < 15 and 6 or hoch < 50 and 10 or 60)
    -- Schalter oder Gas allein genügen nicht, wenn Strom, Drehzahl oder die Höhe zeigen, dass das Modell steht. Gaspausen bis 4 s gehören
    -- dazu; unter 10 A nur, wenn der Motor schon 3 s am Stück lief: kräftige Servos ziehen auch so viel.
    local lauf, tief = antrieb or w.gs and w.gs.lauf, ruht and math.abs(hoch) < 15
    if (strom3 or 0) >= 3 or dreh3 >= 300 then lauf = true
    elseif tief or (strom3 or rpm3 or c.kopf and kopf) and not (w.gs and w.gs.lauf and rpm3 == nil and kopf == nil) then lauf = false end
    if w.tMot and (w.tTeleDa or 0) > w.tMot and w.tTeleDa - w.tMot < 30 then w.tMot = w.tTeleDa end   -- eine kurze Lücke im Empfang ist keine Gaspause
    if lauf or w.tu and w.tu.dreht then w.tMot, w.motS = now, (w.motS or 0) + min(dt, 1)
    elseif (w.motS or 0) < 3 and now - (w.tGas or -99) > 4 or w.tMot and now - w.tMot > 4 then w.tMot, w.motS = nil, 0 end
    local segelt = eq.glider or eq.dlg
    -- am Hang auch unter dem Start. Mit Schalter für die Aufzeichnung sagt er, ob geflogen wird; die GPS-Höhe schwankt dafür zu sehr
    w.unterwegs = (w.motS or 0) >= 3 or not ruht and (hoch > 15 or segelt and (hoch < -15 or rec and (not gps or w.saust) or rec == nil and w.boden == false))
  end
  -- Verbrenner: Mit der Zündung geht auch ihr Akku samt Drehzahl aus. Ob das Modell dann am Boden steht, ist erst nach rund 7 s klar.
  local zuend = eq.gas and not eq.electric
  -- Alle Akkuwerte sind im Flug weg, der Empfang steht noch: Regler-Telemetrie ausgefallen (alarm.lua). Fehlt nur die Spannung eines
  -- Akkus, meldet es sich auch: Sonst fiele der Alarm auf sie still weg
  local D0 = w.D
  local ohneU = (aus.uGes or aus1) and uGes == nil and nz == 0 and (zeigt == nil or D0.cellVoltage or D0.packVoltage)
    or aus2 and A.eigen2 and (D0.cell2Voltage or D0.pack2Voltage or D0.battery2Pct)
  if tele and (w.unterwegs or w.tAkkuWeg) and (ohneU or (aus.mah or aus.strom or aus.proz) and uGes == nil and nz == 0 and strom == nil and sensor == nil and prozS == nil)
    and not (not w.unterwegs and w.lage and now - w.lage[3] >= (zuend and 6 or 20)) then w.tAkkuWeg = w.tAkkuWeg or now + (zuend and 4 or 0)
  -- Der einzige Akkusensor meldet im Flug 0 V: Messleitung oder Regler ausgefallen. Dieselbe Meldung, sonst schwiege der Unterspannungsalarm still
  elseif tele and w.unterwegs and uGes and uGes < 1 and w.uDa == c.uGes and nz == 0 and strom == nil and sensor == nil and prozS == nil then w.tAkkuWeg = w.tAkkuWeg or now
  -- Segler ohne Motor: dort ist der Empfängerakku der einzige Akku
  elseif tele and (w.unterwegs or w.tAkkuWeg) and aus.bec and eq.glider and (eq.glider.kind or 1) == 1 and not eq.electric and not (eq.rxPack and eq.rxPack.from)
    and (w.D.rxBattery or w.D.rxBatteryPct or w.D.bec) and not (not w.unterwegs and w.lage and now - w.lage[3] >= 20) then w.tAkkuWeg = w.tAkkuWeg or now
  else w.tAkkuWeg = nil end
  if uGes and uGes >= 1 then w.uDa = c.uGes elseif not tele then w.uDa = nil end
  if w.gp then w.GPS.lesen(w, now, s, zahl, an, antrieb and true or (da2 and "aus" or nil), hoehe, gps, ab) end
  setze(w, "batteryPct", zeigt) setze(w, "battery2Pct", proz2)
  setze(w, "cellVoltage", zelle) setze(w, "cell2Voltage", zelle2) setze(w, "cellDifference", zDiff, zelle and zelle <= STILL.cellVoltage)
  setze(w, "packVoltage", uGes) setze(w, "pack2Voltage", u2)
  setze(w, "current", strom) setze(w, "power", leistung) setze(w, "energy", (leistung or (w.wh or 0) > 0) and w.wh or nil)
  if mah then                                      -- «Auf 0» kam vielleicht, während wakeup angehalten war: der neue Nullpunkt gilt
    mah = max(0, roh - (d.mahNull or 0))
    kap = kap and mah / A.kapaz * 100
  end
  -- Die Kachel zeigt den Zähler des Reglers. Was vor dessen Neustart lief (mahPlus), zählt nur für Akku % weiter (Wunsch 27.12.2026)
  w.mahSum = mah                                   -- Verbrauch aus diesem Akku, für die Tests
  local mahZ = mah and max(0, min(mah, roh - (w.mahPlus or 0))) or nil
  if mah and w.mahBis then                         -- die Funke war im Flug aus: begann der Regler dabei von vorn, fehlt dem Eintrag das davor
    if w.gezaehlt then w.mahVor = (w.mahVor or 0) + max(0, max(d.mahNull or 0, w.mahPlus or 0) - w.mahBis) end
    w.mahBis = nil
  end
  if kap then kap = mahZ / A.kapaz * 100 end
  if mahZ and not w.tFall and not w.frisch then w.mahZeigt = mahZ end
  setze(w, "usedMah", mahZ) setze(w, "usedPct", kap) setze(w, "rpm", rpm) setze(w, "headSpeed", kopf or not w.gs and rpm or nil) setze(w, "escTemp", s("temp"))
  setze(w, "altitude", gps and hS or hoehe) setze(w, "vario", vario) setze(w, "speed", speed)
  setze(w, "flightTime", w.zeit or 0) setze(w, "flights", d.fluege or 0)
  local mot, st = anM, D_st(w, "motorState")
  if treibt == "segler" or rec ~= nil and eq.glider then mot = w.motorAn elseif treibt == "dlg" or w.tu or eq.electric then mot = anE end
  local zust = mot and 1 or 0
  if st and #st > 2 then zust = motorAus and 0 or mot and 2 or motorAus == false and 1 or 0 end   -- Segler: aus, ein, läuft
  setze(w, "throttle", gas) setze(w, "motorState", (motorAus ~= nil or gas or strom3) and zust or nil)
  if not w.tu then
    local x = treibt == "gas" and (eq.electric and w.gs.lz or w.zeit or 0) or motorzeit or (eq.gas and w.gs and w.gs.lz) or nil
    if treibt == nil and eq.gas and not eq.electric and motorAus ~= nil then x = w.zeit or 0 end   -- Verbrenner ohne Drehzahl: der Schalter bestimmt den Flug
    setze(w, "engineTime", x)
    -- Segler: Nach dem Akkuwechsel steht bis zum nächsten Start noch die Motorzeit des letzten Flugs da, sie meldet sich nicht nochmals
    local alt = treibt == "segler" and motorzeit and w.sg.f == nil and (w.zeit or 0) == 0
    if w.D.engineTime then w.D.engineTime.alarm = tele and not alt and w.D.engineTime.x or false end
  end
  local fp = w.D.flightPhase
  if fp then                                       -- Name aus Ethos, Farbe aus der Phasenliste des Projekts
    local nr, gleich = w.phase and 0 or nil, w.phase and w.klein(w.phase)
    for _, x in ipairs(gleich and fp.v.st or {}) do if w.klein(x[2]) == gleich or w.klein(x[3]) == gleich then nr = x[1] break end end
    setze(w, "flightPhase", nr)
    fp.text, fp.farbe = w.phase, w.phase and w.L.colors.ok or nil
  end
  -- dritter Akku (eigener Zellensensor), Empfängerakku in %, zweiter Empfänger
  -- rxPack.from: hinter einem BEC sagt die Spannung am Empfänger nichts über den Akku. 1 = erster, 2 = zweiter, 3 = dritter Zellensensor misst ihn
  local rp = w.D.rxBatteryPct and eq.rxPack
  local uRx = rp and (rp.from == 1 and mittel or rp.from == 2 and u2 and u2 / nz2 or not rp.from and bec and bec > 1 and bec / rp.cells) or nil
  if w.D.cell3Voltage or w.D.pack3Voltage or rp and rp.from == 3 then
    local z3 = w.zn3 or {}
    w.zn3 = z3
    local n3 = tele and liesZellen(c.zellen3, z3) or 0
    local lo, _, summe = spanne(z3)
    if n3 == 0 or summe < 0.5 then lo, summe = nil, nil else da.zellen3 = c.zellen3 end
    setze(w, "cell3Voltage", lo) setze(w, "pack3Voltage", summe)
    if rp and rp.from == 3 and summe then uRx = summe / n3 end
  end
  if w.D.rxBatteryPct then
    local k = rp and (rp.from == 2 and "zellen2" or rp.from == 3 and "zellen3")
    local q = k and c[k]
    if uRx == nil and tele and q and da[k] ~= q and not ausgefallen(q) then   -- reiner Spannungssensor von Hand gewählt: durch die Zellenzahl der Angabe
      local u = zahl(q)
      uRx = u and u >= 1 and u / rp.cells or nil
    end
    setze(w, "rxBatteryPct", uRx and not zuHoch(uRx, type(rp.type) == "number" and rp.type or nil, rp.type) and klammer(zelleProzent(uRx, rp.type), 0, 100) or nil)
  end
  -- Empfänger 2: eigener Sensor, sonst das zweite Band. Welcher zählt, hängt an den Feldern, nicht am Aussetzer
  local rx2 = s("rx2")
  if c.rx2 == nil and c.vfr and c.vfr2 then setze(w, "rx1SignalPct", v24) setze(w, "rx2SignalPct", v900)
  else setze(w, "rx1SignalPct", (v24 or v900) and max(v24 or -1, v900 or -1) or (c.vfr == nil and c.vfr2 == nil and rxv) or nil) setze(w, "rx2SignalPct", rx2) end
  local r2 = s("rssiX")
  if c.rssiX == nil and c.rssi and e900 then r2 = dbm9 and e900 - DBM or e900 end
  if r2 == 0 and not hat(c.rssiX and "rssiX" or "rssi2") then r2 = nil end
  if r2 and r2 ~= 0 then w.r2Dbm = r2 < 0 end
  dbmMerken(w, 4, r2)
  if r2 then alsDbm(w, "signal2Db", w.r2Dbm) end
  setze(w, "signal2Db", r2 and (r2 < 0 and r2 + DBM or r2))
  setze(w, "signalDb", besser) setze(w, "signalPct", prozE) setze(w, "linkQuality", lq or (c.lq == nil and prozE) or nil)
  setze(w, "rssi24", e24) setze(w, "rssi900", e900) setze(w, "vfr24", v24) setze(w, "vfr900", v900) setze(w, "rxVfr", rxv)
  setze(w, "bec", bec) setze(w, "rxBattery", bec) setze(w, "rxBattery2", bec2)
  setze(w, "activeReceiver", s("rxNr")) setze(w, "radioVoltage", zahl(w.qSender))
  local su = w.D.stopwatch
  if su then                                       -- läuft auch ohne Modell; in die Flugliste kommt der Stand, solange geflogen wird
    su.x = M.timer(M.timerNr(w))
    if an and tele and su.x then su.l = su.x end
  end
  -- Einzelwerte der Zellenanzeige; der Alarm auf die Zelle nimmt zelleA
  local D = w.D
  for _, id in ipairs({ "cellVoltage", "packVoltage" }) do if D[id] then D[id].liste = z end end
  for _, id in ipairs({ "cell2Voltage", "pack2Voltage" }) do if D[id] then D[id].liste = z2 end end
  if tele then                                     -- die letzten Einzelwerte, wie d.rest
    for id, d in pairs(D) do if d.liste and d.x ~= nil and #d.liste > 0 and not (STILL[id] and d.x <= STILL[id]) and (w.restTakt or d.restL == nil) then
      local l = table.move(d.liste, 1, #d.liste, 1, {})
      d.restL = w.restTakt and d.restL1 or l
      if w.restTakt then d.restL1 = l end
    end end
  end
  -- Werte, mit denen der Alarm anders rechnet als die Anzeige (false = kein Wert)
  if D.cellVoltage then D.cellVoltage.alarm = zelleA or false end
  if D.packVoltage then D.packVoltage.alarm = uGes and uGes >= 1 and uGes or false end   -- Akku noch nicht angesteckt
  if D.pack2Voltage then D.pack2Voltage.alarm = u2 and u2 >= 1 and u2 or false end
  -- Nach einer Pause ist noch offen, ob ein neuer Akku drin ist: Bis dahin meldet sich der Stand des alten nicht, ausser der Motor läuft
  -- Der Sensor misst am Boden 0 V, vorher war Spannung da: Der Flugakku ist abgesteckt, der Sensor hängt am Empfängerakku
  local ab0 = w.tLeer and now - w.tLeer >= 3 and mittel == nil and w.uDa == c.uGes and not w.unterwegs and (strom3 or rpm3) and (strom3 or 0) < 3 and dreh3 < 300
  local offen = sensor and not w.gibtGas and (ab0 or w.tMahDa and w.mahWeg >= PAUSE_AKKU_S or not w.unterwegs and (w.frage or w.akkuFr and os.clock() - w.akkuFr.u < 1))
  for _, id in ipairs({ "batteryPct", "usedMah", "usedPct" }) do if D[id] then if offen then D[id].alarm = false else D[id].alarm = nil end end end
  -- Der mAh-Zähler steht, obwohl Strom fliesst: Die Alarme rechnen wie Akku % mit dem Strom weiter
  local fehlt = mah and not offen and (w.mahFalte or 0) >= max(50, A.kapaz * 0.05) and w.mahFalte + (w.mahStill or 0) or nil
  if fehlt then
    if D.usedMah then D.usedMah.alarm = mahZ + fehlt end
    if D.usedPct and kap then D.usedPct.alarm = kap + fehlt / A.kapaz * 100 end
  end
  nurImFlug(w, "rpm", now) nurImFlug(w, "headSpeed", now) nurImFlug(w, "speed", now)
  -- Flugzeit und Energie bleiben nach der Landung stehen; ohne Telemetrie meldet sich dann nichts mehr
  for _, id in ipairs({ "flightTime", "energy", "fuelMl", "fuelPct", "fuelUsed", "timeLeft" }) do if D[id] then D[id].alarm = tele and D[id].x or false end end
  -- Wurfgleiter gefangen oder gelandet: Bis die Landung feststeht, läuft die Anzeige weiter. Der Alarm rechnet schon mit der Zeit beim Aufsetzen
  local gl = treibt == "dlg" and eq.dlg.land ~= 2 and w.dl.f or nil
  if gl and gl.unten and D.flightTime and D.flightTime.alarm then D.flightTime.alarm = min(D.flightTime.alarm, gl.landT or gl.tRuhe or D.flightTime.alarm) end
  -- Werte, die nach der Landung stehen bleiben, melden sich nur im Flug
  local fliegt = tele and rec ~= false and (w.sg and w.sg.f or w.dl and w.dl.f)
  -- Wurfgleiter am Boden aus- und wieder eingeschaltet: Die Zeit des letzten Flugs meldet sich nicht nochmals
  if treibt == "dlg" then
    if w.dl.f and not w.dl.f.unten then w.zeitAlt = nil elseif not tele then w.zeitAlt = true end
    if w.zeitAlt and D.flightTime then D.flightTime.alarm = false end
  end
  for _, id in ipairs({ "thermalGain", "thermalTime", "phaseTime", "altitudeMax", "releaseHeight", "launchHeight", "launchBest" }) do
    if D[id] then D[id].alarm = fliegt and D[id].x or false end
  end
  -- Verlauf der Kurven: alle 3 s ein Punkt, 40 Punkte
  if now - (w.tVerlauf or -10) >= 3 then
    w.tVerlauf = now
    w.verlaufS = (w.verlaufS or 0) + 1
    for _, e in pairs(D) do
      local v = e.verlauf
      if v and e.x then
        v[#v + 1] = e.x
        if #v > 40 then table.remove(v, 1) end
      end
    end
  end
end

return M
