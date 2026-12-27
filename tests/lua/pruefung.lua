-- Befunde der Code-Prüfung vom 27.12.2026. Aufruf: lua pruefung.lua <luabuild> <Layout mit RSSI und Flugliste> <Layout Segler>
local ordner, dbm, segler = arg[1], arg[2], arg[3]
local hier, LADEN = arg[0]:match("^(.*)/[^/]*$") or ".", loadfile
local function gleich(a, b, was) assert(a == b, was .. ": " .. tostring(a) .. " statt " .. tostring(b)) end

-- Flüge vor 0.4.1 mit dBm: -90 bleibt -90
do
  local H = dofile(hier .. "/funke.lua")(ordner)
  H.dateien["layouts/lb-1.lua"], H.dateien["daten/a-fluege.txt"] = dbm, "n=1;date.last=23.12.;signalDb.min=30\n"
  local rssi = H.q("RSSI", 0xF101, 0, UNIT_DB or 99, -90)
  H.liste = { rssi }
  local w = H.start({ rssi = rssi })
  H.tele.an, H.tele.x = true, 1
  H.lauf({ w }, 8)
  local e = w.fl.liste[1]
  gleich(e["signalDb.min"] - e["signalDb.ab"], -90, "alter Flug in dBm")
end

-- «Auf 0», bevor das eben gewählte Layout geladen ist: beide Widgets beginnen neu
loadfile = LADEN
local W = dofile(hier .. "/welt.lua")(ordner)
W.fs["layouts/lb-1.lua"], W.fs["layouts/lb-2.lua"] = segler, segler
W.neuesModell("m", { { speicher = {} }, { speicher = {} } })
W.name = "m"
W.sensor("Altitude", 0x0100, 0, UNIT_METER, 0)
W.start("m")
W.H.tele.an, W.H.tele.x = true, 1
W.lauf(10)
for k = 1, 2 do W.menue(k)("Layout").setze(1) end
W.lauf(8)
local z = W.menue(1)
z("Layout").setze(2)
gleich(W.ws[1].w.L, nil, "Layout noch nicht geladen")
for k = 1, 2 do W.ws[k].w.zeit = 77 end
z("Verbrauch, Flugzeit, Min/Max").press()
W.ja()
for k = 1, 2 do gleich(W.ws[k].w.zeit, 0, "Flugzeit Widget " .. k) end

-- Heli: eigene Sensoren gelöscht und neu angelegt
local M, D = LADEN(ordner .. "/heli.lua")(), {}
local alt = { W.sensor("Gov", 0x5125, 1, 0, 4), W.sensor("Arm", 0x5122, 1, 0, 1) }
local h = { he = M.neu(), tele = true }
local function lauf(von, bis)
  for t = von, bis do M.lesen(h, t, function(q) local ok, v = pcall(q.value, q) return ok and v or nil end, function() end, function(k, v) D[k] = v end) end
end
lauf(1, 40)
gleich(D.governor, 4, "Governor") gleich(D.armed, 1, "Scharf")
for _, q in ipairs(alt) do W.weg(q) q.an = false end
W.sensor("Gov", 0x5125, 1, 0, 4) W.sensor("Arm", 0x5122, 1, 0, 1)
D = {}
lauf(41, 140)
gleich(D.governor, 4, "Governor nach dem Neuanlegen") gleich(D.armed, 1, "Scharf nach dem Neuanlegen")

-- Ansage: Klemmt die Karte einmal, wird sie später doch gesprochen
local A, sage = LADEN(ordner .. "/alarm.lua")(), nil
for i = 1, 20 do local n, v = debug.getupvalue(A.ansagen, i) if n == "sage" then sage = v end end
local gespielt, uhr, zeit = 0, os.clock, 1000
W.fs["audio/de/zielzeit.wav"], system.playFile, os.clock = "x", function() gespielt = gespielt + 1 end, function() return zeit end
W.op = function() return "fehler" end
gleich(sage({ de = true }, "zielzeit"), false, "Karte klemmt")
W.op = nil
gleich(sage({ de = true }, "zielzeit"), false, "gleich danach noch nicht")
zeit = zeit + 31
gleich(sage({ de = true }, "zielzeit"), true, "nach 30 s") gleich(gespielt, 1, "abgespielt")
os.clock = uhr
io.stdout:write("gut\n")
