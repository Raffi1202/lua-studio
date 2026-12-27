-- Segler, DLG, Verbrenner und Heli ohne Simulator: ganze Flüge mit dem echten Kern. arg: Ordner, Layout, Fall
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gleich, nah = H.gleich, H.nah
local fall = arg[3]
H.dateien["layouts/lb-1.lua"] = arg[2]
local alt, vs = H.q("Altitude", 0x0100, 0, UNIT_METER, 0), H.q("VSpeed", 0x0110, 0, UNIT_METER_PER_SECOND, 0)
local vfr, sw = H.q("VFR", 0xF010, 1, UNIT_PERCENT, 98), H.q("Schalter", nil, nil, nil, -1024, 7)
local function an(q, ja) q.an, q.x = ja, ja and 1024 or -1024 end
H.tele.an, H.tele.x = true, 1
local w
local function x(id) return w.D[id] and w.D[id].x end
-- Welche Werte des Layouts kamen im Lauf der Flüge nie an? Fertige Kacheln dürfen auf der Funke nicht leer bleiben.
local kam, alle, laufe = {}, {}, H.lauf
function H.lauf(ws, s, je) laufe(ws, s, je) for id, d in pairs(ws[1].D) do alle[id] = true if d.x ~= nil then kam[id] = true end end end
-- Höhe in s Sekunden um dh Meter ändern
local function flug(s, dh, je)
  local h0 = alt.x
  vs.x = dh / s
  H.lauf({ w }, s, function(t) alt.x = h0 + dh * t / s if je then je(t) end end)
end
local function boden(s) alt.x, vs.x = 0, 0 H.lauf({ w }, s) end
local function weg(s) H.tele.an, H.tele.x = false, 0 for _, q in ipairs(H.liste) do q.an = false end H.lauf({ w }, s) H.tele.an, H.tele.x = true, 1 for _, q in ipairs(H.liste) do q.an = true end end
local function fehlerlos() for _, m in ipairs(H.meldungen) do assert(not m:find("Fehler") and not m:find("error"), m) end end

if fall == "segler" then
  H.liste = { alt, vs, vfr } H.phase.text = "Thermik"
  -- Schlepp mit Kupplung: im Schlepp auch kurz gesunken, bei 300 m ausgeklinkt
  w = H.start({ swAus = sw }) an(sw, false) boden(25)
  gleich(w.cfg.hoehe, alt, "Höhe gefunden") gleich(x("releaseHeight"), nil, "vor dem Flug") gleich(x("flights"), 0, "Flüge")
  flug(60, 200) flug(5, -8) flug(40, 108) an(sw, true) H.lauf({ w }, 0.2) nah(x("releaseHeight"), 300, 1, "Schleppkupplung") gleich(x("thermalGain"), nil, "Schlepp ist keine Thermik")
  flug(20, -20) flug(40, 100) nah(x("altitudeMax"), 380, 1, "höchste Höhe") nah(x("climbAverage"), 2.5, 0.2, "Mittel 20 s") assert(x("thermalGain") > 85, "Thermik-Gewinn") assert(x("thermalTime") > 30, "Thermik-Dauer")
  nah(x("releaseHeight"), 300, 1, "bleibt") assert(x("phaseTime") > 100, "Zeit in der Phase") gleich(x("flights"), 1, "ein Flug")
  -- Lücke im Empfang: nichts springt
  local z = x("flightTime") weg(2) H.lauf({ w }, 1) nah(x("releaseHeight"), 300, 1, "nach der Lücke") assert(x("flightTime") >= z, "Zeit")
  flug(60, -380) boden(30) local fz = x("flightTime") nah(fz, 230, 12, "Flugzeit bis zum Aufsetzen") H.lauf({ w }, 20) gleich(x("flightTime"), fz, "steht") nah(x("releaseHeight"), 300, 1, "nach der Landung sichtbar") gleich(x("motorState"), nil, "ohne Motor")
  -- zweiter Flug ohne die Kupplung (Handstart oder Winde): höchster Punkt nach dem Start; alles beginnt neu
  an(sw, false) boden(5) flug(8, 120) flug(20, -20) nah(x("releaseHeight"), 120, 2, "höchster Punkt") nah(x("altitudeMax"), 120, 2, "neu") gleich(x("thermalGain"), nil, "Steigen im Start ist keine Thermik") assert(x("flightTime") < 40, "Flugzeit neu") H.lauf({ w }, 20) gleich(x("flights"), 2, "zweiter Flug")
  -- Neustart im Flug: die Ausklinkhöhe bleibt
  H.lauf({ w }, 5) w = nil H.aus() w = H.start() H.lauf({ w }, 25) nah(x("releaseHeight"), 120, 2, "nach dem Neustart")
  gleich(x("gliderState"), 1, "Zustand gut") weg(6) fehlerlos()
