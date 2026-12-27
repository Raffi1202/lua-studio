-- Am PC gewählte Sensoren («wahl/<Layout>_<Modell>.txt»): einmal übernehmen, danach geht die Funke vor. Aufruf: lua wahl.lua <luabuild> <Elektro-Layout>
local W = dofile((arg[0]:gsub("[^/]*$", "")) .. "welt.lua")(arg[1])
local fehl, fs = 0, W.fs
local function pr(n, ist, soll) if tostring(ist) ~= tostring(soll) then fehl = fehl + 1 io.write("FALSCH ", n, ": ", tostring(ist), " soll ", tostring(soll), "\n") end end
local q
local function neu(plaetze, namen)
  for k in pairs(fs) do fs[k] = nil end
  fs["layouts/lb-1.lua"], fs["layouts/lb-2.lua"] = arg[2], arg[2]
  W.modelle, W.name, W.op, W.log = {}, "m", nil, {} W.H.meldungen = W.log W.H.tele.x = 1
  for _, n in ipairs(namen or { "m" }) do
    local p = {} for i = 1, plaetze or 1 do p[i] = { speicher = {} } end
    W.neuesModell(n, p) fs["/models/" .. n .. ".bin"] = "x"
    W.name = n
    q = { u = W.sensor("ESC voltage", 0x0B50, 1, UNIT_VOLT, 23.9), i = W.sensor("ESC current", 0x0B50, 1, UNIT_AMPERE, 0, 1), m = W.sensor("ESC consumption", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 1200, 1),
      h = W.sensor("Altitude", 0x0100, 2, UNIT_METER, 0), v = W.sensor("RX VFR", 0xF010, 24, UNIT_PERCENT, 100), i2 = W.sensor("Strom 2", 0x0200, 5, UNIT_AMPERE, 3), u2 = W.sensor("Spannung 2", 0x0210, 5, UNIT_VOLT, 22) }
    q.b = W.sensor("Berechnet", nil, nil, UNIT_AMPERE, 7) q.b.appId = nil
  end
  W.name = "m"
end
local function wahl(st, zeilen, lay, mod) fs["wahl/" .. (lay or "lb-1") .. "_" .. (mod or "m") .. ".txt"] = "# 1\nstempel=" .. st .. "\n" .. zeilen .. "ende=1\n" end
local function waehle(i, nr) W.menue(i)("Layout").setze(nr) end
local function s(f, i) local x = W.ws[i or 1].w.cfg[f] return x and x.n or nil end
local function gut() for _, m in ipairs(W.log) do if m:find("Fehler") or m:find("error") then pr("Meldung", m, nil) end end end

-- ohne Datei: das Lua sucht wie bisher
neu() W.start("m") waehle(1, 1) W.lauf(20) pr("ohne Datei", s("strom"), "ESC current") pr("ohne Stempel", (fs["daten/m.txt"] or ""):find("st1="), nil)
-- vor dem ersten Laden gewählt: gilt, der Rest wird gesucht
neu() wahl("aa1", "strom=512:5:0:-1\nuGes=528:5:0:-1\nhoehe=-\n") local ken = nil
W.start("m") do local k = W.modelle.m.sensoren[6] ken = k end
waehle(1, 1) W.lauf(20) W.schreibe()
local kk = (fs["daten/m.txt"] or ""):match("i1_strom=([^\n]+)") or (fs["daten/m.txt"] or ""):match("strom=(%d[^\n]+)")
pr("Kennung", kk, "512:5:0:-1")
pr("Strom", s("strom"), "Strom 2") pr("Spannung", s("uGes"), "Spannung 2") pr("Höhe leer", s("hoehe"), nil) pr("mAh gesucht", s("mah"), "ESC consumption") gut()
pr("Stempel", (fs["daten/m.txt"] or ""):find("st1?=aa1") ~= nil, true)
-- auf der Funke geändert: bleibt nach dem Neustart, obwohl die Datei noch da ist
do local z = nil for _, n in ipairs({ "strom" }) do z = W.ws[1].w end z.cfg.strom, z.ids.strom, z.idVor.strom, z.selbst.strom = q.i, nil, nil, nil z.dateiOffen = true model.dirty() end
W.lauf(8) W.start("m") W.lauf(20) pr("Funke geht vor", s("strom"), "ESC current") pr("Höhe bleibt leer", s("hoehe"), nil) pr("Spannung bleibt", s("uGes"), "Spannung 2")
-- neue Wahl am PC: neuer Stempel, gilt wieder; «auto» gibt frei
wahl("bb2", "strom=512:5:0:-1\nuGes=auto\nhoehe=auto\n") W.start("m") W.lauf(30) pr("neue Wahl", s("strom"), "Strom 2") pr("wieder selbst", s("uGes"), "ESC voltage") pr("Höhe wieder", s("hoehe"), "Altitude") gut()
W.start("m") W.lauf(12) pr("nach Neustart", s("strom"), "Strom 2")
-- berechneter Sensor: über den Namen
wahl("cc3", "strom=n:Berechnet\n") W.start("m") W.lauf(12) pr("berechnet", s("strom"), "Berechnet") W.lauf(4) W.start("m") W.lauf(12)
-- unbekannte Felder, halbe Datei, fremdes Format: nichts
wahl("dd4", "boese=1:2:3:4\nstrom=quatsch\n") W.start("m") W.lauf(12) gut()
fs["wahl/lb-1_m.txt"] = "# 1\nstempel=ee5\nstrom=2896:1:1:-1\n" W.start("m") W.lauf(12) pr("halbe Datei", W.ws[1].w.saetze[1].st:find("ee5"), nil)
fs["wahl/lb-1_m.txt"] = "# 2\nstempel=ee6\nstrom=2896:1:1:-1\nende=1\n" W.start("m") W.lauf(12) pr("fremdes Format", W.ws[1].w.saetze[1].st:find("ee6"), nil) gut()
-- zwei Widgets, zwei Layouts: jedes seine Datei; das zweite wechselt später
neu(2) wahl("a1", "strom=512:5:0:-1\n") wahl("a2", "strom=2896:1:1:-1\n", "lb-2") W.start("m") waehle(1, 1) W.lauf(1) waehle(2, 2) W.lauf(25) pr("Widget 1", s("strom", 1), "Strom 2") pr("Widget 2", s("strom", 2), "ESC current")
W.start("m") W.lauf(15) pr("Widget 1 danach", s("strom", 1), "Strom 2") pr("Widget 2 danach", s("strom", 2), "ESC current") gut()
-- anderes Modell: die Datei gilt dort nicht
neu(1, { "a", "m" }) wahl("m1", "strom=512:5:0:-1\n", "lb-1", "a") W.start("m") waehle(1, 1) W.lauf(20) pr("anderes Modell", s("strom"), "ESC current") W.wechsel("a") waehle(1, 1) W.lauf(20) pr("gemeintes Modell", s("strom"), "Strom 2") gut()
-- Sensor noch nicht da: das Feld wartet nicht leer, der gewählte kommt, sobald Ethos ihn findet
neu() local weg = table.remove(W.modelle.m.sensoren, 6) wahl("w1", "strom=512:5:0:-1\n") W.start("m") waehle(1, 1) W.lauf(30) pr("Vertretung", s("strom"), "ESC current") table.insert(W.modelle.m.sensoren, weg) W.lauf(30) pr("gewählter da", s("strom"), "Strom 2") gut()
io.write(fehl == 0 and "gut\n" or fehl .. " falsch\n")
