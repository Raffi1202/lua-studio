-- Fehler aus der Prüfung vom 23.12.2026, je Fall ein Lauf mit dem echten Kern. arg: Ordner, Fall, Layout
local ordner, hier, fall = arg[1], arg[0]:match("^(.*)/"), arg[2]
local H = dofile(hier .. "/funke.lua")(ordner)
local gleich, nah = H.gleich, H.nah
H.dateien["layouts/lb-1.lua"] = arg[3]
H.tele.an, H.tele.x = true, 1
local vfr = H.q("VFR", 0xF010, 1, UNIT_PERCENT, 98)
local alt, vs = H.q("Altitude", 0x0100, 0, UNIT_METER, 0), H.q("VSpeed", 0x0110, 0, UNIT_METER_PER_SECOND, 0)
local w
local function x(id) return w.D[id] and w.D[id].x end
local function flug(s, dh) local h0 = alt.x vs.x = dh / s H.lauf({ w }, s, function(t) alt.x = h0 + dh * t / s end) end
local function boden(s) alt.x, vs.x = 0, 0 H.lauf({ w }, s) end
local function steht(s) H.t, H.uhr = H.t + s, H.uhr + s end          -- Menü offen: kein wakeup
local function texte() local l, alt2 = {}, lcd.drawText lcd.drawText = function(_, _, t) l[#l + 1] = t end H.K.zeichne(w) lcd.drawText = alt2 return " " .. table.concat(l, " ") .. " " end
local function neustart() H.lauf({ w }, 5) w = nil H.aus() w = H.start() end
local function fehlerlos()                                            -- «zaehler» lässt das Schreiben absichtlich scheitern: genau das wird gemeldet (jede Stelle nur einmal: das macht main.lua, geprüft in funke.test.mjs)
  local n = 0
  for _, m in ipairs(H.meldungen) do
    if fall == "zaehler" and m:find("Fehler in Datei schreiben", 1, true) then n = n + 1 else assert(not m:find("Fehler") and not m:find("error"), m) end
  end
  assert((n > 0) == (fall == "zaehler"), "Schreibfehler gemeldet: " .. n)
end
if fall == "zylinder" then
  local rpm, t1, t3 = H.q("RPM", 0x0500, 4, UNIT_RPM, 5000), H.q("CHT 1", 0x0400, 8, UNIT_CELSIUS, 140), H.q("CHT 3", 0x0400, 9, UNIT_CELSIUS, 99)
  H.liste = { vfr, rpm, t1, t3 } w = H.start() H.lauf({ w }, 25) t1.x = 131 H.lauf({ w }, 3)
  local t = texte() assert(t:find("131") and t:find("99"), "Zylinder fehlen: " .. t)
  gleich(w.D.cylinderMax.m.hoch[1], 140, "Höchstwert je Zylinder") gleich(w.D.cylinderMax.m.hoch[2], 99, "zweiter") gleich(w.D.cylinderMax.liste[3], false, "dritter fehlt")
elseif fall == "uhr" then                          -- F3K-Arbeitszeit: echte Zeit, übersteht den Neustart
  H.liste = { vfr } w = H.start() H.lauf({ w }, 10) w.DLG.arbeitszeit(w) H.lauf({ w }, 10) steht(60) H.lauf({ w }, 10)
  nah(x("workingTime"), 520, 1, "Menü offen") neustart() steht(15) H.lauf({ w }, 5) nah(x("workingTime"), 494, 3, "nach dem Neustart läuft sie weiter")
  w.DLG.arbeitszeit(w) neustart() H.lauf({ w }, 5) nah(x("workingTime"), 600, 0.1, "beendet bleibt beendet")
elseif fall == "sprit" then                        -- Verbrauch während einer Pause, Verbrauch je Flug
  local rpm, imp = H.q("RPM", 0x0500, 4, UNIT_RPM, 0), H.q("Impulse", 0x5102, 5, 0, 0)
  H.liste = { vfr, rpm, imp } w = H.start() H.lauf({ w }, 20) rpm.x = 5000
  local function lauf(s) H.lauf({ w }, s, function(_, i) if i % 20 == 0 then imp.x = imp.x + 10 end end) end
  lauf(60) steht(60) imp.x = imp.x + 600 lauf(10) nah(x("fuelUsed"), 130, 2, "Pause zählt mit")
  rpm.x = 0 H.lauf({ w }, 10) rpm.x = 5000 lauf(50) rpm.x = 0 H.lauf({ w }, 10)
  local l = w.fl.liste gleich(#l, 2, "Flüge") nah(l[1]["fuelUsed.last"], 130, 2, "erster Flug") nah(l[2]["fuelUsed.last"], 50, 2, "zweiter Flug") nah(x("fuelUsed"), 180, 3, "seit dem Tanken")
elseif fall == "suche" then                        -- Sensoren kommen erst später dazu
  H.liste = { vfr } w = H.start() H.lauf({ w }, 30) H.liste = { vfr, alt, vs } H.lauf({ w }, 25) gleich(w.cfg.hoehe, alt, "DLG sucht die Höhe") gleich(w.cfg.vario, vs, "und das Vario")
  flug(3, 40) flug(10, -39) gleich(x("launches"), 1, "Wurf erkannt")
elseif fall == "drehzahl" then
  local rpm, alt2 = H.q("RPM", 0x0500, 4, UNIT_RPM, 5000), H.q("Temp", 0x0400, 3, UNIT_CELSIUS, 20)
  H.liste = { vfr, alt2 } w = H.start() H.lauf({ w }, 40) H.liste = { vfr, rpm } H.lauf({ w }, 25) gleich(w.cfg.rpm, rpm, "getauscht bei gleicher Anzahl") gleich(x("engineState"), 2, "läuft")
elseif fall == "empfang" then
  local rssi = H.q("RSSI", 0xF101, 1, 0, 80) H.liste = { rssi } w = H.start() H.lauf({ w }, 25) gleich(x("signalDb"), 80, "RSSI") gleich(x("signalPct"), nil, "noch kein VFR")
  H.liste = { rssi, vfr } H.lauf({ w }, 25) gleich(x("signalPct"), 98, "VFR gefunden") gleich(w.cfg.rssi, rssi, "RSSI bleibt") gleich(x("signalDb"), 80, "unverändert")
elseif fall == "esegler" then                      -- ohne Höhensensor beginnt der Motor den Flug
  local strom = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0) H.liste = { vfr, strom } w = H.start() H.lauf({ w }, 20) strom.x = 30 H.lauf({ w }, 60) strom.x = 0 H.lauf({ w }, 30)
  nah(x("engineTime"), 60, 1.5, "Motorlaufzeit") nah(x("flightTime"), 90, 2, "Flugzeit") gleich(x("flights"), 1, "Flüge")
elseif fall == "weiter" then                       -- Neustart im Flug und lange Lücke, ohne Flugliste
  H.liste = { vfr, alt, vs } w = H.start() boden(20) flug(20, 120) flug(50, -40) neustart() steht(20) flug(30, -10)
  gleich(x("flights"), 1, "derselbe Flug") nah(x("altitudeMax"), 120, 2, "höchste Höhe bleibt") nah(x("flightTime"), 125, 8, "Flugzeit") nah(x("releaseHeight"), 120, 2, "Ausklinkhöhe")
  H.tele.an, H.tele.x = false, 0 for _, q in ipairs(H.liste) do q.an = false end H.lauf({ w }, 240) H.tele.an, H.tele.x = true, 1 for _, q in ipairs(H.liste) do q.an = true end
  flug(10, -10) gleich(x("flights"), 1, "nach langer Lücke") nah(x("altitudeMax"), 120, 2, "Höhe nach der Lücke") flug(20, -60) boden(20)
  H.lauf({ w }, 5) neustart() H.lauf({ w }, 5) flug(10, 50) flug(40, -10) gleich(x("flights"), 2, "nächster Flug") nah(x("altitudeMax"), 50, 2, "beginnt neu")
elseif fall == "wurf" then
  H.liste = { vfr, alt, vs } w = H.start() boden(25) flug(3, 60) flug(20, -60) boden(8) flug(3, 40) flug(10, -30) nah(w.D.launchHeight.m.max, 40, 1, "Max nur dieser Wurf")
  -- «Starts auf 0», auch bei ausgeschaltetem Modell: keine alte Wurfhöhe, weder als Max noch grau
  boden(20) H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 5) assert(w.D.launchHeight.rest, "grauer Wert") assert(loadfile("werte.lua")().zurueck(w, "starts"), "Knopf") H.lauf({ w }, 5)
  for _, id in ipairs({ "launchHeight", "launches" }) do gleich(w.D[id].rest, nil, id .. " grau") end gleich(w.D.launchHeight.m.max, nil, "Max") gleich(w.D.launchHeight.x, nil, "Wert")
