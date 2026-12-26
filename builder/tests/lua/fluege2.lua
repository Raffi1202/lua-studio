-- Flüge der Funke, Sonderfälle: volle Liste, Neustart im Flug, Empfangslücke, zwei Widgets, Layoutwechsel, defekte Datei, Tank und Akku % unter Last
local ordner = arg[1]
local DATEIEN, UHR, VOLL = {}, 1000000, false
io.open = function(p, a)
  if a == "r" then
    local t, i = DATEIEN[p], 1
    return t and { read = function(_, n) local s = t:sub(i, i + n - 1) i = i + n return s end, close = function() end }
  end
  DATEIEN[p] = ""
  return { write = function(_, s) if VOLL then s = s:sub(1, 100) end DATEIEN[p] = DATEIEN[p] .. s return true end, close = function() end }
end
os.rename = function(a, b) DATEIEN[b], DATEIEN[a] = DATEIEN[a], nil return true end
os.remove = function(a) DATEIEN[a] = nil return true end
os.time = function() return math.floor(UHR) end
CATEGORY_TELEMETRY_SENSOR = 3
local W, FL, SP, TU = dofile(ordner .. "/werte.lua"), dofile(ordner .. "/fluege.lua"), dofile(ordner .. "/speicher.lua"), dofile(ordner .. "/turbine.lua")
local function gleich(a, b, was) if a == b then return end if type(a) == "number" and type(b) == "number" and math.abs(a - b) < 1e-6 then return end error(was .. ": " .. tostring(a) .. " statt " .. tostring(b), 2) end
local function nah(a, b, tol, was) if type(a) ~= "number" or math.abs(a - b) > tol then error(was .. ": " .. tostring(a) .. " statt " .. b, 2) end end
local function q(x) local s = { x = x } function s:name() return "S" end function s:value() return self.x end function s:category() return 3 end function s:state() return true end return s end
local COLS = { { id = "date", s = "last" }, { id = "clock", s = "last" }, { id = "flightTime", s = "last" }, { id = "usedMah", s = "last" }, { id = "current", s = "max" } }
local FLUG = { "flights", "flightTime", "usedMah", "usedPct", "current" }
local function neu(pfad, werte, cols, equipment)
  local w = { zaehle = function(w, k) w.dauer[k] = (w.dauer[k] or 0) + 1 end, stand = function(w) return w.dauer end, cfg = {}, dauer = {}, D = {}, L = { equipment = equipment or { capacity = 2000 }, values = {}, rules = {}, alarms = {}, pages = { { tiles = cols and { { view = "list", cols = cols } } or {} } } },
    um = {}, halt = {}, aus = {}, da = {}, zn = {}, zn2 = {}, de = true, rssiAuto = 0, pfad = pfad, zeit = 0, laufStand = W.laufStand, laufWeiter = W.laufWeiter }
  for _, id in ipairs(werte) do w.L.values[id] = {} w.D[id] = { m = {}, n = 0, summe = 0, v = w.L.values[id] } end
  w.A = W.ausruestung(w)
  if cols then FL.oeffne(w, SP) end
  return w
end
local t, strom, mah, volt, an = 0, q(0), q(0), q(25.2), true
local function dran(w) w.cfg.strom, w.cfg.mah, w.qTele = strom, mah, { value = function() return an end } return w end
local function lauf(ws, s, a, dMah)
  for _ = 1, math.floor(s / 0.2 + 0.5) do
    t, UHR = t + 0.2, UHR + 0.2 strom.x = a mah.x = mah.x + dMah / (s / 0.2)
    for _, w in ipairs(ws) do W.lesen(w, t, 0.2) if w.fl then FL.lauf(w, t) if FL.offen(w.fl) then FL.sichern(w.fl, SP) end end end
  end
end
local function weg() collectgarbage() collectgarbage() end

