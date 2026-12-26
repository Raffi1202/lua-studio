-- Modell verschoben, geklont, gelöschter Klon, Karte klemmt, Strom weg: Einstellungen und Flugliste. Aufruf: lua umzug.lua <luabuild> <Layout mit Akku und Flugliste>
local W = dofile((arg[0]:gsub("[^/]*$", "")) .. "welt.lua")(arg[1])
local out = function(...) io.stdout:write(table.concat({ ... }, " "), "\n") end
local U = { lay = function() return arg[2] end }
local AKKU = "Akku und Motor dieses Modells/"
local function waehle(i, nr) local z = W.menue(i)("Layout") z.setze(nr) end
local q
local function sens() q = { u = W.sensor("ESC voltage", 0x0B50, 1, UNIT_VOLT, 23.9), i = W.sensor("ESC current", 0x0B50, 1, UNIT_AMPERE, 0, 1), m = W.sensor("ESC consumption", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 1200, 1), h = W.sensor("Altitude", 0x0100, 2, UNIT_METER, 0), v = W.sensor("RX VFR", 0xF010, 24, UNIT_PERCENT, 100), x = W.sensor("Strom 2", 0x0200, 5, UNIT_AMPERE, 3) } return q end
local function neu(n, ...) local l = { ... } for k in pairs(W.fs) do W.fs[k] = nil end for i, x in ipairs(l) do W.fs["layouts/lb-" .. i .. ".lua"] = U.lay(x) end W.modelle = {} W.name = "m" local p = {} for i = 1, n do p[i] = { speicher = {} } end W.neuesModell("m", p) W.H.tele.x = 1 W.op = nil W.log = {} W.H.meldungen = W.log end
local F = {}
local fehl = 0
local function pr(n, ist, soll) local g = tostring(ist) == tostring(soll) if not g then fehl = fehl + 1 end if not g then out("FALSCH", n, tostring(ist), "soll " .. tostring(soll)) end end
local fs = W.fs
local KAP = AKKU .. "Kapazität (0 = wie im Builder)"
local function kap(i) return W.menue(i or 1)(KAP).hole() end
local function nFl(i) local w = W.ws[i or 1].w return w.fl and #w.fl.liste or "-" end
local function kopie(a, b)                          -- Ethos klont: Modell samt Widget-Speicher
  local n = { sensoren = W.modelle[a].sensoren, timer = {}, phasen = {}, plaetze = {} }
  for i, p in ipairs(W.modelle[a].plaetze) do local s = {} for k, v in pairs(p.speicher) do s[k] = v end n.plaetze[i] = { speicher = s } end
  W.modelle[b] = n fs["/models/" .. b .. ".bin"] = "x"
end
local function verschiebe(a, b) kopie(a, b) W.modelle[a] = nil fs["/models/" .. a .. ".bin"] = nil end
local function start(n)
  neu(n, "elektro", "elektro") fs["/models/m.bin"] = "x"
  fs["daten/m.txt"] = "# 2\nlayout=lb-1\nkapaz=0\nsuch=0\nd_fluege=2\nende=1\n"
  fs["daten/m-fluege.txt"] = "# 2\nn=1;date.last=1.1.;clock.last=10:00\nn=2;date.last=1.1.;clock.last=11:00\nende=1\n"
  W.start("m") sens() for i = 1, n do waehle(i, i) end W.lauf(12) W.menue(1)(KAP).setze(2200) W.lauf(8)
