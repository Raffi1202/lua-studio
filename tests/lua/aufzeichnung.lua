-- «Aufzeichnung bei» und die Stoppuhr ohne Simulator, mit dem echten Kern. arg: Ordner, Layout, Fall
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gleich, nah = H.gleich, H.nah
local fall = arg[3]
H.dateien["layouts/lb-1.lua"] = arg[2]
local strom, mah, uGes = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("Consumption", 0x0B60, 2, UNIT_MILLIAMPERE_HOUR, 0), H.q("VFAS", 0x0210, 2, UNIT_VOLT, 24)
local alt, vs = H.q("Altitude", 0x0100, 0, UNIT_METER, 0), H.q("VSpeed", 0x0110, 0, UNIT_METER_PER_SECOND, 0)
local sw = H.q("Schalter", nil, nil, nil, -1024, 7)
H.tele.an, H.tele.x = true, 1
local w
local function x(id) return w.D[id] and w.D[id].x end
local function m(id, k) return w.D[id].m[k] end
local function an(ja) sw.an, sw.x = ja, ja and 1024 or -1024 end
local function lauf(s, je) H.lauf({ w }, s, je) end
local function weg(s) H.tele.an, H.tele.x = false, 0 for _, q in ipairs(H.liste) do q.an = false end lauf(s) H.tele.an, H.tele.x = true, 1 for _, q in ipairs(H.liste) do q.an = true end end
local function fehlerlos() for _, t in ipairs(H.meldungen) do assert(not t:find("Fehler") and not t:find("error"), t) end end
local cfg = { strom = strom, mah = mah, uGes = uGes, swAufz = sw }

