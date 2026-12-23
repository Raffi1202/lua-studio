-- Lua Builder: Messwerte lesen und rechnen. Übernommen aus Electric 0.15.1 (kern.lua): Prüfung jeder Quelle, Zellen,
-- Akku %, Verbrauch ab null, Empfang, Flugzeit. Ergebnis ist w.D[Kennung] = { x, m = { min, max, avg }, … } mit den
-- Kennungen des Builders. x = nil heisst «kein Wert».
local M = {}
local floor, max, min = math.floor, math.max, math.min

local LUECKE_S = 3.0     -- s: kurzer Aussetzer
local LUFT_S = 180        -- s: so lange darf der Empfang in der Luft fehlen, ohne dass ein neuer Flug beginnt
local AKKU_WEG_S = 30    -- s: so lange ohne Telemetrie gilt als Akkuwechsel
local GROSS = 1e7
local BEREICH = { uGes = { 0, 200 }, strom = { -20, 2000 }, mah = { 0, 500000 }, proz = { 0, 100 }, rpm = { 0, 500000 },
  temp = { -60, 300 }, bec = { 0, 30 }, bec2 = { 0.5, 30 }, hoehe = { -1000, 20000 }, vario = { -200, 200 }, speed = { 0, 1500 },
  tEgt = { -60, 1300 }, rssi = { -150, 150 }, rssi2 = { -150, 150 }, lq = { 0, 100 }, vfr = { 0, 100 }, vfr2 = { 0, 100 }, rxvfr = { 0, 100 } }
-- Kennlinie Ruhespannung je Zelle -> Akku % je Akkuart (LiPo, LiHV, LiFe, Li-Ion, NiMH)
local KENNLINIE = {
  { 3.30, 0, 3.60, 8, 3.70, 20, 3.75, 35, 3.80, 50, 3.85, 60, 3.90, 70, 4.00, 82, 4.10, 93, 4.20, 100 },
  { 3.30, 0, 3.60, 8, 3.70, 18, 3.78, 35, 3.85, 50, 3.92, 62, 4.00, 72, 4.10, 84, 4.25, 95, 4.35, 100 },
  { 2.80, 0, 3.00, 5, 3.20, 15, 3.25, 30, 3.28, 50, 3.30, 70, 3.33, 90, 3.40, 98, 3.60, 100 },
  { 2.80, 0, 3.20, 8, 3.40, 25, 3.60, 45, 3.70, 55, 3.80, 65, 3.90, 75, 4.00, 85, 4.10, 94, 4.20, 100 },
  { 1.00, 0, 1.10, 8, 1.18, 25, 1.22, 50, 1.26, 70, 1.30, 85, 1.35, 95, 1.40, 100 },
}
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
local UM = {}
for _, e in ipairs({ { "temp", "UNIT_FAHRENHEIT", 5 / 9, -160 / 9 }, { "tEgt", "UNIT_FAHRENHEIT", 5 / 9, -160 / 9 }, { "hoehe", "UNIT_FOOT", 0.3048 },
  { "vario", "UNIT_FOOT_PER_SECOND", 0.3048 }, { "vario", "UNIT_FOOT_PER_MINUTE", 0.00508 }, { "vario", "UNIT_KNOT", 0.514444 },
  { "vario", "UNIT_MILE_PER_HOUR", 0.44704 }, { "vario", "UNIT_KILOMETER_PER_HOUR", 1 / 3.6 },
  { "speed", "UNIT_METER_PER_SECOND", 3.6 }, { "speed", "UNIT_KNOT", 1.852 }, { "speed", "UNIT_MILE_PER_HOUR", 1.609344 },
  { "speed", "UNIT_FOOT_PER_SECOND", 1.09728 }, { "speed", "UNIT_FOOT_PER_MINUTE", 0.018288 } }) do
  local k = _ENV[e[2]]
  if k ~= nil then
    UM[e[1]] = UM[e[1]] or {}
    UM[e[1]][k] = { e[3], e[4] or 0 }
  end