end
local function zaehler() return W.ws[1].w.dauer.fluege end
for n = 1, 2 do
  start(n) pr("vorher", kap(), 2200) pr("Flüge", nFl(), 2)
  W.schreibe() verschiebe("m", "Segler/m") W.wechsel("Segler/m") W.lauf(6)
  for i = 1, n do pr("Kapazität " .. i, kap(i), 2200) pr("Flüge " .. i, nFl(i), 2) pr("Layout", W.ws[i].w.layout, "lb-" .. i) end pr("Zähler", zaehler(), 2)
  pr("listeVon weg", (fs["daten/Segler_m.txt"] or ""):find("listeVon=") == nil, true)
  W.menue(1)(KAP).setze(2500) W.lauf(1) W.start() W.lauf(6) pr("nach Neustart", kap(), 2500) pr("Flüge", nFl(), 2)
  W.schreibe() W.lauf(8) pr("Marke weg", (fs["daten/Segler_m.txt"]):find("herkunft=") == nil, true)
  W.start() W.lauf(6) pr("nochmals", kap(), 2500) pr("Flüge", nFl(), 2)
  verschiebe("Segler/m", "m") W.wechsel("m") W.lauf(8) pr("zurück", kap(), 2500) pr("Flüge", nFl(), 2)
  W.menue(1)(KAP).setze(2700) W.lauf(8) verschiebe("m", "Segler/m") W.wechsel("Segler/m") W.lauf(8) pr("wieder hin", kap(), 2700)
  verschiebe("Segler/m", "Jet/m") W.wechsel("Jet/m") verschiebe("Jet/m", "Heli/m") W.wechsel("Heli/m") W.lauf(8) pr("zweimal schnell", kap(), 2700) pr("Flüge", nFl(), 2)
end
for n = 1, 2 do
  start(n) W.schreibe() kopie("m", "m1") W.wechsel("m1") W.lauf(6)
  pr("Kapazität", kap(), 2200) pr("Flüge", nFl(), 0) pr("Zähler", zaehler() or 0, 0) W.menue(1)(KAP).setze(1111) W.lauf(8)
  W.start() W.lauf(8) pr("Neustart", kap(), 1111) pr("Flüge", nFl(), 0)
  W.wechsel("m") W.lauf(6) pr("Original", kap(), 2200) pr("Flüge", nFl(), 2)
  fs["daten/m1-fluege.txt"] = "# 2\nn=1;date.last=1.1.;clock.last=10:00\nende=1\n"
  W.modelle.m1 = nil fs["/models/m1.bin"] = nil W.schreibe() kopie("m", "m1") W.wechsel("m1") W.lauf(8) pr("Klon nach gelöschtem Klon", kap(), 2200) pr("Flüge", nFl(), 0)
  W.start() W.lauf(6) pr("Flüge nach Neustart", nFl(), 0)
end
start(1) W.schreibe() verschiebe("m", "Segler/m")
W.op = function(a, p) if a == "lies" and p:find("^daten/") then return "fehler" end end
W.wechsel("Segler/m") W.lauf(6) W.schreibe() pr("Pfad im Speicher bleibt", W.ws[1].platz.speicher.lay, "=lb-1|1|m")
W.op = nil W.lauf(20) pr("Kapazität", kap(), 2200) pr("Flüge", nFl(), 2) W.start() W.lauf(8) pr("Neustart", kap(), 2200) pr("Flüge", nFl(), 2)
start(1) W.schreibe() verschiebe("m", "Segler/m")
W.op = function(a, p) if a == "lies" and p:find("^daten/") then return "fehler" end end
W.wechsel("Segler/m") W.lauf(3) W.menue(1)(KAP).setze(3300) W.lauf(3) W.op = nil W.lauf(20) pr("Kapazität", kap(), 3300) pr("Flüge", nFl(), 2)
start(1) W.schreibe() W.modelle.m.plaetze[1].speicher.lay = "=lb-1" W.start() W.lauf(6) pr("Kapazität", kap(), 2200) pr("Layout", W.ws[1].w.layout, "lb-1")
start(1) W.schreibe() fs["daten/m.txt"] = nil fs["daten/m-fluege.txt"] = nil verschiebe("m", "x") W.wechsel("x") W.lauf(8) pr("Kapazität", kap(), 0)
for _, klon in ipairs({ false, true }) do for n = 1, 2 do for k = n, 60, 4 do
  start(n) W.schreibe() if klon then kopie("m", "z/m") else verschiebe("m", "z/m") end
  local i = 0 W.op = function() i = i + 1 if i == k then error("STROM") end end
  local ok = pcall(function() W.wechsel("z/m") W.lauf(4) end)
  -- was pcall im Lua schluckt, gilt trotzdem als Stromausfall an dieser Stelle
  W.op = nil W.start("z/m") W.lauf(6)
  if kap() ~= 2200 or nFl() ~= (klon and 0 or 2) then fehl = fehl + 1 out("FALSCH", tostring(klon), n, k, tostring(kap()), tostring(nFl())) end
  W.start() W.lauf(6) if kap() ~= 2200 or nFl() ~= (klon and 0 or 2) then fehl = fehl + 1 out("FALSCH2", tostring(klon), n, k, tostring(kap()), tostring(nFl())) end