elseif fall == "mix" then                          -- Segler mit Verbrenner: in der Luft wieder angelassen ist kein neuer Flug
  local rpm = H.q("RPM", 0x0500, 4, UNIT_RPM, 0) H.liste = { vfr, alt, vs, rpm } w = H.start() boden(25) rpm.x = 5000 flug(40, 150) rpm.x = 0 flug(30, -20) rpm.x = 5000 flug(20, 20)
  nah(x("flightTime"), 90, 3, "Flugzeit") gleich(x("flights"), 1, "ein Flug") nah(x("engineTime"), 60, 2, "Motorlaufzeit")
elseif fall == "profile" then
  local pid = H.q("PID Profile", 0x5130, 0x10, nil, 2) H.liste = { vfr, pid } w = H.start() H.lauf({ w }, 25) gleich(x("pidProfile"), 2, "Heli mit Verbrenner")
elseif fall == "wechsel" then                      -- Electric mit «Höchste Höhe»: Empfang in der Höhe weg, danach neuer Akku
  local strom = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0) H.liste = { vfr, alt, vs, strom } w = H.start() boden(20) strom.x = 20 flug(50, 100) flug(50, 1)
  H.tele.an, H.tele.x = false, 0 for _, q in ipairs(H.liste) do q.an = false end H.lauf({ w }, 300) strom.x = 0 H.tele.an, H.tele.x = true, 1 for _, q in ipairs(H.liste) do q.an = true end boden(10) strom.x = 20 H.lauf({ w }, 100)
  gleich(x("flights"), 2, "zwei Flüge") nah(x("flightTime"), 100, 2, "Flugzeit") gleich(x("altitudeMax"), nil, "beginnt neu") flug(20, 60) nah(x("altitudeMax"), 60, 1, "neuer Akku")
  local d = w.dauer gleich(d.sgU, nil, "kein Seglerflug in der Datei")
elseif fall == "probelauf" then                    -- Motor am Boden: der letzte Flug bleibt stehen; der Lauf vor dem Abheben zählt
  local strom = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0) H.liste = { vfr, alt, vs, strom } w = H.start() boden(20) strom.x = 30 H.lauf({ w }, 3) flug(40, 150) strom.x = 0 flug(100, -150) boden(15)
  nah(x("engineTime"), 43, 1, "Motorlaufzeit samt Anlauf") nah(x("flightTime"), 143, 3, "Flugzeit") strom.x = 30 H.lauf({ w }, 2) strom.x = 0 H.lauf({ w }, 5)
  nah(x("altitudeMax"), 150, 1, "bleibt") nah(x("engineTime"), 43, 1, "bleibt") nah(x("flightTime"), 143, 3, "bleibt") strom.x = 30 flug(10, 60) nah(x("engineTime"), 10, 1, "nächster Flug")