elseif fall == "esegler" then
  -- E-Segler: Motor aus = Ausklinkhöhe; Motorlaufzeit und Flugzeit getrennt
  local strom = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0)
  H.liste = { alt, vs, vfr, strom }
  w = H.start({ swMotor = sw }) an(sw, true) boden(25) gleich(x("motorState"), 0, "aus")
  an(sw, false) strom.x = 30 flug(20, 160) gleich(x("motorState"), 2, "läuft") an(sw, true) strom.x = 0 H.lauf({ w }, 0.3)
  nah(x("releaseHeight"), 160, 2, "Motor aus") flug(60, -30) nah(x("engineTime"), 19, 2, "Motorlaufzeit") assert(x("flightTime") > 70, "Flugzeit läuft im Segelflug") gleich(x("motorState"), 0, "aus")
  flug(40, -130) boden(20) gleich(x("flights"), 1, "ein Flug")
  -- der Schalter bleibt den ganzen Flug scharf, gesteuert wird mit dem Gas
  an(sw, false) boden(10) gleich(x("motorState"), 1, "scharf") strom.x = 30 flug(20, 160) gleich(x("motorState"), 2, "läuft") strom.x = 0 flug(30, -20)
  gleich(x("motorState"), 1, "scharf im Gleitflug") nah(x("releaseHeight"), 160, 2, "Motor steht") nah(x("engineTime"), 20, 1, "nur der Motorlauf") flug(30, 60) nah(x("thermalGain"), 60, 2, "Thermik")
  flug(60, -200) boden(20) local z = x("flightTime") boden(20) gleich(x("flightTime"), z, "gelandet") gleich(x("flights"), 2, "zweiter Flug") fehlerlos()
elseif fall == "turbosegler" then
  -- Segler mit Xicoy-Turbine: Steigen mit Schub ist keine Thermik, Turbine aus = Ausklinkhöhe, Neustart in der Luft bleibt derselbe Flug
  local st, upm, tank = 3, 0, 100
  local function sende(_, i) if i and i % 4 ~= 0 then return end for a, v in pairs({ [0x4400] = upm > 0 and 650 or 60, [0x4401] = upm, [0x4402] = 30, [0x4403] = 82, [0x4404] = 30, [0x4405] = tank, [0x4406] = st }) do H.sende(a, 0x1B, v) end end
  local n = 0 local function je() n = n + 1 sende(nil, n) end
  local function steht(s) alt.x, vs.x = 0, 0 H.lauf({ w }, s, je) end
  H.liste = { alt, vs, vfr }
  w = H.start() steht(40) gleich(x("turbineState"), 1, "bereit") gleich(x("releaseHeight"), nil, "vor dem Flug")
  st, upm = 7, 10500 steht(5) flug(20, 160, je) gleich(x("thermalGain"), nil, "Steigen mit Schub ist keine Thermik") gleich(x("releaseHeight"), nil, "noch nicht ausgeklinkt")
  st, upm, tank = 11, 0, 70 vs.x = -1 H.lauf({ w }, 1, je) nah(x("releaseHeight"), 160, 2, "Turbine aus") gleich(x("thermalGain"), nil, "noch keine Thermik")
  flug(15, -10, je) flug(16, 34, je) nah(x("thermalGain"), 34, 2, "Thermik-Gewinn") nah(x("altitudeMax"), 184, 2, "höchste Höhe") nah(x("engineTime"), 25, 2, "Laufzeit") nah(x("fuelPct"), 70, 1, "Tank")
  local z = x("flightTime")
  st, upm = 7, 10500 flug(10, 30, je) assert(x("flightTime") > z + 8, "Neustart in der Luft ist kein neuer Flug") nah(x("engineTime"), 35, 3, "beide Läufe") st, upm = 11, 0
  vs.x = -1 H.lauf({ w }, 1, je) flug(40, -214, je) steht(20) gleich(x("flights"), 1, "ein Flug") nah(x("altitudeMax"), 214, 2, "nach der Landung sichtbar") nah(x("engineTime"), 35, 3, "Laufzeit bleibt") fehlerlos()