end
-- Einheit, die am Sender eingestellt ist (Grad F, Fuss, Knoten …), auf jene des Builders umrechnen; alle 2 s nachsehen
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
for _, k in ipairs({ "CATEGORY_SWITCH_POSITION", "CATEGORY_LOGIC_SWITCH", "CATEGORY_FUNCTION_SWITCH" }) do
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
local function zelleProzent(u, typ)
  local k = KENNLINIE[typ] or KENNLINIE[1]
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

function M.telemetrie(w)
  local q = w.qTele
  if q == nil then return true end
  local ok, v = pcall(q.value, q)
  if ok and type(v) == "number" then return v > 0 end
  if ok and type(v) == "boolean" then return v end
  return true
end

-- Alles neu: Min/Max/Ø, Verlauf, Flugzeit, Akku-Rechnung (neuer Akku oder Knopf «Auf 0»)
function M.neu(w)
  for _, d in pairs(w.D) do d.m, d.n, d.summe, d.l, d.verlauf = {}, 0, 0, nil, d.verlauf and {} or nil end
  w.mahVor = nil
  w.anker, w.ankerAlt, w.tRuhe, w.prozRuhe, w.wh, w.zVoll, w.zeit, w.gezaehlt = nil, nil, nil, nil, 0, nil, 0, nil
  w.neuS, w.anWeg = (w.neuS or 0) + 1, nil
  if w.tu then w.tu.absch, w.tu.zeit, w.tu.gezaehlt, w.tu.tZaehl = nil, 0, nil, nil end
end

-- Akku % nach «Auf 0»: vom bisherigen Stand weiter, bis die Ruhespannung neu gemessen ist (sonst stünden plötzlich 100 % da)
function M.ankerMit(w)
  local p = w.prozJetzt
  w.anker, w.ankerAlt, w.tRuhe, w.prozRuhe = p and { p, 0 } or nil, p and true or nil, nil, p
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
    if not w.tu then return false end
    return w.TURB.voll(w)                          -- false, Grund
  end
  if w.mahHoch == nil then return false end
  if w.gezaehlt then w.mahVor = (w.mahVor or 0) + max(0, w.mahHoch - (w.dauer.mahNull or 0)) end   -- nur im laufenden Flug
  w.dauer.mahNull = floor(w.mahHoch + 0.5)
  if w.fl then w.fl.merk = true end                -- die mAh davor gleich mit sichern, falls die Funke neu startet
  M.ankerMit(w)
  for _, id in ipairs({ "usedMah", "usedPct" }) do local d = w.D[id] if d then d.m, d.n, d.summe, d.l = {}, 0, 0, nil end end
  return true
end

-- Ausrüstung: Angabe des Modells im Menü, sonst jene des Builders
function M.ausruestung(w)
  local e, c = w.L and w.L.equipment or {}, w.cfg
  return { typ = (c.akkuart or 0) > 0 and c.akkuart or e.type or 1, zellen = (c.zellenzahl or 0) > 0 and c.zellenzahl or e.cells,
    zellen2 = e.cells2, kapaz = (c.kapaz or 0) > 0 and c.kapaz or e.capacity or 0, eigen2 = (e.batteries or 1) > 1 }
end

local STILL = { cellVoltage = 0.5, cell2Voltage = 0.5, packVoltage = 0.5, pack2Voltage = 0.5, bec = 0.5, rxBattery = 0.5, rxBattery2 = 0.5, ecuBattery = 0.5 }
local function setze(w, id, x)
  local d = w.D[id]
  if d == nil then return end                      -- dieses Layout zeigt den Wert nicht
  d.x = x
  if x == nil or (STILL[id] and x <= STILL[id]) then return end
  d.l = x                                          -- letzter Wert, für die Flugliste
  local m = d.m
  if m.min == nil or x < m.min then m.min = x end
  if m.max == nil or x > m.max then m.max = x end
  d.n, d.summe = d.n + 1, d.summe + x
  m.avg = d.summe / d.n
end

-- Anzeige und Ansage in dBm, wenn der Sensor dBm liefert (v.ab wird beim Schreiben der Zahl abgezogen)
local function alsDbm(w, id, an)
  local d = w.D[id]
  if d and d.v then d.v.u, d.v.ab = an and "dBm" or "dB", an and 120 or nil end