-- Volle Liste: 50 Flüge mit 10 Werten kommen ganz auf die Karte und wieder zurück
do
  local namen = { "flightTime.last", "usedMah.last", "usedPct.last", "current.max", "packVoltage.min", "cellVoltage.min", "altitude.max", "speed.max", "fuelMl.last", "energy.last" }
  local cols = {} for i, k in ipairs(namen) do local id, s = k:match("(%w+)%.(%w+)") cols[i] = { id = id, s = s } end
  local w = neu("daten/voll.txt", FLUG, cols)
  for n = 1, 50 do local e = { n = n, ["date.last"] = "23.12.", ["clock.last"] = "14:35" } for i, k in ipairs(namen) do e[k] = 1234.567 + n * i end w.fl.liste[n] = e end
  assert(FL.sichern(w.fl, SP), "volle Liste gesichert") local alt = w.fl.liste
  assert(#DATEIEN["daten/voll-fluege.txt"] > 8192, "Datei grösser als 8 KB") w = nil weg()
  w = neu("daten/voll.txt", FLUG, cols) gleich(#w.fl.liste, 50, "alle gelesen")
  for n = 1, 50 do for k, x in pairs(alt[n]) do if type(x) == "number" then nah(w.fl.liste[n][k], x, 0.001, k) else gleich(w.fl.liste[n][k], x, k) end end end
  VOLL = true assert(not FL.sichern(w.fl, SP), "Karte voll wird gemeldet") VOLL = false
  assert(#DATEIEN["daten/voll-fluege.txt"] > 8192, "alte Datei bleibt")
end
weg()

-- Defekte Datei: Unsinn wird übergangen, danach lässt sich sichern
do
  DATEIEN["daten/defekt-fluege.txt"] = "n=1.5;usedMah.last=10\nn=1e400;usedMah.last=3\nn=nan\nn=-4\nquatsch\nn=3;usedMah.last=1e999;current.max=40\n"
  local w = neu("daten/defekt.txt", FLUG, COLS)
  gleich(#w.fl.liste, 2, "nur brauchbare") gleich(w.fl.liste[1].n, 1, "ganze Nummer") gleich(w.fl.liste[2]["usedMah.last"], nil, "unendlich weg") gleich(w.fl.liste[2]["current.max"], 40, "Rest bleibt")
  assert(FL.sichern(w.fl, SP), "sichern")
end
weg()

-- Neustart der Funke mitten im Flug: derselbe Flug geht weiter
do
  mah.x = 0 local w = dran(neu("daten/start.txt", FLUG, COLS)) lauf({ w }, 5, 0, 0) lauf({ w }, 120, 30, 600) gleich(#w.fl.liste, 1, "Flug läuft")
  local dauer = w.dauer w = nil weg() t, UHR = 0, UHR + 20
  w = dran(neu("daten/start.txt", FLUG, COLS)) w.dauer = dauer lauf({ w }, 60, 30, 300)
  gleich(#w.fl.liste, 1, "kein zweiter Flug") nah(w.fl.liste[1]["flightTime.last"], 200, 65, "Flugzeit über den Neustart") assert(w.fl.liste[1]["flightTime.last"] > 175, "Flugzeit nicht von vorn: " .. w.fl.liste[1]["flightTime.last"])
  gleich(w.dauer.fluege, 1, "Zähler bleibt") nah(w.fl.liste[1]["usedMah.last"], 900, 3, "mAh")
  -- nach der Landung, mit neuem Akku: neuer Flug
  lauf({ w }, 10, 0, 0) dauer = w.dauer w = nil weg() t, UHR, mah.x = 0, UHR + 20, 0
  w = dran(neu("daten/start.txt", FLUG, COLS)) w.dauer = dauer lauf({ w }, 5, 0, 0) lauf({ w }, 45, 30, 200) gleich(#w.fl.liste, 2, "neuer Akku = neuer Flug") nah(w.fl.liste[2]["flightTime.last"], 45, 2, "neue Flugzeit")
end
weg()

-- Empfangslücke von 60 s in der Luft teilt den Flug nicht; am Boden (Akku ab) beginnt ein neuer
do
  mah.x = 0 local w = dran(neu("daten/luecke.txt", FLUG, COLS)) lauf({ w }, 60, 30, 300) an = false lauf({ w }, 60, 30, 0) an = true lauf({ w }, 60, 30, 300)
  gleich(#w.fl.liste, 1, "ein Flug trotz Lücke") nah(w.fl.liste[1]["flightTime.last"], 180, 3, "Flugzeit zählt die Lücke") nah(w.fl.liste[1]["usedMah.last"], 600, 3, "mAh ganz")
  lauf({ w }, 5, 0, 0) an = false lauf({ w }, 60, 0, 0) an = true mah.x = 0 lauf({ w }, 45, 30, 200) gleich(#w.fl.liste, 2, "Akku ab = neuer Flug")
end
weg()

-- Zwei Widgets desselben Modells: ein Eintrag je Flug, gemeinsamer Zähler; schliesst das erste, schreibt das zweite weiter
do
  mah.x = 0 local a, b = dran(neu("daten/zwei.txt", FLUG, COLS)), dran(neu("daten/zwei.txt", FLUG, COLS))
  lauf({ a, b }, 60, 30, 300) gleich(#a.fl.liste, 1, "ein Eintrag") lauf({ a, b }, 5, 0, 0)
  FL.loeschen(b, b.fl.liste[1]) gleich(a.dauer.fluege, 0, "Zähler a") gleich(b.dauer.fluege, 0, "Zähler b")
  an = false lauf({ a, b }, 35, 0, 0) an = true mah.x = 0 lauf({ a, b }, 60, 30, 300) gleich(#b.fl.liste, 1, "nächster Flug") gleich(b.fl.liste[1].n, 1, "Nummer")
  a.fl = nil a = nil weg() lauf({ b }, 60, 40, 300) gleich(#b.fl.liste, 1, "kein doppelter Eintrag") gleich(b.fl.liste[1]["current.max"], 40, "b schreibt weiter")
end
weg()

-- Layoutwechsel im Flug auf ein Layout ohne Liste und zurück: derselbe Flug, Höchstwert bleibt
do
  mah.x = 0 local w = dran(neu("daten/wechsel.txt", FLUG, COLS)) lauf({ w }, 40, 80, 200) lauf({ w }, 10, 20, 50) gleich(#w.fl.liste, 1, "läuft")
  local D = w.D w.fl = nil lauf({ w }, 20, 20, 50)
  for _, d in pairs(D) do d.m, d.n, d.summe = {}, 0, 0 end FL.oeffne(w, SP) lauf({ w }, 40, 25, 100)
  gleich(#w.fl.liste, 1, "nach dem Wechsel derselbe Flug") gleich(w.fl.liste[1]["current.max"], 80, "Höchststrom bleibt")
end
weg()

-- Ø über den Neustart im Flug und über einen Layoutwechsel, im Flug und nach der Landung: der bisherige Teil zählt mit seiner Flugzeit mit
do
  local cols = { { id = "flightTime", s = "last" }, { id = "current", s = "avg" } }
  local function anders(w) for id, d in pairs(w.D) do w.D[id] = { m = {}, n = 0, summe = 0, v = d.v } end FL.oeffne(w, SP) end   -- wie uebernehmen in kern.lua
  mah.x = 0 local w = dran(neu("daten/schnitt.txt", FLUG, cols)) lauf({ w }, 5, 0, 0) lauf({ w }, 300, 30, 1000) local dauer = w.dauer w = nil weg() t, UHR = 0, UHR + 10
  w = dran(neu("daten/schnitt.txt", FLUG, cols)) w.dauer = dauer lauf({ w }, 60, 10, 100) local e = w.fl.liste[1]
  gleich(#w.fl.liste, 1, "ein Flug") nah(e["current.avg"], 26.8, 0.5, "Ø über den Neustart") nah(w.D.current.m.avg, e["current.avg"], 0.1, "Kachel")
  anders(w) lauf({ w }, 180, 10, 100) nah(e["current.avg"], 21.3, 0.6, "Ø über den Layoutwechsel")
  lauf({ w }, 10, 0, 0) local x = e["current.avg"] anders(w) lauf({ w }, 60, 0, 0) nah(e["current.avg"], x, 0.01, "nach der Landung bleibt er") nah(w.D.current.m.avg, x, 0.01, "Kachel nach der Landung")
  an = false lauf({ w }, 60, 0, 0) an = true mah.x = 0 lauf({ w }, 5, 0, 0) lauf({ w }, 60, 20, 200) gleich(#w.fl.liste, 2, "nächster Flug") nah(w.fl.liste[2]["current.avg"], 20, 0.5, "beginnt von vorn") nah(e["current.avg"], x, 0.01, "der alte bleibt")
  -- zwei Widgets: schliesst das schreibende, rechnet das andere richtig weiter
  mah.x = 0 local a, b = dran(neu("daten/schnitt2.txt", FLUG, cols)), dran(neu("daten/schnitt2.txt", FLUG, cols)) lauf({ a, b }, 100, 30, 300) a.fl = nil a = nil weg() lauf({ b }, 100, 10, 100) nah(b.fl.liste[1]["current.avg"], 20, 0.5, "zweites Widget")
end
weg()

-- Neustart nach der Landung ohne mAh-Sensor: immer ein neuer Flug, auch nach kurzer Pause; gelöschter Flug sperrt den nächsten nicht
do
  local function ohne() local w = dran(neu("daten/pause.txt", FLUG, COLS)) w.cfg.mah = nil return w end
  local w = ohne() lauf({ w }, 5, 0, 0) lauf({ w }, 60, 30, 0) lauf({ w }, 5, 0, 0) local dauer = w.dauer w = nil weg() t, UHR = 0, UHR + 40
  w = ohne() w.dauer = dauer lauf({ w }, 5, 0, 0) lauf({ w }, 60, 30, 0) gleich(#w.fl.liste, 2, "zwei Flüge") nah(w.fl.liste[2]["flightTime.last"], 60, 2, "ohne Pause")
  dauer = w.dauer w = nil weg() t, UHR = 0, UHR + 20 w = ohne() w.dauer = dauer FL.loeschen(w, w.fl.liste[2]) lauf({ w }, 60, 30, 0) gleich(#w.fl.liste, 2, "nach dem Löschen wird der nächste Flug aufgezeichnet")
end
weg()

-- Akkuwechsel in 20 und 25 s: die mAh des ersten Flugs bleiben stehen
for i, pause in ipairs({ 20, 25 }) do
  mah.x = 0 local w = dran(neu("daten/tausch" .. i .. ".txt", FLUG, COLS)) lauf({ w }, 60, 30, 900) lauf({ w }, 5, 0, 0)
  an = false lauf({ w }, pause, 0, 0) an = true mah.x = 0 lauf({ w }, 5, 0, 0) lauf({ w }, 40, 30, 300)
  gleich(#w.fl.liste, 2, "zwei Flüge") nah(w.fl.liste[1]["usedMah.last"], 900, 1, "mAh des ersten Flugs") w = nil weg()
end

-- «Auf 0» gilt für alle Widgets des Modells; die mAh davor überstehen den Neustart im Flug
do
  mah.x = 0 local alle = setmetatable({}, { __mode = "k" })
  local function zwei() local a, b = dran(neu("daten/null.txt", FLUG, COLS)), dran(neu("daten/null.txt", FLUG, COLS)) a.alle, b.alle, alle[a], alle[b] = alle, alle, true, true return a, b end
  local a, b = zwei() lauf({ a, b }, 60, 30, 600) W.zurueck(b, "mah") lauf({ a, b }, 60, 30, 600) nah(a.D.usedMah.x, 600, 2, "a") nah(b.D.usedMah.x, 600, 2, "b")
  local da, db = a.dauer, b.dauer a, b = nil, nil weg() t, UHR = 0, UHR + 20 a, b = zwei() a.dauer, b.dauer = da, db lauf({ a, b }, 30, 30, 300)
  gleich(#a.fl.liste, 1, "ein Flug") nah(a.fl.liste[1]["usedMah.last"], 1500, 12, "ganzer Flug") gleich(a.dauer.fluege, 1, "Zähler a") gleich(b.dauer.fluege, 1, "Zähler b")
end
weg()

-- Neustart kurz nach «Auf 0»: die mAh davor fehlen nicht
do
  mah.x = 0 local w = dran(neu("daten/kurz.txt", FLUG, COLS)) lauf({ w }, 70, 30, 900) W.zurueck(w, "mah") lauf({ w }, 5, 30, 60) local d = w.dauer w = nil weg() t, UHR = 0, UHR + 15
  w = dran(neu("daten/kurz.txt", FLUG, COLS)) w.dauer = d lauf({ w }, 30, 30, 300) gleich(#w.fl.liste, 1, "ein Flug") nah(w.fl.liste[1]["usedMah.last"], 1260, 15, "mAh samt «Auf 0»")
end
weg()

-- Modell aus: Motorschalter oder Gas zählen nicht weiter und ergeben keinen Flug
do
  local aus = q(-100) mah.x = 0 local w = dran(neu("daten/aus.txt", FLUG, COLS)) w.cfg.strom, w.cfg.swMotor = nil, { state = function() return aus.x > 0 end, value = function() return aus.x end }
  lauf({ w }, 2, 0, 0) an = false lauf({ w }, 60, 0, 0) gleich(#w.fl.liste, 0, "kein Flug ohne Modell") gleich(w.dauer.fluege or 0, 0, "Zähler") an = true
end
weg()

-- Turbine: Motorlaufzeit und Läufe über den Neustart im Flug; nach dem Abstellen ist es ein neuer Flug
do
  local rpm, cols = q(100000), { { id = "engineTime", s = "last" }, { id = "flightTime", s = "last" } }
  local function jet(d) local j = neu("daten/lauf.txt", { "engineTime", "turbineRpm", "turbineState", "flights", "flightTime" }, cols, {}) j.TURB, j.tu, j.cfg.tRpm, j.dauer = TU, TU.neu(), rpm, d or {} return j end
  local j = jet() lauf({ j }, 120, 0, 0) local d = j.dauer j = nil weg() t, UHR = 0, UHR + 20 j = jet(d) lauf({ j }, 60, 0, 0)
  gleich(#j.fl.liste, 1, "ein Lauf") nah(j.fl.liste[1]["engineTime.last"], 200, 4, "Laufzeit") gleich(j.dauer.laeufe, 1, "Läufe")
  an = false lauf({ j }, 60, 0, 0) an = true lauf({ j }, 20, 0, 0) gleich(#j.fl.liste, 1, "Lücke") nah(j.fl.liste[1]["engineTime.last"], 280, 5, "Laufzeit mit Lücke") nah(j.fl.liste[1]["flightTime.last"], 280, 5, "Flugzeit mit Lücke")
  rpm.x = 0 lauf({ j }, 5, 0, 0) d = j.dauer j = nil weg() t, UHR = 0, UHR + 60 j = jet(d) lauf({ j }, 5, 0, 0) rpm.x = 100000 lauf({ j }, 60, 0, 0) gleich(#j.fl.liste, 2, "neuer Start")
end
weg()

-- «mAh auf 0» unter Last: Akku % springt nicht auf 100
do
  mah.x = 0 local w = dran(neu("daten/last.txt", { "batteryPct", "usedMah", "current" }, nil, { capacity = 2000, cells = 6 })) w.cfg.uGes = volt
  volt.x = 25.2 lauf({ w }, 20, 0, 0) local p0 = w.prozJetzt assert(p0 and p0 > 95, "voll: " .. tostring(p0)) volt.x = 22.5 lauf({ w }, 60, 40, 1200) local p = w.prozJetzt assert(p and p < 60, "unter Last: " .. tostring(p))
  W.zurueck(w, "mah") lauf({ w }, 5, 2.5, 1) nah(w.prozJetzt, p, 1, "Akku % bei 2,5 A") w.dauer.mahNull = nil W.zurueck(w, "mah") lauf({ w }, 5, 40, 20) nah(w.prozJetzt, p, 3, "Akku % nach «Auf 0» unter Last") nah(w.D.usedMah.x, 20, 2, "mAh ab 0")
end

-- Tank: ECU am Ende oder Hersteller unbekannt = abgelehnt mit Grund; zählt die ECU bis 0, zeigt auch die Anzeige 0
do
  local function jet(art) local j = neu("daten/jet.txt", { "fuelPct", "fuelMl" }, nil, { tank = 2000 }) j.TURB, j.tu = TU, TU.neu() j.cfg.kraftArt = art return j end
  local j, ml = jet(1), q(100) j.cfg.tMl = ml W.lesen(j, 1, 0.2) local ok, grund = W.zurueck(j, "tank") gleich(ok, false, "ECU leer") gleich(grund, "ecu", "Grund")
  ml.x = 1000 W.lesen(j, 2, 0.2) assert(W.zurueck(j, "tank"), "ECU halb") W.lesen(j, 3, 0.2) gleich(j.D.fuelMl.x, 2000, "voll") ml.x = 400 W.lesen(j, 4, 0.2) gleich(j.D.fuelMl.x, 1400, "Verbrauch")
  ml.x = 0 W.lesen(j, 5, 0.2) gleich(j.D.fuelMl.x, 0, "ECU 0 = leer") gleich(j.D.fuelPct.x, 0, "ECU 0 = leer %")
  j = jet(nil) j.cfg.tMl = q(700) W.lesen(j, 1, 0.2) ok, grund = W.zurueck(j, "tank") gleich(ok, false, "Hersteller unbekannt") gleich(grund, "marke", "Grund")
  j = jet(1) j.L.equipment.tank = nil j.cfg.tMl = q(700) W.lesen(j, 1, 0.2) ok, grund = W.zurueck(j, "tank") gleich(ok, false, "Tankgrösse fehlt") gleich(grund, "groesse", "Grund")
end
print("gut")