elseif fall == "fluss" then
  local rpm, fl = H.q("RPM", 0x0500, 4, UNIT_RPM, 5000), H.q("Fluss", 0x0D30, 5, 0, 60) H.liste = { vfr, rpm, fl } w = H.start({ fluss = fl }) H.lauf({ w }, 30) local v = x("fuelUsed") steht(60) H.lauf({ w }, 60) nah(x("fuelUsed") - v, 120, 2, "Durchfluss in der Pause")
elseif fall == "pause" then                        -- Menü im Flug offen: die Flugzeit läuft weiter, das Poker-Ziel zählt; Treffer überstehen den Neustart
  local auf, ab = H.q("SA", nil, nil, nil, -1024, 7), H.q("SB", nil, nil, nil, -1024, 7)
  local function an(q, ja) q.an, q.x = ja, ja and 1024 or -1024 end
  H.liste = { vfr } local cfg = { swStart = auf, swLand = ab } w = H.start(cfg) an(auf, false) an(ab, false) H.lauf({ w }, 20) w.DLG.arbeitszeit(w) H.lauf({ w }, 1)
  local function wurf(p) an(auf, true) H.lauf({ w }, 1) an(auf, false) H.lauf({ w }, 11) steht(p) H.lauf({ w }, 12) an(ab, true) H.lauf({ w }, 1) an(ab, false) H.lauf({ w }, 1) end
  wurf(12) nah(x("flightTime"), 36, 1, "Flugzeit") gleich(w.dl.treffer, 1, "Ziel erreicht") wurf(12) gleich(w.dl.treffer, 2, "zweiter")
  H.lauf({ w }, 5) w = nil H.aus() w = H.start(cfg) H.lauf({ w }, 5) gleich(w.dl.treffer, 2, "nach dem Neustart") wurf(12) gleich(w.dl.treffer, 3, "dritter") wurf(0) gleich(w.dl.f, nil, "gelandet") gleich(w.dl.ziel, nil, "kein viertes Ziel")
elseif fall == "zwei" then                         -- zwei Widgets mit Flugliste, Neustart im Flug
  H.liste = { vfr, alt, vs } local a, b = H.start(), H.start()
  local function beide(s, dh) local h0 = alt.x vs.x = dh / s H.lauf({ a, b }, s, function(t) alt.x = h0 + dh * t / s end) end
  beide(20, 0) beide(20, 120) beide(140, -40) H.lauf({ a, b }, 5) a, b = nil, nil H.aus() a, b = H.start(), H.start() steht(10) beide(30, -5)
  for _, z in ipairs({ a, b }) do gleich(z.D.flights.x, 1, "ein Flug") nah(z.D.flightTime.x, 205, 12, "Flugzeit") end
elseif fall == "sd" then                           -- wie oft wird geschrieben?
  local n, r = 0, os.rename os.rename = function(...) n = n + 1 return r(...) end
  H.liste = { vfr, alt, vs } w = H.start() boden(20) flug(20, 120) flug(600, -40) assert(n >= 5 and n <= 16, "Schreibvorgänge im Flug: " .. n) flug(20, -80) boden(20) n = 0 boden(300) assert(n <= 1, "am Boden: " .. n)
elseif fall == "neustart" then                     -- Neustart im Flug: gezählt wird genau einmal, Motorzeit und Höhe bleiben; die Höhe kommt erst 2 s nach der Telemetrie
  local strom = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0) H.liste = { vfr, alt, vs, strom } w = H.start() boden(20) flug(15, 60) w = nil H.aus() w = H.start() steht(20) flug(100, 10)
  gleich(x("flights"), 1, "kurz vor der Zählung") flug(20, -70) boden(15)
  strom.x = 30 flug(30, 150) strom.x = 0 flug(40, -40) w = nil H.aus() w = H.start() steht(20) flug(12, -2)
  gleich(x("flights"), 2, "zweiter Flug") nah(x("engineTime"), 30, 1, "Motorlaufzeit") nah(x("altitudeMax"), 150, 2, "höchste Höhe") flug(20, -108) boden(15)
  strom.x = 30 flug(70, 200) w = nil H.aus() w = H.start() steht(15) alt.an = false H.lauf({ w }, 2) alt.an = true H.lauf({ w }, 40)
  gleich(x("flights"), 3, "Höhe kommt später") nah(x("flightTime"), 126, 5, "Flugzeit geht weiter") strom.x = 0 flug(40, -200) boden(15)
  local t = x("flightTime") strom.x = 30 H.lauf({ w }, 3) alt.an = false H.lauf({ w }, 2) alt.an = true H.lauf({ w }, 3) strom.x = 0 gleich(x("flightTime"), t, "Aussetzer beim Probelauf")
elseif fall == "vorlauf" then                      -- Motorlauf am Boden: Min/Max gehören zum neuen Flug; Wh laufen im Menü weiter; schneller Akkuwechsel
  local strom, v = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("Pack", 0x0210, 2, UNIT_VOLT, 10) H.liste = { vfr, alt, vs, strom, v } w = H.start()
  for i = 1, 2 do boden(20) strom.x = 60 H.lauf({ w }, 3) strom.x = 20 flug(60, 100) nah(w.D.current.m.max, 60, 0.1, "Stromspitze Flug " .. i)
    local e = x("energy") steht(60) H.lauf({ w }, 1) nah(x("energy") - e, 3.39, 0.2, "Wh in der Pause") strom.x = 0 flug(40, -100) boden(15) end
