-- Prüfbefunde vom 23.12.2026: Sensoren kommen einzeln, spät oder erst nach einem Neustart zurück; Flüge mit mehreren Antrieben.
-- arg: Ordner, Layout, Fall, zweites Layout
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local fall, q, W = arg[3], H.q, {}
H.dateien["layouts/lb-1.lua"], H.dateien["layouts/lb-2.lua"] = arg[2], fall == "zwei" and arg[4] or nil
H.tele.an, H.tele.x = true, 1
local function sub(z, n) function z:subId() return n end return z end
local alt, vs, vfr = q("Altitude", 0x0100, 2, UNIT_METER, 0), q("VSpeed", 0x0110, 2, UNIT_METER_PER_SECOND, 0), q("VFR", 0xF010, 24, UNIT_PERCENT, 98)
local escU, escI = q("ESC voltage", 0x0B50, 1, UNIT_VOLT, 25), sub(q("ESC current", 0x0B50, 1, UNIT_AMPERE, 0), 1)
local mrpm, fluss = q("RPM", 0x0D20, 3, UNIT_RPM, 0), q("Fuel flow", 0x0D50, 3, UNIT_MILLILITER_PER_MINUTE or 0, 0)
local st, upm, n, HAT = 3, 0, 0, false
local function je()
  n = n + 1
  if HAT and n % 4 == 0 then for a, v in pairs({ [0x4400] = 60, [0x4401] = upm, [0x4405] = 80, [0x4406] = st }) do H.sende(a, 0x1B, v) end end
