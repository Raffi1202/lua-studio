-- Lua Studio V2: Verbrenner. Übernommen aus Gas Engine ECU 1.15 und Carb 0.15 (kern.lua): Zylinder, Kraftstoff aus Impulszähler oder
-- Durchfluss, Restzeit, Zündung, Zustand. Nur geladen bei einem Layout mit Verbrenner oder einem dieser Werte.
local M = {}
local floor, max, min = math.floor, math.max, math.min
local LAEUFT = 300               -- U/min: ab hier läuft der Motor
local MAX_SCHRITT, MAX_ML_S = 20, 10   -- ml: grösster glaubhafter Sprung des Zählers, dazu je Sekunde Lücke
local REST_AB, RING_S = 30, 5    -- s: Restzeit erst nach so viel Motorlauf; Abstand der Messpunkte
local LUECKE_S = 3
local NACH_S, NACH_ML = 180, 1000   -- s, ml: höchstens so viel wird nach einem Neustart nachgeholt
local function sekunden() local ok, u = pcall(os.time) return ok and type(u) == "number" and floor(u) % 1000000 or nil end
function M.neu() return { pt = {}, pv = {}, vorl = 0, flug = 0, lz = 0 } end
local function tank(w)
  local e = w.L and w.L.equipment or {}            -- gleich nach einem Layoutwechsel im Menü fehlt w.L kurz
  return (w.cfg.tank or 0) > 0 and w.cfg.tank or (e.tank or 0) > 0 and e.tank or nil
end
-- Knopf «Tank voll». false, Grund: die Tankgrösse fehlt. Der Zähler beginnt auch dann neu: Er gilt für alle Widgets des Modells
function M.voll(w)
  local t, g = w.gs, w.L == nil or tank(w)
  if not g and not (t.tQ or w.cfg.impulse or w.cfg.fluss) then return false, "groesse" end
  if not (t.tQ or w.cfg.impulse or w.cfg.fluss) then return false end   -- ohne Kraftstoffsensor gibt es nichts zu zählen
  t.ml, t.pt, t.pv, t.rest, w.dauer.gasMl, w.dauer.gasImp, w.dauer.gasU, w.dateiOffen = 0, {}, {}, nil, 0, t.imp, nil, true
  for _, id in ipairs({ "fuelMl", "fuelPct", "fuelUsed" }) do local e = w.D[id] if e then e.m, e.n, e.summe = {}, 0, 0 end end
  if not g then return false, "groesse" end
  return true
end

-- Läuft der Motor vermutlich, wenn die Drehzahl fehlt? Liegt das Modell still (Höhe), steht er. Er gilt auch
-- als abgestellt, wenn er zuletzt im Leerlauf drehte und der Kraftstoffsensor im selben Moment verstummte (Zündung aus, beide stromlos).
local function vermutlich(w, t)
  if t.vermut == false or w.hJetzt ~= nil and not w.unterwegs and w.lage and (w.zeitU or 0) - w.lage[3] >= 6 then return false end
  if not w.unterwegs and t.tRpm and t.tQ and (w.aus.impulse or w.aus.fluss) and math.abs(t.tQ - t.tRpm) <= 2.5 and (t.rpmVor or 0) < max(2500, (t.rpmMax or 0) * 0.45) then return false end
  return t.vermut
end
-- Drehzahl im Lauf ausgefallen: Der Motor läuft weiter, solange Kraftstoff fliesst oder das Modell in der Luft Höhe wechselt
function M.weiter(w, dt, hoch)
  local t = w.gs
  if not (w.tele and t.vermut and (hoch or os.clock() - (t.tFliesst or -99) < 2) and vermutlich(w, t)) then return false end
  t.lz = t.lz + min(dt, 1800)
  return true