elseif fall == "schnell" then
  H.antwort = "neu"
  local strom, mah = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("Verbrauch", 0x0B60, 2, UNIT_MILLIAMPERE_HOUR, 0) H.liste = { vfr, alt, vs, strom, mah } w = H.start({ mah = mah }) boden(20) strom.x = 20 mah.x = 900 flug(50, 100) flug(20, -100) strom.x = 0 boden(15)
  nah(x("altitudeMax"), 100, 1, "Flug") H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 20) H.tele.an, H.tele.x = true, 1 mah.x = 0 boden(10) gleich(x("altitudeMax"), nil, "neuer Akku")
elseif fall == "anker" then                        -- halb voller Akku, Neustart im Flug: Akku %, Flugzeit und Wh gehen weiter; Lücke und Ausreisser stören nicht
  local strom, v, mah = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("Pack", 0x0210, 2, UNIT_VOLT, 11.4), H.q("Verbrauch", 0x0B60, 2, UNIT_MILLIAMPERE_HOUR, 0)
  local cfg = { mah = mah, strom = strom, uGes = v, zellenzahl = 3, kapaz = 1000 } H.liste = { vfr, strom, v, mah } w = H.start(cfg) H.lauf({ w }, 12)
  local function motor(s) strom.x = 18 local m0 = mah.x H.lauf({ w }, s, function(t) mah.x = m0 + t * 5 end) end
  motor(65) local p, e = x("batteryPct"), x("energy") nah(p, 17.5, 1, "vor dem Neustart")
  w = nil H.aus() w = H.start(cfg) steht(10) mah.x = mah.x + 50 motor(5) nah(x("batteryPct"), p - 7.5, 1, "nach dem Neustart") nah(x("flightTime"), 80, 3, "Flugzeit") gleich(x("flights"), 1, "derselbe Flug") assert(x("energy") > e * 0.8, "Wh beginnen neu")
  local z, m = x("flightTime"), mah.x mah.x = 60000 H.lauf({ w }, 0.5) mah.x = m H.lauf({ w }, 5) nah(x("flightTime"), z + 5.5, 0.5, "Ausreisser") nah(w.D.usedMah.m.max, m, 6, "Höchstwert ohne Ausreisser")
  e = x("energy") H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 20) H.tele.an, H.tele.x = true, 1 H.lauf({ w }, 1) nah(x("energy") - e, 18 * 11.4 * 21 / 3600, 0.15, "Wh in der Empfangslücke")
  strom.x = 0 H.lauf({ w }, 10) w = nil H.aus() strom.x, v.x, mah.x = 0, 12.6, 0 w = H.start(cfg) H.lauf({ w }, 6) nah(x("batteryPct"), 100, 1, "neuer Akku") strom.x = 18 H.lauf({ w }, 40) gleich(x("flights"), 2, "zweiter Flug") nah(x("flightTime"), 40, 1, "beginnt neu")
elseif fall == "gps" then                          -- GPS-Höhe zählt ab dem Start, die 0 vor dem ersten Fix nicht
  local g = H.q("GPS Alt", 0x0820, 0, UNIT_METER, 0) H.liste = { vfr, g } w = H.start({ hoehe = g }) H.lauf({ w }, 5) g.x = 520 H.lauf({ w }, 5) nah(x("altitude"), 0, 0.1, "am Boden") g.x = 600 H.lauf({ w }, 5) nah(x("altitude"), 80, 0.1, "über dem Start")
elseif fall == "stumm" then                        -- Tank bleibt stehen, meldet sich ohne Modell aber nicht
  local rpm, fl = H.q("RPM", 0x0500, 4, UNIT_RPM, 5000), H.q("Fluss", 0x0D30, 5, 0, 600) H.liste = { vfr, rpm, fl } w = H.start({ fluss = fl }) H.lauf({ w }, 80) assert(w.D.fuelPct.alarm, "im Betrieb wacht der Alarm") rpm.x = 0 H.lauf({ w }, 5)
  H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 5) assert(x("fuelPct"), "Anzeige bleibt") gleich(w.D.fuelPct.alarm, false, "ohne Modell") w = nil H.aus() w = H.start({ fluss = fl }) H.lauf({ w }, 5) gleich(w.D.fuelPct.alarm, false, "nach dem Einschalten")
elseif fall == "stumm2" then
  H.liste = { vfr, alt, vs } w = H.start() boden(20) flug(20, 80) flug(20, -10) flug(40, 90) assert(w.D.thermalGain.alarm, "im Flug") flug(40, -160) boden(15) assert(x("thermalGain"), "Anzeige bleibt") gleich(w.D.thermalGain.alarm, false, "gelandet") gleich(w.D.altitudeMax.alarm, false, "höchste Höhe")
elseif fall == "neuwidget" then                    -- frisch eingesetztes Widget: Ethos ruft read nicht auf, Zahlen und Zähler bleiben trotzdem
  H.liste = { vfr } H.dateien["daten/a.txt"] = "layout=lb-1\nkapaz=3300\nzellenzahl=6\nsuch=1\nd_fluege=17\n"
  w = H.kern().neu() H.lauf({ w }, 20) gleich(w.cfg.kapaz, 3300, "Kapazität") gleich(x("flights"), 17, "Flüge") gleich(w.cfg.vfr or w.cfg.rxvfr, vfr, "sucht seine Sensoren selbst")
  H.menue(w)("Kapazität (0 = wie im Builder)").setze(4000) H.lauf({ w }, 3) local t = H.dateien["daten/a.txt"] assert(t:find("kapaz=4000") and t:find("zellenzahl=6") and t:find("d_fluege=17"), t)