elseif fall == "fes" then
  -- Segler mit FES und Turbine: beide sind Antrieb, jeder zeigt nur seinen eigenen Zustand
  local strom = H.q("ESC I", 0x0B50, 1, UNIT_AMPERE, 0) function strom:subId() return 1 end
  local mah, zelle = H.q("mAh", 0x0600, 6, UNIT_MILLIAMPERE_HOUR, 0), H.q("Cells", 0x0300, 1, UNIT_VOLT, 0) zelle.z, zelle.x = { 4.15, 4.15, 4.14 }, 12.4
  local st, upm, n = 3, 0, 0
  local function je() n = n + 1 if n % 4 == 0 then for a, v in pairs({ [0x4400] = upm > 0 and 650 or 60, [0x4401] = upm, [0x4403] = 82, [0x4404] = 30, [0x4405] = 80, [0x4406] = st }) do H.sende(a, 0x1B, v) end end end
  local function steht(s) alt.x, vs.x = 0, 0 H.lauf({ w }, s, je) end
  local function fes(an) strom.x = an and 35 or 0 if an then zelle.z = { 3.8, 3.8, 3.79 } else zelle.z = { 4.0, 4.0, 3.99 } end end
  local function turbine(an) st, upm = an and 7 or 11, an and 10500 or 0 end
  H.liste = { alt, vs, vfr, strom, mah, zelle }
  w = H.start() steht(40) gleich(w.cfg.strom, strom, "Strom gefunden") gleich(x("motorState"), 0, "FES aus") gleich(x("turbineState"), 1, "Turbine bereit")
  fes(true) flug(20, 100, je) gleich(x("motorState"), 2, "FES läuft") gleich(x("thermalGain"), nil, "Steigen mit FES ist keine Thermik") mah.x = 200
  fes(false) vs.x = -1 H.lauf({ w }, 1, je) nah(x("releaseHeight"), 100, 2, "FES aus") nah(x("engineTime"), 0, 0.1, "Turbine noch nie gelaufen")
  flug(10, -5, je) local z, th = x("flightTime"), x("thermalGain")
  turbine(true) flug(20, 100, je) gleich(x("motorState"), 0, "Turbine ist nicht der FES") gleich(x("thermalGain"), th, "Steigen mit Turbine ist keine Thermik") assert(x("flightTime") > z + 18, "derselbe Flug") nah(x("engineTime"), 20, 1.5, "Turbinenlaufzeit")
  fes(true) H.lauf({ w }, 5, je) gleich(x("motorState"), 2, "beide laufen") turbine(false) H.lauf({ w }, 5, je) fes(false) flug(10, -5, je) nah(x("engineTime"), 25, 2, "ohne FES gezählt")
  flug(16, 32, je) nah(x("thermalGain"), 32, 2, "Thermik") nah(x("releaseHeight"), 100, 2, "bleibt") gleich(x("usedMah"), 200, "Verbrauch") nah(x("altitudeMax"), 222, 6, "höchste Höhe")
  turbine(true) flug(5, 5, je) turbine(false) flug(40, -222, je) steht(20) gleich(x("flights"), 1, "ein Flug") nah(x("engineTime"), 30, 3, "beide Läufe der Turbine")
  -- zweiter Flug nur mit FES: die alte Laufzeit der Turbine gehört nicht dazu
  fes(true) flug(20, 100, je) fes(false) flug(20, -20, je) gleich(x("flights"), 2, "zweiter Flug") nah(x("engineTime"), 0, 0.1, "Turbine blieb aus") nah(x("releaseHeight"), 100, 2, "neue Ausklinkhöhe")
  flug(20, -80, je) steht(20)
  -- dritter Flug: Turbine am Boden angelassen und lange genug gelaufen, zählt einmal
  local l = x("turbineRuns") turbine(true) steht(40) flug(20, 100, je) turbine(false) flug(20, -100, je) steht(20) gleich(x("turbineRuns"), l + 1, "ein Lauf") nah(x("engineTime"), 60, 3, "Lauf am Boden zählt mit") gleich(x("flights"), 3, "dritter Flug") fehlerlos()
