-- Akku mit Erholung nach der Last: eigene Ruhekurven, Innenwiderstand (rf = 3: kalt oder alt) und zwei Erholungsglieder.
-- Derselbe Akku darf nie still als neu gelten, ein neuer muss erkannt oder nachgefragt werden. arg: Ordner, Layout
local hier = arg[0]:match("^(.*)/") or "."
local ORIG = { loadfile, string.format, io.open, os.rename, os.remove, os.date, os.clock, os.time, os.mkdir, print }
local OCV = {
 {0,3.27,5,3.61,10,3.69,20,3.73,30,3.77,40,3.80,50,3.84,60,3.87,70,3.95,80,4.02,90,4.11,100,4.20},
 {0,3.30,10,3.70,20,3.75,30,3.79,40,3.82,50,3.87,60,3.94,70,4.03,80,4.12,90,4.22,100,4.35},
 {0,2.80,10,3.18,20,3.22,30,3.26,50,3.29,70,3.32,90,3.33,97,3.35,100,3.45},
 {0,2.80,10,3.28,20,3.44,30,3.53,40,3.60,50,3.68,60,3.78,70,3.88,80,3.98,90,4.06,100,4.18},
 {0,1.00,10,1.18,20,1.22,50,1.27,90,1.33,100,1.40} }
