-- Turbine der Funke ohne Simulator: Sensorsuche bei Jet, gemischtem und Electric-Layout, Rahmen, Kraftstoff, Ausfall
local ordner = arg[1]
package.path = ""
local echt = loadfile
loadfile = function(p) return echt(ordner .. "/" .. p) end
CATEGORY_TELEMETRY_SENSOR = 3
UNIT_VOLT, UNIT_AMPERE, UNIT_RPM, UNIT_CELSIUS, UNIT_PERCENT, UNIT_MILLIAMPERE_HOUR, UNIT_MILLILITER, UNIT_FAHRENHEIT = 1, 2, 3, 4, 5, 6, 7, 8
local LISTE, QUEUE = {}, {}
system = { getSources = function() return LISTE end }
sport = { getSensor = function(b) return { popFrame = function() for i, f in ipairs(QUEUE) do if f.a >= b.appIdStart and f.a <= b.appIdEnd then
  table.remove(QUEUE, i) return { appId = function() return f.a end, physId = function() return f.p end, value = function() return f.v end } end end end } end }
local function q(name, a, p, u, x) local s = { x = x or 1 }
  function s:name() return name end function s:appId() return a end function s:physId() return p end function s:subId() return 0 end
  function s:unit() return u end function s:value() return self.x end function s:category() return 3 end function s:state() return true end return s end
local W, T, SU = dofile(ordner .. "/werte.lua"), dofile(ordner .. "/turbine.lua"), dofile(ordner .. "/suche.lua")
local function neu(werte, equipment)
  local L = { equipment = equipment or {}, values = {}, rules = {}, alarms = {}, colors = {} }
  local w = { zaehle = function(w, k) w.dauer[k] = (w.dauer[k] or 0) + 1 end, stand = function(w) return w.dauer end, cfg = {}, selbst = {}, dauer = {}, D = {}, L = L, um = {}, halt = {}, aus = {}, da = {}, zn = {}, zn2 = {}, de = true, rssiAuto = 0, ids = {}, idVor = {}, ersatz = {}, kennung = function(q) return q:appId() .. ":" .. (q:physId() or -1) .. ":0:-1" end }
  for _, id in ipairs(werte) do L.values[id] = {} w.D[id] = { m = {}, n = 0, summe = 0, v = L.values[id] } end
  w.A = W.ausruestung(w)
  if T.braucht(L) then w.TURB, w.tu = T, T.neu() end
  return w
end
local function suche(w, modus) w.suche, w.suchJob = modus or "menue", nil for _ = 1, 500 do local n = SU(w) if n then return n end end error("Suche hört nicht auf") end
local function name(w, k) return w.cfg[k] and w.cfg[k]:name() end
local function gleich(a, b, was) if type(a) == "number" and type(b) == "number" and math.abs(a - b) < 1e-6 then return end assert(a == b, was .. ": " .. tostring(a) .. " statt " .. tostring(b)) end
local JET = { "turbineRpm", "egt", "fuelPct", "fuelMl", "ecuBattery", "turbineState", "engineTime", "turbineRuns", "fuelFlow" }

