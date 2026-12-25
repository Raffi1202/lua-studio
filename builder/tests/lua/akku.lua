-- Derselbe Akku oder ein neuer? Reglerneustart im Flug gegen Akkuwechsel, mit Spannung unter Last und Erholung.
-- arg: Ordner, Layout, Modellart (elektro, segler, heli …), Akkuart 1-5, Umfang (kurz, voll), «zeig» schreibt jeden Fehler
local ordner, hier, modell, typ, umfang, zeig = arg[1], arg[0]:match("^(.*)/"), arg[3] or "elektro", tonumber(arg[4] or 1), arg[5] or "kurz", arg[6]
local voll, nur = umfang:find("voll") ~= nil, tonumber(umfang:match("%d+"))   -- «voll30»: nur mit 30 % verbraucht
local ORIG = { loadfile, string.format, io.open, os.rename, os.remove, os.date, os.clock, os.time, os.mkdir, print }
local LEER = { 3.30, 0, 3.60, 8, 3.70, 20, 3.75, 35, 3.80, 50, 3.85, 60, 3.90, 70, 4.00, 82, 4.10, 93, 4.20, 100 }
local ZELLE = { LEER, { 3.30, 0, 3.60, 8, 3.70, 18, 3.78, 35, 3.85, 50, 3.92, 62, 4.00, 72, 4.10, 84, 4.25, 95, 4.35, 100 }, { 2.80, 0, 3.00, 5, 3.20, 15, 3.25, 30, 3.28, 50, 3.30, 70, 3.33, 90, 3.40, 98, 3.60, 100 },
  { 2.80, 0, 3.20, 8, 3.40, 25, 3.60, 45, 3.70, 55, 3.80, 65, 3.90, 75, 4.00, 85, 4.10, 94, 4.20, 100 }, { 1.00, 0, 1.10, 8, 1.18, 25, 1.22, 50, 1.26, 70, 1.30, 85, 1.35, 95, 1.40, 100 } }
local function spannung(p) local k = ZELLE[typ] for i = 3, #k, 2 do if p <= k[i + 1] then return k[i - 2] + (k[i] - k[i - 2]) * (p - k[i - 1]) / (k[i + 1] - k[i - 1]) end end return k[#k - 1] end
local KAP, ZELLEN = 5000, 6