end end end
for _, klon in ipairs({ false, true }) do for k = 0, 80, 4 do
  start(2) W.schreibe() if klon then kopie("m", "z/m") else verschiebe("m", "z/m") end
  W.wechsel("z/m") W.lauf(k * 0.05) W.start() W.lauf(6)
  if kap() ~= 2200 or nFl(2) ~= (klon and 0 or 2) then fehl = fehl + 1 out("FALSCH", tostring(klon), k, tostring(kap()), tostring(nFl())) end
end end
-- Nach einem Update fehlt der Pfad im Speicher von Ethos: er kommt von selbst hinein, ohne dass jemand etwas ändert
start(1) W.schreibe() W.modelle.m.plaetze[1].speicher.lay = "=lb-1" W.start() W.lauf(4) verschiebe("m", "Segler/m") W.wechsel("Segler/m") W.lauf(8) pr("Update, dann verschoben", kap(), 2200) pr("Flüge", nFl(), 2)
-- Fertig umgezogen: am alten Ort bleibt nichts liegen, ein Klon lässt das Original stehen
start(1) W.schreibe() verschiebe("m", "Segler/m") W.wechsel("Segler/m") W.lauf(6) W.schreibe() W.lauf(12) pr("alte Datei weg", fs["daten/m.txt"], nil) pr("für Klone aufgehoben", (fs["daten/m-weg.txt"] or ""):find("kapaz=2200") ~= nil, true) pr("alte Liste weg", fs["daten/m-fluege.txt"], nil) pr("Kapazität", kap(), 2200) pr("Flüge", nFl(), 2) W.start() W.lauf(8) pr("Neustart", kap(), 2200) pr("Flüge", nFl(), 2)
start(1) W.schreibe() kopie("m", "m1") W.wechsel("m1") W.lauf(6) W.schreibe() W.lauf(12) pr("Original bleibt", (fs["daten/m.txt"] or ""):find("kapaz=2200") ~= nil, true) pr("seine Liste", (fs["daten/m-fluege.txt"] or ""):find("n=2;") ~= nil, true)
-- Klon vom Klon: jeder nimmt den Stand seines Vorgängers mit
start(1) W.schreibe() kopie("m", "k1") W.wechsel("k1") W.lauf(8) W.menue(1)(KAP).setze(1111) W.lauf(3) W.schreibe() kopie("k1", "k2") W.wechsel("k2") W.lauf(8) pr("Klon vom Klon", kap(), 1111) W.menue(1)(KAP).setze(1222) W.lauf(3) W.schreibe() kopie("k2", "k3") W.wechsel("k3") W.lauf(8) pr("dritter", kap(), 1222) W.wechsel("m") W.lauf(6) pr("Original", kap(), 2200)
-- Neues Modell mit dem Namen eines gelöschten: fragen
for _, neu in ipairs({ true, false }) do
  local d start(1) W.schreibe() form.openDialog = function(x) d = x return { close = function() end } end
  W.neuesModell("m", { { speicher = {} } }) W.start("m") sens() q.m.x = 0 W.lauf(6) pr("Frage", d and d.title, "Frühere Einstellungen?") pr("was", d and d.message:find("2200 mAh, 2 Flüge", 1, true) ~= nil, true)
  if d then d.buttons[neu and 1 or 2].action() end W.lauf(12) pr("Kapazität", kap(), neu and 0 or 2200) pr("Flüge", nFl(), neu and 0 or 2) pr("Zähler", zaehler() or 0, neu and 0 or 2)
  d = nil W.schreibe() W.start() W.lauf(10) pr("nach Neustart", kap(), neu and 0 or 2200) pr("Flüge", nFl(), neu and 0 or 2) pr("fragt nur einmal", d and d.title == "Frühere Einstellungen?" or false, false) form.openDialog = nil