end
local VFR_F = { vfr = true, vfr2 = true, rxvfr = true, rssi = false, rssi2 = false }
function M.lesen(w, now, dt)
  local c, d, A = w.cfg, w.dauer, w.A
  local tele = M.telemetrie(w)
  if tele then
    if w.tTeleWeg and now - w.tTeleWeg > AKKU_WEG_S and (w.boden ~= false or now - w.tTeleWeg > LUFT_S) then w.hStart = nil M.neu(w) end   -- in der Luft nur eine Lücke im Empfang
    if w.tTeleWeg then w.tTeleDa = now end
    w.tTeleWeg = nil
  elseif w.tTeleWeg == nil then w.tTeleWeg, w.anWeg = now, w.anVor end
  w.tele = tele
  if tele then w.teleDa = true end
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
  if rpm then rpm = rpm / max(1, c.teiler or 1) end
  local strom3, rpm3 = halte(w, "strom", strom, now), halte(w, "rpm", rpm, now)

  -- Zellen: Zellensensor (tiefste Zelle, Differenz), sonst Gesamtspannung durch Zellenzahl. Eine unbekannte Zellenzahl wird
  -- nie geschätzt. Zweiter Zellensensor: eigener Akku (zwei Akkus im Builder) oder dieselbe Reihe.
  local z, z2 = w.zn, w.zn2
  local nz, nz2 = tele and liesZellen(c.zellen, z) or 0, tele and liesZellen(c.zellen2, z2) or 0
  if nz > 0 then da.zellen = c.zellen end
  if nz2 > 0 then da.zellen2 = c.zellen2 end
  local function weg(k, n) return tele and n == 0 and c[k] ~= nil and da[k] == c[k] and ausgefallen(c[k]) end
  local aus1, aus2 = weg("zellen", nz), weg("zellen2", nz2)
  local zelle2, u2, proz2
  if nz2 > 0 then
    local lo, _, summe = spanne(z2)
    if summe < 0.5 then nz2 = 0
    elseif A.eigen2 then
      zelle2, u2 = lo, summe
      proz2 = zelleProzent(summe / (A.zellen2 or nz2), A.typ)
    else
      for i = 1, nz2 do z[nz + i] = z2[i] end
      nz = nz + nz2
    end
  end
  local zAus = aus1 or (aus2 and not A.eigen2)
  local luecke, n = false, A.zellen
  if zAus then
  elseif nz > 0 and nz >= (w.zN or 0) then w.zN, w.zT = nz, now
  elseif w.zT and now - w.zT < LUECKE_S then luecke = true
  elseif nz > 0 then w.zN, w.zT = nz, now
  else w.zN, w.zT = nil, nil end
  local zelle, mittel, zDiff, zelleA
  if zAus then                                     -- tiefste Zelle unbekannt: Strich, der Alarm rechnet mit dem Mittelwert weiter
    local lo = spanne(z)
    for i = #z, 1, -1 do z[i] = nil end
    n = n or w.zVoll
    mittel = (uGes and uGes >= 1 and n) and uGes / n or nil
    zelleA = mittel and lo and min(lo, mittel) or mittel or lo
  elseif luecke then
    for i = #z, 1, -1 do z[i] = nil end
  elseif nz > 0 then
    local lo, hi, summe = spanne(z)
    w.zVoll = nz
    uGes = uGes or summe
    zelle, zDiff, mittel = lo, hi - lo, summe / nz
  elseif uGes and n then
    zelle = uGes / n
    mittel = zelle
  end
  if uGes and uGes < 1 and not zAus and not (nz > 0 and mittel and mittel * nz >= 1) then zelle, mittel, zDiff = nil, nil, nil end
  zelleA = zelleA or zelle

  -- Verbrauch ab dem Nullpunkt; beginnt der Sensor selbst von vorn (2 s am Stück geglaubt), ist es ein neuer Akku
  if roh then
    local hoch = w.mahHoch or ((d.mahNull or 0) > 0 and d.mahNull or nil)
    if hoch and roh < hoch - 5 then
      w.tFall = w.tFall or now
      if now - w.tFall >= 2 then
        w.mahHoch, w.tFall = roh, nil
        if (d.mahNull or 0) > 0 then d.mahNull, w.dateiOffen = 0, true end
        w.hStart = nil
        M.neu(w)
      end
    else w.mahHoch, w.tFall = roh, nil end
  end
  local mah = roh and max(0, roh - (d.mahNull or 0)) or nil
  local kap = (mah and A.kapaz > 0) and mah / A.kapaz * 100 or nil

  -- Akku %: Wert vom Regler, sonst Startwert aus der Ruhespannung und danach mit den mAh heruntergezählt
  local proz
  local prozS3, mah3 = halte(w, "proz", prozS, now), halte(w, "mah", mah, now)
  if prozS3 then proz = prozS
  elseif aus.proz then proz = nil
  elseif mittel and mittel > 0.5 then
    local ruhe = (strom3 == nil or strom3 < 2) and (rpm3 == nil or rpm3 < 300) and (strom3 ~= nil or rpm3 ~= nil or not (aus.strom or aus.rpm))
    local ak = w.anker
    if ak and ak[2] == nil then
      if not ruhe then ak[2] = 0 elseif mah then ak[2] = mah end
    end
    if not ruhe then w.tRuhe = nil
    elseif w.anker == nil or w.ankerAlt then
      w.tRuhe = w.tRuhe or now
      if now - w.tRuhe >= 2 then w.anker, w.ankerAlt = { zelleProzent(mittel, A.typ), mah }, nil end
    end
    if A.kapaz > 0 and mah3 then
      if mah == nil then proz = nil
      elseif w.anker then proz = w.anker[1] - (mah - (w.anker[2] or mah)) / A.kapaz * 100
      elseif not ruhe then proz = 100 - mah / A.kapaz * 100 end
    elseif not (A.kapaz > 0 and aus.mah) then
      if ruhe or w.prozRuhe == nil then w.prozRuhe = zelleProzent(mittel, A.typ) end
      proz = w.prozRuhe
    end
  end
  if proz then proz = klammer(proz, 0, 100) end
  if tele then w.prozJetzt = proz end

  local leistung = (uGes and strom) and uGes * max(0, strom) or nil
  if leistung and dt > 0 and dt <= 5 then w.wh = (w.wh or 0) + leistung * dt / 3600 end

  -- Empfang: dBm (negativ, ELRS/Crossfire) läuft intern um 120 höher. Eine 0, bevor der Sensor je gesendet hat, zählt nicht, sobald ein
  -- anderer Empfangssensor schon Werte liefert.
  local e24, e900, v24, v900, rxv, lq = s("rssi"), s("rssi2"), s("vfr"), s("vfr2"), s("rxvfr"), s("lq")
  local dbm = e24 ~= nil and e24 < 0
  if dbm then e24 = e24 + 120 end
  local dbm9 = e900 ~= nil and e900 < 0
  if e900 == 0 then e900 = nil elseif dbm9 then e900 = e900 + 120 end
  if e24 then alsDbm(w, "rssi24", dbm) end
  if e900 then alsDbm(w, "rssi900", dbm9) end
  if e24 or e900 then alsDbm(w, "signalDb", dbm or dbm9) end
  local function hat(k) return c[k] ~= nil and da[k] == c[k] end
  if hat("vfr") or hat("rssi") or hat("vfr2") or hat("rssi2") or hat("rxvfr") then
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
  -- Turbine ohne Strom, Gas und Schalter: geflogen wird, solange sie läuft; ein neuer Start ist ein neuer Flug
  local nurTurbine = w.tu and c.swMotor == nil and c.gas == nil and c.strom == nil
  if nurTurbine then
    if w.tu.dreht and not w.drehVor and w.gezaehlt then M.neu(w) end
    w.drehVor = w.tu.dreht
  end
  if motorAus ~= nil then an = not motorAus else an = (strom3 or 0) >= 3 or (gas or 0) >= 10 or (nurTurbine and w.tu.dreht) or false end
  -- Lief der Motor vor und gleich nach einer Empfangslücke, zählt die Lücke zur Flugzeit
  if tele and w.anWeg and w.tTeleDa and w.tZaehl then
    if an and w.gezaehlt and now - w.tTeleDa < 3 then
      w.zeit = (w.zeit or 0) + max(0, now - w.tZaehl - dt)
    end
    if an or now - w.tTeleDa >= 3 then w.anWeg = nil end
  end
  if an and tele and w.teleDa then w.tZaehl = now end
  if an and w.anVor and dt <= 5 and tele and w.teleDa then   -- ohne Modell zählt Knüppelbewegen nicht als Flug
    w.zeit = (w.zeit or 0) + dt
    if not w.gezaehlt and w.zeit >= 30 then
      w.gezaehlt = true
      d.fluege, w.dateiOffen = (d.fluege or 0) + 1, true
    end
  end
  w.anVor = an

  local hoehe, speed = s("hoehe"), s("speed")
  if w.tu then                                      -- Turbine (turbine.lua): eigene Rahmen und Sensorfelder
    local h, sp, g = w.TURB.lesen(w, now, dt, s, function(id, x) setze(w, id, x) end)
    if c.hoehe == nil then hoehe = h end
    if c.speed == nil then speed = sp end
    if gas == nil then gas = g end
  end
  -- Zuletzt am Boden? In der Luft heisst: Motor an oder mehr als 15 m über dem Start
  if tele then
    if hoehe and w.hStart == nil then w.hStart = hoehe end
    w.boden = not (an or (w.tu and w.tu.dreht) or (hoehe and hoehe - w.hStart > 15))
  end
  setze(w, "batteryPct", proz) setze(w, "battery2Pct", proz2)
  setze(w, "cellVoltage", zelle) setze(w, "cell2Voltage", zelle2) setze(w, "cellDifference", zDiff)
  setze(w, "packVoltage", uGes) setze(w, "pack2Voltage", u2)
  setze(w, "current", strom) setze(w, "power", leistung) setze(w, "energy", (leistung or (w.wh or 0) > 0) and w.wh or nil)
  setze(w, "usedMah", mah) setze(w, "usedPct", kap) setze(w, "rpm", rpm) setze(w, "escTemp", s("temp"))
  setze(w, "altitude", hoehe) setze(w, "vario", s("vario")) setze(w, "speed", speed)
  setze(w, "flightTime", w.zeit or 0) setze(w, "flights", d.fluege or 0)
  setze(w, "throttle", gas) setze(w, "motorState", (motorAus ~= nil or gas or strom3) and (an and 1 or 0) or nil)
  setze(w, "signalDb", besser) setze(w, "signalPct", prozE) setze(w, "linkQuality", lq or (c.lq == nil and prozE) or nil)
  setze(w, "rssi24", e24) setze(w, "rssi900", e900) setze(w, "vfr24", v24) setze(w, "vfr900", v900) setze(w, "rxVfr", rxv)
  setze(w, "bec", bec) setze(w, "rxBattery", bec) setze(w, "rxBattery2", bec2)
  setze(w, "activeReceiver", s("rxNr")) setze(w, "radioVoltage", zahl(w.qSender))
  -- Einzelwerte der Zellenanzeige; der Alarm auf die Zelle nimmt zelleA
  local D = w.D
  for _, id in ipairs({ "cellVoltage", "packVoltage" }) do if D[id] then D[id].liste = z end end
  for _, id in ipairs({ "cell2Voltage", "pack2Voltage" }) do if D[id] then D[id].liste = z2 end end
  -- Werte, mit denen der Alarm anders rechnet als die Anzeige (false = kein Wert)
  if D.cellVoltage then D.cellVoltage.alarm = zelleA or false end
  if D.packVoltage then D.packVoltage.alarm = uGes and uGes >= 1 and uGes or false end   -- Akku noch nicht angesteckt
  if D.pack2Voltage then D.pack2Voltage.alarm = u2 and u2 >= 1 and u2 or false end
  -- Flugzeit und Energie bleiben nach der Landung stehen; ohne Telemetrie meldet sich dann nichts mehr
  for _, id in ipairs({ "flightTime", "energy" }) do if D[id] then D[id].alarm = tele and D[id].x or false end end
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
