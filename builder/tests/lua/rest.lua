-- Letzte Werte nach dem Ausschalten des Modells: stehen grau da, lösen nichts aus, weichen dem ersten neuen Wert.
-- Aufruf: lua rest.lua <Ordner luabuild> <Layout Elektro> <Layout Verbrenner mit Akku> <Layout Jet mit Tank>
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
local n, falsch, LAYOUT = 0, 0, arg[2]
local function fall(was, f, ohne)
  for k in pairs(H.dateien) do H.dateien[k] = nil end
  H.dateien["layouts/lb-1.lua"], H.tele.an, H.tele.x, H.modell = LAYOUT, true, 1, "a"
  local s = { uGes = H.q("VFAS", 0x0210, 1, UNIT_VOLT, 12.0), strom = H.q("Current", 0x0200, 1, UNIT_AMPERE, 20), mah = H.q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 500), temp = H.q("Temp", 0x0B70, 1, UNIT_CELSIUS, 61),
    zellen = H.q("Cells", 0x0300, 1, UNIT_VOLT, 12), hoehe = H.q("Alt", 0x0100, 1, UNIT_METER, 0), vfr = H.q("VFR", 0xF010, 1, UNIT_PERCENT, 97), rssi = H.q("RSSI", 0xF101, 1, nil, 80) }
  s.zellen.z = { 4.01, 3.99, 4.0 }
  local c = { kapaz = 2200 } H.liste = {} for f, q in pairs(s) do c[f] = q H.liste[#H.liste + 1] = q end
  if ohne then c = {} H.liste = {} end
  local w = H.start(c, true) H.lauf({ w }, 10)
  local ok, e = pcall(f, w, s)
  n = n + 1 if not ok then falsch = falsch + 1 io.write(was, ": ", tostring(e), "\n") end
  H.aus() H.K = nil
end
local function modell(w, an, s) H.tele.an, H.tele.x = an, an and 1 or 0 H.lauf({ w }, s or 5) end
-- alle Texte einer Kachel: { Text = Farbe }
local function kachel(w, id)
  for nr, p in ipairs(w.L.pages) do for i, t in ipairs(p.tiles) do if t.value == id then
    w.seite = nr H.lauf({ w }, 1)
    local l = {} for _, x in ipairs(w.bild.t[i]) do if x[1] == 3 then l[x[4]] = x[6] end end
    return l, w.bild.t[i]
  end end end
  error("keine Kachel " .. id)
end
local function text(l) local z = {} for t in pairs(l) do z[#z + 1] = t end table.sort(z) return table.concat(z, " | ") end
local function steht(w, id, muster, grau)
  local l = kachel(w, id)
  for t, c in pairs(l) do if t:find(muster) then local g = c == w.gr if g ~= grau then error(id .. ": «" .. t .. "» ist " .. (g and "grau" or "nicht grau"), 2) end return end end
  error(id .. ": «" .. muster .. "» fehlt, da steht " .. text(l), 2)
end
local function grau(w) w.gr = kachel(w, "signalPct")["--"] or error("Empfang ohne Strich") end   -- ohne Modell: Titel und Strich

fall("Werte bleiben grau stehen", function(w, s)
  steht(w, "current", "^20", false) modell(w, false) grau(w)
  steht(w, "current", "^20", true) steht(w, "escTemp", "^61", true) steht(w, "usedMah", "^500", true) steht(w, "packVoltage", "^12", true) steht(w, "batteryPct", "^%d", true)
  steht(w, "signalPct", "^%-%-", true)              -- keine Verbindung: hier wäre ein alter Wert falsch
  modell(w, true) steht(w, "current", "^20", false) steht(w, "signalPct", "^97", false)
end)
fall("Min und Max bleiben", function(w, s) s.strom.x = 45 H.lauf({ w }, 3) s.strom.x = 5 H.lauf({ w }, 6) modell(w, false, 60) grau(w) steht(w, "current", "^5", true) steht(w, "current", "Max 45", true) end)
fall("Zellen als Einzelwerte", function(w, s) modell(w, false) grau(w) H.gleich(#w.D.packVoltage.restL, 3, "Zellen")
  local _, l = kachel(w, "packVoltage") local g = 0 for _, x in ipairs(l) do if x[1] < 3 and x[6] == w.gr then g = g + 1 end end if g < 3 then error("nur " .. g .. " graue Balken") end end)
fall("neue Werte lösen die alten ab", function(w, s) modell(w, false) s.strom.x, s.temp.x = 3, 20 modell(w, true) steht(w, "current", "^3", false) steht(w, "escTemp", "^20", false) end)
fall("beim Abstecken fällt die Spannung zuerst auf 0", function(w, s) for _, u in ipairs({ 6, 3, 0 }) do s.uGes.x, s.zellen.z = u, { u / 3, u / 3, u / 3 } H.lauf({ w }, 0.5) end modell(w, false) grau(w) steht(w, "packVoltage", "^12", true) steht(w, "cellVoltage", "^3,99", true) end)
fall("ein ausgefallener Sensor steht bei laufender Telemetrie grau da", function(w, s)
  modell(w, false) grau(w) modell(w, true) steht(w, "escTemp", "^61", false)
  s.temp.x = 250 H.lauf({ w }, 6) s.temp.an = false H.lauf({ w }, 6)
  steht(w, "escTemp", "^250", true) steht(w, "current", "^20", false) H.gleich(w.D.escTemp.x, nil, "die Rechnung sieht ihn nicht")
  local kam H.lauf({ w }, 60, function() kam = kam or w.meldung and w.meldung.t:find("250") end) H.gleich(kam, nil, "Meldung aus altem Wert")
  s.temp.an, s.temp.x = true, 40 H.lauf({ w }, 3) steht(w, "escTemp", "^40", false)
  s.temp.an = false H.lauf({ w }, 6) steht(w, "escTemp", "^40", true) modell(w, false) steht(w, "escTemp", "^40", true)
end)
fall("ausgefallener Empfang bleibt ein Strich", function(w, s) modell(w, false) grau(w) modell(w, true) s.vfr.an, s.rssi.an = false, false H.lauf({ w }, 6) steht(w, "signalPct", "^%-%-", true) end)
do                                                 -- ohne Sensoren: bei laufender Telemetrie grau, ausser wo der Strich etwas sagt
  local alt = LAYOUT LAYOUT = arg[3]
  fall("Restzeit und offener Akku", function(w)
    modell(w, false) grau(w) modell(w, true) local D = w.D
    for _, id in ipairs({ "timeLeft", "usedMah", "current" }) do H.gleich(D[id].x, nil, id) D[id].rest = 7 end
    steht(w, "timeLeft", "^%-%-", true) steht(w, "usedMah", "^7", true) steht(w, "current", "^7", true)
    w.frisch = "aus" steht(w, "usedMah", "^%-%-", true) steht(w, "current", "^7", true)
  end, {})
  LAYOUT = alt
end
if arg[4] then                                     -- Tank: fällt nur der ml-Sensor aus, sind die ml grau, die % nicht
  local alt = LAYOUT LAYOUT = arg[4]
  fall("ml im Tank", function()
    H.aus() H.K = nil
    local s = { tProz = H.q("Fuel", 0x4403, 1, UNIT_PERCENT, 80), tMl = H.q("FuelMl", 0x5221, 1, UNIT_MILLILITER, 1600), tRpm = H.q("RPM", 0x4401, 1, UNIT_RPM, 90000), tEgt = H.q("EGT", 0x4400, 1, UNIT_CELSIUS, 600) }
    local c = { kraftArt = 1, tank = 2000, hersteller = 12 } H.liste = {} for f, q in pairs(s) do c[f] = q H.liste[#H.liste + 1] = q end
    local w = H.start(c, true) H.lauf({ w }, 10) local C = w.L.colors
    local function farbe(muster) for t, f in pairs(kachel(w, "fuelPct")) do if t:find(muster) then return f end end error(muster .. " fehlt: " .. text(kachel(w, "fuelPct"))) end
    H.gleich(farbe("1600 ml"), C.text, "ml da")
    s.tMl.an, s.tProz.x = false, 40 H.lauf({ w }, 8) H.gleich(farbe("1600 ml"), C.label, "ml weg") assert(farbe("^40") ~= C.label, "% gilt weiter")
    s.tMl.an, s.tMl.x = true, 800 H.lauf({ w }, 4) H.gleich(farbe("800 ml"), C.text, "ml wieder da")
  end)
  LAYOUT = alt
end
fall("nach langer Pause beginnt alles neu", function(w, s) s.strom.x = 0 H.lauf({ w }, 15) modell(w, false, 60) s.temp.an, s.temp.x = true, nil modell(w, true, 3) modell(w, false, 3) grau(w) steht(w, "escTemp", "^%-%-", true) end)
fall("«Auf 0» löscht sie", function(w) modell(w, false) grau(w) H.menue(w)("Verbrauch, Flugzeit, Min/Max").knopf.press() H.dialog.buttons[1].action() H.lauf({ w }, 2) steht(w, "current", "^%-%-", true) end)
fall("im Menü anderer Sensor oder andere Zellenzahl: der alte Wert gilt nicht mehr", function(w)
  modell(w, false) grau(w) local m = H.menue(w) m("Motor aus bei").setze(nil) H.lauf({ w }, 2) steht(w, "escTemp", "^61", true)   -- ändert keine Werte
  m("Zellenzahl (0 = wie im Builder)").setze(4) H.lauf({ w }, 2) steht(w, "cellVoltage", "^%-%-", true)
  modell(w, true) modell(w, false) steht(w, "escTemp", "^61", true) H.menue(w)("Reglertemperatur").setze(nil) H.lauf({ w }, 2) steht(w, "escTemp", "^%-%-", true)
  modell(w, true) modell(w, false) steht(w, "escTemp", "^%-%-", true) steht(w, "current", "^20", true)
end)
fall("anderes Modell: nichts vom alten", function(w) modell(w, false) grau(w) H.modell = "b" H.K.lies(w) H.lauf({ w }, 5) steht(w, "current", "^%-%-", true) end)
fall("kein Alarm aus alten Werten", function(w, s)
  s.strom.x, s.temp.x, s.uGes.x, s.zellen.z = 0, 250, 9, { 3, 3, 3 } H.lauf({ w }, 20) if not w.meldung then error("mit Modell sollte er kommen") end
  modell(w, false, 6) local kam H.lauf({ w }, 60, function() kam = kam or w.meldung end) H.gleich(kam and kam.t, nil, "Meldung") grau(w) steht(w, "escTemp", "250", true)
end)
fall("die Rechnung sieht sie nicht", function(w) modell(w, false) for _, id in ipairs({ "current", "escTemp", "usedMah", "packVoltage", "batteryPct", "cellVoltage" }) do H.gleich(w.D[id].x, nil, id) end end)
-- Regler mit eigenem Zähler (YGE): nach dem Umstecken beginnt er bei 0, die Kachel auch. Akku % zählt mit demselben Akku weiter
fall("Verbraucht zeigt den Regler", function(w, s)
  s.strom.x = 0 H.lauf({ w }, 5) H.gleich(w.D.usedMah.x, 500, "vorher")
  local vor = w.D.batteryPct.x
  for i = 1, 2 do
    modell(w, false, 20) s.mah.x = 0 modell(w, true, 12) H.gleich(w.D.usedMah.x, 0, "nach dem Umstecken " .. i)
    s.mah.x, s.strom.x = 100, 20 H.lauf({ w }, 5) H.gleich(w.D.usedMah.x, 100, "Regler " .. i) steht(w, "usedMah", "^100", false)
    H.nah(w.D.batteryPct.x, vor - i * 100 / 22, 2 * i, "Akku % " .. i)   -- der Zähler steht 5 s bei 20 A, das Lua zählt sie mit
    s.strom.x = 0 H.lauf({ w }, 5)
  end
end)
io.write(falsch == 0 and "gut " .. n .. "\n" or falsch .. " von " .. n .. " falsch\n")
