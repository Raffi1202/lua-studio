-- Messwerte und Alarme der Funke ohne Simulator: Zellen, Verbrauch, dBm, Alarmstufen mit Entprellung
local ordner = arg[1]
CATEGORY_TELEMETRY_SENSOR, OPTION_CELL_COUNT, OPTION_CELL_INDEX = 3, 1000, function(i) return i end
local gesagt = {}
system = { playTone = function(f) gesagt[#gesagt + 1] = "ton" .. f end, playFile = function(f) gesagt[#gesagt + 1] = f end, playNumber = function(x) gesagt[#gesagt + 1] = x end }
io.open = function(p) return p:find("^audio/") and { close = function() end } or nil end
local function q(x, zellen) local s = { x = x, z = zellen, an = true }
  function s:value(o) if o and self.z then if o.options == 1000 then return #self.z end return self.z[o.options] end return self.x end
  function s:name() return "S" end function s:state() return self.an end function s:category() return 3 end function s:unit() end
  function s:minimum() return 0 end function s:maximum() return 100 end return s end
local W, A, Z = dofile(ordner .. "/werte.lua"), dofile(ordner .. "/alarm.lua"), dofile(ordner .. "/zeichnen.lua")
local function neu(cfg, werte, regeln, equipment)
  local L = { equipment = equipment or {}, values = {}, rules = regeln or {}, alarms = {}, colors = { warn = 1, alarm = 2 } }
  for id in pairs(L.rules) do L.alarms[#L.alarms + 1] = id end
  local w = { zaehle = function(w, k) w.dauer[k] = (w.dauer[k] or 0) + 1 end, stand = function(w) return w.dauer end, cfg = cfg, dauer = {}, D = {}, L = L, meld = {}, um = {}, halt = {}, aus = {}, da = {}, zn = {}, zn2 = {}, de = true }
  for id, v in pairs(werte) do L.values[id] = v w.D[id] = { m = {}, n = 0, summe = 0, v = v } end
  w.A = W.ausruestung(w)
  return w
end
local function gleich(a, b, was) if type(a) == "number" and type(b) == "number" and math.abs(a - b) < 1e-6 then return end assert(a == b, was .. ": " .. tostring(a) .. " statt " .. tostring(b)) end

-- Zellensensor: tiefste Zelle, Differenz, Gesamtspannung; Empfang in dBm
local w = neu({ zellen = q(22.6, { 3.8, 3.7, 3.75, 3.8, 3.75, 3.8 }), rssi = q(-85) }, { cellVoltage = {}, cellDifference = {}, packVoltage = {}, rssi24 = { u = "dB" } })
W.lesen(w, 1, 0.2)
gleich(w.D.cellVoltage.x, 3.7, "Zelle") gleich(w.D.cellDifference.x, 0.1, "Differenz") gleich(w.D.packVoltage.x, 22.6, "Summe") gleich(#w.D.packVoltage.liste, 6, "Zellenliste")
gleich(Z.wert(w.D.rssi24.v, w.D.rssi24.x, true) .. Z.einheit(w.D.rssi24.v, true), "-85dBm", "dBm")
w.cfg.rssi.x = 70 W.lesen(w, 1.2, 0.2) gleich(Z.wert(w.D.rssi24.v, w.D.rssi24.x, true) .. Z.einheit(w.D.rssi24.v, true), "70dB", "dB")
w.cfg.zellen.an = false W.lesen(w, 9, 0.2) gleich(w.D.cellVoltage.x, nil, "ausgefallener Sensor")

-- Verbrauch mit drei Stufen, Akkuwechsel beginnt neu
local stufe = function(at, c) return { at = at, show = true, sound = true, speech = true, color = c } end
w = neu({ mah = q(100) }, { usedMah = { u = "mAh", de = "Verbraucht" } }, { usedMah = { warns = { stufe(400, 7), stufe(600) }, alarm = stufe(750) } })
local t = 0
local function lauf(mah, s) w.cfg.mah.x = mah gesagt = {} for _ = 1, math.floor(s / 0.2 + 0.5) do t = t + 0.2 W.lesen(w, t, 0.2) A.alle(w, t, Z) end return table.concat(gesagt, " ") end
gleich(lauf(100, 5), "", "ruhig") gleich(w.meldung, nil, "keine Meldung")
gleich(lauf(450, 5), "ton1200 audio/de/verbraucht.wav 450.0", "Warnung 1 einmal") gleich(w.meldung.c, 7, "eigene Farbe")
gleich(lauf(650, 5), "ton1200 audio/de/verbraucht.wav 650.0", "Warnung 2 einmal") gleich(w.meldung.c, 1, "Farbe Warnung") gleich(w.meldung.t, "Verbraucht  650 mAh", "Text")
gleich(select(2, lauf(800, 13):gsub("ton2200", "")), 2, "Alarm wiederholt nach 10 s") gleich(w.meldung.c, 2, "Farbe Alarm")
w.cfg.mah.an = false lauf(800, 12) w.cfg.mah.an = true lauf(20, 2.6) gleich(w.D.usedMah.x, 20, "neuer Akku") lauf(20, 4) gleich(w.meldung, nil, "Alarm weg")
gleich(lauf(450, 0.6), "", "kurze Spitze schweigt")

-- Nach der Landung: Flugzeit bleibt stehen, meldet sich ohne Telemetrie aber nicht mehr. Ohne Modell zählt kein Flug.
local tele = q(1)
w = neu({ strom = q(20), uGes = q(0) }, { flightTime = { t = true, de = "Flugzeit" }, flights = {}, packVoltage = { u = "V", d = 1 } }, { flightTime = { warns = {}, alarm = stufe(40) }, packVoltage = { below = true, warns = {}, alarm = stufe(18) } })
w.qTele, t = tele, 0
local function flug(s) gesagt = {} for _ = 1, math.floor(s / 0.2 + 0.5) do t = t + 0.2 W.lesen(w, t, 0.2) A.alle(w, t, Z) end return #gesagt end
flug(5) gleich(w.meldung, nil, "Akku nicht angesteckt: kein Alarm")
w.cfg.uGes.x = 22 flug(45) gleich(w.meldung.t:sub(1, 8), "Flugzeit", "Alarm Flugzeit") gleich(w.D.flights.x, 1, "ein Flug")
tele.x = 0 flug(5) local vor = w.D.flightTime.x gleich(flug(25), 0, "nach der Landung still") gleich(w.meldung, nil, "Leiste leer") gleich(w.D.flightTime.x, vor, "Flugzeit bleibt stehen")
w = neu({ swMotor = q(0) }, { flights = {}, flightTime = { t = true } }) w.qTele = q(0) t = 0 flug(60) gleich(w.D.flights.x, 0, "ohne Modell kein Flug") gleich(w.D.flightTime.x, 0, "ohne Modell keine Zeit")

-- Zylinder: die Ansage nennt den heissesten Zylinder, Warnung und Alarm haben eigene Dateien
w = neu({}, { cylinderMax = { u = "°C", de = "Zylinder max" } }, { cylinderMax = { warns = { stufe(200) }, alarm = stufe(230) } })
w.gs, t = { heiss = 2 }, 0
local function zyl(x, s) gesagt = {} for _ = 1, s * 5 do t = t + 0.2 w.D.cylinderMax.x = x A.alle(w, t, Z) end return table.concat(gesagt, " ") end
gleich(zyl(210, 5), "ton1200 audio/de/zyl2_heiss.wav 210.0", "Warnung Zylinder 2") w.gs.heiss = 1
gleich(zyl(235, 5), "ton2200 audio/de/zyl1_alarm.wav 235.0", "Alarm Zylinder 1")
print("gut")