elseif fall == "erstmenue" then                    -- Ethos ruft beim Einsetzen create, configure, dann erst wakeup
  H.liste = { vfr } H.dateien["daten/a.txt"] = "layout=lb-1\nkapaz=3300\nzellenzahl=6\nsuch=1\nd_fluege=17\n"
  local strom, sw = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("SA", nil, nil, nil, 0, 7) w = H.kern().neu() local z = H.menue(w) H.lauf({ w }, 1)
  z("Kapazität (0 = wie im Builder)").setze(4000) z("Akkuart").setze(3) z("Gas umkehren").setze(true) z("Motor aus bei").setze(sw) z("Strom").setze(strom) H.lauf({ w }, 10)
  for k, v in pairs({ kapaz = 4000, akkuart = 3, gasInv = true, swMotor = sw, strom = strom, zellenzahl = 6 }) do gleich(w.cfg[k], v, k) end gleich(w.dauer.fluege, 17, "Zähler")
  local t = H.dateien["daten/a.txt"] assert(t:find("kapaz=4000") and t:find("gasInv=1") and not t:find("leer="), t)
elseif fall == "zweizaehler" then                  -- ein Widget zählt den Tank, das andere kennt ihn nicht: beide schreiben dieselbe Datei
  local rpm, imp = H.q("RPM", 0x0500, 4, UNIT_RPM, 5000), H.q("Impulse", 0x5102, 5, 0, 0) H.liste = { vfr, rpm, imp }
  H.dateien["layouts/lb-2.lua"] = arg[4] local a = H.start({ impulse = imp }) a.layout = "lb-1" local b = H.start() b.layout = "lb-2"
  local function lauf(s) H.lauf({ a, b }, s, function(_, i) if i % 20 == 0 then imp.x = imp.x + 20 end end) end lauf(100) rpm.x = 0 H.lauf({ a, b }, 10)
  local v = a.D.fuelPct.x assert(v and v < 90, "verbraucht: " .. tostring(v)) gleich(b.gs, nil, "zweites ohne Verbrenner") H.menue(b)("Kapazität (0 = wie im Builder)") b.dateiOffen = true H.lauf({ a, b }, 5) b.dateiOffen = true H.lauf({ b }, 5)
  assert(H.dateien["daten/a.txt"]:find("d_gasMl="), "Tank fehlt in der Datei") a, b = nil, nil H.aus() H.kern() a = H.start({ impulse = imp }) a.layout = "lb-1" H.lauf({ a }, 10) nah(a.D.fuelPct.x, v, 0.3, "nach dem Neustart")
elseif fall == "akkumenue" then                    -- Angaben im Widget-Menü ändern Bereiche und Vorgabe-Grenzen, eigene Grenzen nicht
  H.liste = { vfr } w = H.start() H.lauf({ w }, 5) local z, R, V = H.menue(w), w.L.rules.cellVoltage, w.L.values
  z("Akkuart").setze(3) z("Zellenzahl (0 = wie im Builder)").setze(4) z("Kapazität (0 = wie im Builder)").setze(5000) H.lauf({ w }, 3)
  gleich(R.warns[1].at, 3.1, "Warnung LiFe") gleich(R.alarm.at, 2.9, "Alarm LiFe") gleich(V.cellVoltage.hi, 3.6, "voll") nah(V.packVoltage.hi, 14.4, 0.01, "Gesamt") gleich(V.usedMah.hi, 5000, "Kapazität") assert(w.bild, "neu gezeichnet")
  z("Akkuart").setze(0) z("Zellenzahl (0 = wie im Builder)").setze(0) z("Kapazität (0 = wie im Builder)").setze(0) gleich(R.warns[1].at, 3.5, "wie im Builder") gleich(V.cellVoltage.hi, 4.2, "Bereich zurück") gleich(V.usedMah.hi, 2200, "Kapazität zurück")
  local s for _, k in ipairs(w.L.pages[1].tiles) do if k.view == "cells" then s = k end end local vorher = s.slots z("Zellenzahl (0 = wie im Builder)").setze(4) gleich(s.slots, 4, "Säulen") z("Zellenzahl (0 = wie im Builder)").setze(0) gleich(s.slots, vorher, "Säulen zurück")
  for i, g in ipairs(R.types) do z("Akkuart").setze(i) gleich(R.warns[1].at, g[1], "Warnung " .. i) gleich(R.alarm.at, g[2], "Alarm " .. i) end z("Akkuart").setze(0)
  R.types, w.L.vorher = nil, nil z("Akkuart").setze(3) gleich(R.warns[1].at, 3.5, "eigene Grenze bleibt")
elseif fall == "zweitakt" then                     -- zwei Widgets im selben Modell, nicht im Gleichtakt: ein Flug zählt einmal, Knöpfe gelten nach dem Neustart
  local strom, v, mah = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("Pack", 0x0210, 2, UNIT_VOLT, 12), H.q("Verbrauch", 0x0B60, 2, UNIT_MILLIAMPERE_HOUR, 0)
  H.liste = { vfr, strom, v, mah } H.dateien["layouts/lb-2.lua"] = arg[4] math.randomseed(7)
  local function lauf(ws, s) local e = H.t + s while H.t < e do for _, y in ipairs(ws) do H.t, H.uhr = H.t + 0.02 + math.random() * 0.06, H.uhr + 0.05 if math.random() < 0.7 then H.K.wecke(y) end end end end
  for n = 1, 8 do
    H.aus() H.kern() strom.x, mah.x = 0, 0 local a, b = H.start({ strom = strom, uGes = v, mah = mah, vfr = vfr }, true), H.start({ strom = strom, uGes = v, vfr = vfr }, true) a.layout, b.layout = "lb-1", "lb-2"
    lauf({ a, b }, 8) strom.x = 20 lauf({ a, b }, 45) strom.x = 0 lauf({ a, b }, 12) gleich(a.dauer.fluege, n, "erstes Widget") gleich(b.dauer.fluege, n, "zweites Widget")
    gleich(tonumber(H.dateien["daten/a.txt"]:match("d_fluege=(%d+)")), n, "Datei")
  end
  H.aus() H.kern() mah.x = 1500 local c = { strom = strom, uGes = v, mah = mah, vfr = vfr } local a, b = H.start(c, true), H.start({ strom = strom, uGes = v, vfr = vfr }, true) a.layout, b.layout = "lb-1", "lb-2" lauf({ a, b }, 8)
  H.menue(a)("Verbrauch, Flugzeit, Min/Max").knopf.press() for _, k in ipairs(H.dialog.buttons) do if k.label == "Auf 0" then k.action() end end lauf({ a, b }, 8) gleich(a.D.usedMah.x, 0, "nach «Auf 0»")
  H.menue(a)("Strom").setze(nil) lauf({ a, b }, 5) b.dateiOffen = true lauf({ a, b }, 5) assert(H.dateien["daten/a.txt"]:find("leer=strom"), "geleertes Feld fehlt in der Datei") a, b = nil, nil
  H.aus() H.kern() a = H.start(c, true) a.layout = "lb-1" lauf({ a }, 8) gleich(a.D.usedMah.x, 0, "nach dem Neustart")
