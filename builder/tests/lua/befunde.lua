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
local function fehlerlos() for _, m in ipairs(H.meldungen) do assert(not m:find("Fehler") and not m:find("error"), m) end end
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
elseif fall == "mix" then                          -- Segler mit Verbrenner: in der Luft wieder angelassen ist kein neuer Flug
  local rpm = H.q("RPM", 0x0500, 4, UNIT_RPM, 0) H.liste = { vfr, alt, vs, rpm } w = H.start() boden(25) rpm.x = 5000 flug(40, 150) rpm.x = 0 flug(30, -20) rpm.x = 5000 flug(20, 20)
  nah(x("flightTime"), 90, 3, "Flugzeit") gleich(x("flights"), 1, "ein Flug") nah(x("engineTime"), 60, 2, "Motorlaufzeit")
elseif fall == "profile" then
  local pid = H.q("PID Profile", 0x5130, 0x10, nil, 2) H.liste = { vfr, pid } w = H.start() H.lauf({ w }, 25) gleich(x("pidProfile"), 2, "Heli mit Verbrenner")
elseif fall == "menue" then
  H.liste = { vfr } w = H.start() H.lauf({ w }, 20) H.menue(w) local l = {} for _, z in ipairs(H.zeilen) do l[#l + 1] = z.n end io.write(table.concat(l, "|")) return
end
fehlerlos() io.write("gut\n")