-- JetCat über Standard-Sensoren auf 0x1B, daneben ein Regler auf 0x10
local ecu = { q("Volt", 0x0210, 0x1B, UNIT_VOLT, 7.6), q("RPM", 0x0500, 0x1B, UNIT_RPM, 90000), q("Temp1", 0x0400, 0x1B, UNIT_CELSIUS, 600), q("Fuel", 0x0600, 0x1B, UNIT_PERCENT, 55), q("JC Stat", 0x5004, 0x1B, nil, 13) }
local regler = { q("ESC U", 0x0B50, 0x10, UNIT_VOLT, 22), q("Motor", 0x0500, 0x10, UNIT_RPM, 2100), q("Temp M", 0x0400, 0x10, UNIT_CELSIUS, 70) }
LISTE = { table.unpack(regler) } for _, s in ipairs(ecu) do LISTE[#LISTE + 1] = s end
local w = neu({ "rpm", "escTemp", "packVoltage", table.unpack(JET) })
suche(w)
gleich(name(w, "tRpm"), "RPM", "Turbine Drehzahl") gleich(name(w, "rpm"), "Motor", "Motor Drehzahl") gleich(name(w, "tEgt"), "Temp1", "EGT") gleich(name(w, "temp"), "Temp M", "Regler")
gleich(name(w, "tEcu"), "Volt", "ECU") gleich(name(w, "uGes"), "ESC U", "Akku") gleich(name(w, "tProz"), "Fuel", "Kraftstoff") gleich(name(w, "proz"), nil, "Akku % bleibt leer") gleich(name(w, "tStatus"), "JC Stat", "Status")
W.lesen(w, 1, 0.2) gleich(w.tu.erkannt, 1, "JetCat erkannt") gleich(w.D.turbineState.x, 3, "läuft") gleich(w.D.turbineState.text, "Läuft", "Text") gleich(w.D.egt.x, 600, "EGT Wert")

-- Gemischt, ECU aus: der Regler auf 0x10 wird nicht zur Turbine. Reines Jet-Layout ohne 0x1B: doch.
LISTE = regler
w = neu({ "rpm", "escTemp", "packVoltage", table.unpack(JET) }) suche(w) gleich(name(w, "tRpm"), nil, "kein Regler als Turbine") gleich(name(w, "rpm"), "Motor", "Motor")
w = neu(JET) suche(w) gleich(name(w, "tRpm"), "Motor", "Rückfall ohne 0x1B")

-- ECU mit eigenem Akkusensor nicht auf 0x1B: ein fremder Spannungssensor wird nicht zum ECU-Akku, ohne ECU-Sensor schon
for _, a in ipairs({ 0x4403, 0x500E }) do
  LISTE = { q("VFAS", 0x0210, 0x02, UNIT_VOLT, 6.6), q("ECU V", a, 0x0B, UNIT_VOLT, 7.9) } w = neu(JET) suche(w) gleich(name(w, "tEcu"), "ECU V", "eigener Sensor der ECU")
end
LISTE = { q("VFAS", 0x0210, 0x02, UNIT_VOLT, 6.6) } w = neu(JET) suche(w) gleich(name(w, "tEcu"), "VFAS", "Rückfall ohne ECU-Sensor")
LISTE = { q("Volt", 0x0210, 0x1B, UNIT_VOLT, 7.6), q("ECU V", 0x500E, 0x1B, UNIT_VOLT, 7.6) } w = neu(JET) suche(w) gleich(name(w, "tEcu"), "Volt", "auf 0x1B wie bisher")

-- Electric: gleich wie ohne Turbine, das Modul wird nicht gebraucht
LISTE = ecu
w = neu({ "rpm", "escTemp", "packVoltage", "batteryPct" }) gleich(w.tu, nil, "kein Turbinenteil") suche(w)
gleich(name(w, "rpm"), "RPM", "Electric Drehzahl") gleich(name(w, "proz"), "Fuel", "Electric Akku %") gleich(name(w, "tRpm"), nil, "keine Turbinenfelder")
gleich(neu({ "fuelPct", "engineTime" }).tu, nil, "Verbrenner ist keine Turbine")
-- Modell war schon eingerichtet, Turbine kam dazu: nur Turbinenfelder, auch wenn der Sensor schon vergeben war
local alt = w.cfg w = neu({ "rpm", "escTemp", "batteryPct", table.unpack(JET) }) w.cfg = alt w.cfg.bec = nil
suche(w, "turb") gleich(name(w, "tRpm"), "RPM", "nachträglich") gleich(name(w, "rpm"), "RPM", "Wahl bleibt") gleich(w.cfg.bec, nil, "übrige Felder unberührt")

-- VSpeak-Converter: Kraftstoff ml; Kingtech sendet verbrauchte ml
LISTE = { q("RPM", 0x0500, 0x1B, UNIT_RPM, 90000), q("Tmp2", 0x0410, 0x1B, UNIT_CELSIUS, 20), q("A3", 0x0900, 0x1B, UNIT_VOLT, 7.8), q("Fuel", 0x0600, 0x1B, UNIT_MILLILITER, 900) }
w = neu(JET, { turbine = { vspeak = 1 }, tank = 3000 }) suche(w) W.lesen(w, 1, 0.2)
gleich(name(w, "tMl"), "Fuel", "ml") gleich(name(w, "tProz"), nil, "nicht %") gleich(w.D.fuelMl.x, 2100, "Rest") gleich(w.D.fuelPct.x, 70, "Prozent") gleich(w.D.turbineState.text, "Läuft", "Kingtech") gleich(w.D.ecuBattery.x, 7.8, "A3")
w = neu(JET, { turbine = { maker = 0 } }) suche(w) W.lesen(w, 1, 0.2) gleich(w.tu.erkannt, 4, "Converter erkannt") gleich(w.D.turbineState.text, "Code 20", "ECU unbekannt") gleich(w.D.turbineState.x, 3, "Zustand aus der Drehzahl")
w.cfg.hersteller = 5 W.lesen(w, 2, 0.2) gleich(w.D.turbineState.text, "Läuft", "am Sender gewählt")
-- Statussensor am Sender auf Grad F (auch ohne Nachkommastelle): derselbe Code
for _, f in ipairs({ 10.4, 10 }) do
  LISTE[2] = q("Tmp2", 0x0410, 0x1B, UNIT_FAHRENHEIT, 68)
  w = neu(JET, { turbine = { vspeak = 1 }, tank = 3000 }) suche(w) W.lesen(w, 1, 0.2) gleich(w.D.turbineState.text, "Läuft", "Status in Grad F")
  LISTE[2].x = f W.lesen(w, 2, 0.2) gleich(w.D.turbineState.text, "Flammabriss", "Fehler in Grad F") gleich(w.D.turbineState.x, 4, "Zustand in Grad F")
end
-- Ethos legt 0x0600 mit «%» an: trotzdem ml, auch mit FAS des Elektromotors und zweitem Wert «Thro»
LISTE[4] = q("Fuel", 0x0600, 0x1B, UNIT_PERCENT, 0)
LISTE[5], LISTE[6] = q("VFAS", 0x0210, 0x02, UNIT_VOLT, 48), q("Thro", 0x0601, 0x1B, UNIT_PERCENT, 40)
for _, e in ipairs({ { vspeak = 1 }, { maker = 0 } }) do
  w = neu({ "packVoltage", "batteryPct", table.unpack(JET) }, { turbine = e, tank = 3000 }) suche(w) W.lesen(w, 1, 0.2)
  gleich(name(w, "tMl"), "Fuel", "ml trotz %") gleich(name(w, "tProz"), nil, "nicht %") gleich(name(w, "proz"), nil, "Thro ist kein Akku %") gleich(name(w, "uGes"), "VFAS", "FAS")
  if e.vspeak then gleich(w.D.fuelPct.x, 100, "voller Tank") end
end
-- bisher falsch als % eingetragen: die nächste Suche hängt um
w = neu(JET, { turbine = { vspeak = 1 }, tank = 3000 }) w.cfg.tProz, w.selbst.tProz, w.ids.tProz = LISTE[4], true, w.kennung(LISTE[4]) suche(w, "sort")
gleich(name(w, "tMl"), "Fuel", "umgehängt") gleich(name(w, "tProz"), nil, "% wieder frei")

-- Xicoy-Rahmen von 0x0B, Fehler, Ausfall nach 5 s, Zähler
LISTE = {} w = neu(JET, { tank = 2000 })
local t = 0
local function lauf(s, st, rpm) for _ = 1, math.floor(s / 0.2 + 0.5) do t = t + 0.2
  if st then for a, v in pairs({ [0x4400] = 610, [0x4401] = rpm or 110000, [0x4403] = 79, [0x4405] = 50, [0x4406] = st }) do QUEUE[#QUEUE + 1] = { a = a, p = 0x0B, v = v } end end
  W.lesen(w, t, 0.2) end end
lauf(5, 3, 0) gleich(w.tu.erkannt, 2, "Xicoy") gleich(w.D.engineTime.x, 0, "steht") gleich(w.D.turbineState.x, 1, "bereit")
lauf(40, 7) gleich(w.D.turbineRuns.x, 1, "ein Lauf") gleich(w.D.fuelMl.x, 1000, "ml aus %") gleich(w.D.ecuBattery.x, 7.9, "Zehntel-Volt") gleich(w.tu.absch, nil, "keine Störung")
lauf(1, 9, 9000) gleich(w.tu.absch[1].ansage, 1, "Flammabriss") lauf(3, 11, 0) gleich(w.tu.absch[1].text, "Flammabriss", "bleibt stehen") gleich(w.D.turbineState.x, 1, "abkühlen")
lauf(6) gleich(w.D.egt.x, nil, "Ausfall: Strich") local z = w.D.engineTime.x lauf(3, 27, 20000) gleich(w.tu.absch, nil, "neuer Start") assert(w.D.engineTime.x < z, "neue Laufzeit")
-- Nur die ECU ist 60 s stumm und die Turbine läuft danach weiter: die Lücke zählt zur Laufzeit
lauf(5, 7) z = w.D.engineTime.x lauf(60) lauf(5, 7) assert(math.abs(w.D.engineTime.x - z - 65) < 0.5, "Lücke der ECU: " .. w.D.engineTime.x - z)
-- Negativer JetCat-Code und zweite Turbine: der kritischste Wert gilt, Turbine 2 landet nicht in Turbine 1
w = neu(JET) t = 0
local function jc(a, p, v) QUEUE[#QUEUE + 1] = { a = a, p = p, v = v } end
jc(0x500C, 0x1B, 580) jc(0x500D, 0x1B, 98000) jc(0x5004, 0x1B, 13) jc(0x510D, 0x0D, 97000) jc(0x510C, 0x0D, 640) jc(0x5104, 0x0D, 13) W.lesen(w, 1, 0.2) gleich(w.D.turbineRpm.x, 98000, "Turbine 1") gleich(w.D.egt.x, 640, "höchste EGT")
jc(0x5104, 0x0D, 4294967287) W.lesen(w, 1.2, 0.2) gleich(w.D.turbineState.x, 4, "Fehler T2") gleich(w.D.turbineState.text, "T2 Übertemperatur", "Text T2")
jc(0x5004, 0x1B, 4294967268) W.lesen(w, 1.4, 0.2) gleich(w.tu.absch[1].text, "Kraftstoff leer", "Ursache T1") gleich(w.tu.absch[2].text, "T2 Übertemperatur", "T2 bleibt daneben")
-- Zwei Xicoy, die grössere Physical ID sendet zuerst: Turbine 1 ist trotzdem 0x0B, je Turbine eigene Werte und Texte
w = neu(JET, { tank = 2000 })
local function xi(p, egt, rpm, proz, st) jc(0x4400, p, egt) jc(0x4401, p, rpm) jc(0x4405, p, proz) jc(0x4406, p, st) end
xi(0x0D, 560, 108000, 40, 7) W.lesen(w, 1, 0.2) gleich(w.D.turbineRpm.x, 108000, "erst nur eine")
xi(0x0B, 610, 110000, 80, 7) W.lesen(w, 1.2, 0.2) xi(0x0D, 560, 108000, 40, 7) W.lesen(w, 1.4, 0.2)
gleich(w.tu.n, 2, "zwei Xicoy") gleich(w.D.turbineRpm.x, 110000, "Xicoy 1") gleich(w.D.fuelPct.x, 40, "kleinster Rest") gleich(w.D.fuelMl.x, 800, "ml") gleich(w.D.egt.x, 610, "höchste EGT")
xi(0x0D, 200, 0, 40, 9) W.lesen(w, 1.6, 0.2) xi(0x0B, 610, 110000, 80, 7) W.lesen(w, 1.8, 0.2)
gleich(w.D.turbineState.x, 4, "Xicoy 2 aus") gleich(w.D.turbineState.text, "T2 Flammabriss", "Text Xicoy 2") gleich(w.tu.absch[2] ~= nil and w.tu.absch[1] == nil, true, "Störung an 2")
-- «Tank voll» bei 50 und 90 % gedrückt, Funke neu gestartet, Turbine 2 sendet zuerst: der Stand von Turbine 1 bleibt
w = neu(JET, { tank = 2000 }) w.dauer.tankPz, w.dauer.tankPz2 = 51, 91
xi(0x0D, 600, 110000, 80, 7) W.lesen(w, 1, 0.2) xi(0x0B, 600, 110000, 48, 7) W.lesen(w, 1.2, 0.2) xi(0x0D, 600, 110000, 80, 7) W.lesen(w, 1.4, 0.2)
gleich(w.dauer.tankPz, 51, "Tank voll Turbine 1 bleibt") gleich(w.D.fuelPct.x, 90, "Rest ab Tank voll")
-- Sensoren anlegen ohne ECU: ganzer Xicoy-Satz auf 0x1B, kein zweites Mal; sendet die ECU von 0x0B, kommen die Werte in diese Sensoren
local AN, angelegt = dofile(ordner .. "/anlegen.lua"), {}
model = { createSensor = function() local s, r = {}, {} for _, f in ipairs({ "name", "appId", "physId", "module", "unit", "protocolUnit", "decimals", "protocolDecimals", "minimum", "maximum", "rawValue" }) do
  s[f] = function(_, v) if v ~= nil then r[f] = v end return r[f] end end angelegt[#angelegt + 1] = s return s end }
local function los(w, marke) w.anlegen, w.anJob, w.anMarke = "los", nil, marke for _ = 1, 100 do local x, n = AN(w) if x ~= nil then return x, n end end error("Anlegen hört nicht auf") end
LISTE = {} w = neu(JET, { tank = 2000 }) local x, n = los(w, 1) gleich(n, 7, "Xicoy ohne ECU") gleich(name(w, "tEgt"), "Xicoy EGT", "gleich zugeordnet") gleich(x, "7 Sensoren angelegt", "Text")
LISTE = angelegt x, n = los(w, 1) gleich(n, nil, "kein zweites Mal") gleich(#angelegt, 7, "keine Doppelten")
t = 0 lauf(5, 7) gleich(name(w, "tEgt"), "Xicoy EGT", "bleibt") gleich(w.cfg.tEgt:rawValue(), 610, "Wert von 0x0B im Sensor") los(w, 1) gleich(#angelegt, 7, "auch mit ECU keine Doppelten")
LISTE, angelegt = {}, {} w = neu(JET) x, n = los(w, 2) gleich(n, 11, "JetCat ohne ECU")

-- Speicher: Format 1 (20 Sensoren, ohne Turbine) wird gelesen, danach als Format 4 geschrieben und gleich wieder gelesen
local SP, lager, folge = dofile(ordner .. "/speicher.lua"), {}, {}
io.open = function() return nil end
model = { path = function() return "test.bin" end }
storage = { read = function(n) local e = table.remove(folge, 1) assert(e and e[1] == n, "Reihenfolge: " .. n) return e[2] end, write = function(n, v) lager[#lager + 1] = { n, v } end }
folge = { { "fmt", 1 } } for i = 1, 20 do folge[#folge + 1] = { "q" .. i, i == 6 and ecu[2] or 0 } end folge[#folge + 1] = { "ende", 4711 }
w = {} assert(SP.lies(w), "schon eingerichtet") gleich(name(w, "rpm"), "RPM", "alter Sensor bleibt") gleich(w.cfg.tRpm, nil, "Turbine leer") gleich(w.turbDa, nil, "Turbine noch suchen")
w.cfg.tEgt = ecu[3] SP.schreibe(w) gleich(lager[1][2], 4, "Format") folge = lager lager = {}
local w2 = {} SP.lies(w2) gleich(name(w2, "rpm"), "RPM", "nach dem Update") gleich(name(w2, "tEgt"), "Temp1", "Turbine gespeichert") gleich(#folge, 0, "alles gelesen")
-- Zwei Xicoy nach «Tank voll»: Ein einzelner Ausreisser löscht den Stand bei keiner der beiden, ein aufgefüllter Tank nach 3 s schon
for turbine = 1, 2 do
  w = neu(JET, { tank = 2000 }) w.dauer.tankPz, w.dauer.tankPz2 = 51, 51
  local feld, zeit = turbine == 1 and "tankPz" or "tankPz2", 1
  local function runde(a, b) xi(0x0B, 600, 110000, a, 7) xi(0x0D, 600, 110000, b, 7) zeit = zeit + 0.2 W.lesen(w, zeit, 0.2) end
  for _ = 1, 10 do runde(40, 40) end
  gleich(w.D.fuelPct.x, 90, "Rest vorher")
  runde(turbine == 1 and 95 or 40, turbine == 2 and 95 or 40)
  for _ = 1, 10 do runde(40, 40) end
  gleich(w.dauer[feld], 51, "Ausreisser an Turbine " .. turbine) gleich(w.D.fuelPct.x, 90, "Rest nach dem Ausreisser")
  for _ = 1, 20 do runde(turbine == 1 and 95 or 40, turbine == 2 and 95 or 40) end
  gleich(w.dauer[feld], 0, "Tank aufgefüllt, Turbine " .. turbine)
end
print("gut")