end
local function lauf(s, dh) local h0 = alt.x vs.x = (dh or 0) / s for i = 1, math.floor(s * 20) do alt.x = h0 + (dh or 0) * i / (s * 20) H.lauf(W, 0.05, je) end vs.x = 0 end
local function mit(...) H.liste = { alt, vs, vfr, ... } end
local function dazu(z) H.liste[#H.liste + 1] = z end
local function turbine(an) st, upm = an and 7 or 11, an and 10500 or 0 end
local function strom(a) escI.x, escU.x = a, a > 0 and 23 or 24.5 end
local function motor(an) mrpm.x, fluss.x = an and 5000 or 0, an and 60 or 0 end
local function weg(z) z.n, z.an, z.appId = "---", false, function() return nil end end
local function neustart() local l = {} for i, w in ipairs(W) do l[i] = H.sichere(w) end local N = #W W = {} H.aus() H.uhr = H.uhr + 5 for i = 1, N do W[i] = H.kern().neu() H.lade(W[i], l[i]) end end
local function phys(f, i) local z = W[i or 1].cfg[f] return z and z:physId() end
local function x(id) return W[1].D[id] and W[1].D[id].x end
local function flug(was, f, zeit, lz) H.gleich(x("flights"), f, was .. " Flüge") H.nah(x("flightTime"), zeit, 2, was .. " Flugzeit") H.nah(x("engineTime"), lz, 2, was .. " Laufzeit") end
local function liste(nr, lz) H.nah(W[1].fl.liste[nr]["engineTime.last"] or 0, lz, 2, "Liste " .. nr) end
local function cur(p, v) return q("Current", 0x0200, p, UNIT_AMPERE, v) end

if fall == "spaet" or fall == "neustart" or fall == "zwei" then   -- P7 von Hand gewählt; P2 kommt zuerst zurück
  local a, b = cur(2, 5), cur(7, 9)
  mit(a, b) W = { H.start() }
  if fall == "zwei" then W[2] = H.start() W[1].layout, W[2].layout = "lb-1", "lb-2" end
  lauf(40)
  local i = #W
  H.menue(W[i])("Strom").setze(b) lauf(30) H.gleich(phys("strom", i), 7, "von Hand")
  weg(a) weg(b) mit() lauf(30) H.gleich(phys("strom", i), nil, "gelöscht")
  if fall == "neustart" then neustart() lauf(10) end
  dazu(cur(2, 5)) lauf(20)
  if fall == "neustart" then neustart() lauf(20) end   -- P2 vertritt nur, auch über den Neustart
  dazu(cur(7, 9)) lauf(60) H.gleich(phys("strom", i), 7, "wieder da")
  if fall == "zwei" then H.gleich(phys("strom", 1), 2, "anderes Widget") end
  -- von Hand auf den anderen gestellt: das gilt dann
  for _, z in ipairs(H.liste) do if z:physId() == 2 and z:appId() == 0x0200 then H.menue(W[i])("Strom").setze(z) end end
  lauf(20) neustart() dazu(cur(9, 1)) lauf(40) H.gleich(phys("strom", i), 2, "neue Wahl")
elseif fall == "teiler" then                                      -- der Teiler zieht mit der Kopfdrehzahl um
  local kopf = q("Headspeed", 0x0500, 4, UNIT_RPM, 14500)
  kopf.an = true mit(kopf) W = { H.start() } lauf(40) H.menue(W[1])("Drehzahl teilen durch").setze(1000) lauf(10) H.gleich(x("rpm"), 1450, "Heli")
  H.dateien["layouts/lb-1.lua"] = arg[4] neustart() mrpm.x = 5000 mit(kopf, mrpm) lauf(60)
  H.gleich(x("rpm"), 5000, "Motor") H.gleich(x("headSpeed"), 1450, "Kopf")
  H.menue(W[1])("Kopfdrehzahl teilen durch").setze(500) lauf(5) H.gleich(x("headSpeed"), 2900, "Teiler im Menü")
elseif fall == "hybrid" or fall == "electricturbine" then         -- der Elektromotor läuft am Boden zuerst
  local an = fall == "hybrid" and motor or turbine
  HAT = fall ~= "hybrid"
  if HAT then mit(escU, escI) else mit(escU, escI, mrpm, fluss) end
  W = { H.start() } lauf(40)
  for i = 1, 3 do
    strom(40) lauf(5) an(true) lauf(10) strom(0) lauf(60, 100) an(false) lauf(20, -100)
    strom(10) lauf(5) strom(0) lauf(40)                            -- zurückrollen ist kein neuer Flug
    flug("Flug " .. i, i, 80, 70)
  end
  for i = 1, 3 do liste(i, 70) end
  an(true) lauf(70, 100) neustart() lauf(20, 10) flug("Neustart im Flug", 4, 95, 95)
elseif fall == "durchhybrid" or fall == "durchturbine" then      -- tief und ohne Gas vorbei ist keine Landung, auch nicht nach einem Neustart in der Luft
  HAT = fall == "durchturbine"
  if HAT then mit(escU, escI) else mit(escU, escI, mrpm, fluss) end
  W = { H.start() } lauf(40)
  strom(40) lauf(40, 60) strom(0) lauf(8, -52) strom(40) lauf(35, 60) flug("durchgestartet", 1, 75, 0)
  neustart() lauf(20) strom(0) lauf(10, -30) strom(40) lauf(30, 40) flug("Neustart, Gleiten, Gas", 1, 130, 0)
  strom(0) lauf(20, -alt.x) lauf(30) strom(10) lauf(45) liste(1, 0) H.nah(W[1].fl.liste[1]["flightTime.last"], 130, 2, "Rollen zählt nicht zum alten Flug")
  strom(40) lauf(40, 160) flug("nach dem Rollen", 2, 85, 0) H.nah(W[1].fl.liste[1]["flightTime.last"], 130, 2, "alter Eintrag")
elseif fall == "rollhybrid" or fall == "rollturbine" then        -- Rollen mit Gaspausen, unruhige Höhe und Landung nach einem Neustart in der Luft: der nächste Flug zählt
  local an = fall == "rollhybrid" and motor or turbine
  HAT = fall == "rollturbine"
  if HAT then mit(escU, escI) else mit(escU, escI, mrpm, fluss) end
  W = { H.start() } lauf(20)
  local function rollen() for _, p in ipairs({ 3, 9 }) do strom(10) lauf(5) strom(0) lauf(p) end end
  strom(40) lauf(60, 100) strom(0) lauf(20, -100) lauf(40) flug("Flug 1", 1, 60, 0)
  rollen() strom(40) lauf(60, 100) strom(0) lauf(20, -100) lauf(40) flug("nach Gaspausen", 2, 70, 0) H.nah(W[1].fl.liste[1]["flightTime.last"], 60, 2, "Flug 1 bleibt")
  rollen() an(true) lauf(60, 100) an(false) lauf(20, -100) for i = 1, 40 do alt.x = i % 2 * 2 H.lauf(W, 1, je) end alt.x = 0 flug("Antrieb 2 nach Gaspausen", 3, 70, 60)
  strom(40) lauf(70, 100) flug("nach unruhiger Höhe", 4, 70, 0)
  neustart() lauf(20) strom(0) lauf(20, -100) lauf(40) strom(40) lauf(60, 80) flug("Boden nach Neustart in der Luft", 5, 60, 0)
elseif fall == "ersthybrid" or fall == "erstturbine" then        -- langes Rollen mit Gaspause vor dem ersten Flug und nach einem Akkuwechsel ergibt keinen zweiten Flug
  local an = fall == "ersthybrid" and motor or turbine
  HAT = fall == "erstturbine"
  if HAT then mit(escU, escI) else mit(escU, escI, mrpm, fluss) end
  W = { H.start() } lauf(20)
  if arg[4] == "halt" then strom(10) lauf(35) strom(0) lauf(15) an(true) lauf(60, 100) an(false) lauf(20, -100) lauf(40) flug("35 s Rollen, 15 s Halt, Antrieb 2", 1, 95, 60) io.write("gut") os.exit(0) end
  strom(10) lauf(35) strom(0) lauf(3) strom(40) lauf(60, 100) strom(0) lauf(20, -100) lauf(40) flug("35 s Rollen, dann Flug", 1, 95, 0)
  strom(10) lauf(20) strom(0) lauf(3) strom(10) lauf(20) strom(0) lauf(3) an(true) lauf(60, 100) an(false) lauf(20, -100) lauf(40) flug("zweimal Rollen, dann Antrieb 2", 2, 100, 60)
  H.gleich(#W[1].fl.liste, 2, "Einträge") H.nah(W[1].fl.liste[1]["flightTime.last"], 95, 2, "Flug 1 bleibt")
  H.tele.an = false lauf(60) H.tele.an = true lauf(30) strom(10) lauf(35) strom(0) lauf(3) strom(40) lauf(60, 100) strom(0) lauf(20, -100) lauf(40) H.gleich(x("flights"), 3, "nach Akkuwechsel Flüge") H.nah(x("flightTime"), 95, 2, "nach Akkuwechsel Flugzeit")
  strom(10) lauf(35) strom(0) lauf(15) strom(10) lauf(10) strom(0) lauf(12) strom(40) lauf(60, 100) strom(0) lauf(20, -100) lauf(40) H.gleich(x("flights"), 4, "Halt über 10 s Flüge")
  H.tele.an = false lauf(60) H.tele.an = true lauf(30) strom(10) lauf(35) strom(0) lauf(15) an(true) lauf(60, 100) an(false) lauf(20, -100) lauf(40) H.gleich(x("flights"), 5, "Akkuwechsel, Halt, Antrieb 2")
elseif fall == "tausch" then                                     -- zwei Widgets, von Hand verkehrt herum zugewiesen: bleibt, auch wenn ein Sensor dazukommt
  local function t(p, v) return q("Temp1", 0x0400, p, UNIT_CELSIUS, v) end
  local a, b = t(8, 101), t(9, 102)
  mit(mrpm, fluss, a, b) W = { H.start(), H.start() } W[2].layout = "lb-1" lauf(60)
  local m = H.menue(W[2]) m("Zylinder 1").setze(b) m("Zylinder 2").setze(a) lauf(30)
  local function so(was) for i, l in ipairs({ { 8, 9 }, { 9, 8 } }) do for k = 1, 2 do H.gleich(phys("cht" .. k, i), l[k], was .. " Widget " .. i .. " Zylinder " .. k) end end end
  so("vorher") neustart() dazu(q("Speed", 0x0830, 5, UNIT_KNOT, 10)) lauf(60) so("neuer Sensor") neustart() lauf(60) so("Neustart")
elseif fall == "segler" then                                      -- Turbine läuft am Boden schon für den zweiten Flug
  HAT = true mit() W = { H.start() } lauf(40)
  turbine(true) lauf(50, 200) turbine(false) lauf(60, -200) lauf(30) liste(1, 50)
  turbine(true) lauf(15) liste(1, 50) lauf(40, 200) liste(1, 50) liste(2, 55)
  turbine(false) lauf(50, -50) neustart() lauf(20, -10) H.nah(x("engineTime"), 55, 2, "Neustart im Gleiten")
  turbine(true) lauf(20, 20) H.nah(x("engineTime"), 75, 2, "wieder an")
elseif fall == "jet" then                                         -- irgendein Stromsensor und der Gaskanal ändern am Flug nichts
  local gas = q("Throttle", nil, nil, nil, -1024) gas.an = true
  HAT = true mit(cur(9, 0.8)) W = { H.start({ gas = gas }) } lauf(40)
  for i = 1, 3 do turbine(true) lauf(60, 50) turbine(false) lauf(20, -50) lauf(20) flug("Flug " .. i, i, 60, 60) end
end
for _, m in ipairs(H.meldungen) do assert(not m:find("Fehler") and not m:find("error"), m) end
io.write("gut")
