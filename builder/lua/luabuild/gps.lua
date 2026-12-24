-- Lua Builder: GPS. Distanz zum Piloten, Trip, Position, Kurs und Satelliten. Nur geladen, wenn das Layout einen dieser Werte zeigt.
-- Pilotenpunkt: Am Boden wandert er mit dem Modell mit, sobald das GPS gut ist (7 Satelliten, Position ruhig). Mit dem Flug steht er fest
-- bis zum Akkuwechsel oder bis zum Knopf «Pilot hier». Beginnt ein Flug vorher, bleibt die Distanz bis nach der Landung leer.
local M = {}
local max, min, floor = math.max, math.min, math.floor
local GRAD_M = 111320                              -- m je Breitengrad
local SAT_GUT = 7
local RUHIG_M, RUHIG_S, OHNE_SAT_S = 10, 5, 15     -- m in so vielen s; ohne Zahl der Satelliten länger
local WEIT_M = 30                                  -- m: erst dann war es ein Flug, sonst nur ein Probelauf des Motors
local TEMPO = 5                                    -- m/s: schneller ist es geflogen, nicht getragen
local SPRUNG = 150                                 -- m/s: mehr ist ein Ausreisser, bis er 2 s lang bestätigt ist
local SCHRITT_M = 8                                -- m: kleinere Bewegungen zählen nicht zum Trip (Rauschen)
local SICHERN_S, STAND_S = 60, 300                 -- s: im Flug sichern; so alt darf der Stand nach einem Neustart sein
function M.neu() return { ring = {}, trip = 0 } end

-- Waagrechte Distanz in m; a, b = { Breite, Länge } in Grad
local function abstand(a, b)
  local dl = b[2] - a[2]
  if dl > 180 then dl = dl - 360 elseif dl < -180 then dl = dl + 360 end
  local y, x = (b[1] - a[1]) * GRAD_M, dl * GRAD_M * math.cos(math.rad((a[1] + b[1]) / 2))
  return math.sqrt(x * x + y * y)
end
M.abstand = abstand
local function sekunden()
  local ok, u = pcall(os.time)
  return ok and type(u) == "number" and floor(u) % 1000000 or nil
end

-- Position jetzt oder nil. Vor dem ersten Fix meldet der Sensor 0/0, Breite und Länge kommen einzeln an.
local function ort(w, t, now, s, zahl)
  local roh = s("gps")
  if roh == nil or OPTION_LATITUDE == nil or OPTION_LONGITUDE == nil then return nil end
  local la, lo = zahl(w.cfg.gps, OPTION_LATITUDE), zahl(w.cfg.gps, OPTION_LONGITUDE)
  if la == nil or lo == nil or la == lo and la == roh then return nil end   -- gewählt ist kein GPS-Sensor
  if la == 0 or lo == 0 or la < -90 or la > 90 or lo < -180 or lo > 180 then return t.p and now - t.tp < 3 and t.p or nil end
  local p = { la, lo }
  if t.p and abstand(t.p, p) > SPRUNG * max(1.5, now - t.tp + 0.5) then
    local k = t.sprung
    if k == nil or abstand(k, p) > SPRUNG * 1.5 then t.sprung = { la, lo, t = now } return t.p end
    k[1], k[2] = la, lo
    if now - k.t < 2 then return t.p end
    t.ring, t.tripP = {}, nil                      -- bestätigt: ab hier neu, die Strecke dazwischen zählt nicht
  end
  t.sprung, t.p, t.tp = nil, p, now
  return p
