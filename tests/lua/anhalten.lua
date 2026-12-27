-- Ethos hält wakeup nach rund 50 ms an und lässt dazwischen andere Rückrufe laufen. Hier bei jedem n-ten Befehl der ersten drei wakeups
-- nach read (Härtetest 25.12.2026). Flüge, Kapazität, Sensor und Layout müssen danach und nach einem Neustart stimmen. arg: Ordner, Layout
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gi, name, lager = debug.getinfo, "a", {}
model.path = function() return name .. ".bin" end
for i = 1, 2 do H.dateien["layouts/l" .. i .. ".lua"] = arg[2] end
local q = { a = H.q("Strom A", 0x200, 1, 0, 1), b = H.q("Strom B", 0x201, 1, 0, 1) }
H.liste = { q.a, q.b }
local function ethos(i) local e = lager[name .. i] storage = { read = function(n) return e[n] end, write = function(n, v) e[n] = v end } end
local ws, K
local function zeit(s) H.t, H.uhr = H.t + s, (H.uhr or 0) + s end
local function lauf(s) for _ = 1, math.floor(s / 0.05) do zeit(0.05) for _, w in ipairs(ws) do K.wecke(w) end end end
local function lies() for i, w in ipairs(ws) do ethos(i) K.lese(w) end end
local function start() H.aus() K = H.kern() ws = { K.neu(), K.neu() } lies() end
-- f beim n-ten Befehl ausführen; Rückgabe false: so viele Befehle hatte der wakeup nicht
local function anhalten(w, n, f)
  local z, war = 0, false
  debug.sethook(function() if not war and gi(2, "S").source:find(ordner, 1, true) then z = z + 1 if z == n then war = true debug.sethook() f() end end end, "", 1)
  K.wecke(w) debug.sethook()
  return war
end
local F = loadfile("speicher.lua")()
local function anfang()
  for m, fl in pairs({ a = 10, b = 20 }) do
    H.dateien["daten/" .. m .. ".txt"] = F.text({ cfg = { kapaz = fl * 100 }, layout = "l1", dauer = { fluege = fl, tankMl = fl } })
    name = m for i = 1, 2 do lager[m .. i] = {} ethos(i) F.schreibe({ cfg = { strom = q[m] }, layout = "l" .. i, nr = i }) end
  end
  name = "a" zeit(100) start()
end
local function pruefe(m, plus, wo)
  lauf(14)
  for _, x in ipairs({ "danach", "nach dem Neustart" }) do
    for i, w in ipairs(ws) do
      local t = wo .. ", Widget " .. i .. " " .. x .. ": "
      H.gleich(w.pfad, "daten/" .. m .. ".txt", t .. "Modell") H.gleich(w.dauer.fluege, (m == "a" and 10 or 20) + plus, t .. "Flüge") H.gleich(w.dauer.tankMl, m == "a" and 10 or 20, t .. "Tank")
      H.gleich(w.cfg.kapaz, m == "a" and 1000 or 2000, t .. "Kapazität") H.gleich(w.layout, "l" .. i, t .. "Layout") H.gleich(w.cfg.strom, q[m], t .. "Sensor") H.gleich(w.fehler, nil, t .. "Meldung")
    end
    if x == "danach" then for i, w in ipairs(ws) do ethos(i) w.dateiOffen = true K.schreibe(w) end lauf(4) start() lauf(4) end
  end
end
local function flug(w) w.zaehle(w, "fluege") w.dateiOffen = true end
local faelle = {
  { "Modellwechsel", function() end, function() name = "b" lies() end, "b", 0 },
  { "zweites Widget läuft weiter", function() end, function() for _ = 1, 8 do zeit(0.05) K.wecke(ws[2]) end end, "a", 0 },
  { "ungesicherter Flug, das zweite Widget schreibt", function() lauf(3) flug(ws[1]) ethos(1) K.lese(ws[1]) end, function() ethos(2) K.schreibe(ws[2]) end, "a", 1 },
  { "zweites Widget zählt einen Flug", function() lauf(3) ethos(1) K.lese(ws[1]) end, function() flug(ws[2]) for _ = 1, 3 do zeit(0.05) K.wecke(ws[2]) end end, "a", 1 },
}
local anzahl = 0
for _, f in ipairs(faelle) do for runde = 0, 2 do
  local n = 7
  while true do
    anfang() f[2]()
    for _ = 1, runde do zeit(0.05) K.wecke(ws[1]) end
    zeit(0.05) if not anhalten(ws[1], n, f[3]) then break end
    pruefe(f[4], f[5], f[1] .. ", wakeup " .. runde + 1 .. ", Befehl " .. n) n, anzahl = n + 97, anzahl + 1
  end
end end
assert(anzahl > 150, "nur " .. anzahl .. " Haltestellen")
io.write("gut\n")
