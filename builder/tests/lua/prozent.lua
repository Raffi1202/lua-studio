-- Akku %: folgt der Spannung, Berechnungsart, eigene Tabelle, Verzögerung der Alarme, Namen der Flugphasen.
-- Aufruf: lua prozent.lua <Ordner luabuild> <Layout automatisch> <Layout mit eigener Tabelle, aus Zellenspannung>
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
local n, falsch = 0, 0
local function fall(was, layout, f)
  for k in pairs(H.dateien) do H.dateien[k] = nil end
  H.dateien["layouts/lb-1.lua"], H.tele.an, H.tele.x = layout, true, 1
  local s = { u = H.q("VFAS", 0x0210, 1, UNIT_VOLT, 11.05), i = H.q("Current", 0x0200, 1, UNIT_AMPERE, 0.3), r = H.q("RPM", 0x0B60, 1, UNIT_RPM, 0), m = H.q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0), p = H.q("Fuel", 0x0600, 1, UNIT_PERCENT, 40) }
  local ok, e = pcall(f, s)
  n = n + 1 if not ok then falsch = falsch + 1 io.write(was, ": ", tostring(e), "\n") end
  H.aus() H.K = nil
end
local function start(s, felder, mehr) local c = { zellenzahl = 3, kapaz = 2200 } H.liste = {} for f, k in pairs(felder) do c[f] = s[k] H.liste[#H.liste + 1] = s[k] end for k, v in pairs(mehr or {}) do c[k] = v end return H.start(c, true) end
local function proz(w) return w.D.batteryPct and w.D.batteryPct.x end
local A, T = arg[2], arg[3]
local VOLL = 95.3                                    -- 12,4 V an 3S LiPo
-- 1. Der Befund vom 25.12.2026: 18 % bei 12,4 V. Der erste, zu tiefe Wert darf nie stehen bleiben
for _, x in ipairs({ 2.2, 3.5, 20 }) do fall("Strom steht auf " .. x .. " A", A, function(s) s.i.x = 20 local w = start(s, { uGes = "u", strom = "i" }) H.lauf({ w }, 5) s.i.x, s.u.x = x, 12.4 H.lauf({ w }, 20) H.nah(proz(w), VOLL, 1, "Akku %") end) end
fall("Drehzahl läuft", A, function(s) s.r.x = 9000 local w = start(s, { uGes = "u", rpm = "r" }) H.lauf({ w }, 5) s.u.x = 12.4 H.lauf({ w }, 20) H.nah(proz(w), VOLL, 1, "Akku %") end)
fall("Stromsensor fällt aus", A, function(s) s.i.x = 20 local w = start(s, { uGes = "u", strom = "i" }) H.lauf({ w }, 5) s.i.an, s.u.x = false, 12.4 H.lauf({ w }, 20) H.nah(proz(w), VOLL, 1, "Akku %") end)
fall("Akku gewechselt, nur Spannung", A, function(s) local w = start(s, { uGes = "u" }) H.lauf({ w }, 10) H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 20) H.tele.an, H.tele.x, s.u.x = true, 1, 12.4 H.lauf({ w }, 20) H.nah(proz(w), VOLL, 1, "Akku %") end)
fall("mAh-Sensor steht auf 0", A, function(s) local w = start(s, { uGes = "u", mah = "m" }) H.lauf({ w }, 10) s.u.x = 12.4 H.lauf({ w }, 30) H.nah(proz(w), VOLL, 2, "Akku %") end)
fall("Zellenzahl im Menü berichtigt", A, function(s) s.u.x = 12.4 local w = start(s, { uGes = "u", mah = "m" }, { zellenzahl = 4 }) H.lauf({ w }, 10) H.menue(w)("Zellenzahl (0 = wie im Builder)").setze(3) H.lauf({ w }, 20) H.nah(proz(w), VOLL, 2, "Akku %") end)
-- 2. Die gefährliche Gegenrichtung: ohne Zähler darf der Wert im Flug nicht oben stehen bleiben
fall("im Flug sinkt er mit", A, function(s) s.u.x = 12.4 local w = start(s, { uGes = "u", strom = "i" }) H.lauf({ w }, 10) s.i.x, s.u.x = 30, 11.1 H.lauf({ w }, 20) H.nah(proz(w), 20, 1, "Akku % bei 3,70 V") end)
-- 3. Berechnungsart, im Menü der Funke gewählt
local function art(a) return function(s)
  s.u.x = 12.4 local w = start(s, { uGes = "u", mah = "m", proz = "p" }) H.lauf({ w }, 10)
  H.menue(w)("Akku % aus").setze(a) s.m.x, s.i.x = 1100, 10 H.lauf({ w }, 10) return w end end
