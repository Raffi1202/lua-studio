-- Befunde der Fehlersuche vom 25./26.12.2026: Zellensensoren, Kraftstoff, Empfang, Handwahl. Aufruf: lua jagd.lua <luabuild> <Layouts …>
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
local LAY = { zellen = arg[2], sechs = arg[3], gas = arg[4], band = arg[5], heli = arg[6] }
local toene, zahl = {}, 0
local function neu(n)
  H.aus() for k in pairs(H.dateien) do H.dateien[k] = nil end
  H.dateien["layouts/" .. n .. ".lua"] = LAY[n]:gsub('id="[^"]*"', 'id="' .. n .. '"', 1)
  for _, s in ipairs({ "akku", "zelle_tief", "kraftstoff_weg", "kraftstoff", "zellendifferenz", "empfang", "zellenzahl", "akkuart", "akkudaten_weg" }) do H.dateien["audio/de/" .. s .. ".wav"] = "RIFF" end
  toene = {} system.playFile = function(p) local x = p:match("([^/]+)%.wav$") toene[x] = (toene[x] or 0) + 1 end
  H.tele.an, H.tele.x, H.modell, H.liste = true, 1, "a", {}
end
local function start(lay, cfg) local w = H.start(cfg or {}, true) w.layout, w.L, w.tLade, w.de = lay, nil, 0, true return w end
local function lauf(w, s, je) for i = 1, math.floor(s * 10 + 0.5) do H.t, H.uhr = H.t + 0.1, H.uhr + 0.1 if je then je(i / 10) end H.K.wecke(w) assert(not w.fehler, w.fehler) end end
local function gleich(a, b, was) zahl = zahl + 1 if a ~= b then error((was or "") .. ": " .. tostring(a) .. " statt " .. tostring(b), 2) end end
local function nah(a, b, um, was) zahl = zahl + 1 if type(a) ~= "number" or math.abs(a - b) > um then error((was or "") .. ": " .. tostring(a) .. " statt " .. tostring(b), 2) end end
local schlecht = 0
local function fall(name, f) local ok, e = pcall(f) if not ok then schlecht = schlecht + 1 io.write(name .. ": " .. tostring(e) .. "\n") end end
local function zellen(n, x) local z, s = {}, 0 for i = 1, n do z[i] = x s = s + x end local q = H.q("Cells", 0x0300, 1, UNIT_VOLT) q.z, q.x = z, s return q end
local function stell(q, x) for i in ipairs(q.z) do q.z[i] = x end q.x = x * #q.z end

for _, lay in ipairs({ "zellen", "sechs" }) do
  fall("Zellensensor am Empfängerakku zählt nicht zum Antriebsakku, " .. lay, function()
    for _, vorn in ipairs({ true, false }) do
      neu(lay) local a, r = zellen(6, 3.6), zellen(2, 4.15)
      local w = start(lay, vorn and { zellen = a, zellen2 = r } or { zellen = r, zellen2 = a }) lauf(w, 20)
      nah(w.D.packVoltage.x, 21.6, 0.01, "Gesamtspannung") nah(w.D.cellVoltage.x, 3.6, 0.001, "Zelle") assert(w.D.batteryPct.x < 15, "Akku % " .. tostring(w.D.batteryPct.x))
      stell(r, 3.3) lauf(w, 5) nah(w.D.cellVoltage.x, 3.6, 0.001, "leerer Empfängerakku ist keine Antriebszelle")
    end
  end)
end
fall("Zwei Sensoren in einer Reihe: 2 × 6S = 12S", function()
  neu("zellen") local a, b = zellen(6, 3.9), zellen(6, 3.8) local w = start("zellen", { zellen = a, zellen2 = b }) lauf(w, 10)
  nah(w.D.packVoltage.x, 46.2, 0.01, "Gesamtspannung") nah(w.D.cellVoltage.x, 3.8, 0.001, "tiefste Zelle")
end)
fall("Zellenzahl stimmt nicht: lieber Strich als 100 %", function()
  neu("zellen") local u = H.q("VFAS", 0x0210, 1, UNIT_VOLT) u.x = 14.8 local w = start("zellen", { uGes = u, zellenzahl = 3 }) lauf(w, 25)
  gleich(w.D.batteryPct.x, nil, "Akku %") assert(w.meldung and w.meldung.t:find("Zellenzahl"), "Leiste: " .. tostring(w.meldung and w.meldung.t))
end)
local function motor(mit)
  neu("gas") local r = H.q("RPM", 0x0500, 1, UNIT_RPM) r.x = 0 local s = H.q("Fluss", 0x5200, 1, UNIT_MILLILITER_PER_MINUTE) s.x = 0
  local w = start("gas", { rpm = r, fluss = s, mlImp = mit }) lauf(w, 5) r.x, s.x = 6000, 60 return w, r, s