local R = { 0.0035, 0.0035, 0.004, 0.009, 0.006 }   -- Ohm je Zelle bei 5 Ah
local S = {}
function S.ocv(t, p) local k = OCV[t] p = math.max(0, math.min(100, p)) for i = 3, #k, 2 do if p <= k[i] then return k[i-1] + (k[i+1]-k[i-1])*(p-k[i-2])/(k[i]-k[i-2]) end end return k[#k] end
function S.neu(o)
  loadfile, string.format, io.open, os.rename, os.remove, os.date, os.clock, os.time, os.mkdir, print = table.unpack(ORIG, 1, 10)
  local H = dofile(hier .. "/funke.lua")(arg[1])
  H.dateien["layouts/lb-1.lua"] = o.kapE == 0 and arg[2]:gsub("capacity=%d+,?", "") or arg[2]
  H.tele.an, H.tele.x = true, 1
  o.typ, o.kap, o.n, o.rf = o.typ or 1, o.kap or 5000, o.n or 6, o.rf or 1
  local G = { H = H, o = o, zahl = 0, ws = {}, verb = 0, i = 0, hoehe = 0, esc = true, empf = true, tEsc = -99, tEmpf = -99, tv = {}, dlg = 0, unter = 0 }
  local q = H.q
  local u, i, m, r = q("VFAS", 0x0210, 1, UNIT_VOLT, 0), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0), q("RPM", 0x0500, 1, UNIT_RPM, 0)
  local z, h, v = q("Cells", 0x0300, 2, UNIT_VOLT, 0), q("Altitude", 0x0100, 1, UNIT_METER, 0), q("VSpeed", 0x0110, 1, UNIT_METER_PER_SECOND, 0)
  local cfg = { mah = m, kapaz = o.kapE or o.kap, zellenzahl = o.nE or o.n, akkuart = o.typE or o.typ }
  if cfg.kapaz == 0 then cfg.kapaz = nil end
  H.liste = { m }
  local function mit(k, s, name) if o[k] ~= false and o[k] ~= nil or (o[k] == nil and (k == "volt" or k == "strom")) then cfg[name] = s H.liste[#H.liste+1] = s end end
  mit("volt", u, "uGes") mit("strom", i, "strom") mit("rpm", r, "rpm") mit("zell", z, "zellen") mit("alt", h, "hoehe") mit("alt", v, "vario")
  local esc = { u, i, m, r, z }
  if o.fas then esc = { r } end                      -- Stromsensor am Empfaengerstrom, mAh zaehlt weiter
  function G.akku(p) G.soc, G.p1, G.p2, G.verb = p, 0, 0, 0 end
  function G.leer() G.soc = nil end
  G.akku(100)
  local n = 0
  function G.zelle() if not G.soc then return 0 end local c = 5000 / o.kap * o.rf * R[o.typ] return S.ocv(o.typ, G.soc) - G.i * c - G.p1 - G.p2 end
  function G.lauf(s, a, vz)
    G.i, vz = a or 0, vz or 0
    H.lauf(G.ws, s, function()
      n = n + 1
      local c = 5000 / o.kap * o.rf * R[o.typ]
      if G.soc then
        G.p1 = G.p1 + (G.i * c * 0.5 * (o.pol or 1) - G.p1) * 0.05 / 15 G.p2 = G.p2 + (G.i * c * 0.7 * (o.pol or 1) - G.p2) * 0.05 / 180
        local d = G.i * 0.05 / 3.6 G.soc, G.verb = G.soc - d / o.kap * 100, G.verb + d
        if G.escZ ~= false then G.zahl = G.zahl + d end
      end
      G.hoehe = G.hoehe + vz * 0.05
      local da = G.esc and G.empf
      if da and n % 4 == 0 then
        for _, s2 in ipairs(esc) do s2.an = true end
        local zz = math.max(0, G.zelle())
        u.x, i.x, m.x, r.x = math.floor(zz * o.n * 100 + 0.5) / 100, G.i, math.floor(G.zahl), G.i > 2 and 1000 + G.i * 100 or 0
        z.z = {} for k = 1, o.n do z.z[k] = zz - (k == 1 and 0.01 or 0) end z.x = zz * o.n
        if o.fas and not G.soc then i.x = 0 end
      elseif not da and H.t - math.max(G.tEsc, G.tEmpf) > 5 then for _, s2 in ipairs(esc) do s2.an = false end end
      if o.fas and G.empf then u.an, i.an, m.an = true, true, true u.x = G.soc and math.floor(G.zelle() * o.n * 100) / 100 or 0 i.x = G.soc and G.i or 0 m.x = math.floor(G.zahl) end
      if G.empf then h.an, v.an, h.x, v.x = true, true, G.hoehe, vz elseif H.t - G.tEmpf > 5 then h.an, v.an = false, false end
    end)
  end
  function G.stumm() for _, s2 in ipairs({u,i,m,r,z,h,v}) do s2.an, s2.x = false, 0 end z.z = nil end
  function G.start(k) G.ws = {} for j = 1, k or o.widgets or 1 do G.ws[j] = H.start(cfg, true) end end
  G.start()
  function G.regler(s, vz) G.esc, G.tEsc, G.escZ = false, H.t, false G.lauf(s, 0, vz) G.zahl, G.esc, G.escZ = 0, true, nil end
  function G.funkweg(s, a, vz) G.empf, G.tEmpf, H.tele.an, H.tele.x = false, H.t, false, 0 G.lauf(s, a, vz) G.empf, H.tele.an, H.tele.x = true, true, 1 end
  -- Pause am Boden: art «eigen» = Empfaenger laeuft weiter, «alles» = alles stromlos, «funke» = Funke auch aus; p = neuer Akku % oder nil = derselbe
  function G.pause(art, s, p)
    local alt = { G.soc, G.p1, G.p2, G.verb }
    local function akku() if p then G.akku(p) else G.soc, G.p1, G.p2, G.verb = alt[1], alt[2] * math.exp(-s/15), alt[3] * math.exp(-s/180), alt[4] end if not o.fas then G.zahl = 0 end end
    if art == "funke" then G.ws = {} H.K, H.offen = nil, nil collectgarbage() collectgarbage() H.t = 5 G.leer() H.uhr = H.uhr + s akku() G.stumm() G.start()
    elseif art == "funkedrin" then G.ws = {} H.K, H.offen = nil, nil collectgarbage() H.t = 5 H.uhr = H.uhr + s G.p1, G.p2 = 0, 0 G.stumm() G.start()
    elseif art == "eigen" then G.leer() if not o.fas then G.esc, G.tEsc = false, H.t end G.lauf(s) akku() G.esc = true
    else G.leer() G.funkweg(s, 0, 0) akku() end
  end
  function G.funkeNeu(s, a, vz) G.ws = {} H.K, H.offen = nil, nil collectgarbage() collectgarbage() H.t = 5 G.lauf(s, a, vz) G.stumm() G.start() end
  function G.x(j) local d = G.ws[j or 1].D.usedMah return d and d.x end
  function G.p(j) local d = G.ws[j or 1].D.batteryPct return d and d.x end
  function G.fl() return G.ws[1].dauer.fluege or 0 end
  function G.flug(mah, a) a = a or 0.008 * o.kap G.lauf(math.min(15, mah * 3.6 / a), a, 4) if mah * 3.6 / a > 15 then G.lauf(mah * 3.6 / a - 15, a, 0.1) end end
  function G.lande(s) G.lauf(20, 0, -G.hoehe / 20) G.lauf(s or 20) end
  return G
end

local falsch, n = {}, 0
local function gut(ok, was, G) n = n + 1 if not ok and #falsch < 12 then falsch[#falsch + 1] = string.format("%s: %s mAh statt %.0f, %.0f %% statt %.0f", was, tostring(G.x()), G.verb, G.p() or -1, G.soc) end end
local function pause(G, art, s, neu) if art == "weg" then G.funkweg(s, 0, 0) else G.pause(art, s, neu) end G.lauf(15) end
-- 1. Kalt, alt oder stark belastet, kurz nach dem Motor eine Pause: derselbe Akku. Mit und ohne eingetragene Kapazität
for _, typ in ipairs({ 1, 2, 4 }) do for _, rf in ipairs({ 1, 1.5, 3 }) do for _, kap in ipairs({ 5000, 0 }) do for _, proz in ipairs({ 5, 15, 25 }) do for _, art in ipairs({ "alles", "eigen", "funke", "weg" }) do
  local G = S.neu({ typ = typ, rf = rf, pol = 0.5, kapE = kap }) G.lauf(15) G.flug(50 * proz, 60) G.lauf(7) G.H.antwort = "alt" pause(G, art, 60)
  gut(G.x() and G.x() > G.verb - 60, string.format("derselbe, Art %d, x%.1f, %d mAh, %d %%, %s", typ, rf, kap, proz, art), G)
end end end end end
-- 2. Halbvoller Akku nach kurzem Flug: Akku % folgt der Spannung
for _, art in ipairs({ "funke", "eigen", "alles" }) do local G = S.neu({}) G.lauf(15) G.flug(400) G.lauf(40) G.H.antwort = "alt" pause(G, art, 60, 60) gut(G.p() < G.soc + 8, "halbvoll, " .. art, G) end
-- 3. Stromsensor am Empfänger: Sein Zähler läuft über den Wechsel weiter. Danach zählt nur der Verbrauch des neuen Akkus
for _, typ in ipairs({ 1, 3, 4, 5 }) do for _, art in ipairs({ "eigen", "alles", "funke" }) do for _, proz in ipairs({ 8, 15, 70 }) do for _, neu in ipairs({ 100, false }) do
  local G = S.neu({ typ = typ, fas = true }) G.lauf(15) G.flug(50 * proz) G.lande(20) G.H.antwort = neu and "neu" or "alt" pause(G, art, 60, neu or nil)
  local vor = math.abs((G.x() or 0) - G.verb) G.flug(1000) G.lande(15)
  gut(vor <= 60 and math.abs(G.x() - G.verb) <= 60, string.format("Zähler läuft weiter, Art %d, %s, %d %%, %s", typ, art, proz, neu and "neu" or "derselbe"), G)
end end end end
-- 4. Kapazität zu klein eingestellt oder unbekannt und weder Strom- noch Drehzahlsensor: nie still auf 0, höchstens eine Rückfrage
for _, kap in ipairs({ 2500, 3000, 0 }) do for _, proz in ipairs({ 6, 10, 16, 20, 25 }) do for _, art in ipairs({ "funkedrin", "alles", "weg" }) do for _, strom in ipairs({ true, false }) do
  local G = S.neu({ kapE = kap, strom = strom, rf = 1.3 }) G.lauf(15) G.flug(50 * proz, 75) G.lauf(8) G.H.antwort = "alt" pause(G, art, 120)
  gut(G.x() and G.x() > G.verb - 60, string.format("derselbe, %d mAh eingestellt, %d %%, %s, Strom %s", kap, proz, art, tostring(strom)), G)
end end end end
-- 5. Zähler läuft weiter, Motorstart 4 s nach dem Einstecken: Akku % beginnt beim neuen Akku. Danach Funke aus und an
for _, typ in ipairs({ 1, 2, 4 }) do for _, art in ipairs({ "eigen", "alles" }) do
  local G = S.neu({ typ = typ, fas = true }) G.lauf(15) G.flug(3500) G.lande(20) G.H.antwort = "neu"
  if art == "eigen" then G.pause(art, 60, 100) else G.pause(art, 60, 100) end G.lauf(4) G.flug(1000)
  gut(math.abs(G.x() - G.verb) <= 60 and math.abs(G.p() - G.soc) < 10, string.format("Motorstart nach 4 s, Art %d, %s", typ, art), G)
  G.lande(20) G.H.antwort = "alt" G.pause("funkedrin", 60) G.lauf(20) gut(math.abs(G.x() - G.verb) <= 60, string.format("danach Funke aus und an, Art %d, %s", typ, art), G)
end end
-- 6. Mehrere Widgets erkennen den neuen Akku gleich
for _, proz in ipairs({ 30, 80 }) do for _, rast in ipairs({ 15, 60 }) do
  local G = S.neu({ fas = true, widgets = 3 }) G.lauf(15) G.flug(50 * proz) G.lande(rast) G.H.antwort = "neu" G.pause("funke", 120, 100) G.lauf(20)
  for j = 1, 3 do gut(G.x(j) and G.x(j) <= 60, string.format("Widget %d von 3, %d %%", j, proz), G) end
end end
-- 7. Ohne Kapazität, Funke kurz nach der Landung aus, und ohne Spannungssensor: erkannt oder gefragt
for _, o in ipairs({ { kapE = 0, fas = true }, { volt = false, fas = true } }) do for _, rast in ipairs({ 8, 20, 60 }) do
  local G = S.neu(o) G.lauf(15) G.flug(4000) G.lauf(rast) G.H.antwort = "neu" G.pause("funke", 60, 100) G.lauf(25)
  gut(G.x() and G.x() <= 60, "Zähler läuft weiter, " .. (o.volt == false and "keine Spannung" or "keine Kapazität") .. ", Ruhe " .. rast .. " s", G)
end end
-- 8. LiFe: ein Servostoss von 5 A schliesst die Rückfrage nicht
do
  local G = S.neu({ typ = 3 }) G.lauf(15) G.flug(2500) G.lande(20) G.pause("eigen", 60, 100)
  local t = 0 while not G.H.offen and t < 25 do G.lauf(0.5) t = t + 0.5 end
  gut(G.H.offen ~= nil, "LiFe fragt", G) G.lauf(1) G.lauf(0.6, 5) G.lauf(2) gut(G.H.offen ~= nil, "Frage bleibt nach einem Servostoss", G)
  G.lauf(5, 5) gut(G.H.offen == nil, "der laufende Motor schliesst sie", G)
end
-- 9. Der Regler startet in der Luft neu, der Motor steht: hoch über dem Start fragt es im Sinkflug nicht
for _, typ in ipairs({ 1, 3 }) do local G = S.neu({ typ = typ, alt = true }) G.lauf(15) G.flug(1500) G.lauf(8, 0, 4) G.lauf(3, 0, -0.5) G.funkweg(35, 0, -0.5) G.zahl = 0 G.lauf(30, 0, -0.5) gut(G.hoehe > 15 and G.H.dialoge == 0, "keine Frage in der Luft, Art " .. typ, G) end
-- 10. Ruder prüfen direkt nach dem Einstecken: Die Servos ziehen 5 A, der neue Akku hat 95 %. Erkannt oder gefragt
for _, typ in ipairs({ 1, 3 }) do for _, fas in ipairs({ true, false }) do for _, art in ipairs({ "eigen", "funke" }) do
  local G = S.neu({ typ = typ, fas = fas }) G.lauf(15) G.flug(3500) G.lande(60) G.H.antwort = "neu" G.pause(art, 60, 95) G.lauf(1) for _ = 1, 3 do G.lauf(0.5, 5) G.lauf(0.4) end G.lauf(20)
  gut(G.x() and math.abs(G.x() - G.verb) <= 60, string.format("Servos beim Einstecken, Art %d, %s", typ, art), G)
end end end
-- 11. Derselbe Akku wieder drin, kurz geflogen, dann 25 s Empfangslücke unter Last: nichts geht verloren
do local G = S.neu({ kap = 2200 }) G.H.antwort = "alt" G.lauf(15) G.flug(220) G.lande(10) G.pause("eigen", 30) G.lauf(8) G.flug(90, 30) G.funkweg(25, 30, 0) G.lauf(10) gut(math.abs(G.x() - G.verb) <= 40, "Lücke nach dem Wiedereinstecken", G) end
-- 12. Funke im Flug neu gestartet: Akku % bleibt, auch kurz nach dem Motor und ohne Strom- und Drehzahlsensor
for _, strom in ipairs({ true, false }) do local G = S.neu({ strom = strom, rf = 2, alt = true }) G.H.antwort = "alt" G.lauf(15) G.flug(1000, 40) G.lauf(3, 40) G.funkeNeu(8, 40, 0) G.lauf(20, 40) gut(math.abs(G.p() - G.soc) < 8, "Funke im Flug neu, Motor läuft", G) G.lauf(8, 0, -0.5) gut(math.abs(G.p() - G.soc) < 8, "Funke im Flug neu, Motor aus", G) end
for _, x in ipairs(falsch) do ORIG[10](x) end
ORIG[10](#falsch == 0 and "gut" or "falsch, " .. n .. " Fälle")