fall("automatisch: der Sensor gilt", A, function(s) H.nah(proz(art(1)(s)), 40, 0.1, "Akku %") end)
fall("Sensor", A, function(s) H.nah(proz(art(2)(s)), 40, 0.1, "Akku %") end)
fall("Verbrauch: 1100 von 2200 mAh", A, function(s) H.nah(proz(art(3)(s)), VOLL - 50, 2, "Akku %") end)
fall("Zellenspannung", A, function(s) H.nah(proz(art(4)(s)), VOLL, 1, "Akku %") end)
fall("Sensor gewählt, aber keiner da", A, function(s) local w = start(s, { uGes = "u" }, { prozArt = 2 }) H.lauf({ w }, 10) H.gleich(proz(w), nil, "Akku %") end)
-- 4. Eigene Tabelle aus dem Builder: 3,50 V leer, 4,00 V 50 %, 4,20 V voll
fall("eigene Tabelle", T, function(s) local w = start(s, { uGes = "u", proz = "p" })
  for _, x in ipairs({ { 12, 50 }, { 11.25, 25 }, { 12.3, 75 }, { 10.2, 0 }, { 12.9, 100 } }) do s.u.x = x[1] H.lauf({ w }, 5) H.nah(proz(w), x[2], 1, x[1] .. " V") end end)
fall("andere Akkuart im Menü: die Tabelle gilt nicht", T, function(s) s.u.x = 12 local w = start(s, { uGes = "u" }, { akkuart = 4 }) H.lauf({ w }, 10) H.nah(proz(w), 85, 1, "Li-Ion 4,00 V") end)
-- 5. Verzögerung: 8 s Einbruch bei Vollgas bleiben still, danach zählt sie von vorn
fall("kurzer Einbruch meldet sich nicht", A, function(s) s.u.x = 12.4 local w = start(s, { uGes = "u" }) H.lauf({ w }, 10) local kam
  for _ = 1, 3 do s.u.x = 10.2 H.lauf({ w }, 8, function() kam = kam or w.meldung end) s.u.x = 12 H.lauf({ w }, 3, function() kam = kam or w.meldung end) end H.gleich(kam and kam.t, nil, "Meldung") end)
fall("bleibt sie tief, meldet sie sich nach 10 s", A, function(s) s.u.x = 12.4 local w = start(s, { uGes = "u" }) H.lauf({ w }, 10) local ab
  s.u.x = 10.2 H.lauf({ w }, 20, function(t) if w.meldung and not ab then ab = t end end) H.nah(ab, 10.3, 0.6, "Sekunden bis zur Meldung") end)
fall("eigene Verzögerung 3 s", T, function(s) s.u.x = 12.4 local w = start(s, { uGes = "u" }) H.lauf({ w }, 10) local ab
  s.u.x = 10.2 H.lauf({ w }, 20, function(t) if w.meldung and not ab then ab = t end end) H.nah(ab, 3.3, 0.6, "Sekunden bis zur Meldung") end)