elseif fall == "zaehler" then                      -- verschiedene Layouts im selben Modell: der Zähler sinkt nie, ein Flug zählt einmal, auch bei Einstieg, Layoutwechsel und Schreibfehler
  local strom, v, mah = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("Pack", 0x0210, 2, UNIT_VOLT, 12), H.q("Verbrauch", 0x0B60, 2, UNIT_MILLIAMPERE_HOUR, 0)
  H.liste = { vfr, strom, v, mah, alt, vs } H.dateien["layouts/lb-2.lua"] = arg[4] math.randomseed(3)
  local C = { strom = strom, uGes = v, mah = mah, vfr = vfr, hoehe = alt, vario = vs }
  local function neu(l) local y = H.start(C, true) y.layout = l return y end
  local function lauf(ws, s, je) local e, t0 = H.t + s, H.t while H.t < e do H.t, H.uhr = H.t + 0.05, H.uhr + 0.05 if je then je(H.t - t0) end for _, y in ipairs(ws) do if math.random() < 0.8 then H.K.wecke(y) end end end end
  local function datei(k) return tonumber((H.dateien["daten/a.txt"] or ""):match("d_" .. k .. "=(%d+)")) end
  -- Segler (jeder Start ein Flug) neben Elektro (ein Flug je Akku)
  local a, b = neu("lb-1"), neu("lb-2") lauf({ a, b }, 10)
  for n = 1, 6 do
    local m = n % 3 == 1 and 35 or 12
    strom.x, vs.x = 20, 5 lauf({ a, b }, m, function(z) alt.x = z * 5 end) strom.x, vs.x = 0, -2 local h = alt.x lauf({ a, b }, h / 2, function(z) alt.x = h - 2 * z end) alt.x, vs.x = 0, 0 lauf({ a, b }, 20)
    gleich(datei("fluege"), n, "Datei nach Flug " .. n) gleich(a.dauer.fluege, n, "Segler") gleich(b.dauer.fluege, n, "Elektro")
    if n % 3 == 0 then H.tele.x = 0 lauf({ a, b }, 35) H.tele.x = 1 lauf({ a, b }, 8) end
  end
  -- ein Widget mit Flugliste kommt mitten im Flug dazu
  a, b = nil, nil H.aus() H.dateien["daten/a.txt"], H.dateien["daten/a-fluege.txt"] = nil, nil H.kern() a = neu("lb-1") a.cfg.hoehe, a.cfg.vario = nil, nil a.layout = "lb-2" lauf({ a }, 10) strom.x = 20 lauf({ a }, 45)
  b = neu("lb-2") lauf({ a, b }, 60) strom.x = 0 lauf({ a, b }, 12) gleich(datei("fluege"), 1, "Einstieg im Flug") gleich(#b.fl.liste, 1, "Einträge")
  -- Karte schreibt beim Modellwechsel nicht: nachholen, sobald sie wieder geht
  local o, kaputt = io.open, true io.open = function(q, art) if kaputt and art == "w" then return nil end return o(q, art) end
  H.tele.x = 0 lauf({ a, b }, 35) H.tele.x = 1 lauf({ a, b }, 8) strom.x = 20 lauf({ a, b }, 40) strom.x = 0 lauf({ a, b }, 5) H.modell = "b" H.K.lies(a) H.K.lies(b) lauf({ a, b }, 3) gleich(datei("fluege"), 1, "noch nicht geschrieben")
  kaputt = false lauf({ a, b }, 25) io.open = o gleich(datei("fluege"), 2, "nachgeholt")
elseif fall == "wuerfe" then                       -- zweites Widget wechselt im Menü auf das DLG-Layout: Starts und Bestwurf bleiben
  H.dateien["layouts/lb-1.lua"] = arg[3]:gsub("^%-%- Lua Builder: [^\n]*", "-- Lua Builder: Wurf") H.dateien["layouts/lb-2.lua"] = arg[4] H.liste = { vfr, alt, vs } local C = { vfr = vfr, hoehe = alt, vario = vs }
  local a, b = H.start(C, true), H.start(C, true) a.layout, b.layout = "lb-1", "lb-2" H.lauf({ a, b }, 10)
  local function wurf(h) vs.x = 18 H.lauf({ a, b }, 3, function(z) alt.x = z * h / 3 end) vs.x = -2 H.lauf({ a, b }, 26, function(z) alt.x = h - h / 26 * z end) alt.x, vs.x = 0, 0 H.lauf({ a, b }, 12) end
  for _ = 1, 4 do wurf(60) end local f = H.menue(b)("Layout") for _, l in ipairs(f.wahl) do if l[1] == "Wurf" then f.setze(l[2]) end end H.lauf({ a, b }, 10)
  gleich(b.layout, "lb-1", "Layout") gleich(b.D.launches.x, 4, "Starts im zweiten Widget") nah(b.D.launchBest.x, 60, 2, "Bestwurf") wurf(40) gleich(a.D.launches.x, 5, "Starts") gleich(b.D.launches.x, 5, "Starts") nah(b.D.launchBest.x, 60, 2, "Bestwurf bleibt")
elseif fall == "zweilayouts" then                  -- zwei Widgets im selben Modell: jedes behält sein Layout, die Angaben gelten für beide
  H.dateien["layouts/lb-2.lua"] = arg[3]:gsub("^%-%- Lua Builder: [^\n]*", "-- Lua Builder: Zwei") H.liste = { vfr }
  local a, b = H.start(), H.start() local function waehle(z, n) local f = H.menue(z)("Layout") for i, l in ipairs(f.wahl) do if l[1] == n then f.setze(l[2]) end end end
  waehle(a, "T") waehle(b, "Zwei") H.lauf({ a, b }, 5) gleich(a.layout, "lb-1", "erstes") gleich(b.layout, "lb-2", "zweites")
  H.menue(a)("Kapazität (0 = wie im Builder)").setze(4000) H.menue(b)("Zellenzahl (0 = wie im Builder)").setze(4) H.lauf({ a, b }, 5)
  local sa, sb = H.sichere(a), H.sichere(b) a, b = nil, nil H.aus() H.kern() a, b = H.K.neu(), H.K.neu() H.lade(a, sa) H.lade(b, sb) H.lauf({ a, b }, 5)
  gleich(a.layout, "lb-1", "erstes nach dem Neustart") gleich(b.layout, "lb-2", "zweites nach dem Neustart") for _, z in ipairs({ a, b }) do gleich(z.cfg.kapaz, 4000, "Kapazität") gleich(z.cfg.zellenzahl, 4, "Zellen") end
elseif fall == "leer" then                         -- ohne Kraftstoffsensor kein voller Tank
  local rpm, imp = H.q("RPM", 0x0500, 4, UNIT_RPM, 5000), H.q("Impulse", 0x5102, 5, 0, 0) H.liste = { vfr, rpm } w = H.start() H.lauf({ w }, 30) gleich(x("fuelPct"), nil, "ohne Sensor") gleich(w.GAS.voll(w), false, "«Tank voll» ohne Sensor")
  H.liste = { vfr, rpm, imp } H.lauf({ w }, 25) gleich(x("fuelPct"), 100, "mit Sensor") H.lauf({ w }, 70, function(_, i) if i % 20 == 0 then imp.x = imp.x + 50 end end) nah(x("fuelPct"), 65, 2, "verbraucht")
  rpm.x = 0 H.lauf({ w }, 5) local v, c = x("fuelPct"), { impulse = imp } w = nil H.aus() H.tele.an, H.tele.x, imp.an = false, 0, false w = H.start(c) H.lauf({ w }, 5) nah(x("fuelPct"), v, 0.2, "bleibt nach dem Einschalten stehen")
elseif fall == "fotos" then                        -- nur die Fotos der sichtbaren Seite liegen im Speicher; gezeichnet wird nur bei neuen Werten
  local halt, n = setmetatable({}, { __mode = "k" }), 0 lcd.loadBitmap = function(p) n = n + 1 local b = { p } halt[b] = true return b end
  local function da() collectgarbage() collectgarbage() local k = 0 for _ in pairs(halt) do k = k + 1 end return k end
  H.liste = { vfr } w = H.start() H.lauf({ w }, 5) gleich(da(), 1, "erste Seite")
  for s = 2, #w.L.pages do H.K.ereignis(w, EVT_KEY, KEY_ROTARY_RIGHT) H.lauf({ w }, 1) gleich(w.seite, s, "Seite") gleich(da(), 1, "Fotos auf Seite " .. s) assert(w.bild.t[1][1], "Foto fehlt auf Seite " .. s) end
  assert(#w.L.pages >= 5 and n == #w.L.pages, "geladen: " .. n)
elseif fall == "boden" then                        -- schwankende Werte am Boden: höchstens einmal je Minute schreiben
  local n, r = 0, os.rename os.rename = function(...) n = n + 1 return r(...) end
  local strom, v = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0), H.q("Pack", 0x0210, 2, UNIT_VOLT, 12) H.liste = { vfr, strom, v } w = H.start() H.lauf({ w }, 20) strom.x = 30 H.lauf({ w }, 60) strom.x = 0 H.lauf({ w }, 20) n = 0
  H.lauf({ w }, 300, function(_, i) v.x = 12 + (i // 20 % 7) / 100 end) assert(n >= 1 and n <= 6, "Schreibvorgänge in 5 Minuten am Boden: " .. n)
elseif fall == "tippen" then                       -- leere Flugliste: Tippen öffnet nicht das Menü von Ethos
  H.liste = { vfr } w = H.start() H.lauf({ w }, 5) for s = 1, #w.L.pages do w.seite = s for _, t in ipairs(w.L.pages[s].tiles) do if t.cols then H.lauf({ w }, 1)
    local bx, by, bb, bh = dofile(ordner .. "/zeichnen.lua").box(w.l, t) for _, p in ipairs({ { bx + bb / 2, by + bh / 2 }, { bx + bb - 20, by + bh - 12 } }) do H.K.ereignis(w, EVT_TOUCH, TOUCH_START, p[1], p[2]) gleich(H.K.ereignis(w, EVT_TOUCH, TOUCH_END, p[1], p[2]), true, "verbraucht") end return io.write("gut\n") end end end error("keine Liste")
elseif fall == "finger" then                      -- rutschen, knapp daneben, lange drücken: der Knopf zählt, das Menü von Ethos bleibt zu
  TOUCH_LONG = 13 H.liste = { vfr } w = H.start() H.lauf({ w }, 5)
  local Z, t = dofile(ordner .. "/zeichnen.lua"), nil for _, k in ipairs(w.L.pages[1].tiles) do if k.reset then t = k end end
  local bx, by, bb, bh = Z.box(w.l, t) local mx, my = bx + bb / 2, by + bh / 2
  local function finger(was, dx, dy, soll, zu, x0) local n = H.dialoge x0 = x0 or mx
    H.K.ereignis(w, EVT_TOUCH, TOUCH_START, x0, my) if dx then H.K.ereignis(w, EVT_TOUCH, TOUCH_MOVE, x0 + dx, my + dy) end
    gleich(H.K.ereignis(w, EVT_TOUCH, zu or TOUCH_END, x0 + (dx or 0), my + (dy or 0)), soll ~= nil, was .. ": verbraucht") gleich(H.dialoge - n, soll or 0, was .. ": Rückfragen") end
  finger("tippen", nil, nil, 1) finger("rutschen", 25, 4, 1) finger("lange drücken", nil, nil, 1, TOUCH_LONG) finger("knapp daneben", nil, nil, 1, nil, bx + bb + 8)
  finger("nach unten weg", 5, 90, 0) finger("weiter Wisch", 200, 4, nil) finger("weit daneben", nil, nil, nil, nil, bx + bb + 60)
  local n = H.dialoge H.K.ereignis(w, EVT_TOUCH, TOUCH_START, mx, my) gleich(H.K.ereignis(w, EVT_TOUCH, TOUCH_END, mx - 200, my), true, "Loslassen weit weg") gleich(H.dialoge, n, "löst nichts aus")
  -- Flugliste auf der zweiten Seite: Rutschen auf leerer Fläche, langes Ziehen, Seitenwechsel während der Berührung
  H.K.ereignis(w, EVT_TOUCH, TOUCH_START, mx, my) H.K.ereignis(w, EVT_KEY, KEY_ROTARY_RIGHT) gleich(w.seite, 2, "Seite") H.lauf({ w }, 1)
  H.K.ereignis(w, EVT_TOUCH, TOUCH_END, mx, my) gleich(H.dialoge, n, "Knopf der alten Seite")
  bx, by, bb, bh = Z.box(w.l, w.L.pages[2].tiles[1])
  finger("leere Liste, rutschen", -25, 4, 0, nil, bx + bb / 2)
  for i = 1, 30 do w.fl.liste[i] = { n = i } end w.job = nil H.lauf({ w }, 2)
  local g = w.D.flights.lage local x0, y0 = bx + (g.x or 0) + 30, by + g.y + g.rh * (g.n - 0.5)
  H.K.ereignis(w, EVT_TOUCH, TOUCH_START, x0, y0) H.K.ereignis(w, EVT_TOUCH, TOUCH_MOVE, x0, y0 - g.rh * 1.2) gleich(H.K.ereignis(w, EVT_TOUCH, TOUCH_LONG, x0, y0 - g.rh * 1.2), true, "lange beim Ziehen")
  local o = w.flOben H.K.ereignis(w, EVT_TOUCH, TOUCH_MOVE, x0, y0 - g.rh * 2.5) assert(w.flOben > o, "rollt nicht weiter") gleich(H.K.ereignis(w, EVT_TOUCH, TOUCH_END, x0, y0 - g.rh * 2.5), true, "Ziehen fertig") gleich(H.dialoge, n, "keine Rückfrage")
elseif fall == "neusuche" then                     -- in Ethos alle Sensoren gelöscht und dieselben neu gesucht
  H.liste = { vfr } w = H.start() H.lauf({ w }, 20) gleich(x("signalPct"), 98, "vorher")
  local neu = H.q("VFR", 0xF010, 1, UNIT_PERCENT, 97)
  vfr.n, vfr.an, vfr.appId, vfr.x = "---", false, function() return nil end, nil H.liste = { neu }
  H.lauf({ w }, 40) gleich(w.cfg.vfr or w.cfg.rxvfr, neu, "neuer Sensor") gleich(x("signalPct"), 97, "Wert wieder da")
elseif fall == "nachtanken" then                   -- nach dem Flug getankt, der Empfänger bleibt an: der Flug behält seinen Rest
  H.liste = { vfr } w = H.start()
  local rpm, ml = 0, 3000
  local function lauf(s, f) H.lauf({ w }, s, function(t, i) if f then f(t) end if i % 3 == 0 then H.sende(0x500D, 0x1B, rpm) H.sende(0x5005, 0x1B, ml) H.sende(0x5004, 0x1B, rpm > 0 and 13 or 0) end end) end
  lauf(25) rpm = 100000 lauf(60, function(t) ml = 3000 - 30 * t end) rpm = 0 lauf(10)
  local e = w.fl.liste[#w.fl.liste] or {} nah(e["fuelPct.last"], 40, 2, "Rest nach dem Flug")
  ml = 3000 lauf(20) nah(e["fuelPct.last"], 40, 2, "Rest nach dem Tanken") nah(x("fuelPct"), 100, 1, "Anzeige voll")
  -- andere Marke: Werte der alten gelten nicht mehr (Prozent kommt wieder aus den ml)
  H.lauf({ w }, 30, function(_, i) if i % 3 == 0 then H.sende(0x4405, 0x1B, 50) H.sende(0x4400, 0x1B, 20) end end) nah(x("fuelPct"), 50, 1, "Xicoy")
  ml = 1500 lauf(30) nah(x("fuelPct"), 50, 1, "JetCat") ml = 1200 lauf(10) nah(x("fuelPct"), 40, 1, "JetCat folgt den ml")
elseif fall == "menue" then
  H.liste = { vfr } w = H.start() H.lauf({ w }, 20) H.menue(w) local l = {} for _, z in ipairs(H.zeilen) do l[#l + 1] = z.n end io.write(table.concat(l, "|")) return
end
fehlerlos() io.write("gut\n")
