-- Flüge der Funke ohne Simulator: aufzeichnen, sichern, wieder lesen, löschen; Verbrauch und Tank zurücksetzen
local ordner = arg[1]
local DATEIEN = {}
io.open = function(p, a)
  if a == "r" then
    local t, i = DATEIEN[p], 1
    return t and { read = function(_, n) local s = t:sub(i, i + n - 1) i = i + n return s end, close = function() end }
  end
  DATEIEN[p] = ""
  return { write = function(_, s) DATEIEN[p] = DATEIEN[p] .. s return true end, close = function() end }
end
os.rename = function(a, b) DATEIEN[b], DATEIEN[a] = DATEIEN[a], nil return true end
os.remove = function(a) DATEIEN[a] = nil return true end
CATEGORY_TELEMETRY_SENSOR = 3
local W, FL, SP, TU = dofile(ordner .. "/werte.lua"), dofile(ordner .. "/fluege.lua"), dofile(ordner .. "/speicher.lua"), dofile(ordner .. "/turbine.lua")
local function gleich(a, b, was) if type(a) == "number" and type(b) == "number" and math.abs(a - b) < 1e-6 then return end assert(a == b, was .. ": " .. tostring(a) .. " statt " .. tostring(b)) end
local function q(x) local s = { x = x } function s:name() return "S" end function s:value() return self.x end function s:category() return 3 end function s:state() return true end return s end
local function neu(werte, cols, equipment)
  local w = { zaehle = function(w, k) w.dauer[k] = (w.dauer[k] or 0) + 1 end, stand = function(w) return w.dauer end, cfg = {}, dauer = {}, D = {}, L = { equipment = equipment or {}, values = {}, rules = {}, alarms = {}, pages = { { tiles = { { view = "list", cols = cols } } } } },
    um = {}, halt = {}, aus = {}, da = {}, zn = {}, zn2 = {}, de = true, rssiAuto = 0, pfad = "daten/test.txt", zeit = 0, laufStand = W.laufStand, laufWeiter = W.laufWeiter }
  for _, id in ipairs(werte) do w.L.values[id] = {} w.D[id] = { m = {}, n = 0, summe = 0, v = w.L.values[id] } end
  w.A = W.ausruestung(w)
  FL.oeffne(w, SP)
  return w
