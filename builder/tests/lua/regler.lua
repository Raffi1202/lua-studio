-- Regler mit eigenem Zähler (YGE, 0x0B3F), der beim Einstecken bei 0 beginnt: Die Kachel zeigt ihn, die Flugliste verliert nichts.
-- Aufruf: lua regler.lua <Ordner luabuild> <Layout mit Verbraucht, Akku %, Flugliste>
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
local u, i, m, cfg, w, leer, z, an
local function lauf(s, a)
  a = a or 0
  H.lauf({ w }, s, function()
    if an then i.x = a leer, z = leer + a * 0.05 / 3.6, z + a * 0.05 / 3.6 m.x, u.x = math.floor(z), 6 * (3.3 + 0.9 * math.max(0, 1 - leer / 5000)) - a * 0.01 end
  end)
end
local function strom(x) an = x for _, q in ipairs({ u, i, m }) do q.an = x end end
local function modell(s) strom(false) H.tele.an, H.tele.x = false, 0 lauf(s) z = 0 strom(true) H.tele.an, H.tele.x = true, 1 end
local function funke() w = nil H.aus() H.uhr = H.uhr + 5 w = H.start(cfg, true) end
local function kachel(was) H.nah(w.D.usedMah.x, math.floor(z), 15, was) H.nah(w.D.usedPct.x, z / 50, 0.3, was .. " %") end   -- Akku %: akku.lua und haerte.lua, die Spannung hier folgt keiner LiPo-Kurve
local function liste(nr, soll, was)
  lauf(4)
  for p, x in pairs(H.dateien) do if p:find("fluege") then for s in x:gmatch("[^\n]+") do if s:find("^n=" .. nr .. ";") then return H.nah(tonumber(s:match("usedMah%.last=([%d.]+)")), soll, 25, was) end end end end
  error(was .. ": Flug fehlt")
end
local function fall(was, f)
  for k in pairs(H.dateien) do H.dateien[k] = nil end
  H.dateien["layouts/lb-1.lua"], H.tele.an, H.tele.x, H.modell, H.antwort, leer, z, an = arg[2], true, 1, "a", "alt", 0, 0, true
  u, i, m = H.q("VFAS", 0x0B50, 1, UNIT_VOLT, 25.2), H.q("Current", 0x0B51, 1, UNIT_AMPERE, 0), H.q("Consumption", 0x0B3F, 12, UNIT_MILLIAMPERE_HOUR, 0)
  H.liste, cfg = { u, i, m }, { uGes = u, strom = i, mah = m, zellenzahl = 6, kapaz = 5000 }
  w = H.start(cfg, true) lauf(10) f() w = nil H.aus() io.write(was, " ")
end
fall("umgesteckt", function() for k = 1, 3 do lauf(60, 60) lauf(10) kachel("Flug " .. k) liste(k, 1000, "Liste " .. k) modell(40) lauf(15) kachel("umgesteckt " .. k) end end)
fall("beides", function() for k = 1, 2 do lauf(60, 60) lauf(10) strom(false) lauf(5) z = 0 strom(true) funke() lauf(15) kachel("beides " .. k) liste(k, 1000, "Liste " .. k) end end)
fall("kurz", function() lauf(100, 60) lauf(8) modell(8) lauf(15) kachel("nach 8 s") liste(1, 1667, "Liste") end)
fall("imFlug", function() lauf(120, 90) z = 0 lauf(30, 90) kachel("nach dem Neustart") lauf(10) liste(1, 3750, "Liste") end)
fall("funkeImFlug", function() lauf(80, 60) z = 0 lauf(40, 60) funke() lauf(20, 60) kachel("Funke neu") lauf(8) liste(1, 2333, "Liste") end)
io.write("gut\n")
