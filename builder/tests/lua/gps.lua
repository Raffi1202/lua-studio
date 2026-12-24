-- GPS ohne Simulator, mit dem echten Kern: Pilotenpunkt, Distanz, Trip, Ausfälle. arg: Ordner, Layout, Fall
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gleich, nah, fall = H.gleich, H.nah, arg[3]
H.dateien["layouts/lb-1.lua"] = arg[2]
H.tele.an, H.tele.x = true, 1
local strom = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0)
local function sensoren()
  local g = H.q("GPS", 0x0800, 3, 55, 0) g.geo = { 0, 0 }
  return g, H.q("GPS Satellites", 0x0860, 3, 0, 0), H.q("GPS-Kurs", 0x0840, 3, nil, 45)
end
local gps, sat, kurs = sensoren()
local trip = H.q("Trip", nil, nil, UNIT_KILOMETER, 0)
local LA, LO = 47, 8
local ost, nord, w, W = 0, 0, nil, {}               -- Ort in m vom Ursprung
local function ort() gps.geo = { LA + nord / 111320, LO + ost / (111320 * math.cos(math.rad(LA))) } end
local function lauf(s) H.lauf(W, s) end
-- in s Sekunden dorthin; das GPS sendet dreimal je Sekunde
local function nach(o, n, s) local a, b, k = ost, nord, 0 H.lauf(W, s, function(t) k = k + 1 if k % 7 == 0 or t >= s then ost, nord = a + (o - a) * t / s, b + (n - b) * t / s ort() end end) lauf(1) end
local function an(ja) strom.x = ja and 20 or 0 end
local function weg(s) H.tele.an, H.tele.x = false, 0 for _, q in ipairs(H.liste) do q.an = false end lauf(s) H.tele.an, H.tele.x = true, 1 for _, q in ipairs(H.liste) do q.an = true end end
local function x(id) return w.D[id] and w.D[id].x end
local function neu(n) W = {} for i = 1, n or 1 do W[i] = H.start({ strom = strom }) end w = W[1] end
local function neustart(uhr) W, w = {}, nil H.aus() H.uhr = H.uhr + (uhr or 10) neu() end
local function warte() return w.D.distance.wart and w.D.distance.wart[1] end
H.liste = { strom, gps, sat, kurs }