elseif fall == "dlg" then
  H.liste = { alt, vs, vfr }
  w = H.start() boden(25) gleich(x("launches"), 0, "Starts") gleich(x("workingTime"), 600, "Arbeitszeit steht")
  local function wurf(h, s) flug(3, h) flug(s, -h) end
  flug(3, 55) flug(1, -1) nah(x("launchHeight"), 55, 1, "Wurfhöhe") gleich(x("launches"), 1, "ein Start") nah(x("launchBest"), 55, 1, "beste")
  flug(50, -54) boden(8) nah(x("flightTime"), 54, 2, "Flugzeit") gleich(x("flights"), 1, "Flug zählt")
  -- zwei Würfe direkt hintereinander (gefangen und sofort wieder geworfen)
  wurf(60, 30) boden(2) wurf(48, 30) gleich(x("launches"), 3, "drei Starts") nah(x("launchHeight"), 48, 1, "letzter") nah(x("launchBest"), 60, 1, "beste bleibt") boden(8) nah(x("flightTime"), 33, 2, "nur der letzte") gleich(x("flights"), 3, "drei Flüge")
  -- Lücke beim Steigen
  flug(1, 20) weg(1) flug(1, 20) flug(20, -40) boden(8) gleich(x("launches"), 4, "kein doppelter Start")
  -- Arbeitszeit
  w.DLG.arbeitszeit(w, H.t) H.lauf({ w }, 30) nah(x("workingTime"), 570, 1, "läuft rückwärts") w.DLG.arbeitszeit(w, H.t) H.lauf({ w }, 5) nah(x("workingTime"), 570, 1, "angehalten")
  H.lauf({ w }, 5) w = nil H.aus() w = H.start() H.lauf({ w }, 5) gleich(x("launches"), 4, "nach dem Neustart") nah(x("launchBest"), 60, 1, "beste nach dem Neustart") fehlerlos()
elseif fall == "gas" then
  local rpm, t1, t2 = H.q("RPM", 0x0D20, 5, UNIT_RPM, 0), H.q("CHT 1", 0x0D00, 5, UNIT_CELSIUS, 20), H.q("CHT 2", 0x0D10, 5, UNIT_CELSIUS, 20)
  local imp, k1, k2, druck, ecu = H.q("Impulse", 0x5102, 5, 0, 1000), H.q("K1", 0x0B90, 6, UNIT_AMPERE, 1.2), H.q("K3", 0x0BA0, 6, UNIT_AMPERE, 2.5), H.q("Druck", 0x5180, 5, 0, 2.8), H.q("ADC3", 0x0900, 5, UNIT_VOLT, 7.4)
  H.liste = { alt, vs, vfr, rpm, t1, t2, imp, k1, k2, druck, ecu }
  w = H.start({ swMotor = sw }) an(sw, true) boden(25)
  for _, f in ipairs({ { "cht1", t1 }, { "cht2", t2 }, { "impulse", imp }, { "kanal1", k1 }, { "kanal3", k2 }, { "druck", druck }, { "ecuV", ecu }, { "rpm", rpm } }) do gleich(w.cfg[f[1]], f[2], "Suche " .. f[1]) end
  gleich(x("engineState"), 0, "steht") gleich(w.D.engineState.text, "AUS", "Text") gleich(x("ignition"), 0, "Zündung aus") nah(x("fuelMl"), 1000, 0.1, "Tank voll")
  an(sw, false) rpm.x, t1.x, t2.x = 5000, 140, 132
  H.lauf({ w }, 120, function(_, i) if i % 20 == 0 then imp.x = imp.x + 10 end end)          -- 1 ml/s = 60 ml/min
  nah(x("fuelUsed"), 120, 2, "verbraucht") nah(x("fuelMl"), 880, 2, "Rest") nah(x("fuelPct"), 88, 0.3, "Prozent") nah(x("fuelFlow"), 60, 3, "Fluss") nah(x("timeLeft"), 14.7, 1, "Restzeit min")
  gleich(x("cylinderMax"), 140, "wärmster") gleich(w.gs.heiss, 1, "Nummer des wärmsten") gleich(x("cylinderDifference"), 8, "Unterschied") gleich(x("channelCurrentMax"), 2.5, "Kanalstrom") gleich(x("engineState"), 2, "läuft") nah(x("engineTime"), 120, 2, "Laufzeit") gleich(x("ignition"), 1, "Zündung") gleich(x("flights"), 1, "Flug")
  -- Lücke, danach derselbe Flug; abstellen und neu starten: neuer Flug, der Tank zählt weiter
  weg(2) H.lauf({ w }, 5) gleich(x("flights"), 1, "Lücke ist kein neuer Flug") rpm.x = 0 an(sw, true) H.lauf({ w }, 15) gleich(x("timeLeft"), nil, "steht: keine Restzeit")
  rpm.x = 5000 an(sw, false) H.lauf({ w }, 40) gleich(x("flights"), 2, "zweiter Flug") nah(x("engineTime"), 40, 2, "von vorn") nah(x("fuelUsed"), 120, 3, "Tank zählt weiter")
  rpm.x = 0 H.lauf({ w }, 10) w = nil H.aus() w = H.start() H.lauf({ w }, 25) nah(x("fuelUsed"), 120, 3, "nach dem Neustart") fehlerlos()