end
local function kraftstoff(w, t, now, dt, s, lauf, motorAus)
  local zu, imp, fs = nil, s("impulse"), s("fluss")
  if fs and fs > MAX_ML_S * 60 then fs = nil end   -- so viel braucht kein Motor: Messfehler
  local d0, erst = w.dauer, t.ml == nil
  if t.impQ ~= w.cfg.impulse then if t.impQ then d0.gasImp = nil end t.impQ, t.imp, t.tImp, t.vorl = w.cfg.impulse, nil, nil, 0 end
  if imp then
    imp = floor(imp)
    if t.imp then
      local d, dz = imp - t.imp, now - t.tImp
      if d < 0 then d = imp end                    -- Zähler neu gestartet
      zu = d * ((w.cfg.mlImp or 0) > 0 and w.cfg.mlImp or 100) / 1000
      if zu > MAX_SCHRITT + min(dz, 120) * MAX_ML_S then zu = 0 end
      zu = max(0, zu - t.vorl)                     -- in der Lücke schon aus dem Durchfluss gezählt
      if zu > 0 and dz > 1 then for i = 1, #t.pt do if t.pt[i] > t.tImp then t.pv[i] = t.pv[i] + zu * min(1, (t.pt[i] - t.tImp) / dz) end end end
    end
    t.imp, t.tImp, t.vorl = imp, now, 0
  elseif fs and dt <= 5 and now - (t.tFs or now) <= 5 then
    zu = fs * max(dt, now - (t.tFs or now)) / 60
    t.vorl = t.vorl + zu
  elseif fs and (lauf and (t.fsLauf or t.liefVor) or lauf == nil and fs > 0 and (t.fsVor or 0) > 0) then    -- das Lua stand still oder der Empfang fehlte, der Motor lief weiter
    zu = (fs + (t.fsVor or fs)) / 2 * min(max(dt, now - (t.tFs or now)), 1800) / 60
    t.vorl = t.vorl + zu
  end
  if fs then t.tFs, t.fsLauf = now, lauf elseif imp then t.tFs = nil end
  local an = lauf or lauf == nil and vermutlich(w, t) or nil   -- ohne Drehzahl gilt, was sie zuletzt zeigte
  if zu and zu > 0 then t.tFliesst = now end
  if zu and zu > 0 or not an then t.tZu = now end
  t.fsVor = fs or t.fsVor
  t.ml = t.ml or w.dauer.gasMl or 0
  -- Neustart: was seit dem letzten Sichern verbraucht wurde, aus dem Zähler oder dem Durchfluss nachholen
  if erst then t.offen = true end
  if t.offen and (t.tErst == nil or not w.tele) then t.tErst = now end   -- die Frist beginnt erst mit dem Empfang: So lange nach dem Einschalten kann er fehlen
  if t.offen then
    local plus
    if imp and d0.gasImp then
      if imp >= d0.gasImp then plus = (imp - d0.gasImp) * ((w.cfg.mlImp or 0) > 0 and w.cfg.mlImp or 100) / 1000 zu = nil t.nur = true end
    elseif fs and lauf and d0.gasU and not w.cfg.impulse then
      local u = sekunden()
      local s = u and (u - d0.gasU) % 1000000
      if s and s <= NACH_S then plus = fs * s / 60 zu = nil end
    end
    if plus or now - t.tErst > 10 then t.offen = nil end
    if plus and plus <= NACH_ML then plus = max(0, plus - (t.nur and t.seitAn or 0)) t.ml, t.nach, t.flug = min(t.ml + plus, 1e6), plus, t.flug + plus end
  end
  -- der allererste Zählerstand des Modells: gleich sichern, sonst fehlt nach einem Neustart in der ersten Minute alles bis dahin
  if imp and d0.gasImp == nil and not t.offen then d0.gasMl, d0.gasImp, w.dateiOffen = floor(t.ml), imp, true end
  if zu and zu > 0 then t.ml, t.flug, t.seitAn = min(t.ml + zu, 1e6), t.flug + zu, (t.seitAn or 0) + zu end   -- flug: nur dieser Flug, für die Flugliste; seitAn: seit dem Start des Widgets
  if imp or fs then
    if t.tQ == nil and w.stand then local n = w.stand(w).gasMl if n and n ~= w.dauer.gasMl then t.ml, w.dauer.gasMl = n, n end end   -- Sensor kam später dazu: Stand des Modells
    if t.tQ and now - t.tQ > LUECKE_S and not imp then t.pt, t.pv, t.mittel, t.ring, t.rest = {}, {}, nil, nil, nil end
    t.tQ = now
  end
  local gr = tank(w)
  local rest = gr and max(0, gr - t.ml) or nil
  local n = #t.pt
  if n == 0 or now - t.pt[n] >= RING_S then        -- 13 Punkte = 60 s
    if n == 13 then table.remove(t.pt, 1) table.remove(t.pv, 1) n = 12 end
    n = n + 1
    t.pt[n], t.pv[n] = now, t.ml
    local v = 1
    while v < n and t.pt[v] < (t.seit or 0) do v = v + 1 end   -- erst ab dem Anlassen: Die Zeit davor drückt das Mittel
    local spanne = now - t.pt[v]
    t.mittel = spanne >= 20 and max(0, (t.ml - t.pv[v]) / spanne * 60) or nil
    if n >= 3 then t.ring = max(0, (t.ml - t.pv[n - 2]) / (now - t.pt[n - 2]) * 60) end
    t.rest = lauf and t.seit and now - t.seit >= REST_AB and rest and t.mittel and t.mittel > 0.5 and min(rest / t.mittel, 999) or nil
  end
  if not lauf then t.rest = nil end
  local da = t.tQ ~= nil and now - t.tQ < LUECKE_S
  if not da then t.rest = nil end
  -- sichern: beim Abstellen und jede Minute; beim Durchfluss auch gleich, sobald der Motor läuft: Ohne Zeit holt ein Neustart nichts nach
  local neu = lauf and fs and not w.cfg.impulse and not t.offen and not t.gesi
  t.gesi = lauf and (t.gesi or neu) or nil
  if zu and zu > 0 then t.tVerb = now end          -- ohne Drehzahl sichern, sobald 3 s nichts mehr verbraucht wurde
  if neu or floor(t.ml) ~= (w.dauer.gasMl or 0) and (t.liefVor and not lauf or not lauf and now - (t.tVerb or now) >= 3 or now - (t.tSich or now) >= 60) then
    d0.gasMl, w.dateiOffen, t.tSich, d0.gasImp, d0.gasU = floor(t.ml), true, now, t.imp, lauf and sekunden() or nil
  elseif d0.gasU and t.liefVor and not lauf then d0.gasU, w.dateiOffen = nil, true end
  t.tSich = t.tSich or now
  if not (t.tQ or t.ml > 0 and (w.cfg.impulse or w.cfg.fluss)) then rest = nil end   -- nie ein voller Tank ohne Sensor
  -- Der Motor läuft, es kommt aber kein Verbrauch mehr: Geber abgesteckt oder Sensor tot. Ein Tank, der stehen bleibt, täuscht. Fehlen die
  -- Daten, gilt das nach 8 s; steht der Zähler nur still, nach 60 s (im Leerlauf kommen die Impulse selten).
  -- Ohne Drehzahl und ohne Schalter weiss niemand, ob der Motor läuft: Dann gilt ein Sensor, der gesendet hat und jetzt fehlt, als ausgefallen.
  local fehlt = lauf == nil and vermutlich(w, t) ~= false and not motorAus and (w.aus.impulse or w.aus.fluss) and not da and now - max(t.tQ or now, w.tTeleDa or 0) >= 8
  t.tot = w.tele and (w.cfg.impulse or w.cfg.fluss) and (an and now - max(t.tZu or 0, t.seit or now) >= (da and 60 or 8) or fehlt) or nil
  if t.tot then t.rest = nil return nil, nil, nil, nil end
  return rest, rest and rest / gr * 100 or nil, fs or (da and t.ring) or nil, t.tQ ~= nil and t.ml or nil