end
-- Blieb die Position n Sekunden lang am selben Fleck?
local function ruhig(r, n)
  local e, a = r[#r], r[#r - n]
  if a == nil or e.t - a.t > n * 2 then return false end
  for i = #r - n, #r - 1 do if abstand(r[i], e) > RUHIG_M then return false end end
  return true
end

-- Für einen Neustart im Flug: Pilotenpunkt, Trip und Uhrzeit in der Modelldatei
local function merken(w, t, now)
  local d, P = w.dauer, w.D.distance and t.P
  d.gpA, d.gpB, d.gpC, d.gpD = nil, nil, nil, nil
  if P then
    local a, b = floor((P[1] + 90) * 1e6 + 0.5), floor((P[2] + 180) * 1e6 + 0.5)
    d.gpA, d.gpB, d.gpC, d.gpD = a // 1000, a % 1000, b // 1000, b % 1000
  end
  d.gpT, d.gpU, t.tSich, w.dateiOffen = min(9999999, floor(t.trip * 1000 + 0.5)), sekunden(), now, true
end
local function vergessen(w, t)
  local d = w.dauer
  t.tSich = nil
  if d.gpU or d.gpA or d.gpT then d.gpA, d.gpB, d.gpC, d.gpD, d.gpT, d.gpU, w.dateiOffen = nil, nil, nil, nil, nil, nil, true end
end
local function holen(w, t)
  local d, u = w.dauer, sekunden()
  t.gelesen = true
  if d.gpU and u and (u - d.gpU) % 1000000 <= STAND_S then
    t.alt = { trip = (d.gpT or 0) / 1000, P = d.gpA and d.gpC and { (d.gpA * 1000 + (d.gpB or 0)) / 1e6 - 90, (d.gpC * 1000 + (d.gpD or 0)) / 1e6 - 180 } or nil }
  else vergessen(w, t) end
end

-- Neuer Akku (werte.lua): neuer Pilotenpunkt. War das Modell zuletzt in der Luft, kann es dort noch sein.
function M.akku(w, zaehler)
  local t = w.gp
  if t.f and zaehler then return end               -- der mAh-Zähler begann im Flug von vorn: kein Akkuwechsel
  t.alt = t.f and t.P and { trip = 0, P = t.P } or nil
  t.P, t.weit, t.gut, t.ring, t.tAlt = nil, nil, nil, {}, nil
  if not t.alt then vergessen(w, t) end
end
-- Knopf «Pilot hier». false = die Position ist noch nicht gut
function M.hier(w)
  local t = w.gp
  if not (w.tele and t.jetzt) or t.sat and t.sat < SAT_GUT then return false end
  t.P, t.weit, t.gut, t.alt = { t.jetzt[1], t.jetzt[2] }, true, true, nil
  local d = w.D.distance
  if d then d.m, d.n, d.summe, d.l = {}, 0, 0, nil end
  t.tSich = nil                                    -- im Flug gleich sichern
  return true
end
-- Knopf «Trip auf 0»
function M.tripNull(w)
  local t, d = w.gp, w.D.trip
  if d == nil or d.x == nil then return false end
  if w.gezaehlt then t.vorT = (t.vorT or 0) + t.trip end   -- die Flugliste zählt den ganzen Flug
  t.trip, t.tSich = 0, nil
  if t.alt then t.alt.trip = 0 end
  if w.flugW then w.flugW.trip = nil end
  d.m, d.n, d.summe, d.l = {}, 0, 0, nil
  return true
end

local function grad(x, plus, minus) return string.format("%s %.5f°", x < 0 and minus or plus, x < 0 and -x or x) end
-- an = es wird geflogen oder aufgezeichnet, motor = ein Antrieb läuft, hoch = über 15 m über dem Start
function M.lesen(w, now, s, zahl, an, motor, hoch, setze)
  local t, c, D = w.gp, w.cfg, w.D
  local sat, p, neu = s("gpsSat"), ort(w, t, now, s, zahl), false
  t.jetzt, t.sat = p, sat
  local r = t.ring
  if p == nil then if #r > 0 then t.ring = {} r = t.ring end
  elseif #r == 0 or now - r[#r].t >= 1 then
    neu = true
    r[#r + 1] = { p[1], p[2], t = now }
    if #r > OHNE_SAT_S + 1 then table.remove(r, 1) end
  end
  local gut = p ~= nil and (sat == nil and ruhig(r, OHNE_SAT_S) or sat ~= nil and sat >= SAT_GUT and ruhig(r, RUHIG_S))
  if gut then t.gut = true end
  local a = #r > 3 and (sat == nil or sat >= SAT_GUT) and r[#r - 3]
  local schnell = a and abstand(a, r[#r]) / (r[#r].t - a.t) > TEMPO
  if w.tele then t.f = (an or motor or hoch or schnell or w.rec == nil and w.boden == false) and true or false end
  local f = t.f

  -- Neustart oder lange Lücke im Flug: Punkt und Trip gelten weiter, am Boden nicht
  if not t.gelesen then holen(w, t) end
  if t.alt and (p or c.gps == nil and s("trip")) then
    t.tAlt = t.tAlt or now
    if f then
      t.P, t.weit, t.trip, t.alt = t.alt.P or t.P, true, t.trip + t.alt.trip, nil
    elseif gut or now - t.tAlt > 20 then t.alt = nil vergessen(w, t) end
  end
  if t.alt == nil and p then
    if not f and not t.weit then if gut then t.P = { p[1], p[2] } end
    elseif t.P and abstand(t.P, p) > WEIT_M then t.weit = true end
  end

  -- Trip: was der Sensor «Trip» von Ethos im Flug dazuzählt. Gibt es ihn nicht, rechnet das Lua die Strecke aus der Position.
  local zaehlt = f
  if w.rec ~= nil then zaehlt = w.rec end
  if c.trip then
    local x = s("trip")
    if t.tripQ ~= c.trip then t.tripQ, t.tripR = c.trip, nil end
    if x then
      if zaehlt and t.tripR and x > t.tripR and x - t.tripR <= 5 then t.trip = t.trip + x - t.tripR end
      t.tripR = x
    end
    t.tripP = p
  elseif neu then
    local weg = t.tripP and abstand(t.tripP, p)
    if weg and weg >= SCHRITT_M and zaehlt then t.trip = t.trip + weg / 1000 end
    if weg == nil or weg >= SCHRITT_M then t.tripP = p end
  end
  if f and w.tele and not t.alt then
    t.tBoden = nil
    if t.tSich == nil or now - t.tSich >= SICHERN_S then merken(w, t, now) end
  elseif t.tSich and w.tele then
    t.tBoden = t.tBoden or now
    if now - t.tBoden >= 10 then vergessen(w, t) end
  end

  setze("satellites", sat) setze("course", s("gpsKurs"))
  setze("trip", (c.trip and t.tripR or c.trip == nil and t.p) and t.trip or nil)
  local weit = t.P and p and abstand(t.P, p) or nil
  setze("distance", weit)
  local warten = nil                               -- bis die Position gut ist: «GPS sucht, 5 Sat»
  if w.tele and not f and (c.gps or c.gpsSat) and (p == nil or t.P == nil) then
    if sat then
      local n = string.format("%d Sat", floor(sat))
      warten = { (w.de and "GPS sucht, " or "Searching, ") .. n, n }
    else warten = { w.de and "GPS sucht" or "Searching GPS", "GPS" } end
  end
  local d = D.distance
  if d then d.wart, d.alarm = weit == nil and warten or nil, w.tele and f and weit or false end
  d = D.position
  if d then                                        -- bleibt nach einem Verlust stehen, dann grau
    d.x, d.text, d.grau = t.p and 1 or nil, t.p and grad(t.p[1], "N", "S") .. "|" .. grad(t.p[2], "E", "W") or warten and warten[1] or nil, p == nil or nil
  end
  if D.satellites then D.satellites.alarm = w.tele and t.gut and sat or false end
  if D.trip then D.trip.alarm = w.tele and f and D.trip.x or false end
end
return M