elseif fall == "heli" then
  local pid, rate = H.q("PID Profile", 0x5130, 0x10, nil, 2), H.q("Rate Profile", 0x5131, 0x10, nil, 1)
  local esc, kopf = H.q("ESC RPM", 0x0B60, 1, UNIT_RPM, 19000), H.q("RPM", 0x0500, 4, UNIT_RPM, 1900)
  H.liste = { vfr, pid, rate, esc, kopf }
  w = H.start() H.lauf({ w }, 20, function(_, i) if i % 10 == 0 then H.sende(0x5125, 0x10, 5) H.sende(0x5122, 0x10, 1) end end)
  gleich(w.cfg.rpm, kopf, "Kopfdrehzahl vor Reglerdrehzahl") gleich(x("governor"), 5, "Governor") gleich(x("armed"), 1, "scharf") gleich(x("pidProfile"), 2, "PID") gleich(x("rateProfile"), 1, "Raten") H.lauf({ w }, 6) gleich(x("governor"), nil, "nach 5 s still") fehlerlos()
end
-- Ethos bricht paint, event und configure nach 20'000 Befehlen ab; wakeup hat nur eine Zeitgrenze.
-- Darum baut wecke das Bild fertig auf (volle Seite: einmal bis 30'000), im Betrieb bleibt auch wecke klein.
local function befehle(f, ...) local n = 0 debug.sethook(function() n = n + 100 end, "", 100) f(...) debug.sethook() return n end
-- Volle Ausrüstung: ein Flug, danach hat jede Kachel einmal einen Wert gezeigt
if fall == "alles" then
  H.uhren({ "Uhr", 12 })
  local function zellen(phys, z) local q = H.q("Cells", 0x0300, phys, UNIT_VOLT, 0) q.z, q.x = z, 8 return q end
  local band9 = { H.q("RSSI 900", 0xF101, 2, 0, 70), H.q("VFR 900", 0xF010, 2, UNIT_PERCENT, 90) }
  for _, q in ipairs(band9) do function q:band() return 1 end end
  local rssi, rssiB, vfrB = H.q("RSSI", 0xF101, 1, 0, 80), H.q("RSSI B", 0xF101, 3, 0, 77), H.q("VFR B", 0xF010, 3, UNIT_PERCENT, 95)
  for _, q in ipairs({ rssi, rssiB, vfr, vfrB }) do function q:band() return 0 end end
  local rx = H.q("RX", 0xF101, 1, 0, 1) function rx:subId() return 1 end
  local gas, spann, rpm = H.q("Gas", nil, nil, nil, 200, 7), H.q("TX", nil, nil, UNIT_VOLT, 7.9, 5), H.q("RPM", 0x0500, 4, UNIT_RPM, 4000)
  gas.category = function() return 8 end
  local hol = system.getSource system.getSource = function(s) if type(s) == "table" and s.category == 5 then return spann end return hol(s) end
  local function sub1(q) function q:subId() return 1 end return q end
  H.phase.text = "Speed"
  H.liste = { alt, vs, vfr, vfrB, rssi, rssiB, rx, band9[1], band9[2], H.q("RX VFR", 0xF011, 1, UNIT_PERCENT, 99), zellen(1, { 3.9, 3.85 }), zellen(2, { 3.8, 3.8 }), zellen(3, { 3.7, 3.7 }),
    H.q("RxBatt", 0xF104, 1, UNIT_VOLT, 7.8), sub1(H.q("ESC I", 0x0B50, 5, UNIT_AMPERE, 20)), sub1(H.q("RxBatt 2", 0xF108, 1, UNIT_VOLT, 7.7)), H.q("mAh", 0x0600, 6, UNIT_MILLIAMPERE_HOUR, 700), rpm, H.q("Speed", 0x0A00, 7, UNIT_KILOMETER_PER_HOUR, 80), H.q("ESC Temp", 0x0B70, 5, UNIT_CELSIUS, 50),
    H.q("T1", 0x0400, 8, UNIT_CELSIUS, 100), H.q("T2", 0x0400, 9, UNIT_CELSIUS, 110), H.q("T3", 0x0400, 10, UNIT_CELSIUS, 120), H.q("T4", 0x0400, 11, UNIT_CELSIUS, 130), H.q("T5", 0x0400, 12, UNIT_CELSIUS, 140), H.q("Kanal", 0x0B90, 13, UNIT_AMPERE, 2),
    H.q("Impulse", 0x5102, 13, 0, 0), H.q("Druck", 0x5180, 13, 0, 3), H.q("ECU", 0x0900, 13, UNIT_VOLT, 7.4), H.q("PID Profile", 0x5130, 16, nil, 2), H.q("Rate Profile", 0x5131, 16, nil, 1) }
  local imp = H.liste[#H.liste - 4]
  local gps = H.q("GPS", 0x0800, 14, 55, 0) gps.geo = { 47.1, 8.2 }
  for _, q in ipairs({ gps, H.q("GPS Satellites", 0x0860, 14, 0, 12), H.q("GPS-Kurs", 0x0840, 14, nil, 90), H.q("Trip", nil, nil, UNIT_KILOMETER, 1) }) do H.liste[#H.liste + 1] = q end
  local K, n, viel, malen = H.kern(), 0, 0, 0
  local wecke = K.wecke
  K.wecke = function(z)
    n = n + 1 if befehle(wecke, z) > 18000 then viel = viel + 1 end
    if n % 7 == 0 then malen = math.max(malen, befehle(K.zeichne, z)) end
  end
  local esc = H.liste[15] esc.x, rpm.x = 0, 0                -- zuerst am Boden, bis das GPS seinen Punkt hat
  w = H.start({ gas = gas, swMotor = sw, uhr = 1 }) an(sw, true) H.lauf({ w }, 45) an(sw, false) esc.x, rpm.x = 20, 4000 H.lauf({ w }, 5)
  local function sende(_, i) if i % 10 == 0 then H.sende(0x5125, 16, 5) H.sende(0x5122, 16, 1) for a, v in pairs({ [0x500D] = 90000, [0x500C] = 600, [0x5004] = 13, [0x500E] = 760, [0x5010] = 60, [0x5005] = 1200, [0x5006] = 200, [0x5007] = 100, [0x5001] = 200, [0x5002] = 20, [0x500A] = 5000 }) do H.sende(a, 0x1B, v) end end if i % 20 == 0 then imp.x = imp.x + 10 end end
  local h0 = 0 vs.x = 5 H.lauf({ w }, 40, function(t, i) alt.x = h0 + 5 * t sende(t, i) end) h0 = 200 vs.x = -2 an(sw, true) H.lauf({ w }, 10, function(t, i) alt.x = h0 - 2 * t sende(t, i) end) vs.x = 2 H.lauf({ w }, 20, function(t, i) alt.x = 180 + 2 * t sende(t, i) end) an(sw, false) H.lauf({ w }, 30, function(t, i) sende(t, i) end)
  local menue = befehle(H.menue, w)
  assert(malen > 0 and malen < 15000 and menue < 15000, "Befehle: malen " .. malen .. ", Menü " .. menue)
  assert(viel <= 8, "wecke zu oft über 18000 Befehle: " .. viel .. " von " .. n)
  if os.getenv("ZAHLEN") then io.stderr:write("malen ", malen, ", Menü ", menue, ", wecke über 18000: ", viel, "\n") end
  local nie = {}
  for id in pairs(alle) do if not kam[id] then nie[#nie + 1] = id end end
  table.sort(nie) assert(#nie == 0, "nie ein Wert: " .. table.concat(nie, " ")) fehlerlos()
end
io.write("gut\n")
