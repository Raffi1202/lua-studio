-- Alarme in Sonderfällen: was meldet sich, wie oft und in welcher Reihenfolge? Aufruf: lua alarmfaelle.lua <luabuild> <Layouts …>
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
UNIT_DB, UNIT_DBM, UNIT_BAR = UNIT_DB or 201, UNIT_DBM or 202, UNIT_BAR or 203
local LAY = { druck = arg[2], zelle = arg[3], mah = arg[4], jet = arg[5], zeit = arg[6], dbm = arg[7], dlg = arg[8], dbm2 = arg[9],
  h120 = arg[10], h150 = arg[11], h2 = arg[12], steht = arg[13], kopf = arg[14], speed = arg[15], speed2 = arg[16], viel = arg[17], viel2 = arg[18], viel3 = arg[19] }
local log, wer = {}, 0
local function q(x) return H.q("q", 0x100, 1, nil, x) end
local function neu(...)
  H.aus() for k in pairs(H.dateien) do H.dateien[k] = nil end
  for _, n in ipairs({ ... }) do H.dateien["layouts/" .. n .. ".lua"] = LAY[n]:gsub('id="[^"]*"', 'id="' .. n .. '"', 1) end
  for _, s in ipairs({ "akku", "zelle_tief", "verbraucht", "flammabriss", "kraftstoff_leer", "stoerung", "flugzeit", "empfang", "rx_akku", "kraftstoffdruck", "hoehe", "kapazitaet", "akkudaten_weg", "regler_heiss" }) do H.dateien["audio/de/" .. s .. ".wav"] = "RIFF" end
  system.playFile = function(p) log[#log + 1] = { t = H.t, w = wer, p = p:match("([^/]+)%.wav$") } end
  system.playTone, system.playNumber, system.playHaptic = function() log[#log + 1] = { t = H.t, w = wer, p = "ton" } end, function(n) log[#log + 1] = { t = H.t, w = wer, p = "zahl", x = n } end, function() end
  H.tele.an, H.tele.x, H.modell, H.liste, log = true, 1, "a", {}, {}
end
local function start(lay, cfg) local w = H.start(cfg, true) w.layout, w.L, w.tLade, w.de = lay, nil, 0, true return w end
local function lauf(ws, s, je) for i = 1, math.floor(s * 10 + 0.5) do H.t, H.uhr = H.t + 0.1, H.uhr + 0.1 if je then je(i / 10) end for k, w in ipairs(ws) do wer = k H.K.wecke(w) assert(not w.fehler, w.fehler) end end end
local function n(p) local k = 0 for _, l in ipairs(log) do if l.p == p then k = k + 1 end end return k end
local function fall(name, f) local ok, e = pcall(f) if not ok then error(name .. ": " .. tostring(e), 0) end end
local zahl = 0 local function gleich(a, b, was) zahl = zahl + 1 if a ~= b then error((was or "") .. ": " .. tostring(a) .. " statt " .. tostring(b), 2) end end

fall("Kraftstoffdruck: nur bei laufendem Motor", function()
  neu("druck") local d, r = q(0), q(0) local w = start("druck", { druck = d, rpm = r }) lauf({ w }, 40) gleich(#log, 0, "nie gelaufen")
  d.x, r.x = 3, 6000 lauf({ w }, 20) gleich(#log, 0, "guter Druck") d.x = 0.5 lauf({ w }, 5) assert(n("kraftstoffdruck") >= 1, "im Lauf gemeldet")
  r.x = 0 lauf({ w }, 5) log = {} lauf({ w }, 40) gleich(#log, 0, "nach dem Abstellen")
end)
fall("zwei Widgets: jede Meldung einmal, die eigene Wiederholung bleibt", function()
  neu("zelle") local u = q(8) local a, b = start("zelle", { uGes = u }), start("zelle", { uGes = u }) lauf({ a, b }, 10) u.x = 6.4 lauf({ a, b }, 13) gleich(n("zelle_tief"), 1, "erste Meldung")
  assert(a.meldung and b.meldung, "beide zeigen sie") lauf({ a, b }, 20) gleich(n("zelle_tief"), 3, "alle 10 s")
  a = nil collectgarbage() collectgarbage() log = {} lauf({ b }, 25) assert(n("zelle_tief") >= 2, "das andere spricht weiter")
end)
fall("Warnungen im Menü über Kreuz: jede meldet sich an ihrer Grenze", function()
  neu("mah") local m, u = q(0), q(24) local w = start("mah", { mah = m, uGes = u }) lauf({ w }, 5)
  local W = loadfile("werte.lua")() W.einzeln(w, W.grenzeSetzen(w, "mah", "usedMah", 1, 700))
  local function bei(x) while m.x < x do m.x = m.x + 10 lauf({ w }, 0.5) end log = {} m.x = x + 10 lauf({ w }, 4) return n("verbraucht") end
  gleich(bei(600), 1, "Warnung 2 bei 600") gleich(bei(700), 1, "Warnung 1 bei 700") gleich(bei(750), 1, "Warnung 3 bei 750")
  W.einzeln(w, W.grenzeSetzen(w, "mah", "usedMah", 1, nil)) gleich(w.L.rules.usedMah.folge, nil, "wieder geordnet")
end)
fall("Leiste: eine dritte Warnung verdeckt keine andere", function()
  neu("mah") local m, u = q(0), q(24) local w = start("mah", { mah = m, uGes = u, zellen = nil }) w.cfg.zellenzahl = 6 lauf({ w }, 5) for x = 0, 800, 20 do m.x = x lauf({ w }, 0.5) end u.x = 20.7 local da = {}
  lauf({ w }, 30, function() if w.meldung then da[w.meldung.t:match("^%a+")] = true end end) assert(da.Verbraucht and da.Zelle, "beide wechseln sich ab")
end)
fall("Turbine ohne die Kachel «Status»: die Abschaltung meldet sich", function()
  neu("jet") local w = start("jet") lauf({ w }, 5) gleich(w.D.turbineState, nil, "keine Kachel") assert(w.tu, "Turbine") w.tu.absch = { { neu = true, ansage = 1, text = "Flammabriss", t = 0 } } lauf({ w }, 1)
  gleich(n("flammabriss"), 1, "Ansage") assert(w.meldung and w.meldung.t:find("Flammabriss"), "Leiste")
end)
fall("Zwei Turbinen fallen aus: jede wird angesagt, die Leiste wechselt ab", function()
  neu("jet") local w = start("jet") lauf({ w }, 5) w.tu.n = 2
  w.tu.absch = { { neu = true, ansage = 2, text = "Kraftstoff leer" }, { neu = true, ansage = 6, text = "T2 2. Turbine ausgef." } }
  local da = {} lauf({ w }, 40, function() if w.meldung then da[w.meldung.t] = true end end)
  gleich(n("kraftstoff_leer"), 3, "Ursache") gleich(n("stoerung"), 3, "Folge") assert(da["Turbine  Kraftstoff leer"] and da["Turbine  T2 2. Turbine ausgef."], "Leiste")
end)
fall("Flugzeit: nach dem Flug noch zweimal, im Flug weiter; Motorschalter «aus» trotz Strom", function()
  for _, x in ipairs({ false, 1000, -1000 }) do
    neu("zeit") local i = q(20) local w = start("zeit", { strom = i, swMotor = x and H.q("SF", nil, nil, nil, x, 9) or nil }) lauf({ w }, 130) assert(n("flugzeit") >= 5, "im Flug: " .. n("flugzeit") .. " bei Schalter " .. tostring(x))
    i.x = 0 lauf({ w }, 6) log = {} lauf({ w }, 200) assert(n("flugzeit") <= (x == -1000 and 100 or 3), "am Boden: " .. n("flugzeit"))
  end
  neu("zeit") local w = start("zeit", { strom = q(1), swMotor = H.q("SF", nil, nil, nil, 1000, 9) }) lauf({ w }, 60) gleich(w.D.flightTime.x, 0, "Schalter aus, kein Motorstrom")
end)
fall("Empfang in dBm: Vorgabe heisst -95/-100, eigene Grenzen mit Minus", function()
  neu("dbm") local r = q(-60) local w = start("dbm", { rssi = r }) lauf({ w }, 5) for _, x in ipairs({ -76, -85, -94 }) do r.x = x lauf({ w }, 5) gleich(#log, 0, x .. " dBm") end r.x = -97 lauf({ w }, 5) assert(n("empfang") >= 1, "-97") gleich(w.meldung.t, "Empfang (RSSI)  -97 dBm", "Leiste")
  neu("dbm2") r = q(-88) w = start("dbm2", { rssi = r }) lauf({ w }, 8) gleich(#log, 0, "-88") r.x = -92 lauf({ w }, 5) assert(n("empfang") >= 1, "-92")
  neu("dbm") local a, b = q(70), q(-90) w = start("dbm", { rssi = a, rssi2 = b }) lauf({ w }, 3) local v = w.D.signalDb gleich(v.x - (v.v.ab or 0), 70, "Band in dB neben einem in dBm") gleich(v.v.u, "dB", "Einheit")
end)
fall("Wurfgleiter: ein neuer Wurf setzt die Verzögerung nicht zurück", function()
  neu("dlg") local b = q(3) local w = start("dlg", { bec = b }) lauf({ w }, 3) w.neuS = 1 log = {} b.x = 1.5 for _ = 1, 4 do lauf({ w }, 4) w.neuS = w.neuS + 1 end assert(n("rx_akku") >= 1, "gemeldet")
end)
fall("zwei Widgets mit verschiedenen Warnungen: jede Grenze einmal", function()
  neu("h120", "h150") local h = q(0) local a, b = start("h120", { hoehe = h }), start("h150", { hoehe = h }) lauf({ a, b }, 5) while h.x < 200 do h.x = h.x + 1 lauf({ a, b }, 0.2) end lauf({ a, b }, 5) gleich(n("hoehe"), 2, "120 und 150 m")
  neu("h2", "h150") h = q(0) a, b = start("h2", { hoehe = h }), start("h150", { hoehe = h }) lauf({ a, b }, 5) h.x = 130 lauf({ a, b }, 15) log = {} h.x = 160 lauf({ a, b }, 15) gleich(n("hoehe"), 1, "gleiche Grenze, andere Nummer")
end)
local function akku() neu("steht") local u, i, m = q(24), q(0), q(0) local w = start("steht", { uGes = u, strom = i, mah = m }) w.cfg.kapaz = 1000 lauf({ w }, 20) return w, u, i, m end
fall("mAh-Zähler bleibt im Flug stehen: die Warnungen kommen trotzdem", function()
  local w, _, i, m = akku() i.x = 24 while m.x < 360 do m.x = m.x + 20 lauf({ w }, 3) end gleich(n("verbraucht"), 0, "bei 360") lauf({ w }, 65)
  gleich(n("verbraucht"), 1, "600 mAh") assert(n("kapazitaet") >= 1, "70 %") gleich(w.D.usedMah.x, 360, "Anzeige bleibt beim Messwert")
end)
fall("Sensor am Empfänger, Flugakku abgesteckt: kein Akkualarm, im Flug bei 0 V schon", function()
  for _, flug in ipairs({ false, true }) do
    local w, u, i, m = akku() i.x = 24 while m.x < 900 do m.x = m.x + 20 lauf({ w }, 3) end if not flug then i.x = 0 lauf({ w }, 10) end
    assert(w.meldung, "leer") u.x = 0 lauf({ w }, 8) log = {} lauf({ w }, 40) if flug then assert(#log > 0, "im Flug") else gleich(#log, 0, "abgesteckt") end
  end
end)
fall("Kopfdrehzahl und Speed «unter»: Ruhe am Boden, Alarm im Flug", function()
  for _, x in ipairs({ { "kopf", "kopf", 1800, 1300 }, { "speed", "speed", 80, 30 } }) do
    neu(x[1]) local s, i = q(0), q(0) local w = start(x[1], { [x[2]] = s, strom = i }) lauf({ w }, 60) gleich(#log, 0, x[1] .. " vor dem Start")
    i.x = 30 lauf({ w }, 4) gleich(#log, 0, x[1] .. " beim Hochlaufen") s.x = x[3] lauf({ w }, 40) gleich(#log, 0, x[1] .. " im Flug")
    s.x = x[4] lauf({ w }, 3) assert(n("ton") >= 1, x[1] .. " Einbruch") i.x = 0 log = {} lauf({ w }, 25) assert(n("ton") >= 2, x[1] .. " Motor aus, noch in der Luft")
    s.x = 0 lauf({ w }, 12) log = {} lauf({ w }, 120) gleich(#log, 0, x[1] .. " nach der Landung") gleich(w.meldung, nil, x[1] .. " Leiste")
    i.x, s.x = 30, x[3] lauf({ w }, 20) s.x = x[4] lauf({ w }, 3) assert(n("ton") >= 1, x[1] .. " zweiter Flug")
  end
  neu("kopf") local w = start("kopf", { kopf = q(1300), strom = q(30) }) lauf({ w }, 45) assert(n("ton") >= 1, "Sollzahl nie erreicht")
  neu("speed2") local s, i = q(0), q(0) w = start("speed2", { speed = s, strom = i }) lauf({ w }, 20) i.x, s.x = 30, 50 lauf({ w }, 15) s.x = 35 log = {} lauf({ w }, 3) assert(n("ton") >= 1, "Reiseflug unter der Warnung")
  neu("speed") s, i = q(0), q(0) w = start("speed", { speed = s, strom = i }) lauf({ w }, 20) i.x, s.x = 30, 35 lauf({ w }, 40) assert(n("ton") >= 1, "Speed nie über der Grenze")
end)
-- Zelle und Höhe sind wichtig, der Regler weniger, die Flugzeit am wenigsten
fall("Vorrang: Akku und Höhe zuerst, dann Regler, zuletzt Flugzeit", function()
  neu("viel") local u, h, r, i = q(24), q(0), q(40), q(0) local w = start("viel", { uGes = u, hoehe = h, temp = r, strom = i }) w.cfg.zellenzahl = 6 lauf({ w }, 10)
  i.x = 20 lauf({ w }, 40) log = {} u.x, h.x, r.x = 18, 200, 120 local t0 = H.t
  while w.D.flightTime.x < 58 do lauf({ w }, 1) end
  local folge, erst = {}, {} for _, l in ipairs(log) do if l.p ~= "ton" and l.p ~= "zahl" and not erst[l.p] then erst[l.p] = l.t - t0 folge[#folge + 1] = l.p end end
  gleich(folge[3], "regler_heiss", "dritte Ansage: " .. table.concat(folge, " ")) assert(erst.zelle_tief and erst.hoehe and erst.zelle_tief < 6 and erst.hoehe < 6, "Akku und Höhe in den ersten 6 s")
  log = {} local z = { n = 0 } lauf({ w }, 120, function() local k = w.meldung and w.meldung.t:match("^%a+") z.n = z.n + 1 if k then z[k] = (z[k] or 0) + 1 end end)
  assert(n("flugzeit") >= 3 and n("regler_heiss") >= 3, "Unwichtiges kommt noch dran") assert(n("zelle_tief") >= 9 and n("hoehe") >= 9, "Wichtiges alle 10 bis 13 s: " .. n("zelle_tief") .. " " .. n("hoehe"))
  local wichtig = (z.Zelle or 0) + (z["H"] or 0) assert(math.abs(wichtig / z.n - 6 / 9) < 0.08, "Leiste: " .. wichtig / z.n) assert(z.Zelle > z.Reglertemp and z.Reglertemp > z.Flugzeit, "Anteile")
end)
fall("Vorrang: die Akkuwarnung bleibt neben dem Alarm der Flugzeit in der Leiste", function()
  neu("viel2") local u, i = q(24), q(20) local w = start("viel2", { uGes = u, strom = i }) w.cfg.zellenzahl = 6 lauf({ w }, 10) u.x = 20.7 lauf({ w }, 70)
  local da = {} lauf({ w }, 20, function() if w.meldung then da[w.meldung.t:match("^%a+")] = true end end) assert(da.Zelle and da.Flugzeit, "beide")
end)
fall("Priorität selbst gewählt: Flugzeit hoch, Zelle niedrig", function()
  neu("viel3") local u, r, i = q(24), q(40), q(20) local w = start("viel3", { uGes = u, temp = r, strom = i }) w.cfg.zellenzahl = 6 lauf({ w }, 30) log = {} u.x, r.x = 18, 120
  while w.D.flightTime.x < 39 do lauf({ w }, 0.1) end lauf({ w }, 10) local z = { n = 0 } lauf({ w }, 120, function() local k = w.meldung.t:match("^%a+") z.n, z[k] = z.n + 1, (z[k] or 0) + 1 end)
  assert(math.abs(z.Flugzeit / z.n - 0.5) < 0.06, "Leiste: " .. z.Flugzeit / z.n) assert(z.Reglertemp > z.Zelle and n("zelle_tief") >= 2, "das Übrige bleibt")
  gleich(w.L.rules.flightTime.prio, 1, "Flugzeit") gleich(w.L.rules.cellVoltage.prio, 3, "Zelle") gleich(w.L.rules.escTemp.prio, 2, "Vorgabe")
end)
fall("Hohe Alarme lösen dauernd neu aus: der heisse Regler wird trotzdem angesagt", function()
  neu("viel") local A, Z = loadfile("alarm.lua")(), { einheit = function() return "" end, wert = tostring }
  local L = { alarms = { "escTemp", "signalDb", "altitude" }, rules = {}, values = {}, colors = { alarm = 1, warn = 2 } } local w = { L = L, D = {}, meld = {}, de = true, pfad = "vorrang", tele = true }
  for _, id in ipairs(L.alarms) do L.rules[id], L.values[id], w.D[id] = { warns = {}, alarm = { at = 50, speech = true } }, { de = id, en = id }, { x = 0 } end A.raenge(L)
  for k = 1, 600 do H.t = H.t + 0.1 local hoch = k * 0.1 % 6 < 2.5 and 100 or 0 w.D.signalDb.x, w.D.altitude.x, w.D.escTemp.x = hoch, hoch, k > 100 and 100 or 0 A.alle(w, H.t, Z) end
  assert(n("regler_heiss") >= 1 and n("empfang") >= 2 and n("hoehe") >= 2, n("regler_heiss") .. " " .. n("empfang") .. " " .. n("hoehe"))
end)
fall("Unter 30 mAh: LiFe und NiMH", function()
  for _, x in ipairs({ { 3, 19.8 }, { 5, 7.5 } }) do
    neu("mah") local u, m, i = q(x[2]), q(0), q(0) local w = start("mah", { uGes = u, mah = m, strom = i, akkuart = x[1], zellenzahl = 6 }) lauf({ w }, 20) gleich(w.A.typ, x[1], "Akkuart")
    i.x = 5 for k = 1, 20 do m.x = k lauf({ w }, 0.5) end i.x = 0 lauf({ w }, 20)
    u.an, m.an, i.an, H.tele.an, H.tele.x = false, false, false, false, 0 lauf({ w }, 40) u.an, m.an, i.an, H.tele.an, H.tele.x = true, true, true, true, 1 m.x = 0 lauf({ w }, 20) gleich(w.D.usedMah.x, 20, "Akkuart " .. x[1])
  end
end)
fall("Unter 30 mAh: derselbe Akku zählt ohne Frage weiter, ein voller beginnt bei 0", function()
  for _, x in ipairs({ { 23.0, 20 }, { 25.2, 0 } }) do
    neu("mah") local u, m, i = q(23), q(0), q(0) local w = start("mah", { uGes = u, mah = m, strom = i }) w.cfg.zellenzahl = 6 lauf({ w }, 20)
    i.x = 5 for k = 1, 20 do m.x = k lauf({ w }, 0.5) end i.x = 0 lauf({ w }, 20) gleich(w.D.usedMah.x, 20, "vorher")
    u.an, m.an, i.an, H.tele.an, H.tele.x = false, false, false, false, 0 lauf({ w }, 40) u.an, m.an, i.an, H.tele.an, H.tele.x = true, true, true, true, 1 u.x, m.x = x[1], 0
    local d = H.dialoge lauf({ w }, 20) gleich(w.D.usedMah.x, x[2], "bei " .. x[1] .. " V") gleich(H.dialoge, d, "keine Frage")
  end
end)
io.write("gut ", zahl, "\n")