-- Prüfbefunde vom 25.12.2026
local function flug(s, sek, a) for _ = 1, sek do s.i.x = a s.m.x = s.m.x + a / 3.6 H.lauf({ s.w }, 1) end end
fall("Verbrauch: die Spannung fällt im Flug aus", A, function(s) s.u.x = 11.4 local w = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = 3 }) s.w = w H.lauf({ w }, 10) H.nah(proz(w), 50, 1, "in Ruhe")
  flug(s, 53, 30) H.nah(proz(w), 30, 2, "nach 440 mAh") s.u.an = false flug(s, 30, 30) H.nah(proz(w), 18.6, 2, "ohne Spannung") flug(s, 50, 30) H.nah(proz(w), 0, 1, "leer") if not w.meldung then error("kein Alarm") end end)
fall("Verbrauch: der Zähler kommt vor der Spannung", A, function(s) s.u.x, s.u.an = 11.1, false local w = start(s, { uGes = "u", mah = "m" }, { prozArt = 3 }) H.lauf({ w }, 5) H.gleich(proz(w), nil, "vor der Spannung") s.u.an = true H.lauf({ w }, 5) H.nah(proz(w), 20, 1, "danach") end)
fall("Verbrauch ohne Kapazität: die Spannung gilt", A, function(s) s.u.x = 11.1 local w = start(s, { uGes = "u", mah = "m" }, { prozArt = 3 }) H.lauf({ w }, 1) w.L.equipment.capacity = nil w.A.kapaz = 0 H.lauf({ w }, 5) H.nah(proz(w), 20, 1, "Akku %") end)
local function steht0(s, sek, a) s.i.x = a H.lauf({ s.w }, sek) end   -- Strom fliesst, der Zähler steht
for _, a in ipairs({ 1, 3 }) do
  fall("toter mAh-Sensor, Art " .. a, A, function(s) s.u.x = 12.4 local w = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = a }) s.w = w H.lauf({ w }, 10) steht0(s, 100, 30) H.nah(proz(w), VOLL - 37.9, 2, "nach 833 mAh") steht0(s, 150, 30) H.nah(proz(w), 0, 1, "leer") if not w.meldung then error("kein Alarm") end end)
  fall("der Zähler setzt aus und läuft weiter, Art " .. a, A, function(s) s.u.x = 12.4 local w = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = a }) s.w = w H.lauf({ w }, 10) flug(s, 53, 30) steht0(s, 132, 30) local vor = proz(w) H.nah(vor, 25, 2, "vor dem Wiederanlauf") s.m.x = s.m.x + 1 H.lauf({ w }, 1) H.nah(proz(w), vor, 1, "danach") flug(s, 20, 30) H.nah(proz(w), vor - 7.6, 2, "weiter") end)
  fall("grobe Schritte von 100 mAh, Art " .. a, A, function(s) s.u.x = 12.4 local w, q, unten = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = a }), 0, 100 s.w = w H.lauf({ w }, 10) s.i.x = 13.2
    H.lauf({ w }, 200, function() q = q + 12 * 0.05 / 3.6 s.m.x = q // 100 * 100 unten = math.min(unten, proz(w)) if w.meldung then error("Alarm bei " .. proz(w)) end end) H.nah(proz(w), VOLL - q / 22, 3, "Akku %") end)
end
local function sichtbar(sek, je) return function(s) local w, da = start(s, { proz = "p" }), 0 s.p.x = 80 H.lauf({ w }, 5) s.p.x = 5 H.lauf({ w }, sek, function(t, i) je(s, t) if w.meldung and w.meldung.t:find("Akku") then da = da + 0.05 end end) return da end end
-- Der verpasste Verbrauch übersteht den Neustart der Funke, das Ausstecken und «Auf 0»; er wird nie doppelt abgezogen
local function neuan(s) H.K.schreibe(s.w) H.aus() H.K = nil s.w = start(s, { uGes = "u", strom = "i", mah = "m" }) end
local function flugStart(s) s.u.x = 12.4 s.w = start(s, { uGes = "u", strom = "i", mah = "m" }) H.lauf({ s.w }, 10) end
fall("toter Zähler, Neustart in der Luft", A, function(s) flugStart(s) steht0(s, 130, 30) local vor = proz(s.w) H.nah(vor, VOLL - 49.2, 2, "vorher") neuan(s) s.u.x = 11.1 steht0(s, 12, 30) H.nah(proz(s.w), vor - 4.5, 6, "nachher") end)
fall("Aussetzer, dann Neustart in der Luft", A, function(s) flugStart(s) flug(s, 30, 30) steht0(s, 80, 30) flug(s, 10, 30) local vor = proz(s.w) H.nah(vor, VOLL - 45.5, 2, "vorher") neuan(s) flug(s, 12, 30) H.nah(proz(s.w), vor - 4.5, 2, "nachher") end)
fall("Aussetzer, gleicher Akku 20 s ausgesteckt", A, function(s) flugStart(s) flug(s, 50, 30) steht0(s, 50, 30) s.u.x, s.i.x = 11.6, 0 H.lauf({ s.w }, 10) local vor = proz(s.w) H.nah(vor, VOLL - 37.9, 2, "vorher")
  H.tele.an, H.tele.x = false, 0 H.lauf({ s.w }, 20) H.tele.an, H.tele.x, s.m.x = true, 1, 0 H.lauf({ s.w }, 20) H.nah(proz(s.w), vor, 2, "nachher") end)
fall("Strom steht am Boden auf 3,5 A, der Zähler ist gesund", A, function(s) s.i.x = 3.5 s.u.x = 12.4 s.w = start(s, { uGes = "u", strom = "i", mah = "m" }) H.lauf({ s.w }, 300) local vor = proz(s.w) flug(s, 60, 30) H.nah(proz(s.w), 100 - 22.7, 2, "nach 500 mAh") end)
fall("Drehzahl steht auf 0, toter Zähler", A, function(s) s.u.x = 12.4 s.w = start(s, { uGes = "u", strom = "i", mah = "m", rpm = "r" }) H.lauf({ s.w }, 10) steht0(s, 100, 30) H.nah(proz(s.w), VOLL - 37.9, 2, "Akku %") end)
fall("Spannung ohne Zellenzahl: unbekannt, nicht voll", A, function(s) s.u.x = 11.4 s.w = start(s, { uGes = "u", strom = "i", mah = "m" }, { zellenzahl = 0 }) H.lauf({ s.w }, 20) H.gleich(proz(s.w), nil, "Akku %") end)
fall("Lücken von 15 s im Empfang halten den Alarm nicht auf", A, function(s) local da = sichtbar(200, function(_, t) local an = t % 23 < 8 H.tele.an, H.tele.x = an, an and 1 or 0 end)(s) if da < 30 then error("nur " .. da .. " s sichtbar") end end)
for _, a in ipairs({ 1, 3 }) do
  fall("Spannung kommt nie, der Zähler läuft, Art " .. a, A, function(s) s.u.an = false local w = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = a }) s.w = w H.lauf({ w }, 12) flug(s, 240, 30) H.nah(proz(w), 9, 2, "Akku %") if not w.meldung then error("kein Alarm") end end)
  fall("Funke im Flug neu, danach keine Spannung, Art " .. a, A, function(s) s.u.x = 11.4 local w = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = a }) s.w = w H.lauf({ w }, 10) flug(s, 60, 30) H.nah(proz(w), 27, 2, "vorher") H.K.schreibe(w) H.aus() H.K, s.u.an = nil, false
    w = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = a }) s.w = w flug(s, 30, 30) H.nah(proz(w), 16, 3, "nachher") end)
