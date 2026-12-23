-- Kombinationen, die es wirklich gibt: Turbinen-Heli, Benzin-Heli, Segler mit Verbrenner, Electric mit Turbine, Hybrid, F5K.
-- arg: Ordner, Layout, Fall. Ohne Fallprüfung gibt PROBE=1 alle Werte je Abschnitt aus.
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local fall, q = arg[3], H.q
H.dateien["layouts/lb-1.lua"] = arg[2]
H.tele.an, H.tele.x = true, 1
local w
local function x(id) return w.D[id] and w.D[id].x end
local function zeig(was) if not os.getenv("PROBE") then return end local l = {} for id in pairs(w.D) do local v = x(id) l[#l + 1] = id .. "=" .. (type(v) == "number" and string.format("%.4g", v) or tostring(v)) end table.sort(l) io.write(fall, " | ", was, ": ", table.concat(l, " "), "\n") end
local function sub(z, n) function z:subId() return n end return z end
-- alle Sensoren, wie sie die Geräte melden
local alt, vs, vfr = q("Altitude", 0x0100, 2, UNIT_METER, 0), q("VSpeed", 0x0110, 2, UNIT_METER_PER_SECOND, 0), q("VFR", 0xF010, 24, UNIT_PERCENT, 98)
local rxb = q("RxBatt", 0xF104, 24, UNIT_VOLT, 7.9)
local escU, escI, escN, mah = q("ESC voltage", 0x0B50, 1, UNIT_VOLT, 25), sub(q("ESC current", 0x0B50, 1, UNIT_AMPERE, 0), 1), q("ESC RPM", 0x0B60, 1, UNIT_RPM, 0), sub(q("ESC consumption", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 0), 1)
local escT = q("ESC temp", 0x0B70, 1, UNIT_CELSIUS, 25)
local kopf = q("Headspeed", 0x0500, 4, UNIT_RPM, 0)
local mrpm, c1, c2, fluss = q("RPM", 0x0D20, 3, UNIT_RPM, 0), q("CHT 1", 0x0D00, 3, UNIT_CELSIUS, 20), q("CHT 2", 0x0D10, 3, UNIT_CELSIUS, 20), q("Fuel flow", 0x0D50, 3, UNIT_MILLILITER_PER_MINUTE or 0, 0)
local st, upm, tank, n, gov, arm, HAT = 3, 0, 100, 0, 0, 0, {}
local function je()
  n = n + 1
  if n % 4 ~= 0 then return end
  if HAT.turbine then for a, v in pairs({ [0x4400] = upm > 0 and 650 or 60, [0x4401] = upm, [0x4403] = 82, [0x4404] = upm > 0 and 30 or 0, [0x4405] = tank, [0x4406] = st }) do H.sende(a, 0x1B, v) end end
  if HAT.rf then H.sende(0x5125, 4, gov) H.sende(0x5122, 4, arm) end
end
local function lauf(s, dh) local h0 = alt.x vs.x = (dh or 0) / s for i = 1, math.floor(s * 20) do alt.x = h0 + (dh or 0) * i / (s * 20) H.lauf({ w }, 0.05, je) end end
local function turbine(an) st, upm = an and 7 or 11, an and 10500 or 0 end
local function strom(a) escI.x, escN.x, escU.x = a, a > 0 and 6000 or 0, a > 0 and 23 or 24.5 end
local function motor(an) mrpm.x, fluss.x, c1.x, c2.x = an and 5000 or 0, an and 60 or 0, an and 140 or 60, an and 132 or 60 end
local function fehlerlos() for _, m in ipairs(H.meldungen) do assert(not m:find("Fehler") and not m:find("error"), m) end end
local function ist(l, was) if os.getenv("PROBE") then return end for id, v in pairs(l) do if type(v) == "table" then H.nah(x(id), v[1], v[2], fall .. " " .. was .. " " .. id) else H.gleich(x(id), v, fall .. " " .. was .. " " .. id) end end end
local LUFT = { alt, vs, vfr, rxb }
local function mit(...) local l = {} for _, z in ipairs(LUFT) do l[#l + 1] = z end for _, z in ipairs({ ... }) do l[#l + 1] = z end H.liste = l end

if fall == "turbinenheli" then            -- Xicoy-Turbine, Rotorflight-Regler, Kopfdrehzahl
  HAT = { turbine = true, rf = true } mit(kopf) w = H.start() lauf(40) zeig("Boden")
  arm, gov = 1, 3 turbine(true) lauf(10) kopf.x = 1450 gov = 4 lauf(60) tank = 60 lauf(30, 40) zeig("Flug") ist({ rpm = 1450, turbineRpm = 10500, turbineState = 3, governor = 4, fuelPct = 60, flights = 1, engineTime = { 100, 2 }, flightTime = { 100, 2 } }, "Flug") lauf(30, -40)
  turbine(false) kopf.x, gov = 600, 0 lauf(10) kopf.x = 0 lauf(30) zeig("Landung") ist({ rpm = 0, turbineRpm = 0, turbineState = 1, flights = 1, turbineRuns = 1, flightTime = { 130, 2 } }, "Landung")
elseif fall == "benzinheli" then
  HAT = { rf = true } mit(kopf, mrpm, c1, c2, fluss) w = H.start() lauf(40) zeig("Boden")
  arm, gov = 1, 3 motor(true) lauf(10) kopf.x = 1450 gov = 4 lauf(60) lauf(30, 40) zeig("Flug") ist({ headSpeed = 1450, rpm = 5000, governor = 4, engineState = 2, cylinderMax = 140, fuelPct = { 90, 1 }, flights = 1, engineTime = { 100, 2 } }, "Flug") lauf(30, -40)
  motor(false) kopf.x, gov = 0, 0 lauf(30) zeig("Landung") ist({ headSpeed = 0, rpm = 0, engineState = 0, flights = 1 }, "Landung")
elseif fall == "motorsegler" then
  mit(mrpm, c1, c2, fluss) w = H.start() lauf(40) zeig("Boden") motor(true) lauf(20) lauf(40, 200) zeig("Steigen") ist({ engineState = 2, rpm = 5000, engineTime = { 60, 2 }, flights = 1 }, "Steigen") motor(false) lauf(10, -5) zeig("Gleiten") ist({ releaseHeight = { 200, 2 }, engineState = 0, engineTime = { 60, 2 } }, "Gleiten") lauf(20, 40) zeig("Thermik") ist({ thermalGain = { 40, 2 }, altitudeMax = { 235, 2 } }, "Thermik") lauf(60, -235) lauf(20) zeig("Landung") ist({ flights = 1, engineTime = { 60, 2 }, flightTime = { 150, 3 } }, "Landung")
elseif fall == "electricturbine" then
  HAT = { turbine = true } mit(escU, escI, escN, mah, escT) w = H.start() lauf(40) zeig("Boden") turbine(true) lauf(20) lauf(40, 100) zeig("nur Turbine") ist({ motorState = 0, turbineState = 3, flights = 1, flightTime = { 60, 2 }, engineTime = { 60, 2 } }, "nur Turbine")
  strom(40) mah.x = 300 lauf(20, 50) zeig("beide") ist({ motorState = 1, turbineState = 3, current = 40, usedMah = 300, rpm = 6000 }, "beide") turbine(false) lauf(20) zeig("nur Motor") ist({ motorState = 1, turbineState = 1, flightTime = { 100, 2 }, engineTime = { 80, 2 } }, "nur Motor") strom(0) lauf(20, -150) lauf(20) zeig("Landung") ist({ motorState = 0, flights = 1, flightTime = { 100, 2 }, turbineRuns = 1 }, "Landung")
elseif fall == "hybrid" then
  mit(escU, escI, escN, mah, escT, mrpm, c1, c2, fluss) w = H.start() lauf(40) zeig("Boden") motor(true) lauf(20) lauf(40, 100) zeig("nur Verbrenner") ist({ motorState = 0, engineState = 2, flights = 1, flightTime = { 60, 2 } }, "nur Verbrenner")
  strom(40) mah.x = 300 lauf(20, 50) zeig("beide") ist({ motorState = 1, engineState = 2, current = 40, rpm = 5000 }, "beide") motor(false) lauf(20) zeig("nur Motor") ist({ motorState = 1, engineState = 0, flightTime = { 100, 2 }, engineTime = { 80, 2 } }, "nur Motor") strom(0) lauf(20, -150) lauf(20) zeig("Landung") ist({ motorState = 0, flights = 1, fuelPct = { 92, 1 } }, "Landung")
elseif fall == "f5k" then
  mit(escU, escI, escN, mah, escT) w = H.start() lauf(40) zeig("Boden") strom(20) mah.x = 20 lauf(6, 50) zeig("Motor") ist({ motorState = 1, launches = 1 }, "Motor") strom(0) lauf(3, -1) lauf(40, 20) zeig("Thermik") ist({ motorState = 0, launchHeight = { 50, 1 } }, "Thermik") lauf(40, -69) lauf(10) zeig("Landung") ist({ launches = 1, flights = 1, launchBest = { 50, 1 }, altitudeMax = { 69, 1 }, flightTime = { 89, 3 }, motorState = 0 }, "Landung")
end
-- danach ein zweiter Start am Boden: neuer Flug; in der Luft neu angelassen bleibt es derselbe
if fall == "electricturbine" or fall == "hybrid" then
  local an = fall == "hybrid" and motor or turbine
  an(true) lauf(40, 100) ist({ flights = 2 }, "zweiter Flug") an(false) lauf(20, 0) an(true) lauf(35, 0) ist({ flights = 2, engineTime = { fall == "hybrid" and 75 or 35, 3 } }, "Neustart in der Luft")
end
-- vorher ein Heli ohne Verbrenner: die Kopfdrehzahl stand im Feld «Drehzahl» und zieht um; Löschen und neu suchen ändert nichts mehr
if fall == "benzinheli" then
  w = nil H.aus() w = H.start({ rpm = kopf }) lauf(40) H.gleich(w.cfg.kopf, kopf, "Kopfdrehzahl zieht um") H.gleich(w.cfg.rpm, mrpm, "Motordrehzahl")
  local neu = q("Headspeed", 0x0500, 4, UNIT_RPM, 1200) kopf.name, kopf.appId = function() return "---" end, function() return nil end
  for i, z in ipairs(H.liste) do if z == kopf then H.liste[i] = neu end end
  lauf(40) H.gleich(w.cfg.kopf, neu, "nach dem Löschen wieder da") H.gleich(w.cfg.rpm, mrpm, "Motor bleibt") H.gleich(x("headSpeed"), 1200, "Wert")
end
fehlerlos()
io.write("gut\n")