if fall == "elektro" or fall == "ohneliste" then
  local liste = fall == "elektro"
  H.liste = { strom, mah, uGes }
  w = H.start(cfg, true) an(false) strom.x = 20 lauf(40)
  gleich(x("flights"), 0, "Motor läuft, Schalter aus: kein Flug") gleich(x("flightTime"), 0, "keine Zeit") gleich(m("current", "max"), nil, "keine Min/Max") gleich(x("current"), 20, "der Wert läuft")
  strom.x, mah.x = 0, 100 an(true) lauf(10)
  nah(x("flightTime"), 10, 0.3, "Zeit auch ohne Motor") gleich(x("flights"), 1, "ein Flug, auch unter 30 s") gleich(m("current", "max"), 0, "Max ab Beginn")
  strom.x, mah.x = 30, 300 lauf(5) an(false) lauf(0.3) strom.x = 80 lauf(20)
  nah(x("flightTime"), 15, 0.4, "steht") gleich(m("current", "max"), 30, "Max steht") gleich(x("current"), 80, "Wert läuft weiter")
  if liste then gleich(#w.fl.liste, 1, "in der Liste") nah(w.fl.liste[1]["flightTime.last"], 15, 0.4, "Zeit in der Liste") gleich(w.fl.liste[1]["current.max"], 30, "Max in der Liste") end
  -- zweiter Flug mit demselben Akku
  local verbraucht = x("usedMah") strom.x = 10 an(true) lauf(0.3) gleich(x("usedMah"), verbraucht, "derselbe Akku") nah(x("flightTime"), 0.2, 0.3, "neu ab 0") gleich(m("current", "max"), 10, "Max neu")
  lauf(40) gleich(x("flights"), 2, "zweiter Flug") strom.x = 0 lauf(40) gleich(x("flights"), 2, "Motor aus und an ändert nichts") strom.x = 25 lauf(20) gleich(x("flights"), 2, "ein Flug")
  -- Lücke im Empfang und Neustart der Funke: derselbe Flug
  weg(30) lauf(3) nah(x("flightTime"), 133, 3, "Lücke zählt mit") gleich(x("flights"), 2, "nach der Lücke")
  lauf(60) local z = x("flightTime") w = nil H.aus() w = H.start(cfg, true) lauf(5) assert(x("flightTime") >= z - 1, "nach dem Neustart " .. x("flightTime") .. " statt " .. z) gleich(x("flights"), 2, "nach dem Neustart")
  an(false) lauf(15) if liste then gleich(#w.fl.liste, 2, "zwei in der Liste") end
  -- Akku gewechselt, der Schalter bleibt ein: neuer Flug
  an(true) lauf(5) gleich(x("flights"), 3, "dritter Flug") weg(400) lauf(5) gleich(x("flights"), 4, "nach langer Pause ein neuer Flug") nah(x("flightTime"), 5, 0.5, "Zeit neu")
  -- ohne Schalter wieder von selbst
  local z = H.menue(w)("Aufzeichnung bei") assert(z, "Zeile im Menü") z.setze(nil) gleich(w.cfg.swAufz, nil, "abgewählt") gleich(w.rec, true, "bis zur nächsten Runde") lauf(1) gleich(w.rec, nil, "von selbst")
  strom.x = 0 local f = x("flightTime") lauf(20) nah(x("flightTime"), f, 0.2, "Motor aus: Zeit steht") strom.x = 20 lauf(5) nah(x("flightTime"), f + 5, 0.5, "Motor ein: Zeit läuft")
elseif fall == "akku" then                         -- 2000 mAh, 6S voll: Akku % zählt über mehrere Flüge richtig herunter
  H.liste = { strom, mah, uGes } uGes.x = 25.2
  w = H.start(cfg, true) an(false) lauf(20) nah(x("batteryPct"), 100, 0.5, "voll")
  an(true) strom.x, uGes.x = 30, 23 lauf(100, function(t) mah.x = 10 * t end) nah(x("batteryPct"), 50, 1, "nach 1000 mAh")
  strom.x = 2.5 an(false) lauf(5) an(true) lauf(0.3) nah(x("batteryPct"), 50, 1, "gleich nach dem zweiten Einschalten") lauf(10) nah(m("batteryPct", "min"), 50, 1, "Min im zweiten Flug")
  strom.x, uGes.x = 0, 22.8 an(false) lauf(10) an(true) for _ = 1, 10 do lauf(0.3) nah(x("batteryPct"), 50, 1, "in Ruhe eingeschaltet") end
  strom.x = 30 lauf(50, function(t) mah.x = 1000 + 10 * t end) nah(x("batteryPct"), 25, 1, "nach 1500 mAh")
  -- Neustart mit dem Schalter auf «Aus», gleich danach ein: neuer Flug
  lauf(30) an(false) local n = x("flights") w = nil H.aus() w = H.start(cfg, true) lauf(2) an(true) lauf(3) nah(x("flightTime"), 3, 0.5, "nicht der alte Flug") gleich(x("flights"), n + 1, "neuer Flug")
elseif fall == "esegler" then                      -- dasselbe ohne Schalter: jeder Start ist ein neuer Flug mit demselben Akku
  H.liste = { alt, vs, strom, mah, uGes } uGes.x = 25.2
  local c = { hoehe = alt, vario = vs, strom = strom, mah = mah, uGes = uGes }
  local function flug(s, dh, je) local h = alt.x vs.x = dh / s lauf(s, function(t) alt.x = h + dh * t / s if je then je(t) end end) vs.x = 0 end
  local function start(ab) strom.x, uGes.x = 30, 23 flug(20, 100, function(t) mah.x = ab + 20 * t end) strom.x, uGes.x = 0, 24 lauf(1) end
  w = H.start(c, true) lauf(20) start(0) flug(40, -100) lauf(20) nah(x("batteryPct"), 80, 1, "erster Flug") start(400) nah(x("batteryPct"), 60, 1, "zweiter Start")
  flug(40, -100) lauf(20) gleich(x("flights"), 2, "zwei Flüge")
  -- mit Schalter: Höhen, Motorzeit und Phasen über alle Starts derselben Aufzeichnung, auch in der Luft eingeschaltet
  c.swAufz = sw an(false) w = nil H.aus() w = H.start(c, true) lauf(15) start(800) flug(5, -10) gleich(x("altitudeMax"), nil, "ohne Aufzeichnung keine höchste Höhe") gleich(x("engineTime"), 0, "keine Motorzeit") gleich(x("releaseHeight"), nil, "keine Ausklinkhöhe")
  flug(10, -40) an(true) lauf(1) nah(x("altitudeMax"), 50, 1, "ab dem Einschalten") gleich(x("engineTime"), 0, "Motorzeit ab dem Einschalten")
  start(1200) nah(x("altitudeMax"), 150, 1, "höchste Höhe") nah(x("engineTime"), 20, 0.5, "Motorzeit") nah(x("releaseHeight") or -1, 150, 3, "Ausklinkhöhe") flug(60, -150) lauf(20)
  nah(x("altitudeMax"), 150, 1, "nach der Landung") strom.x, uGes.x = 30, 23 flug(10, 60) strom.x, uGes.x = 0, 24 lauf(1) nah(x("altitudeMax"), 150, 1, "zweiter Start, dieselbe Aufzeichnung") nah(x("engineTime"), 30, 0.7, "beide Motorläufe")
  nah(x("releaseHeight") or -1, 60, 3, "Ausklinkhöhe des zweiten Starts")
  an(false) lauf(0.3) strom.x = 30 flug(20, 200) nah(x("altitudeMax"), 150, 1, "steht") nah(x("engineTime"), 30, 0.7, "Motorzeit steht") nah(x("releaseHeight") or -1, 60, 3, "Ausklinkhöhe steht")
  strom.x = 0 an(true) lauf(1) nah(x("altitudeMax"), 260, 1, "neu") nah(x("engineTime"), 0, 0.2, "Motorzeit neu")
  -- «Auf 0» beginnt auch Höhe und Motorzeit neu
  strom.x = 30 lauf(10) strom.x = 0 flug(60, -260) lauf(20) local z = H.menue(w)("Verbrauch, Flugzeit, Min/Max") z.knopf.press() for _, b in ipairs(H.dialog.buttons) do if b.label == "Auf 0" then b.action() end end
  lauf(1) gleich(x("altitudeMax"), nil, "Auf 0: Höhe") nah(x("engineTime"), 0, 0.2, "Auf 0: Motorzeit")
  -- Neustart am Boden zwischen zwei Starts derselben Aufzeichnung
  start(2000) flug(60, -100) lauf(90) w = nil H.aus() w = H.start(c, true) lauf(10) nah(x("altitudeMax") or -1, 100, 1, "Höhe nach dem Neustart") nah(x("engineTime"), 20, 1, "Motorzeit nach dem Neustart")
  strom.x = 30 flug(10, 60) strom.x = 0 lauf(1) nah(x("altitudeMax"), 100, 1, "weiterer Start") flug(20, -60) lauf(20)
  -- im Flug zugewiesen: die Motorzeit läuft weiter
  c.swAufz = nil w = nil H.aus() w = H.start(c, true) lauf(200) start(2400) an(true) H.menue(w)("Aufzeichnung bei").setze(sw) lauf(1) nah(x("engineTime"), 20, 0.5, "zugewiesen") nah(x("altitudeMax"), 100, 1, "zugewiesen: Höhe")
elseif fall == "gasliste" then                     -- Kraftstoff in der Flugliste steht nach «Aus»
  local rpm, imp = H.q("RPM", 0x0500, 4, UNIT_RPM, 0), H.q("Impulse", 0x5102, 5, 0, 0)
  H.liste = { rpm, imp }
  w = H.start({ rpm = rpm, impulse = imp, swAufz = sw }, true) an(false) lauf(5)
  local function verbrauch(_, i) if i % 20 == 0 then imp.x = imp.x + 10 end end
  rpm.x = 5000 an(true) lauf(60, verbrauch) an(false) lauf(2, verbrauch) local e = w.fl.liste[1] local f = e["fuelUsed.last"] assert(f and f > 0, "Kraftstoff in der Liste")
  local z = x("engineTime") lauf(80, verbrauch) gleich(e["fuelUsed.last"], f, "Kraftstoff steht") gleich(x("engineTime"), z, "Laufzeit steht")
elseif fall == "segler" then
  H.liste = { alt, vs }
  w = H.start({ swAufz = sw, hoehe = alt, vario = vs }, true) an(false) lauf(20)
  local function flug(s, dh) local h = alt.x vs.x = dh / s lauf(s, function(t) alt.x = h + dh * t / s end) end
  flug(20, 100) gleich(x("flights"), 0, "Abheben beginnt nichts") gleich(x("flightTime"), 0, "keine Zeit")
  an(true) lauf(12) flug(30, -112) vs.x = 0 lauf(60) nah(x("flightTime"), 102, 1, "Landung beendet nichts") gleich(x("flights"), 1, "ein Flug") flug(20, 80) gleich(x("flights"), 1, "neuer Start: derselbe Flug") nah(x("flightTime"), 122, 1, "Zeit")
  an(false) lauf(5) nah(x("flightTime"), 122, 1, "steht")
elseif fall == "turbine" then
  local st, upm = 3, 0
  local function sende(_, i) if i and i % 4 ~= 0 then return end for a, v in pairs({ [0x4400] = upm > 0 and 650 or 60, [0x4401] = upm, [0x4402] = 30, [0x4403] = 82, [0x4404] = 30, [0x4405] = 80, [0x4406] = st }) do H.sende(a, 0x1B, v) end end
  w = H.start({ swAufz = sw }) an(false) lauf(20, sende) st, upm = 7, 10500 lauf(40, sende) gleich(x("flights"), 0, "Turbine allein: kein Flug")
  an(true) lauf(40, sende) gleich(x("flights"), 1, "ein Flug") nah(x("flightTime"), 40, 0.5, "Zeit") st, upm = 11, 0 lauf(20, sende) st, upm = 7, 10500 lauf(40, sende)
  gleich(x("flights"), 1, "wieder angelassen: derselbe Flug") nah(x("flightTime"), 100, 1, "Zeit ab Schalter") nah(x("engineTime"), 80, 3, "beide Läufe zusammen")
  an(false) lauf(5, sende) an(true) lauf(5, sende) gleich(x("flights"), 2, "neuer Flug") nah(x("engineTime"), 5, 1, "Laufzeit neu")
elseif fall == "wurf" then
  w = H.start({ swAufz = sw }) an(true) lauf(20) gleich(w.rec, nil, "Wurfgleiter: eigene Schalter") gleich(H.menue(w)("Aufzeichnung bei"), nil, "keine Zeile")
elseif fall == "uhr" then
  H.uhren({ "Rahmen", 65 }, { "", 5 })
  w = H.start() lauf(3) gleich(x("stopwatch"), nil, "keiner gewählt")
  local z = H.menue(w)("Stoppuhr") gleich(#z.wahl, 3, "zwei Timer") gleich(z.wahl[2][1], "Rahmen", "Name") gleich(z.wahl[3][1], "Timer 2", "ohne Namen") gleich(H.menue(w)("Aufzeichnung bei"), nil, "ohne Flugzeit keine Zeile")
  z.setze(2) z.setze(1) lauf(0.3) gleich(x("stopwatch"), 65, "Wert") H.tele.an, H.tele.x = false, 0 H.timer[1].x = -5 lauf(0.3) gleich(x("stopwatch"), -5, "ohne Empfang")
  local Z = dofile(ordner .. "/zeichnen.lua") gleich(Z.wert(w.D.stopwatch.v, -65, true), "-1:05", "abgelaufen") gleich(Z.wert(w.D.stopwatch.v, 65, true), "1:05", "Zeit")
  lauf(5) w = nil H.aus() w = H.start() lauf(1) gleich(x("stopwatch"), -5, "nach dem Neustart") gleich(w.cfg.uhrN, "Rahmen", "Name gemerkt")
  -- ein Timer davor gelöscht oder dazugekommen: der Name zählt; ist er selbst gelöscht, zeigt sie nichts und das Menü sagt es
  H.uhren({ "Neu", 7 }, { "Rahmen", 33 }) lauf(0.3) gleich(x("stopwatch"), 33, "verschoben") gleich(H.menue(w)("Stoppuhr").hole(), 2, "im Menü verschoben")
  H.uhren({ "Neu", 7 }, { "Wettbewerb", 34 }) lauf(0.3) gleich(x("stopwatch"), 34, "umbenannt") gleich(w.cfg.uhrN, "Wettbewerb", "neuer Name") lauf(5)
  H.uhren({ "Neu", 7 }, { "Rahmen", 33 }) lauf(0.3) gleich(w.cfg.uhrN, "Rahmen", "zurück")
  H.uhren({ "Neu", 7 }) lauf(0.3) gleich(x("stopwatch"), nil, "Timer gelöscht") z = H.menue(w)("Stoppuhr") gleich(z.wahl[#z.wahl][1], "Rahmen (fehlt)", "im Menü") gleich(z.hole(), z.wahl[#z.wahl][2], "gewählt")
  z.setze(z.wahl[#z.wahl][2]) gleich(w.cfg.uhr, 2, "bleibt") z.setze(0) lauf(0.3) gleich(w.cfg.uhrN, nil, "abgewählt")
elseif fall == "uhrliste" then                     -- Stoppuhr als Spalte der Flugliste: Stand am Ende des Flugs
  H.liste = { strom, mah, uGes } H.uhren({ "Rahmen", 100 })
  w = H.start({ strom = strom, mah = mah, uGes = uGes, uhr = 1 }, true) strom.x = 20 lauf(40) H.timer[1].x = 60 lauf(2) strom.x = 0 lauf(2) H.timer[1].x = 10 lauf(20)
  gleich(w.fl.liste[1]["stopwatch.last"], 60, "Stand beim letzten Motorlauf") gleich(x("stopwatch"), 10, "die Kachel läuft weiter")
end
fehlerlos() io.write("gut\n")