-- Ein Modell: wahre Höhe, wahrer Verbrauch und Zählerstand des Reglers laufen getrennt
local function welt(o)
  loadfile, string.format, io.open, os.rename, os.remove, os.date, os.clock, os.time, os.mkdir, print = table.unpack(ORIG, 1, 10)
  local H = dofile(hier .. "/funke.lua")(ordner)
  H.dateien["layouts/lb-1.lua"] = arg[2]
  H.tele.an, H.tele.x = true, 1
  local q, G = H.q, { H = H, hoch = 0, null = 0, leer = 0, zahl = 0, a = 0, sack = 0, drift = 0, fehl = o.fehl or 0, rauf = 0 }
  local u, i, m = q("VFAS", 0x0210, 1, UNIT_VOLT, 25), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0)
  local h, v = q("Altitude", o.gps and 0x0820 or 0x0100, 1, UNIT_METER, 0), q("VSpeed", 0x0110, 1, UNIT_METER_PER_SECOND, 0)
  local cfg = { strom = i, mah = m, kapaz = KAP, zellenzahl = ZELLEN, akkuart = typ }
  H.liste = { i, m }
  if o.volt ~= false then cfg.uGes = u H.liste[#H.liste + 1] = u end
  if o.hoehe ~= false then cfg.hoehe = h H.liste[#H.liste + 1] = h if not o.gps then cfg.vario = v H.liste[#H.liste + 1] = v end end
  G.regDa, G.empfDa, G.tEmpf, G.tReg, G.tm, G.th = true, true, -99, -99, 0, 0   -- Regler und Empfänger senden; seit wann nicht mehr
  local n = 0
  local function zelle() return spannung(100 - math.min(100, G.leer / KAP * 100)) - G.sack end
  function G.lauf(s, a, vz)
    G.a, vz = a or 0, vz or 0
    H.lauf(G.w and { G.w } or {}, s, function()
      n = n + 1
      -- Was der Pilot auf die Rückfrage antwortet: weniger verbraucht als eben heisst neuer Akku, nur der Zähler zurück heisst derselbe
      if G.leer < (G.leerV or 0) - 1 then H.antwort = "neu" elseif G.zahl < (G.zahlV or 0) - 1 then H.antwort = "alt" end
      G.leerV, G.zahlV = G.leer, G.zahl
      G.hoch = G.hoch + vz * 0.05
      local ziel = G.a / 54 * 0.18                  -- Einbruch unter Last, danach langsam erholt
      G.sack = ziel > G.sack and ziel or G.sack + (ziel - G.sack) * (G.sack - ziel > 0.05 and 0.2 or 0.005)
      if G.regLaeuft ~= false then G.zahl = G.zahl + G.a * 0.05 / 3.6 end
      G.leer = G.leer + G.a * 0.05 / 3.6
      if n % 10 == 0 and o.gps then G.drift = G.drift * 0.99 + (math.random() * 2 - 1) * 0.8 G.fehl = G.fehl * 0.97 end
      local da = G.regDa and G.empfDa
      if da and H.t >= G.tm then i.an, m.an, u.an = true, true, true i.x, u.x = G.a, zelle() * ZELLEN if n % 4 == 0 or m.x > G.zahl then m.x = o.schritt and G.zahl // o.schritt * o.schritt or math.floor(G.zahl) end
      elseif not da and H.t - math.max(G.tReg, G.tEmpf) > 5 then i.an, m.an, u.an = false, false, false end
      if G.empfDa and H.t >= G.th then h.an, v.an = true, true if n % 4 == 0 then v.x = vz h.x = o.gps and math.floor(440 + G.hoch + G.drift + G.fehl) or G.hoch - G.null end
      elseif not G.empfDa and H.t - G.tEmpf > 5 then h.an, v.an = false, false end
    end)
  end
  function G.start() G.w = H.start(cfg, true) end
  -- Regler startet neu: s Sekunden still, dann beginnt sein Zähler bei 0
  function G.regler(s, vz) G.regDa, G.tReg, G.regLaeuft = false, H.t, false G.lauf(s or 2, 0, vz) G.zahl, G.regDa, G.regLaeuft = 0, true, true end
  -- Empfang weg; danach kommen Höhe und Regler im Abstand von je bis 1,5 s wieder; was: neu = alle starteten neu, vario = nur Empfänger und Vario
  function G.weg(s, a, vz, neu, zuerst, bleibt)
    G.empfDa, G.tEmpf, H.tele.an, H.tele.x = false, H.t, false, 0
    G.lauf(s, a, vz)
    if neu then G.zahl = 0 if not bleibt then G.null = G.hoch end end
    G.empfDa, H.tele.an, H.tele.x = true, true, 1
    G.tm, G.th = H.t + (zuerst == "h" and 1.5 or 0), H.t + (zuerst == "m" and 1.5 or 0)
  end
  function G.akku(p) G.leer, G.zahl, G.sack = KAP * (100 - (p or 100)) / 100, 0, 0 end
  function G.funke(s) G.w = nil H.aus() G.lauf(s, 0) G.start() end
  G.verbraucht = function() return G.w.D.usedMah and G.w.D.usedMah.x end
  G.proz = function() return G.w.D.batteryPct and G.w.D.batteryPct.x end
  return G
end

local n, falsch, gruppen, fragen = 0, 0, {}, 0
local function pruefe(gruppe, was, gut, ist)
  n = n + 1
  local g = gruppen[gruppe]
  if not g then g = { n = 0, f = 0 } gruppen[gruppe], gruppen[#gruppen + 1] = g, gruppe end
  g.n = g.n + 1
  if gut then return end
  falsch, g.f = falsch + 1, g.f + 1
  if g.f <= (zeig and 400 or 3) then io.write("FALSCH ", gruppe, ": ", was, " | ", ist, "\n") end
end
local function ist(G) return string.format("mAh %s, %% %s, Zeit %.0f, Flüge %s", tostring(G.verbraucht()), tostring(G.proz() and math.floor(G.proz())), G.w.zeit or 0, tostring(G.w.dauer.fluege)) end
-- Der Wurfgleiter zählt nur Würfe, die sein Höhensensor zeigt
local function fluege(G, soll) local x = G.w.dauer.fluege or 0 if modell == "dlg" then return x <= soll end return x == soll end
local segelt = modell == "segler" or modell == "dlg"
-- Steigen, dann mit 54 A bis so viele Prozent verbraucht sind
local function geflogen(o, proz) local G = welt(o) G.start() G.lauf(10) G.lauf(15, 54, 5) G.lauf(math.max(1, KAP * proz / 100 * 3.6 / 54 - 15), 54, 0.2) return G end

-- 1. Im Flug startet der Regler neu: immer derselbe Akku, derselbe Flug
local function imFlug(gruppe, o, proz, gleit, gap, zuerst, bleibt)
  local G = geflogen(o, proz)
  if gleit > 0 then G.lauf(gleit, 0, -0.5) end
  local soll, zeit = G.leer, G.w.zeit
  local a = gleit == 0 and 54 or 0
  if gap == 0 then G.regler(2, -0.5) else G.weg(gap, 0, -0.5, true, zuerst, bleibt) end
  G.lauf(8, a, a > 0 and 0.2 or -0.5)
  G.lauf(12, a, a > 0 and 0.2 or -0.5) soll = G.leer
  local x, p = G.verbraucht(), G.proz()
  pruefe(gruppe, string.format("%d %% verbraucht, %s, Lücke %s %s%s", proz, gleit == 0 and "Motor" or "gleitet " .. gleit .. " s", gap, zuerst or "", bleibt and " Höhe bleibt" or ""),
    x and math.abs(x - soll) < 160 and (p == nil or math.abs(p - (100 - soll / KAP * 100)) < 12) and (gap > 30 and a == 0 or (segelt or G.w.zeit >= zeit) and fluege(G, 1)), ist(G) .. string.format(", soll %.0f", soll))
end
-- 2. Neuer Akku nach der Landung
local function neuer(gruppe, o, proz, ziel, steht, art, s, vorher, frisch)
  local G = geflogen(o, proz)
  if vorher == "motor" then G.regler(2, 0) G.lauf(15, 54, 0) elseif vorher == "gleit" then G.lauf(6, 0, -0.5) G.regler(2, -0.5) end
  G.lauf(30, 0, (ziel - G.hoch) / 30) G.lauf(steht, 0, 0)
  if art == "eigen" then G.regDa, G.tReg = false, G.H.t G.lauf(s) G.akku(frisch) G.regDa = true
  elseif art == "weg" then G.empfDa, G.tEmpf, G.H.tele.an, G.H.tele.x = false, G.H.t, false, 0 G.lauf(s) G.akku(frisch) if not o.gps then G.null = G.hoch end G.empfDa, G.H.tele.an, G.H.tele.x = true, true, 1 G.tm, G.th = G.H.t + (s % 2 == 0 and 1.5 or 0), G.H.t + (s % 2 == 1 and 1.5 or 0)
  else G.w = nil G.H.aus() G.lauf(s) G.akku(frisch) G.null = G.hoch G.start() end
  G.lauf(15)
  local x, p, soll = G.verbraucht(), G.proz(), G.leer / KAP * 100
  local gut = x and x < 5 and (p == nil or math.abs(p - (100 - soll)) < 6) and (segelt or (G.w.zeit or 0) < 1) and fluege(G, 1)
  local a = ist(G)
  if gut then local l = G.leer G.lauf(15, 54, 5) G.lauf(65, 54, 0.2) gut = math.abs(G.verbraucht() - (G.leer - l)) < 60 and fluege(G, 2) if not gut then a = "nächster Flug: " .. ist(G) end end
  pruefe(gruppe, string.format("%d %% verbraucht, Landung %+d m, steht %d s, %s %d s, vorher %s", proz, ziel, steht, art, s, vorher or "-"), gut, a)
end

math.randomseed(7)

-- Flugtage, wie sie auf dem Platz vorkommen: jeder Schritt muss stimmen
if umfang == "praxis" then
  local GPS, VAR = { gps = true, fehl = -25 }, {}
  -- soll: verbraucht (nil = so viel wie der Akku wirklich gab), Akku % auf 7 genau, Flüge
  local function stimmt(G, name, was, flug, ohneProz)
    local x, p, soll = G.verbraucht(), G.proz(), G.leer - (G.vorVoll or 0)
    fragen = fragen + G.H.dialoge G.H.dialoge = 0
    pruefe(name, was, x and math.abs(x - soll) <= 90 and (ohneProz or p and math.abs(p - (100 - G.leer / KAP * 100)) <= 7) and fluege(G, flug), ist(G) .. string.format(", soll %.0f mAh, %.0f %%, %d Flüge", soll, 100 - G.leer / KAP * 100, flug))
  end
  local function flug(G, mah) G.lauf(15, 54, 5) G.lauf(mah * 3.6 / 54 - 15, 54, 0.1) end
  local function lande(G, h) G.lauf(25, 0, ((h or 0) - G.hoch) / 25) G.lauf(20) end
  local function neuerAkku(G, s, eigen, p)
    if eigen then G.regDa, G.tReg = false, G.H.t G.lauf(s) G.akku(p) G.regDa = true
    else G.empfDa, G.tEmpf, G.H.tele.an, G.H.tele.x = false, G.H.t, false, 0 G.lauf(s) G.akku(p) if not G.gps then G.null = G.hoch end G.empfDa, G.H.tele.an, G.H.tele.x = true, true, 1 G.tm = G.H.t + 1 end
    G.vorVoll = G.leer
    G.lauf(20)
  end
  local function tag(o) local G = welt(o) G.gps = o.gps G.start() G.lauf(20) return G end
  for _, e in ipairs(modell == "elektro" and { { "ohne Höhe", { hoehe = false } }, { "Vario", VAR }, { "GPS", GPS } } or { { "Vario", VAR }, { "GPS", GPS } }) do
    local mit, o = " (" .. e[1] .. ")", e[2]
    local sicher = not (typ == 3 or typ == 5)      -- schneller als 15 s zeigt nur die Spannung
    local function beispiel(name, f) f(tag(o), name .. mit) end
    beispiel("Vier volle Akkus, Wechsel in 2 Minuten", function(G, n) for i = 1, 4 do flug(G, 3000) stimmt(G, n, "Flug " .. i, i) lande(G) stimmt(G, n, "gelandet " .. i, i) if i < 4 then neuerAkku(G, 120) stimmt(G, n, "neuer Akku " .. i, i) end end end)
    beispiel("Eigener Empfängerakku, Wechsel in 40 Sekunden", function(G, n) for i = 1, 3 do flug(G, 3500) lande(G) neuerAkku(G, 40, true) stimmt(G, n, "neuer Akku " .. i, i) end end)
    beispiel("Schneller Wechsel in 20 Sekunden", function(G, n) for i = 1, 4 do flug(G, i == 2 and 500 or 3000) lande(G) neuerAkku(G, 20, i % 2 == 0) stimmt(G, n, "neuer Akku " .. i, i) end end)
    beispiel("Wechsel in 1, 3 und 10 Minuten", function(G, n) for i, s in ipairs({ 60, 180, 600 }) do flug(G, 2500) lande(G) neuerAkku(G, s, i == 2) stimmt(G, n, "nach " .. s .. " s", i) end end)
    if sicher then beispiel("Schneller Wechsel in 8 Sekunden", function(G, n) for i = 1, 3 do flug(G, 3000) lande(G) neuerAkku(G, 8, i == 2) stimmt(G, n, "neuer Akku " .. i, i) end end) end
    beispiel("Landung 20 m höher am Hang, neuer Akku", function(G, n) flug(G, 3000) lande(G, 20) neuerAkku(G, 45, true) stimmt(G, n, "eigener Empfängerakku", 1) flug(G, 2500) lande(G) neuerAkku(G, 60) stimmt(G, n, "danach unten", 2) end)
    beispiel("Kurzer Flug, dann voller Akku", function(G, n) flug(G, 600) lande(G) neuerAkku(G, 90) stimmt(G, n, "nach 90 s", 1) end)
    beispiel("Neuer Akku ist nur zu 90 % voll", function(G, n) flug(G, 3500) lande(G) neuerAkku(G, 60, false, 90) stimmt(G, n, "neuer Akku", 1) flug(G, 2000) stimmt(G, n, "nächster Flug", 2) end)
    beispiel("Funke zwischen den Flügen aus, neuer Akku", function(G, n) for i = 1, 3 do flug(G, 3000) lande(G) G.w = nil G.H.aus() G.lauf(300) G.akku() G.null = G.hoch G.start() G.lauf(15) stimmt(G, n, "neuer Akku " .. i, i) end end)
    do beispiel("Funke zwischen den Flügen aus, derselbe Akku", function(G, n) for i = 1, 3 do flug(G, 1100) lande(G) G.w = nil G.H.aus() G.lauf(i == 1 and 40 or 400) G.zahl, G.null = 0, G.hoch G.start() G.lauf(15) stimmt(G, n, "wieder eingesteckt " .. i, i) end flug(G, 700) stimmt(G, n, "vierter Flug", 4) lande(G) G.w = nil G.H.aus() G.lauf(60) G.akku() G.null = G.hoch G.start() G.lauf(15) stimmt(G, n, "danach neuer Akku", 4) end)
    beispiel("Funke aus, Akku bleibt eingesteckt", function(G, n) flug(G, 1500) lande(G) G.funke(o.gps and segelt and 200 or 60) G.lauf(15) stimmt(G, n, "wieder an", 1) flug(G, 1500) stimmt(G, n, "zweiter Flug", 2) end)
    beispiel("Funke kurz nach der Landung aus, derselbe Akku am nächsten Tag", function(G, n) flug(G, 2500) G.lauf(20, 0, -G.hoch / 20) G.lauf(9) G.w = nil G.H.aus() G.lauf(600) G.H.uhr = G.H.uhr + 80000 G.zahl, G.null = 0, G.hoch G.start() G.lauf(15) stimmt(G, n, "am nächsten Tag", 1) end) end
    beispiel("Regler startet unter Vollgas neu", function(G, n) flug(G, 1500) G.regler(2) G.lauf(40, 54) stimmt(G, n, "40 s danach", 1) lande(G) stimmt(G, n, "gelandet", 1) neuerAkku(G, 60) stimmt(G, n, "neuer Akku", 1) flug(G, 2000) stimmt(G, n, "nächster Flug", 2) end)
    beispiel("Regler startet im Gleitflug neu, Motor bleibt aus", function(G, n) flug(G, 2000) G.lauf(20, 0, -1) G.regler(3, -1) G.lauf(20, 0, -1) stimmt(G, n, "gleitet weiter", 1) lande(G) neuerAkku(G, 60) stimmt(G, n, "neuer Akku", 1) flug(G, 2000) stimmt(G, n, "nächster Flug", 2) end)
    beispiel("Kurz Strom weg im Flug, alles startet neu", function(G, n) flug(G, 2000) G.weg(4, 0, -1, true) G.lauf(20, 54) stimmt(G, n, "20 s danach", 1) end)
    beispiel("Empfang 5, 20 und 60 s weg", function(G, n) for _, l in ipairs({ 5, 20, 60 }) do flug(G, 700) G.weg(l, 54, 0) G.lauf(15, 54) stimmt(G, n, l .. " s weg", 1) end end)
    beispiel("Derselbe Akku, zwei Flüge, dazwischen ausgesteckt", function(G, n) flug(G, 1800) lande(G) G.empfDa, G.tEmpf, G.H.tele.an, G.H.tele.x = false, G.H.t, false, 0 G.lauf(120) G.zahl, G.null = 0, G.gps and 0 or G.hoch G.empfDa, G.H.tele.an, G.H.tele.x = true, true, 1 G.lauf(15) stimmt(G, n, "wieder eingesteckt", 1) flug(G, 1800) stimmt(G, n, "zweiter Flug", 2) end)
    beispiel("Fünfmal Motor an und aus, langer Gleitflug", function(G, n) G.lauf(15, 54, 5) for _ = 1, 5 do G.lauf(20, 54, 2) G.lauf(70, 0, -0.5) end stimmt(G, n, "nach 8 Minuten", 1) lande(G) neuerAkku(G, 90) stimmt(G, n, "neuer Akku", 1) end)
    beispiel("Probelauf am Boden, dann Flug", function(G, n) G.lauf(5, 20) G.lauf(30) flug(G, 3000) stimmt(G, n, "nach dem Flug", G.w.dauer.fluege or 0) lande(G) local f = G.w.dauer.fluege or 0 neuerAkku(G, 60) stimmt(G, n, "neuer Akku", f) end)
  end
  if modell == "elektro" and typ == 1 then
    local G = tag({ volt = false }) for i = 1, 2 do flug(G, 3000) lande(G) neuerAkku(G, 60, i == 2) stimmt(G, "Regler ohne Spannung", "neuer Akku " .. i, i, true) end flug(G, 1500) G.regler(3) G.lauf(20, 54) stimmt(G, "Regler ohne Spannung", "Regler startet neu", 3, true)
  end
  -- Die Höhe vom GPS schwankt am Boden um viele Meter: das ist kein Start
  if modell == "segler" then for _, ziel in ipairs({ -12, -16, -20 }) do for _ = 1, 5 do neuer("GPS schwankt am Boden", { gps = true, fehl = -25 }, 30, ziel, 90, "eigen", 200) end end end
  if zeig then io.write("Rückfragen: ", fragen, "\n") end
  if zeig then for _, k in ipairs(gruppen) do io.write(string.format("%-66s %3d Schritte %3d falsch\n", k, gruppen[k].n, gruppen[k].f)) end end
  io.write(falsch == 0 and "gut\n" or falsch .. " von " .. n .. " falsch\n")
  return
end
local HOEHEN = modell == "elektro" and { { "ohne Höhe", { hoehe = false } }, { "Vario", {} }, { "GPS-Höhe", { gps = true, fehl = -25 } } } or { { "Vario", {} }, { "GPS-Höhe", { gps = true, fehl = -25 } } }
local flach = typ == 3 or typ == 5                 -- die Spannung sagt wenig: nur die Zeit entscheidet
for _, e in ipairs(HOEHEN) do
  local name, o = e[1], e[2]
  for _, p in ipairs(nur and { nur } or voll and { 10, 30, 50, 75 } or { 30 }) do
    for _, g in ipairs(voll and { 0, 3, 10, 40, 90 } or { 0, 10, 90 }) do
      imFlug(name .. ", Regler startet im Flug neu", o, p, g, 0)
      for _, l in ipairs(voll and { 2, 5, 8, 12, 20, 40, 90, 170 } or { 5, 20, 90 }) do
        for _, z in ipairs(voll and { "m", "h" } or { "h" }) do for _, b in ipairs(voll and { false, true } or { false }) do
          if l < 15 or not flach and p >= 30 then imFlug(name .. ", alles startet im Flug neu", o, p, g, l, z, b) end
        end end
      end
    end
    for _, ziel in ipairs(voll and { 0, 8, 25, -20 } or { 0, 25 }) do for _, steht in ipairs(voll and { 3, 15, 45, 90 } or { 15 }) do for _, vor in ipairs({ "", "motor", "gleit" }) do
      for _, s in ipairs(voll and { 6, 20, 60, 200 } or { 6, 20 }) do
        if s > 15 or not flach and p >= 30 then neuer(name .. ", neuer Akku, eigener Empfängerakku", o, p, ziel, steht, "eigen", s, vor) end
        if s > 15 or not flach and p >= 30 then neuer(name .. ", neuer Akku", o, p, ziel, steht, "weg", s, vor) end
      end
      neuer(name .. ", neuer Akku, Funke aus", o, p, ziel, steht, "funke", 60, vor)
    end end end
  end
  -- 3. Der Zähler fällt nur teilweise, der Sensor meldet kurz 0, grobe Schritte, mehrmals hintereinander
  for _, x in ipairs({ 10, 300 }) do for _, g in ipairs({ 0, 20 }) do
    local G = geflogen(o, 30) if g > 0 then G.lauf(g, 0, -0.5) end G.zahl = G.zahl - x G.lauf(12, g == 0 and 54 or 0, 0) pruefe(name .. ", Zähler fällt teilweise", x .. (g == 0 and " Motor" or " gleitet"), math.abs(G.verbraucht() - G.leer) < x + 40, ist(G) .. " soll " .. G.leer // 1)
  end end
  for _, wo in ipairs({ "motor", "gleitet", "boden" }) do for _, s in ipairs({ 1, 3, 10, 25, 35, 60 }) do
    local G = geflogen(o, 30) if wo ~= "motor" then G.lauf(wo == "boden" and 30 or 10, 0, wo == "boden" and -G.hoch / 30 or -0.5) end if wo == "boden" then G.lauf(15) end
    local alt, a, zeit = G.zahl, wo == "motor" and 54 or 0, G.w.zeit G.zahl, G.regLaeuft = 0, false G.lauf(s, a) G.zahl, G.regLaeuft = alt + a * s / 3.6, true G.lauf(15, a)
    pruefe(name .. ", Sensor kurz 0", wo .. " " .. s .. " s", math.abs(G.verbraucht() - G.leer) < 60 and (segelt or G.w.zeit >= zeit) and fluege(G, 1), ist(G) .. " soll " .. G.leer // 1)
  end end
  for _, x in ipairs({ { 0, 54, 100 }, { 5, 54, 100 }, { 0, 100, 28 }, { 10, 100, 28 } }) do
    local G = welt({ hoehe = o.hoehe, gps = o.gps, schritt = x[3] }) G.start() G.lauf(10) G.lauf(20 + x[1], 54, 2) G.regler(1) G.lauf(60, x[2]) pruefe(name .. ", grobe Schritte", x[1] .. " s, " .. x[2] .. " A, Schritt " .. x[3], math.abs(G.verbraucht() - G.leer) < 2 * x[3] + 40, ist(G) .. " soll " .. G.leer // 1)
  end
  local G = geflogen(o, 30) for _ = 1, 2 do G.regler(2) G.lauf(20, 54) G.lauf(10, 0, -0.5) G.regler(2) G.lauf(20, 0, -0.5) end G.lauf(10, 54) pruefe(name .. ", mehrmals neu", "viermal", math.abs(G.verbraucht() - G.leer) < 60 and fluege(G, 1), ist(G) .. " soll " .. G.leer // 1)
  local z = G.leer G.funke(20) G.lauf(20, 54) pruefe(name .. ", mehrmals neu", "danach Funke neu", math.abs(G.verbraucht() - G.leer) < 80, ist(G) .. " soll " .. G.leer // 1)
end
-- 4. Ohne Spannung entscheidet nur die Zeit
if modell == "elektro" and typ == 1 then
  for _, g in ipairs({ 0, 20 }) do for _, l in ipairs({ 0, 5, 8, 12 }) do imFlug("ohne Spannung", { volt = false }, 30, g, l, "h") end end
  for _, s in ipairs({ 20, 60 }) do for _, vor in ipairs({ "", "gleit" }) do neuer("ohne Spannung", { volt = false }, 30, 0, 15, "eigen", s, vor) neuer("ohne Spannung", { volt = false }, 30, 25, 15, "weg", s, vor) end end
end
if zeig then for _, k in ipairs(gruppen) do io.write(string.format("%-60s %5d Fälle %5d falsch\n", k, gruppen[k].n, gruppen[k].f)) end end
io.write(falsch == 0 and "gut\n" or falsch .. " von " .. n .. " falsch\n")