end

-- rpm = Drehzahl, motorAus = Schalter «Motor aus» (nil = keiner), choke. Rückgabe: läuft der Motor (nil = unbekannt), eben angelassen
function M.lesen(w, now, dt, rpm, motorAus, choke, s, setze)
  local t, lauf, start = w.gs, nil, nil
  now = os.clock()                                 -- echte Uhr: stand das Lua still (Menü), zählt der Verbrauch trotzdem
  if w.tele and rpm then
    lauf = rpm >= LAEUFT
    if lauf and not t.lauf then t.seit = now end
    -- wieder angelassen: neuer Flug. Eine kurze 0 des Sensors ist kein Abstellen, erst ab 3 s
    if lauf and t.steht and now - t.steht >= 3 then start = true end
    t.steht = not lauf and (t.steht or now) or nil
    t.lauf, t.tRpm, t.vermut = lauf, now, nil
    t.rpmVor, t.rpmMax = rpm, max(t.rpmMax or 0, rpm)
  elseif t.tRpm and now - t.tRpm < LUECKE_S then lauf = t.lauf
  elseif w.tele and (w.cfg.rpm or w.cfg.kopf) and t.tRpm then      -- der Drehzahlsensor ist ausgefallen: unbekannt, nicht «steht»
    if t.vermut == nil then t.vermut = t.lauf or false end
    if motorAus then t.vermut = false end
    lauf, t.lauf = nil, nil
  elseif w.cfg.rpm or w.cfg.kopf then
    if t.tRpm and t.vermut == nil then t.vermut = t.lauf or false end   -- Empfang weg: lief er davor, falls die Drehzahl danach fehlt
    lauf, t.lauf = false, false
  end
  local an, eq = lauf, w.L.equipment
  if an == nil and motorAus == false and eq.gas and not eq.electric then an = t.vermut ~= false end   -- ohne Drehzahl sagt es der Schalter
  if an and w.tele then t.lz = t.lz + (t.lzVor and min(dt, 1800) or 0) end
  t.lzVor = an
  local zyl, hi, lo = (w.L.equipment.gas or {}).cylinders or 5, nil, nil
  local l, dm, da = {}, w.D.cylinderMax, 0
  local hoch = dm and (dm.m.hoch or {}) or {}
  local weg = nil                                  -- erster Zylinder, dessen Fühler gesendet hat und im Lauf ausfällt
  for i = 1, 5 do
    local x = i <= zyl and s("cht" .. i) or nil
    if i <= zyl and weg == nil and w.tele and w.aus["cht" .. i] then weg = i end
    setze("cylinder" .. i, x)
    if x and (hi == nil or x > hi) then t.heiss = i end
    if x then da = da + 1 hi, lo, hoch[i] = max(hi or x, x), min(lo or x, x), max(hoch[i] or x, x) end
    if i <= zyl then l[i] = x or false end
  end
  if weg == nil or not (lauf or lauf == nil and w.unterwegs) then t.tFuehler = nil else t.tFuehler = t.tFuehler or now end
  t.ohne = t.tFuehler and now - t.tFuehler >= 8 and weg or nil
  setze("cylinderMax", hi)
  if dm then dm.liste, dm.m.hoch = l, hoch end      -- Einzelwerte und ihre Höchstwerte für die Zylinderanzeige
  setze("cylinderDifference", da > 1 and hi - lo or nil)
  local kmax = nil
  for i = 1, 8 do local x = s("kanal" .. i) if x then kmax = max(kmax or x, x) end end
  setze("channelCurrentMax", kmax)
  if w.D.fuelPressure then                         -- steht der Motor, ist kein Druck da: kein Alarm
    local d, an, x, r = w.D.fuelPressure, lauf, s("druck"), w.L.rules.fuelPressure
    if an == nil then an = vermutlich(w, t) end
    if lauf == nil and motorAus ~= nil then an = not motorAus end
    local g, zu = r and (r.warns[1] or r.alarm), lauf == nil and an ~= false and x and x > 0   -- zu: ohne Drehzahl zählt jeder Druck
    -- Ohne Drehzahl erst scharf, wenn einmal Druck da war: Vorher steht der Motor
    if not w.tele or lauf == nil and motorAus then t.druckDa = nil elseif x and g and x > g.at then t.druckDa = true end
    if lauf == nil and not t.druckDa then an = false end
    t.anSeit = an and (t.anSeit or now) or nil
    local gilt = an == nil or t.anSeit and now - t.anSeit >= 5
    d.still = not (zu or lauf and gilt and not motorAus)   -- auch nicht in Min, Max und Ø
    -- Beim Abstellen kommt der Druck oft vor der Drehzahl auf 0: Ohne Motorschalter zählt ein Einbruch erst nach 3 s
    if motorAus == nil and x and d.m.min and x < d.m.min / 2 then t.tief = t.tief or now d.still = d.still or now - t.tief < 3 else t.tief = nil end
    setze("fuelPressure", x)
    d.alarm = w.tele and gilt and d.x or false
  end
  -- ohne Alarm auch keine Alarmfarbe: 0 bar bei stehendem Motor ist richtig
  if w.D.fuelPressure then w.D.fuelPressure.regel = w.D.fuelPressure.alarm and w.L.rules.fuelPressure or nil end
  local rest, proz, fluss, verbr = kraftstoff(w, t, now, dt, s, lauf, motorAus)
  setze("fuelUsed", verbr) setze("timeLeft", t.rest)
  if not w.tu then setze("fuelMl", rest) setze("fuelPct", proz) setze("fuelFlow", fluss)
    local u = s("ecuV")
    setze("ecuBattery", u)
    if w.D.ecuBattery then w.D.ecuBattery.alarm = u and u >= 1 and u or false end   -- ECU-Akku noch nicht angesteckt
  end
  setze("ignition", motorAus ~= nil and (motorAus and 0 or choke and 2 or 1) or nil)
  t.liefVor = lauf
  return lauf, start
end
-- Zustand des Motors, nach den Alarmen: 0 keine Daten, 2 läuft, 3 Warnung, 4 Alarm; steht er, «AUS»
function M.zustand(w, stufe)
  local d = w.D.engineState
  if not d then return end
  d.text = nil
  if not w.tele then d.x = 0
  elseif stufe >= 2 then d.x = 4
  elseif stufe == 1 then d.x = 3
  elseif w.gs.lauf then d.x = 2
  elseif w.gs.vermut ~= nil then d.x = 0           -- Drehzahlsensor ausgefallen: keine Daten
  else d.x, d.text = 0, w.de and "AUS" or "OFF" end
end
return M