end
fall("Layout neu geladen bei laufendem Motor", T, function(s) s.u.x = 12 local w = start(s, { uGes = "u", strom = "i", mah = "m" }, { prozArt = 1 }) s.w = w H.lauf({ w }, 10) flug(s, 100, 30) local vor = proz(w) H.nah(vor, 12, 2, "vorher") local c = {} for i, x in ipairs(w.L.equipment.curve) do c[i] = x end w.L.equipment.curve, w.A.kenn = c, c flug(s, 2, 30) H.nah(proz(w), vor, 2, "danach") end)
fall("Akkuart im Menü gewechselt bei laufendem Motor", A, function(s) s.u.x = 11.4 local w = start(s, { uGes = "u", strom = "i", mah = "m" }) s.w = w H.lauf({ w }, 10) flug(s, 60, 30) local vor = proz(w) H.menue(w)("Akkuart").setze(2) flug(s, 2, 30) H.nah(proz(w), vor, 2, "danach") end)
fall("Empfang setzt immer wieder aus: der Alarm kommt trotzdem", A, function(s) local da = sichtbar(120, function(_, t) local an = t % 13 < 9 H.tele.an, H.tele.x = an, an and 1 or 0 end)(s) if da < 50 then error("nur " .. da .. " s sichtbar") end end)
fall("einzelne gute Messwerte halten den Alarm nicht auf", A, function(s) local da = sichtbar(120, function(q, t) q.p.x = t % 8 < 0.25 and 35 or 5 end)(s) if da < 100 then error("nur " .. da .. " s sichtbar") end end)
fall("kurze Gasstösse lösen nichts aus", A, function(s) local da = sichtbar(120, function(q, t) q.p.x = t % 1.2 < 0.3 and 5 or 60 end)(s) H.gleich(da, 0, "Sekunden") end)
fall("Gaspausen von 2 s beginnen von vorn", A, function(s) local da = sichtbar(120, function(q, t) q.p.x = t % 10 < 2 and 60 or 5 end)(s) H.gleich(da, 0, "Sekunden") end)
-- 6. Flugphasen: Ethos nennt sie «FP1 (Thermik)», nach der letzten kommt «---»
local alt, PHASEN = system.getSource, {}
system.getSource = function(q) if type(q) == "table" and q.category == CATEGORY_FLIGHT - 1 then local x = PHASEN[q.member + 1] return { name = function() return x and "FP" .. q.member .. " (" .. x .. ")" or "---" end } end return alt(q) end
local function datei() local t = H.dateien["daten/a.txt"] or "" return t:match("\nmodell=([^\n]*)"), t:match("\nphasen=([^\n]*)") end
fall("Namen der Flugphasen in der Modelldatei", A, function(s) PHASEN = { "Reise", "Thermik", "Flugphase 2", "Kunst (3D)", "Zoom", "Landung Ä" }
  local w = start(s, { uGes = "u" }) H.lauf({ w }, 15) local m, p = datei() H.gleich(m, "a", "Modell") H.gleich(p, table.concat(PHASEN, "\t"), "Phasen")
  PHASEN = { "Reise", "Speed" } H.lauf({ w }, 50) H.gleich(select(2, datei()), "Reise\tSpeed", "nach dem Umbenennen")
  H.K.schreibe(w) H.aus() w = start(s, { uGes = "u" }) H.gleich(w.phasen, "Reise\tSpeed", "nach dem Neustart gelesen") end)
fall("ohne Layout auch", A, function() PHASEN = { "Start", "Speed" } H.dateien["layouts/lb-1.lua"] = nil local w = H.start({}, true) H.lauf({ w }, 20) H.gleich(select(2, datei()), "Start\tSpeed", "Phasen") end)
fall("kennt Ethos die Kategorie nicht, steht nichts da", A, function(s) PHASEN = {} local w = start(s, { uGes = "u" }) H.lauf({ w }, 20) H.gleich(select(2, datei()), nil, "Phasen") end)
io.write(falsch == 0 and "gut " .. n .. "\n" or falsch .. " von " .. n .. " falsch\n")
