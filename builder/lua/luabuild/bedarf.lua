-- Lua Studio V2: Welche Sensorfelder braucht ein Wert? Für die Suche nach fehlenden Sensoren und für die Zeilen im Widget-Menü.
local M = {}
local BRAUCHT = { batteryPct = "proz uGes zellen", cellVoltage = "zellen uGes", cellDifference = "zellen", packVoltage = "uGes zellen",
  battery2Pct = "zellen2", cell2Voltage = "zellen2", pack2Voltage = "zellen2", current = "strom", power = "uGes zellen strom", energy = "uGes zellen strom",
  usedMah = "mah", usedPct = "mah", rpm = "rpm", escTemp = "temp", altitude = "hoehe", vario = "vario", speed = "speed", signalDb = "rssi rssi2",
  signalPct = "vfr vfr2 rxvfr lq", linkQuality = "lq vfr vfr2 rxvfr", rssi24 = "rssi", rssi900 = "rssi2", vfr24 = "vfr", vfr900 = "vfr2", rxVfr = "rxvfr",
  bec = "bec", rxBattery = "bec", rxBattery2 = "bec2", activeReceiver = "rxNr",
  turbineRpm = "tRpm", shaftRpm = "tWelle", egt = "tEgt", fuelPct = "tProz tMl", fuelMl = "tMl tProz", fuelFlow = "tFluss", pump = "tPumpe",
  thrust = "tSchub", ecuBattery = "tEcu", ecuCurrent = "tStrom", turbineState = "tStatus tRpm",
  cell3Voltage = "zellen3", pack3Voltage = "zellen3", signal2Db = "rssiX rssi2", rx1SignalPct = "vfr vfr2 rxvfr", rx2SignalPct = "rx2 vfr2", rxBatteryPct = "bec",
  pidProfile = "pid", rateProfile = "rate", altitudeMax = "hoehe", releaseHeight = "hoehe", launchHeight = "hoehe vario", launchBest = "hoehe vario", climbAverage = "vario",
  thermalGain = "hoehe vario", thermalTime = "vario", cylinder1 = "cht1", cylinder2 = "cht2", cylinder3 = "cht3", cylinder4 = "cht4", cylinder5 = "cht5",
  cylinderMax = "cht1 cht2 cht3 cht4 cht5", cylinderDifference = "cht1 cht2 cht3 cht4 cht5", fuelUsed = "impulse fluss", fuelPressure = "druck",
  timeLeft = "impulse fluss", channelCurrentMax = "kanal1 kanal2 kanal3 kanal4 kanal5 kanal6 kanal7 kanal8", engineState = "rpm", headSpeed = "kopf",
  distance = "gps gpsSat", position = "gps gpsSat", trip = "trip gps gpsSat", course = "gpsKurs", satellites = "gpsSat" }
-- beim Verbrenner kommt der Kraftstoff aus Impulszähler oder Durchfluss
local GBRAUCHT = { fuelPct = "impulse fluss", fuelMl = "impulse fluss", fuelFlow = "fluss impulse", ecuBattery = "ecuV" }
-- Empfängerakku hinter einem BEC: sein eigener Spannungssensor
local RX = { "zellen uGes", "zellen2", "zellen3" }
-- im Menü dazu: rechnet mit, wenn vorhanden
local DAZU = { batteryPct = "mah strom zellen2", cellVoltage = "zellen2", cellDifference = "zellen2", packVoltage = "zellen2", power = "zellen2", energy = "zellen2", usedPct = "strom", motorState = "strom", throttle = "strom" }
-- Was das Modell unabhängig von den Kacheln braucht: DLG und Segler erkennen den Flug an der Höhe, Verbrenner am Lauf, die übrigen am Strom
function M.basis(w)
  local e, t = w.L.equipment, ""
  if e.dlg or e.glider then t = "hoehe vario " end
  if e.gas then t = t .. "rpm " end
  local eMotor = e.glider and (e.glider.kind or 1) ~= 1          -- auch neben einer Turbine (FES)
  if w.tu then t = t .. "tRpm tStatus " end           -- die laufende Turbine ist der Flug
  if not e.gas and (eMotor or not w.tu and not e.glider and not e.dlg) then t = t .. "strom" end
  local l = {}
  for f in t:gmatch("%w+") do l[#l + 1] = f end
  return l
end
-- Feld -> true. leer: nur für Werte, die gerade fehlen. Was schon läuft, ändert sich dadurch nie.
function M.felder(w, leer)
  local ja = {}
  for id, d in pairs(w.D) do
    if not leer or d.x == nil or id == "trip" and w.cfg.trip == nil then   -- den Trip rechnet das Lua auch ohne Sensor
      if id == "batteryPct" and w.A and w.A.prozArt == 3 then ja.mah, ja.strom = true, true end   -- «Akku % aus: Verbrauch»: ohne Zähler gibt es keinen Wert
      local rx = id == "rxBatteryPct" and w.L.equipment.rxPack
      for f in ((rx and RX[rx.from] or id == "headSpeed" and not w.gs and "rpm" or w.gs and not w.tu and GBRAUCHT[id] or BRAUCHT[id] or "") .. " " .. (not leer and DAZU[id] or "")):gmatch("%w+") do ja[f] = true end
    end
  end
  for _, f in ipairs(w.basis or {}) do ja[f] = true end
  return ja
end
return M