if fall == "ohne" then                             -- Layout ohne GPS: nichts davon geladen, nichts gesucht
  H.liste[#H.liste + 1] = trip neu() lauf(40) gleich(w.gp, nil, "nicht geladen") gleich(w.cfg.gps, nil, "nicht gesucht") gleich(w.cfg.trip, nil, "kein Trip") assert(not H.menue(w)("GPS Position"), "nicht im Menü") lauf(1)
elseif fall == "normal" then
  neu() lauf(30) gleich(w.cfg.gps, gps, "gefunden") gleich(w.cfg.gpsSat, sat, "Satelliten") gleich(w.cfg.gpsKurs, kurs, "Kurs") gleich(x("course"), 45, "Kurs")
  gleich(x("distance"), nil, "noch keine Position") gleich(warte(), "GPS sucht, 0 Sat", "wartet") gleich(w.D.position.text, "GPS sucht, 0 Sat", "Position wartet")
  sat.x = 6 ort() lauf(20) gleich(x("distance"), nil, "6 Satelliten reichen nicht") gleich(warte(), "GPS sucht, 6 Sat", "wartet mit 6")
  sat.x = 7 lauf(8) nah(x("distance"), 0, 0.5, "bereit") gleich(warte(), nil, "wartet nicht mehr") gleich(w.D.position.text, "N 47.00000°|E 8.00000°", "Position")
  -- Probelauf des Motors am Boden, dann zum Startplatz getragen: der Punkt geht mit
  an(true) lauf(10) an(false) lauf(5) nach(60, 0, 50) lauf(8) nah(x("distance"), 0, 1, "zum Startplatz getragen")
  an(true) nach(60, 300, 30) nah(x("distance"), 300, 3, "300 m nach Norden") nah(x("trip"), 0.3, 0.015, "Trip selbst gerechnet") nach(-240, 300, 30) nah(x("distance"), 424, 4, "schräg") nah(w.D.distance.m.max, 424, 5, "Max") nah(x("trip"), 0.6, 0.02, "Trip")
  nach(60, 40, 40) an(false) nah(x("distance"), 40, 3, "gelandet") lauf(40) local tr = x("trip") nah(tr, 1.0, 0.03, "Trip der ganzen Strecke") lauf(20) gleich(x("trip"), tr, "steht am Boden")
  gleich(#w.fl.liste, 1, "ein Flug") nah(w.fl.liste[1]["trip.last"], tr, 0.02, "Trip in der Liste") nah(w.fl.liste[1]["distance.max"], 424, 5, "Distanz in der Liste") gleich(w.dauer.gpA, nil, "nach der Landung kein Punkt mehr in der Datei")
  -- zweiter Flug mit demselben Akku: derselbe Punkt
  lauf(10) nah(x("distance"), 40, 3, "Punkt bleibt") an(true) nach(60, 200, 20) nah(x("distance"), 200, 3, "zweiter Flug") nach(60, 100, 10) an(false) lauf(20)
  -- Akku gewechselt, 100 m daneben: neuer Punkt
  weg(60) sat.x = 5 lauf(6) gleich(x("distance"), nil, "neuer Akku: wartet") gleich(warte(), "GPS sucht, 5 Sat", "wartet") sat.x = 9 lauf(10) nah(x("distance"), 0, 1, "neuer Punkt") gleich(x("trip"), 0, "Trip neu")
  -- schneller Start ohne Motor (Gummi, Schlepp): der Punkt bleibt am Startplatz, egal wann das GPS sendet
  for i = 0, 9 do neu() ost, nord = 0, 0 ort() lauf(35 + i / 10) nord = 60 ort() lauf(4) nah(x("distance"), 60, 1, "Sprung " .. i) nach(0, 200, 7) nah(x("distance"), 200, 3, "weg " .. i) end
elseif fall == "frueh" then                        -- los, bevor das GPS gut ist
  sat.x = 4 ort() neu() lauf(30) an(true) nach(0, 200, 20) gleich(x("distance"), nil, "kein Punkt") sat.x = 12 nach(0, 400, 20) lauf(20) gleich(x("distance"), nil, "nie in der Luft gesetzt") gleich(warte(), nil, "im Flug --")
  nach(0, 30, 30) an(false) gleich(x("distance"), nil, "ganzer Flug leer") lauf(70) nah(x("distance"), 0, 1, "nach der Landung")
  an(true) nach(0, 130, 10) nah(x("distance"), 100, 3, "nächster Flug")
elseif fall == "neustart" then
  sat.x = 10 ort() neu() lauf(35) an(true) nach(0, 500, 50) lauf(30) nah(x("distance"), 500, 3, "vorher") local tr = x("trip") assert(w.dauer.gpA, "gesichert")
  neustart() ort() lauf(25) nah(x("distance"), 500, 3, "im Flug neu gestartet: derselbe Punkt") nah(x("trip"), tr, 0.05, "Trip geht weiter") nach(0, 300, 20) nah(x("distance"), 300, 3, "zurück")
  -- Funke im Flug aus, erst am Boden wieder ein, woanders: neuer Punkt
  lauf(65) neustart(60) an(false) nord = 100 ort() lauf(40) nah(x("distance"), 0, 1, "am Boden neu") gleich(w.dauer.gpA, nil, "alter Punkt vergessen")
  -- viel später
  an(true) nach(0, 400, 30) lauf(61) neustart(900) an(true) lauf(25) gleich(x("distance"), nil, "nach 15 min gilt der alte Punkt nicht mehr")
elseif fall == "ausfall" then
  sat.x = 10 ort() neu() lauf(35) an(true) nach(0, 200, 20) nah(x("distance"), 200, 3, "vorher")
  gps.geo = { 0, 0 } lauf(10) gleich(x("distance"), nil, "ohne Position") assert(w.D.position.text:find("^N 47.00"), "letzte Position bleibt") gleich(w.D.position.grau, true, "grau") ort() lauf(3) nah(x("distance"), 200, 3, "wieder da") gleich(w.D.position.grau, nil, "nicht mehr grau")
  -- ein Ausreisser zählt weder zur Distanz noch zum Trip
  local tr, ho = x("trip"), w.D.distance.m.max nord = 90000 ort() lauf(0.5) nord = 200 ort() lauf(3) nah(x("distance"), 200, 3, "Ausreisser") nah(w.D.distance.m.max, ho, 1, "Max bleibt") nah(x("trip"), tr, 0.001, "Trip bleibt")
  gps.an, sat.an = false, false lauf(10) gleich(x("distance"), nil, "Sensor ausgefallen") assert(w.D.position.text:find("^N 47.00"), "Position bleibt") gps.an, sat.an = true, true lauf(5) nah(x("distance"), 200, 3, "Sensor wieder da")
  weg(20) lauf(3) nah(x("distance"), 200, 3, "Lücke im Empfang") weg(70) lauf(5) nah(x("distance"), 200, 3, "lange Lücke im Flug")
  local e = nil LA, LO, ost, nord = -33.5, -70.25, 0, 0 ort() lauf(8) e = w.D.position.text gleich(e, "S 33.50000°|W 70.25000°", "Süd und West")
elseif fall == "zwei" then                         -- zwei Widgets im selben Modell
  sat.x = 10 ort() neu(2) lauf(40) an(true) nach(0, 300, 30) for i, z in ipairs(W) do nah(z.D.distance.x, 300, 3, "Widget " .. i) nah(z.D.trip.x, 0.3, 0.02, "Trip " .. i) end
  nach(0, 10, 30) an(false) lauf(40) for i, z in ipairs(W) do nah(z.D.distance.x, 10, 3, "gelandet " .. i) end
elseif fall == "loeschen" then                     -- alle Sensoren gelöscht und neu gesucht
  H.liste[#H.liste + 1] = trip sat.x = 10 ort() neu() lauf(40) gleich(w.cfg.trip, trip, "Trip gefunden") gleich(w.cfg.gps, gps, "GPS gefunden")
  for _, q in ipairs(H.liste) do q.n, q.an, q.appId = "---", false, function() return nil end end
  H.liste = {} lauf(30) gleich(w.D.distance.x, nil, "weg")
  strom = H.q("Current", 0x0200, 2, UNIT_AMPERE, 0) gps, sat, kurs = sensoren() trip = H.q("Trip", nil, nil, UNIT_KILOMETER, 0) sat.x = 10 ort() H.liste = { strom, gps, sat, kurs, trip }
  lauf(60) for f, q in pairs({ strom = strom, gps = gps, gpsSat = sat, gpsKurs = kurs, trip = trip }) do gleich(w.cfg[f], q, "zurück: " .. f) end nah(x("distance"), 0, 1, "läuft wieder")
  -- «Trip» erst später in Ethos angelegt
  trip.n, trip.an = "---", false table.remove(H.liste) lauf(20) gleich(w.cfg.trip, nil, "Trip gelöscht") assert(x("trip"), "rechnet selbst") trip = H.q("Trip", nil, nil, UNIT_KILOMETER, 0) H.liste[5] = trip lauf(20) gleich(w.cfg.trip, trip, "später angelegt")
elseif fall == "trip" then                         -- der Sensor von Ethos zählt, unabhängig von der Position
  H.liste[#H.liste + 1] = trip trip.x = 3 sat.x = 10 ort() neu() lauf(40) gleich(w.cfg.trip, trip, "gefunden") gleich(x("trip"), 0, "ab 0") trip.x = 3.05 lauf(5) gleich(x("trip"), 0, "am Boden zählt nichts")
  local function km(d, s) local a = trip.x H.lauf(W, s, function(t) trip.x = a + d * t / s end) lauf(1) end
  an(true) lauf(1) km(1.2, 40) nah(x("trip"), 1.2, 0.01, "Trip vom Sensor") trip.x = 0 lauf(2) km(0.5, 10) nah(x("trip"), 1.7, 0.01, "Ethos-Sensor auf 0 gestellt")
  local G = w.GPS assert(G.tripNull(w), "Knopf") lauf(1) nah(x("trip"), 0, 0.01, "auf 0") km(0.3, 10) nah(x("trip"), 0.3, 0.01, "ab dem Knopf")
  nach(0, 200, 20) assert(G.hier(w), "Distanz auf 0") lauf(1) nah(x("distance"), 0, 1, "Distanz auf 0") nach(0, 260, 10) nah(x("distance"), 60, 2, "ab dort") sat.x = 5 lauf(1) gleich(G.hier(w), false, "mit 5 Satelliten nicht") sat.x = 10
  an(false) lauf(40) nah(w.fl.liste[1]["trip.last"], 2.0, 0.02, "die Liste zählt den ganzen Flug")
elseif fall == "ohnesat" then                      -- das GPS sendet keine Satelliten: 15 s ruhig
  H.liste = { strom, gps } neu() lauf(35) gleich(warte(), "GPS sucht", "ohne Zahl") ort() lauf(10) gleich(x("distance"), nil, "nach 10 s noch nicht") lauf(10) nah(x("distance"), 0, 1, "nach 20 s")
  gleich(x("satellites"), nil, "keine Satelliten") an(true) nach(0, 100, 10) nah(x("distance"), 100, 3, "fliegt")
elseif fall == "schalter" then                     -- «Aufzeichnung bei» bestimmt, was zum Trip zählt
  local sw = H.q("Schalter", nil, nil, nil, -1024, 7) sw.an = false sat.x = 10 ort() neu() w.cfg.swAufz = sw lauf(40)
  an(true) nach(0, 200, 20) nah(x("distance"), 200, 3, "Distanz auch ohne Aufzeichnung") gleich(x("trip"), nil, "Trip nicht") sw.an, sw.x = true, 1024 nach(0, 400, 20) nah(x("trip"), 0.2, 0.02, "Trip ab dem Schalter")
  sw.an, sw.x = false, -1024 nach(0, 0, 40) nah(x("trip"), 0.2, 0.02, "steht") sw.an, sw.x = true, 1024 nach(0, 100, 10) nah(x("trip"), 0.1, 0.02, "neue Aufzeichnung") nah(x("distance"), 100, 3, "derselbe Punkt")
  assert(w.GPS.tripNull(w), "Knopf") an(false) sw.an, sw.x = false, -1024 lauf(1) assert(w.GPS.tripNull(w), "Knopf bei «Aus»") lauf(1) gleich(x("trip"), 0, "0 statt --")
  -- der Schalter ist schon vor dem Start ein: der Punkt entsteht trotzdem
  W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil sw.an, sw.x = true, 1024 ost, nord = 0, 0 ort() neu() w.cfg.swAufz = sw lauf(40) nah(x("distance"), 0, 0.5, "Schalter schon ein")
elseif fall == "hoehe" then                        -- Höhe nur vom GPS: der erste Fix liegt weit daneben. Mit Vario: bergauf getragen
  local gh, alt = H.q("GPS alt.", 0x0820, 3, UNIT_METER, 0), H.q("Altitude", 0x0100, 0, UNIT_METER, 0) H.liste[#H.liste + 1] = gh sat.x = 4 ort() gh.x = 400 neu() lauf(25) sat.x, gh.x = 9, 440 lauf(20)
  nah(x("distance"), 0, 0.5, "40 m neben dem ersten Fix") gleich(w.gp.f, false, "steht am Boden") an(true) nach(0, 200, 20) nah(x("distance"), 200, 3, "fliegt") an(false) W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil
  H.liste[#H.liste] = alt ost, nord = 0, 0 ort() neu() lauf(35) local n = 0 H.lauf(W, 100, function(t) n = n + 1 if n % 7 == 0 then ost, alt.x = t, t / 4 ort() end end) lauf(10) nah(x("distance"), 0, 1, "25 m höher getragen")
elseif fall == "warm" then                         -- der Antrieb läuft am Platz, bevor das GPS gut ist
  sat.x = 4 ort() neu() lauf(25) an(true) lauf(10) gleich(warte(), "GPS sucht, 4 Sat", "wartet auch mit Motor") sat.x = 12 lauf(10) nah(x("distance"), 0, 0.5, "Punkt beim Warmlaufen") nach(0, 300, 20) nah(x("distance"), 300, 3, "fliegt")
  nach(0, 100, 20) lauf(20) nah(x("distance"), 100, 3, "schwebt: der Punkt bleibt") an(false) W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil
  -- weit weg vom Platz schwebend wird er nie gesetzt
  sat.x = 4 ost, nord = 0, 0 ort() neu() lauf(25) an(true) nach(0, 150, 12) sat.x = 12 lauf(40) gleich(x("distance"), nil, "150 m weg, schwebt") nach(0, 0, 12) an(false) lauf(70) nah(x("distance"), 0, 1, "nach der Landung")
  -- gleich nach der Landung aus, woanders wieder ein, Motor an vor «GPS bereit»: nicht der alte Punkt
  an(true) nach(0, 300, 20) nach(0, 5, 20) lauf(61) an(false) lauf(3) neustart(120) sat.x, nord = 4, 105 ort() lauf(8) an(true) lauf(5) gleich(x("distance"), nil, "alter Punkt gilt nicht")
elseif fall == "flug" then                         -- der Punkt entsteht und wandert nie in der Luft, bleibt nach Neustart, Lücke und Aussenlandung
  local alt = H.q("Altitude", 0x0100, 0, UNIT_METER, 0)
  local function frisch(mitHoehe, sats) W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil an(false) H.liste = { strom, gps, sat, kurs, mitHoehe and alt or nil } alt.x, sat.x, ost, nord = 0, sats or 10, 0, 0 ort() neu() end
  local function hoch(o, n, h, s) local a, b, c, k = ost, nord, alt.x, 0 H.lauf(W, s, function(t) k = k + 1 alt.x = c + (h - c) * t / s if k % 7 == 0 or t >= s then ost, nord = a + (o - a) * t / s, b + (n - b) * t / s ort() end end) lauf(1) end
  -- das GPS wird erst gut, wenn das Modell schon weg schwebt
  for _, h in ipairs({ 40, 6 }) do for _, m in ipairs({ false, true }) do frisch(m, 4) lauf(25) an(true) hoch(0, 95, h, 25) sat.x = 9 lauf(25) gleich(x("distance"), nil, "95 m weg, " .. h .. " m hoch") end end
  -- steht im Hangwind, der Motor ist aus: kein neuer Punkt, auch nicht nach Neustart und langer Lücke
  frisch(true) lauf(40) hoch(0, 25, 15, 4) lauf(25) nah(x("distance"), 25, 1, "steht in der Luft") hoch(0, 150, 45, 20) lauf(65) neustart() lauf(25) nah(x("distance"), 150, 1, "Neustart, steht") weg(70) lauf(25) nah(x("distance"), 150, 1, "lange Lücke, steht")
  -- Neustart im Flug, der Strom kommt erst nach 3 s
  frisch(false) lauf(40) an(true) nach(0, 300, 20) lauf(65) strom.an = false neustart() lauf(3) strom.an = true lauf(20) nah(x("distance"), 300, 1, "Strom kommt spät")
  -- Aussenlandung 1 km weit: gilt beim Suchen, auch nach Lücke und Neustart
  frisch(true) lauf(40) an(true) hoch(0, 800, 60, 30) an(false) hoch(0, 1000, -5, 20) lauf(60) nah(x("distance"), 1000, 3, "Aussenlandung") weg(45) lauf(30) nah(x("distance"), 1000, 3, "nach der Lücke") neustart(20) lauf(40) nah(x("distance"), 1000, 3, "nach dem Neustart")
  -- Motor läuft schon, bevor das GPS eine Position hat
  frisch(false, 0) gps.geo = { 0, 0 } an(true) lauf(20) sat.x = 5 ort() lauf(5) sat.x = 9 lauf(10) nah(x("distance"), 0, 1, "warm ohne Position") nach(0, 300, 20) nah(x("distance"), 300, 3, "fliegt")
elseif fall == "tiefer" or fall == "hang" then     -- Landung unter dem Start, Akku dort gewechselt: neuer Punkt. hang = Segler
  local alt = H.q("Altitude", 0x0100, 0, UNIT_METER, 0)
  local function frisch(sats) W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil an(false) H.liste = { strom, gps, sat, kurs, alt } alt.x, sat.x, ost, nord = 0, sats or 10, 0, 0 ort() neu() end
  local function hoch(o, n, h, s) local a, b, c, k = ost, nord, alt.x, 0 H.lauf(W, s, function(t) k = k + 1 alt.x = c + (h - c) * t / s if k % 7 == 0 or t >= s then ost, nord = a + (o - a) * t / s, b + (n - b) * t / s ort() end end) lauf(1) end
  for _, h in ipairs({ -5, -12, -40, 12 }) do
    frisch() lauf(40) an(fall == "tiefer") hoch(0, 300, 50, 25) an(false) hoch(0, 120, h, 25) lauf(70) nah(x("distance"), 120, 3, h .. " m gelandet") local tr = x("trip")
    weg(120) alt.x = 0 lauf(30) nah(x("distance"), 0, 1, h .. " m, neuer Akku") if fall == "tiefer" or h < 0 then gleich(x("trip"), 0, "Trip neu") end an(fall == "tiefer") hoch(0, 220, 20, 10) nah(x("distance"), 100, 3, "nächster Flug")
  end
  frisch() lauf(40) hoch(100, 0, 25, 100) lauf(20) nah(x("distance"), 0, 1, "bergauf getragen")
  if fall == "hang" then frisch(5) lauf(20) hoch(0, 30, 15, 3) hoch(60, 40, 3, 12) sat.x = 9 lauf(30) gleich(x("distance"), nil, "steht tief im Hangwind: kein Punkt in der Luft") end
elseif fall == "paket" then                        -- schnelles Modell, das GPS sendet einmal je Sekunde und Pakete fehlen: der Trip bleibt ganz
  for _, v in ipairs({ 30, 60, 100 }) do
    W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil an(false) sat.x, ost, nord = 12, 0, 0 ort() neu() lauf(40) an(true) nach(0, 300, 12) local a = x("trip")
    for i = 1, 60 do lauf(1) nord = nord + v if i % 7 ~= 0 and i % 11 ~= 0 then ort() end end ort() lauf(4) nah(x("trip") - a, 60 * v / 1000, 60 * v / 1000 * 0.03, v .. " m/s") nah(x("distance"), nord, 3, v .. " m/s weit")
  end
elseif fall == "gpshoehe" then                     -- Höhe nur vom GPS, Start mit 5 Satelliten: die Höhe zählt ab dem Boden
  local gh = H.q("GPS alt.", 0x0820, 3, UNIT_METER, 0) H.liste[#H.liste + 1] = gh sat.x, gh.x = 5, 440 ort() neu() lauf(40) an(true)
  H.lauf(W, 20, function(t) gh.x = 440 + 5 * t nord = 10 * t ort() end) lauf(2) nah(x("altitude"), 100, 3, "100 m über dem Start") H.lauf(W, 20, function(t) gh.x = 540 - 5 * t end) lauf(2) nah(x("altitude"), 0, 3, "wieder unten")
  W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil an(false) sat.x, gh.x, nord = 9, 440, 0 ort() neu() lauf(40) H.lauf(W, 60, function(t) gh.x = 440 + 25 * t / 60 end) lauf(15) nah(x("altitude"), 0, 1, "am Boden nachgewandert")
elseif fall == "akkuschalter" then                 -- Aufzeichnung per Schalter, der bleibt beim Akkuwechsel ein: trotzdem ein neuer Punkt
  local sw = H.q("Schalter", nil, nil, nil, 1024, 7) for _, s in ipairs({ 45, 100, 200 }) do
    W, w = {}, nil H.aus() H.dateien["daten/a.txt"] = nil an(false) sat.x, ost, nord = 10, 0, 0 ort() neu() w.cfg.swAufz = sw lauf(40) an(true) nach(0, 300, 20) nach(0, 5, 20) an(false) lauf(30)
    weg(s) nord = 145 ort() lauf(30) nah(x("distance"), 0, 1, "neuer Akku nach " .. s .. " s") end
elseif fall == "sprung" then                       -- Ausreisser und bleibende Sprünge zählen nicht zum Trip
  sat.x = 9 ort() neu() lauf(35) for _, m in ipairs({ 100, 250, 400 }) do nord = nord + m ort() lauf(20) nah(x("distance"), 0, 1, "Sprung am Boden " .. m) nah(x("trip"), 0, 0.001, "Trip am Boden " .. m) end
  local n0 = nord an(true) nach(0, n0 + 300, 20) local tr, ho = x("trip"), w.D.distance.m.max for _ = 1, 10 do nord = n0 + 500 ort() lauf(0.4) nord = n0 + 300 ort() lauf(5) end nah(x("trip"), tr, 0.012, "10 Ausreisser") nah(w.D.distance.m.max, ho, 12, "Max")
else error("Fall " .. fall) end
for _, t in ipairs(H.meldungen) do assert(not t:find("Fehler") and not t:find("error"), t) end
io.write("gut\n")