end
local COLS = { { id = "date", s = "last" }, { id = "clock", s = "last" }, { id = "flightTime", s = "last" }, { id = "usedMah", s = "last" }, { id = "current", s = "max" } }
local t, w = 0, neu({ "flights", "flightTime", "usedMah", "usedPct", "current" }, COLS, { capacity = 2000 })
local strom, mah, an = q(0), q(500), true
w.cfg.strom, w.cfg.mah = strom, mah
w.qTele = { value = function() return an end }
local function lauf(s, a, dMah) for _ = 1, math.floor(s / 0.2 + 0.5) do t = t + 0.2 strom.x = a mah.x = mah.x + dMah / (s / 0.2) W.lesen(w, t, 0.2) FL.lauf(w, t) if w.fl.offen then FL.sichern(w.fl, SP) end end end
lauf(5, 0, 0) W.zurueck(w, "mah") gleich(w.dauer.mahNull, 500, "Nullpunkt") W.lesen(w, t, 0) gleich(w.D.usedMah.x, 0, "Verbrauch auf 0")
lauf(20, 30, 100) gleich(#w.fl.liste, 0, "unter 30 s kein Flug") lauf(40, 50, 300) gleich(#w.fl.liste, 1, "ein Flug") lauf(5, 0, 0)
local e = w.fl.liste[1] gleich(e.n, 1, "Nummer") gleich(e["current.max"], 50, "Strom Max") assert(math.abs(e["usedMah.last"] - 400) < 1.1, "mAh " .. e["usedMah.last"]) assert(e["flightTime.last"] > 59 and e["flightTime.last"] < 61.5, "Flugzeit") assert(e["clock.last"]:find("^%d%d:%d%d$"), "Uhrzeit")
-- «Auf 0» mitten im Flug: die Kachel beginnt neu, der Flug zählt weiter
W.zurueck(w, "mah") lauf(10, 20, 50) assert(math.abs(w.D.usedMah.x - 50) < 1.1, "ab 0") assert(e["usedMah.last"] > 444 and e["usedMah.last"] <= 450, "ganzer Flug " .. e["usedMah.last"]) gleich(w.dauer.fluege, 1, "Zähler bleibt")
-- Akkuwechsel: neuer Flug; Neustart liest dieselben Zahlen
an = false lauf(35, 0, 0) an = true mah.x = 0 lauf(5, 0, 0) lauf(40, 25, 200) lauf(8, 0, 0) gleich(#w.fl.liste, 2, "zweiter Flug") gleich(w.fl.liste[2].n, 2, "Nummer 2")
assert(DATEIEN["daten/test-fluege.txt"], "Datei") local vor = w.fl.liste
w.fl = nil collectgarbage() collectgarbage()
local w2 = neu({ "flights" }, COLS) gleich(#w2.fl.liste, 2, "gelesen") for i = 1, 2 do for k, x in pairs(vor[i]) do if type(x) == "number" then assert(math.abs(x - w2.fl.liste[i][k]) < 0.001, k) else gleich(w2.fl.liste[i][k], x, k) end end end
-- Löschen: Nummern rücken nach; der laufende Flug kommt danach nicht wieder
w2.dauer.fluege = 2 assert(FL.loeschen(w2, w2.fl.liste[1])) gleich(#w2.fl.liste, 1, "gelöscht") gleich(w2.fl.liste[1].n, 1, "nachgerückt") gleich(w2.dauer.fluege, 1, "Zähler") FL.sichern(w2.fl, SP)
w = w2 w.zeit, w.cfg.strom, w.qTele = 0, strom, nil lauf(35, 30, 0) gleich(#w.fl.liste, 2, "läuft") FL.loeschen(w, w.fl.liste[2]) lauf(20, 30, 0) gleich(#w.fl.liste, 1, "bleibt gelöscht")
-- Ganze Liste löschen
w.dauer.fluege = 1 FL.leeren(w) gleich(#w.fl.liste, 0, "leer") gleich(w.dauer.fluege, 0, "Zähler 0") lauf(10, 30, 0) gleich(#w.fl.liste, 0, "laufender kommt nicht wieder")
-- Höchstens 50 Flüge
for _ = 1, 60 do W.neu(w) FL.lauf(w, t) w.gezaehlt = true w.dauer.fluege = w.dauer.fluege + 1 FL.lauf(w, t) end gleich(#w.fl.liste, 50, "50 Flüge")

-- Tank voll: Rest in ml, verbrauchte ml und Prozent; die ECU darf später selbst zurücksetzen
local function jet(art, mal) local j = neu({ "fuelPct", "fuelMl", "turbineState", "turbineRpm", "flights", "flightTime" }, COLS, { tank = 2000 }) j.TURB, j.tu = TU, TU.neu() j.cfg.kraftArt = art return j end
local j = jet(1) gleich(W.zurueck(j, "tank"), false, "ohne ECU") local ml, pz = q(700), q(35) j.cfg.tMl, j.cfg.tProz = ml, pz
W.lesen(j, 1, 0.2) gleich(j.D.fuelMl.x, 700, "vorher") assert(W.zurueck(j, "tank")) W.lesen(j, 2, 0.2) gleich(j.D.fuelMl.x, 2000, "voll") gleich(j.D.fuelPct.x, 100, "voll %")
ml.x, pz.x = 500, 25 W.lesen(j, 3, 0.2) gleich(j.D.fuelMl.x, 1800, "verbraucht") gleich(j.D.fuelPct.x, 90, "verbraucht %") ml.x, pz.x = 2000, 100 W.lesen(j, 4, 0.2) W.lesen(j, 7.2, 0.2) gleich(j.D.fuelMl.x, 2000, "ECU voll, nach 3 s geglaubt") ml.x, pz.x = 1000, 50 W.lesen(j, 8, 0.2) gleich(j.D.fuelMl.x, 1000, "wieder die ECU") gleich(j.D.fuelPct.x, 50, "wieder die ECU %")
j = jet(2) ml = q(600) j.cfg.tMl = ml W.lesen(j, 1, 0.2) gleich(j.D.fuelMl.x, 1400, "Rest") W.zurueck(j, "tank") W.lesen(j, 2, 0.2) gleich(j.D.fuelMl.x, 2000, "voll") ml.x = 10 W.lesen(j, 3, 0.2) W.lesen(j, 6.2, 0.2) gleich(j.D.fuelMl.x, 1990, "ECU neu gestartet")
-- Turbine ohne Gas und Strom: der Lauf zählt als Flug, ein neuer Start ist der nächste
w, w2 = nil, nil collectgarbage() collectgarbage()
j = jet(1) local rpm = q(90000) j.cfg.tRpm = rpm t = 0 local function jl(s, x) rpm.x = x for _ = 1, s * 5 do t = t + 0.2 W.lesen(j, t, 0.2) FL.lauf(j, t) end end j.fl.liste = {}
jl(40, 90000) gleich(#j.fl.liste, 1, "Lauf = Flug") jl(5, 0) jl(40, 90000) gleich(#j.fl.liste, 2, "zweiter Start")
print("gut")