end
fall("Durchfluss: eine Empfangslücke zählt mit", function()
  local w = motor() lauf(w, 60) local vor = w.gs.ml H.tele.an, H.tele.x = false, 0 lauf(w, 30) H.tele.an, H.tele.x = true, 1 lauf(w, 10) nah(w.gs.ml - vor, 40, 3, "ml in 40 s")
end)
fall("Kraftstoffsensor fällt im Lauf aus", function()
  local w, r, s = motor() lauf(w, 30) gleich(toene.kraftstoff_weg, nil, "mit Sensor") s.an = false lauf(w, 20)
  assert(w.meldung and w.meldung.t:find("Kraftstoffsensor"), "Leiste: " .. tostring(w.meldung and w.meldung.t)) assert(toene.kraftstoff_weg, "Ansage")
end)
fall("Verbrenner: «Tank voll» steht auch im Widget-Menü", function()
  local w = motor() lauf(w, 60) assert(w.D.fuelPct.x < 95, "verbraucht") local m = H.menue(w) assert(m("Tank"), "Zeile Tank")
end)
fall("900 MHz: VFR kommt lange nach RSSI", function()
  neu("band") local function e(n, id, b, x) local q = H.q(n, id, 24, UNIT_PERCENT) q.x = x q.band = function() return b end H.liste[#H.liste + 1] = q return q end
  local w = start("band") w.autoOffen = true e("RSSI", 0xF101, 0, 80) lauf(w, 20) e("VFR", 0xF010, 0, 30) lauf(w, 20) e("RSSI 900M", 0xF101, 1, 80) lauf(w, 30) local v = e("VFR 900M", 0xF010, 1, 96) lauf(w, 60) gleich(w.cfg.vfr2, v, "VFR 900 MHz")
end)
fall("Verbrauch, auf Ah gestellt, ist Verbrauch und nicht Akku %", function()
  neu("sechs") local q = H.q("Fuel", 0x0600, 1, UNIT_AMPERE_HOUR or 299) q.x = 1.5 H.liste = { q } local w = start("sechs") w.autoOffen = true lauf(w, 40)
  if UNIT_AMPERE_HOUR then gleich(w.cfg.mah, q, "mAh") gleich(w.cfg.proz, nil, "Akku %") end
end)
fall("Derselbe Sensor von Hand in zwei Feldern bleibt nach dem Neustart", function()
  neu("heli") local r = H.q("RPM", 0x0500, 1, UNIT_RPM) r.x = 1500 H.liste = { r } local w = start("heli", { rpm = r, kopf = r }) w.selbst = {} lauf(w, 20) H.menue(w)("Kopfdrehzahl").setze(r) lauf(w, 20)
  H.aus() w = start("heli") lauf(w, 40) gleich(w.cfg.rpm, r, "Drehzahl") gleich(w.cfg.kopf, r, "Kopfdrehzahl")
end)
-- ===== Runde 2, 26.12.2026 =====
local function elektro(n, volt, cfg)                -- Spannung, Strom und mAh eines Akkus mit n Zellen
  neu("sechs") local u, i, m = H.q("VFAS", 0x0210, 1, UNIT_VOLT), H.q("A", 0x0200, 1, UNIT_AMPERE), H.q("mAh", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR)
  u.x, i.x, m.x = n * volt, 0, 0 cfg.uGes, cfg.strom, cfg.mah = u, i, m return start("sechs", cfg), u, i, m
end
fall("Falsche Zellenzahl: Ansage, und unter Last wird sie nicht plötzlich richtig", function()
  local w, u, i = elektro(4, 4.2, { zellenzahl = 3 }) lauf(w, 40) gleich(toene.zellenzahl, 3, "Ansagen") gleich(w.D.batteryPct.x, nil, "Akku %")
  u.x, i.x = 4 * 3.2, 40 lauf(w, 10) gleich(w.D.batteryPct.x, nil, "Akku % unter Last") assert(w.meldung.t:find("Zellenzahl"), w.meldung.t)
  w, u = elektro(6, 3.75, { zellenzahl = 5 }) lauf(w, 20) gleich(w.D.batteryPct.x, nil, "6S mit 30 %, 5S gestellt")
  w, u = elektro(6, 4.23, { zellenzahl = 6 }) lauf(w, 20) assert(w.D.batteryPct.x > 95 and not toene.zellenzahl, "voller Akku, richtig gestellt")
end)
fall("Falsche Akkuart mit Zellensensor", function()
  neu("zellen") local w = start("zellen", { zellen = zellen(6, 4.1), akkuart = 3 }) lauf(w, 20) gleich(w.D.batteryPct.x, nil, "Akku %") assert(w.meldung.t:find("Akkuart"), w.meldung.t) nah(w.D.cellVoltage.x, 4.1, 0.001, "Zelle bleibt")
end)
fall("Empfängerakku am zweiten Zellensensor steckt zuerst", function()
  neu("sechs") local a, r, i, m = zellen(6, 3.85), zellen(2, 4.15), H.q("A", 0x0200, 1, UNIT_AMPERE), H.q("mAh", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR) i.x, m.x, a.an = 0, 0, false
  local w = start("sechs", { zellen = a, zellen2 = r, strom = i, mah = m, kapaz = 3000 }) lauf(w, 20) a.an = true lauf(w, 8) assert(w.D.batteryPct.x < 70, "Akku % " .. tostring(w.D.batteryPct.x))
end)
fall("Regler-Telemetrie fällt im Flug aus, der Empfang bleibt", function()
  local w, u, i, m = elektro(6, 4.0, { zellenzahl = 6 }) lauf(w, 10) i.x = 30 lauf(w, 20, function(t) m.x = t * 8 end) gleich(toene.akkudaten_weg, nil, "vorher")
  u.an, i.an, m.an = false, false, false lauf(w, 20) assert(toene.akkudaten_weg, "Ansage") assert(w.meldung.t:find("Akkudaten"), w.meldung.t)
end)
fall("Drehzahl und Kraftstoff fallen zusammen aus", function()
  local w, r, s = motor() lauf(w, 30) r.an, s.an = false, false lauf(w, 20) assert(toene.kraftstoff_weg, "Ansage") gleich(w.D.fuelPct.x, nil, "Tank")
  w, r, s = motor() lauf(w, 30) r.x, s.x = 0, 0 lauf(w, 10) r.an, s.an = false, false lauf(w, 30) gleich(toene.kraftstoff_weg, nil, "Motor abgestellt")
end)
fall("RSSI-Grenze in dBm aus 0.4.0 gilt nach dem Update gleich", function()
  for _, dbm in ipairs({ true, false }) do
    neu("band") local q = H.q("RSSI", 0xF101, 24, UNIT_DB or 1) q.x = dbm and -70 or 80
    H.dateien["daten/a.txt"] = "# 2\nlayout=band\ngr_band=signalDb:1u=45>35;signalDb:au=40>30\nsuch=1\nende=1\n"
    local w = start("band", { rssi = q }) lauf(w, 10)
    for _ = 1, 2 do local z = H.menue(w)("Empfang (RSSI) Warnung <") gleich(z.hole(), dbm and -85 or 35, "Grenze im Menü") lauf(w, 5) end
    if dbm then q.x = -84 lauf(w, 8) gleich(w.meld.signalDb and w.meld.signalDb.s or 0, 0, "-84 dBm") q.x = -87 lauf(w, 8) gleich(w.meld.signalDb.s, 1, "-87 dBm") end
    assert(H.dateien["daten/a.txt"]:find("gr_ab=140"), "Marke in der Datei")
  end
end)
fall("Kopfdrehzahl von Hand auf denselben Sensor: die Drehzahl behält ihn", function()
  neu("heli") local r = H.q("RPM", 0x5100, 1, UNIT_RPM) r.x = 1500 H.liste = { r } local w = start("heli") w.autoOffen = true lauf(w, 40) gleich(w.cfg.rpm, r, "Suche")
  H.menue(w)("Kopfdrehzahl").setze(r) lauf(w, 10) w.suche = "menue" lauf(w, 20) gleich(w.cfg.rpm, r, "nach «Suchen»") gleich(w.cfg.kopf, r, "Kopfdrehzahl")
end)
fall("RSSI: eine 0 am Anfang entscheidet nichts", function()
  neu("band") local q = H.q("RSSI", 0xF101, 24, UNIT_DB or 1) q.x = 0
  H.dateien["daten/a.txt"] = "# 2\nlayout=band\ngr_band=signalDb:1u=45>35;signalDb:au=40>30\nsuch=1\nende=1\n"
  local w = start("band", { rssi = q }) lauf(w, 3) q.x = -80 lauf(w, 6) gleich(H.menue(w)("Empfang (RSSI) Warnung <").hole(), -85, "Grenze im Menü")
end)
fall("Etwas zu hoher Spannungswert ist noch keine falsche Zellenzahl", function()
  for typ, voll in ipairs({ 4.2, 4.35, 3.6, 4.2, 1.5 }) do
    neu("zellen") local u = H.q("VFAS", 0x0210, 1, UNIT_VOLT) u.x = voll * 1.04 * 6 local w = start("zellen", { uGes = u, zellenzahl = 6, akkuart = typ }) lauf(w, 20) assert(w.D.batteryPct.x, "Akkuart " .. typ)
  end
end)
fall("Falscher Akku, dann der richtige: Akku % kommt wieder", function()
  for _, pause in ipairs({ 5, 20 }) do
    local w, u, i, m = elektro(4, 4.2, { zellenzahl = 3 }) lauf(w, 12) gleich(w.D.batteryPct.x, nil, "4S am 3S-Modell") u.an, i.an, m.an = false, false, false lauf(w, pause) u.an, i.an, m.an, u.x = true, true, true, 12.6 lauf(w, 12) assert((w.D.batteryPct.x or 0) > 95, "Akku % " .. tostring(w.D.batteryPct.x))
  end
  local w, u, i, m = elektro(3, 4.2, { zellenzahl = 3 }) lauf(w, 10) i.x = 20 lauf(w, 10, function(t) m.x = t * 10 end) i.x = 0 lauf(w, 5) u.an = false lauf(w, 10) u.an, u.x = true, 14.4 lauf(w, 12) gleich(w.D.batteryPct.x, nil, "4S mit 3,6 V je Zelle: der Startwert gilt nicht mehr")
end)
fall("Falsche Zellenzahl: ein Aussetzer im Flug hebt den Strich nicht auf", function()
  local w, u, i, m = elektro(6, 4.2, { zellenzahl = 5 }) lauf(w, 12) i.x = 20 lauf(w, 10, function(t) m.x = t * 5 end) i.x = 0 lauf(w, 6) u.an = false lauf(w, 5) u.an, u.x = true, 21.5 lauf(w, 15) gleich(w.D.batteryPct.x, nil, "Akku %")
  neu("zellen") u = H.q("VFAS", 0x0210, 1, UNIT_VOLT) u.x = 25.2 w = start("zellen", { uGes = u, zellenzahl = 5 }) lauf(w, 12) u.an = false lauf(w, 5) u.an, u.x = true, 21.5 lauf(w, 15) gleich(w.D.batteryPct.x, nil, "Akku %, nur Spannung")
end)
fall("Nur Spannung: der richtige Akku nach dem falschen gilt wieder, ein Aussetzer im Flug nicht", function()
  for _, x in ipairs({ { 3, 16.8, 12.6, true }, { 3, 16.8, 11.5, true }, { 5, 25.2, 21, true }, { 11, 50.4, 46.2, true }, { 5, 24, 21.2, false }, { 11, 49.2, 43.2, false }, { 3, 16.8, 12.6, false, 0.3 } }) do
    neu("zellen") local u = H.q("VFAS", 0x0210, 1, UNIT_VOLT) u.x = x[2] local w = start("zellen", { uGes = u, zellenzahl = x[1] }) lauf(w, 12) u.an = false lauf(w, 6) u.an, u.x = true, x[3]
    lauf(w, 25, function(t) u.x = x[3] - (x[5] and t % 2 < 1 and x[5] or 0) end) gleich(w.D.batteryPct.x ~= nil, x[4], x[1] .. "S, " .. x[2] .. " -> " .. x[3])
  end
end)
fall("RSSI: das zweite Band kommt erst spät", function()
  neu("band") local q, r = H.q("RSSI", 0xF101, 24, UNIT_DB or 1), H.q("RSSI 900", 0xF101, 25, UNIT_DB or 1) q.x, r.x = -80, 0
  H.dateien["daten/a.txt"] = "# 2\nlayout=band\ngr_band=signalDb:1u=45>35\nsuch=1\nende=1\n"
  local w = start("band", { rssi = q, rssi2 = r }) for _, x in ipairs({ 0, -90 }) do r.x = x lauf(w, 30) gleich(H.dateien["daten/a.txt"]:match("gr_band=([^\n]*)"), "signalDb:1u=45>55", "Grenze rückt genau einmal nach") end
end)
fall("Zündung aus, ECU und Kraftstoffsensor stromlos: kein Alarm", function()
  local w, r, s = motor() lauf(w, 30) r.x = 1800 lauf(w, 5) r.an, s.an = false, false r.x, s.x = 0, 0 lauf(w, 60) gleich(toene.kraftstoff_weg, nil, "Ansage")
end)
fall("Rest in Ah ist kein Akku %", function()
  neu("sechs") if not UNIT_AMPERE_HOUR then return end local q = H.q("Remaining", nil, 1, UNIT_AMPERE_HOUR) q.x = 1.5 H.liste = { q } local w = start("sechs") w.autoOffen = true lauf(w, 40) gleich(w.cfg.proz, nil, "Akku %")
end)
-- ===== Runde 3, 26.12.2026: Akku =====
fall("Zwei Sensoren mit je der angegebenen Zellenzahl: parallel, nicht in Reihe", function()
  neu("sechs") local w = start("sechs", { zellen = zellen(6, 3.9), zellen2 = zellen(6, 3.8) }) lauf(w, 10) nah(w.D.packVoltage.x, 23.1, 0.01, "Gesamtspannung") nah(w.D.cellVoltage.x, 3.8, 0.001, "tiefste Zelle")
end)
fall("Nur der Empfängerakku steckt: kein Alarm, seine Werte bleiben nicht in Min", function()
  for _, lay in ipairs({ "sechs", "zellen" }) do
    neu(lay) local a, r = zellen(6, 4.1), zellen(2, 3.3) a.an = false local w = start(lay, { zellen = a, zellen2 = r }) lauf(w, 20) if lay == "sechs" then gleich(toene.zelle_tief, nil, "Ansage") end
    a.an = true lauf(w, 10) nah(w.D.cellVoltage.m.min, 4.1, 0.001, "Min Zelle") nah(w.D.packVoltage.m.min, 24.6, 0.01, "Min Gesamtspannung")
  end
end)
fall("«Akku % aus: Verbrauch»: ein später mAh-Sensor wird noch zugewiesen", function()
  neu("zellen") local u, i, m = H.q("VFAS", 0x0210, 1, UNIT_VOLT), H.q("Current", 0x0200, 1, UNIT_AMPERE), H.q("ESC Cons", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR) function m:subId() return 1 end u.x, i.x, m.x = 24.6, 0, 0 H.liste = { u, i }
  local w = start("zellen", { uGes = u, strom = i, zellenzahl = 6, prozArt = 3, kapaz = 2000 }) w.autoOffen = true lauf(w, 20) gleich(w.D.batteryPct.x, nil, "ohne Zähler") H.liste = { u, i, m } lauf(w, 60) gleich(w.cfg.mah, m, "mAh") assert(w.D.batteryPct.x, "Akku %")
end)
fall("mAh: ein kurzer Ausreisser bleibt nicht im Verbrauch, ein Neustart des Reglers schon", function()
  local w, u, i, m = elektro(6, 4.0, { zellenzahl = 6, kapaz = 5000 }) lauf(w, 10) i.x = 40 lauf(w, 30, function(t) m.x = math.floor(t * 11) end)
  m.x = m.x + 150 lauf(w, 0.5) m.x = m.x - 150 lauf(w, 5) nah(w.D.usedMah.x, 330, 1, "nach dem Ausreisser") m.x = 0 lauf(w, 5, function(t) m.x = math.floor(t * 11) end) nah(w.D.usedMah.x, 385, 12, "nach dem Neustart")
end)
fall("Zähler, der nie auf 0 geht: 600 Ah sind noch ein Wert", function()
  local w, u, i, m = elektro(6, 4.0, { zellenzahl = 6 }) m.x = 600000 lauf(w, 10) nah(w.D.usedMah.x, 600000, 1, "Verbraucht")
end)
fall("LiFe und NiMH: fast leere Ruhespannung gilt auch am Boden, nach der Erholung höchstens der gezählte Stand", function()
  for _, x in ipairs({ { 3, 3.35, 3.05, 3.32 }, { 5, 1.36, 1.10, 1.30 } }) do
    local w, u, i, m = elektro(6, x[2], { zellenzahl = 6, akkuart = x[1], kapaz = 3000 }) lauf(w, 10) i.x = 40 lauf(w, 100, function(t) m.x = math.floor(t * 15) end) local vor = w.D.batteryPct.x
    i.x, u.x = 0, x[3] * 6 lauf(w, 30) assert(w.D.batteryPct.x < 15, "am Boden " .. tostring(w.D.batteryPct.x)) u.x = x[4] * 6 lauf(w, 20) assert(w.D.batteryPct.x <= vor + 0.5, "erholt " .. tostring(w.D.batteryPct.x))
  end
end)
io.write(schlecht == 0 and "gut " .. zahl .. "\n" or schlecht .. " falsch\n")