end
-- «Neu beginnen»: der Knopf selbst tut fast nichts (Ethos bricht auch ihn nach 20'000 Befehlen ab), auch mit drei Widgets
for n = 1, 3 do
  local d start(n) W.schreibe() form.openDialog = function(x) d = x return { close = function() end } end
  local p = {} for i = 1, n do p[i] = { speicher = {} } end W.neuesModell("m", p) W.start("m") sens() q.m.x = 0 for i = 1, n do waehle(i, i % 2 + 1) end W.lauf(6)
  local b = 0 debug.sethook(function() b = b + 100 end, "", 100) d.buttons[1].action() debug.sethook() pr("Befehle im Knopf klein", b < 2000, true)
  W.lauf(15) for i = 1, n do pr("neu begonnen " .. i, kap(i), 0) pr("Flüge " .. i, nFl(i), 0) end form.openDialog = nil
end
-- Im Menü schon Gestelltes gehört zum neuen Modell
do
  local d start(1) W.schreibe() form.openDialog = function(x) d = x return { close = function() end } end
  W.neuesModell("m", { { speicher = {} } }) W.start("m") sens() q.m.x = 0 waehle(1, 1) W.menue(1)(KAP).setze(3300) W.lauf(6) pr("Frage", d and d.title, "Frühere Einstellungen?")
  d.buttons[1].action() W.lauf(12) pr("im Menü gestellt", kap(), 3300) pr("Flüge", nFl(), 0) W.schreibe() W.start() W.lauf(8) pr("Neustart", kap(), 3300) form.openDialog = nil
end
-- Das frühere Modell liegt ungeöffnet in einem anderen Ordner, unter seinem Namen beginnt ein neues: nichts geht verloren. Auch nicht, wenn das neue danach selbst umzieht
do
  local d start(1) W.schreibe() verschiebe("m", "Alt/m") form.openDialog = function(x) d = x return { close = function() end } end
  W.neuesModell("m", { { speicher = {} } }) fs["/models/m.bin"] = "x" W.start("m") sens() q.m.x = 0 waehle(1, 1) W.lauf(6) d.buttons[1].action() W.lauf(12) W.menue(1)(KAP).setze(900) W.lauf(8) W.schreibe() W.lauf(3)
  verschiebe("m", "Neu/m") W.wechsel("Neu/m") W.lauf(10) W.schreibe() W.lauf(6) pr("das neue zog um", kap(), 900) pr("Flüge", nFl(), 0)
  W.wechsel("Alt/m") W.lauf(10) W.schreibe() W.lauf(12) pr("das frühere", kap(), 2200) pr("Flüge", nFl(), 2) pr("nichts bleibt liegen", fs["daten/m-frueher.txt"] or fs["daten/m-frueher-fluege.txt"], nil)
  W.start() W.lauf(8) pr("Neustart", kap(), 2200) pr("Flüge", nFl(), 2) form.openDialog = nil
end
-- Klonen, dann zieht das Original um und wird zuerst geöffnet: Der Klon hat seine Einstellungen trotzdem
start(1) W.schreibe() kopie("m", "k") verschiebe("m", "Alt/m") W.wechsel("Alt/m") W.lauf(8) W.schreibe() W.lauf(12) pr("Original", kap(), 2200) pr("Flüge", nFl(), 2) W.wechsel("k") W.lauf(8) pr("Klon", kap(), 2200) pr("Flüge", nFl(), 0)
-- Strom weg an jeder Stelle, während ein anderes Modell auf den Platz eines ungeöffnet verschobenen zieht: beide behalten alles
for n = 1, 2 do for k = 1, 130, 3 do
  start(n) W.schreibe() kopie("m", "b") W.wechsel("b") W.lauf(8) W.menue(1)(KAP).setze(700) W.lauf(8) W.schreibe() W.lauf(3) verschiebe("m", "Alt/m") verschiebe("b", "m")
  local i, tot, vor = 0, false, {} W.op = function() i = i + 1 if i == k then tot = true for j, p in ipairs(W.modelle.m.plaetze) do vor[j] = {} for a, b in pairs(p.speicher) do vor[j][a] = b end end end if tot then return "fehler" end end
  W.wechsel("m") W.lauf(4) W.op = nil if tot then for j, p in ipairs(W.modelle.m.plaetze) do p.speicher = vor[j] end end
  W.start("m") W.lauf(8) W.schreibe() W.lauf(6) local a = kap() W.wechsel("Alt/m") W.lauf(8)
  if a ~= 700 or kap() ~= 2200 or nFl() ~= 2 then fehl = fehl + 1 out("FALSCH Strom weg", n, k, tostring(a), tostring(kap()), tostring(nFl())) end
end end
-- Die Frage ist noch offen und die Funke geht aus: Sie kommt wieder, bis sie beantwortet ist
do
  local d start(2) W.schreibe() form.openDialog = function(x) if x.title ~= "Frühere Einstellungen?" then return { close = function() end } end d = x W.H.offen = x x.seit = W.t return { close = function() W.H.offen = nil end } end
  W.neuesModell("m", { { speicher = {} }, { speicher = {} } }) W.start("m") sens() q.m.x = 0 waehle(1, 1) waehle(2, 2) W.lauf(6) pr("Frage", d and d.title, "Frühere Einstellungen?")
  W.schreibe() d = nil W.start() W.lauf(8) pr("Frage nach Neustart", d and d.title, "Frühere Einstellungen?") if d then W.H.offen = nil d.buttons[2].action() end W.lauf(8) W.schreibe() d = nil W.start() W.lauf(8) pr("beantwortet", d and d.title == "Frühere Einstellungen?" or false, false) pr("behalten", kap(), 2200) form.openDialog = nil W.H.offen = nil
end
-- Platztausch: m -> Jet/m, Segler/m -> m, und m wird zuerst geöffnet
start(1) W.schreibe() kopie("m", "Segler/m") W.wechsel("Segler/m") W.lauf(8) W.menue(1)(KAP).setze(900) W.lauf(8) W.schreibe() verschiebe("m", "Jet/m") verschiebe("Segler/m", "m")
W.wechsel("m") W.lauf(10) W.schreibe() W.lauf(8) pr("Tausch m", kap(), 900) W.wechsel("Jet/m") W.lauf(10) pr("Tausch Jet/m", kap(), 2200) pr("Flüge", nFl(), 2)
-- Karte beim ersten Öffnen nach dem Umzug schreibgeschützt: nach dem Neustart ist alles da
start(1) W.schreibe() verschiebe("m", "S/m") W.op = function(a) if a == "auf" or a == "schreib" or a == "um" or a == "weg" then return "fehler" end end W.wechsel("S/m") W.lauf(6) W.schreibe() W.lauf(3) W.op = nil W.start() W.lauf(12) pr("schreibgeschützt", kap(), 2200) pr("Flüge", nFl(), 2)
-- Karte beim Laden ganz weg (weder öffnen noch auflisten): nichts überschreiben
for nur = 1, 8 do start(1) W.schreibe() local i = 0 W.op = function(a, p) if a == "liste" or a == "lies" or a == "auf" then i = i + 1 if i <= nur then return "fehler" end end end W.start() W.lauf(6) W.op = nil W.lauf(15) pr("Aussetzer " .. nur, kap(), 2200) pr("Flüge", nFl(), 2) end
start(1) for p in pairs(fs) do if p:find("^daten/") then fs[p] = nil end end W.start() W.lauf(8) pr("Ordner wirklich weg", kap(), 0) W.menue(1)(KAP).setze(900) W.lauf(8) pr("wird angelegt", (fs["daten/m.txt"] or ""):find("kapaz=900") ~= nil, true)
for _, f in ipairs(W.fehler()) do fehl = fehl + 1 out("  Meldung:", f:sub(1, 250)) end
if fehl == 0 then out("gut") end
