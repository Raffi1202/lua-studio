-- Lua Studio V2: GPS. Distanz zum Piloten, Trip, Position, Kurs und Satelliten. Nur geladen, wenn das Layout einen dieser Werte zeigt.
-- Startpunkt: Am Boden wandert er mit dem Modell mit, sobald das GPS gut ist (7 Satelliten, Position ruhig). Läuft ein Antrieb, steht er
-- fest; fehlt er noch, darf der Antrieb schon warmlaufen, solange das Modell nachweislich am Platz steht. Ist es einmal geflogen, verschiebt
-- ihn nur noch ein neuer Akku oder der Knopf «Startpunkt». Im Zweifel bleibt die Distanz leer: lieber keine Zahl als eine falsche.
-- t.luft = sicher in der Luft: schnell über Grund oder über dem Boden. Der Schalter der Aufzeichnung zählt dafür nicht.
-- t.alt = der Punkt von vor einem Neustart oder einer langen Lücke; er gilt weiter, wenn das Modell noch fliegt oder weit weg liegt.
local M = {}
local max, min, floor = math.max, math.min, math.floor
local GRAD_M = 111320                              -- m je Breitengrad
local SAT_GUT = 7
local RUHIG_M, RUHIG_S, OHNE_SAT_S = 10, 5, 15     -- m in so vielen s; ohne Zahl der Satelliten länger
local WEIT_M = 30                                  -- m: erst dann war es ein Flug, sonst nur ein Probelauf des Motors
local TEMPO = 5                                    -- m/s: schneller ist es geflogen, nicht getragen
local SPRUNG = 150                                 -- m/s: mehr ist ein Ausreisser, bis er 2 s lang bestätigt ist
local STEIG_M, HOCH_M = 7, 10                      -- m am Vario: so viel in 15 s oder mit Motor über dem Boden ist geflogen
local PLATZ_M = 25                                 -- m: so weit darf der Ort beim Warmlaufen daneben liegen, mit Höhe etwas mehr
local LUECKE_S, FERN_M = 30, 150                   -- länger ohne Telemetrie: vielleicht ein neuer Akku; so weit weg ist es eine Aussenlandung
local EINLAUF_S = 12                               -- s: so lange kann die Position nach dem ersten Fix auf den wahren Ort wandern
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
  if roh == nil then t.tWeg = now end
  if roh == nil or OPTION_LATITUDE == nil or OPTION_LONGITUDE == nil then return nil end
  local la, lo = zahl(w.cfg.gps, OPTION_LATITUDE), zahl(w.cfg.gps, OPTION_LONGITUDE)
  if la == nil or lo == nil or la == lo and la == roh then return nil end   -- gewählt ist kein GPS-Sensor
  if la == 0 or lo == 0 or la < -90 or la > 90 or lo < -180 or lo > 180 then return t.p and now - t.tp < 3 and t.p or nil end
  local p = { la, lo }
  -- Ausreisser: weiter, als das Modell seit der letzten Änderung kommt. Das GPS sendet je nach Einstellung 0,5 bis 10 Mal je Sekunde. Stand
  -- der Ort länger still und war der Empfang da, zählt das bisherige Tempo.
  local k, weit, fliegt = t.sprung, nil, t.luft or t.motor
  if t.p then
    local seit = now - t.tNeu
    weit = k and k.m or SPRUNG * min(2, seit + 0.3)
    if k == nil and seit > 1.5 and (t.tWeg or -1) < t.tNeu then weit = min(weit, max(SPRUNG * 0.4, 2 * (t.tempo or 0) * seit)) end
  end
  if t.p and abstand(t.p, p) > weit then
    if k == nil or abstand(k, p) > SPRUNG * 1.5 then t.sprung = { la, lo, t = now, m = weit } return t.p end
    k[1], k[2] = la, lo
    if now - k.t < 2 then return t.p end
    if not fliegt or abstand(t.p, p) > SPRUNG * (now - t.tNeu) then t.ring, t.tripP = {}, nil end   -- bestätigt: am Boden zählt die Strecke dazwischen nicht
  end
  if t.p == nil or t.p[1] ~= la or t.p[2] ~= lo then t.tNeu = now end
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

-- Für einen Neustart im Flug: Startpunkt, Trip und Uhrzeit in der Modelldatei
local function merken(w, t, now)
  local d, P = w.dauer, t.P
  d.gpH = t.boden and t.boden > -900 and t.boden < 9000 and floor((t.boden + 1000) * 10) or nil
  if w.D.distance then d.gpA, d.gpB, d.gpC, d.gpD = nil, nil, nil, nil end   -- ein zweites Widget nur mit Trip lässt den Punkt stehen
  if w.D.distance and P then
    local a, b = floor((P[1] + 90) * 1e6 + 0.5), floor((P[2] + 180) * 1e6 + 0.5)
    d.gpA, d.gpB, d.gpC, d.gpD = a // 1000, a % 1000, b // 1000, b % 1000
  end
  d.gpT, d.gpV, d.gpU, t.tSich, w.dateiOffen = min(9999999, floor(t.trip * 1000 + 0.5)), t.vorT and min(9999999, floor(t.vorT * 1000 + 0.5)) or nil, sekunden(), now, true
end
local function vergessen(w, t)
  local d = w.dauer
  t.tSich = nil
  if d.gpU or d.gpA or d.gpT then d.gpA, d.gpB, d.gpC, d.gpD, d.gpT, d.gpV, d.gpU, d.gpH, w.dateiOffen = nil, nil, nil, nil, nil, nil, nil, nil, true end
end
local function holen(w, t)
  local d, u = w.dauer, sekunden()
  t.gelesen = true
  if d.gpU and u and (u - d.gpU) % 1000000 <= STAND_S then
    if t.boden == nil or not t.luft then t.boden = d.gpH and d.gpH / 10 - 1000 or t.boden end
    t.alt = { trip = (d.gpT or 0) / 1000, vorT = d.gpV and d.gpV / 1000, P = d.gpA and d.gpC and { (d.gpA * 1000 + (d.gpB or 0)) / 1e6 - 90, (d.gpC * 1000 + (d.gpD or 0)) / 1e6 - 180 } or nil }
  else vergessen(w, t) end
end

-- Fliegt der Segler oder Wurfgleiter noch? Deren Erkennung schaut auf die Höhe über dem Start.
local function segelt(w)
  local a, b = w.sg and w.sg.f, w.dl and w.dl.f
  return a and not a.unten or b and not b.unten or false
end
-- Vielleicht ein neuer Akku: Der bisherige Punkt wartet als t.alt, bis klar ist, ob das Modell noch fliegt.
local function steht(t) return not (t.luft or t.motor or t.steigt or t.alt) end
local function offen(t)
  -- stand es am Boden, misst ein neuer Akku die Höhe neu; der Weg dazwischen ist getragen und zählt nicht zum Trip
  if steht(t) then t.tripP, t.boden = nil, nil end
  t.alt = t.P and { trip = 0, P = t.P, von = t.von } or t.alt
  t.P, t.weit, t.gut, t.ring, t.tAlt, t.altAus, t.luft, t.motor, t.platz, t.hr, t.tWegS, t.sucht = nil, nil, nil, {}, nil, nil, nil, nil, nil, nil, nil, nil
end
-- Neuer Akku (werte.lua). zaehler: der mAh-Zähler begann von vorn, das ist am Boden sicher ein neuer Akku
function M.akku(w, zaehler)
  local t = w.gp
  if zaehler and (t.luft and (t.P or not t.sgLand) or t.motor and t.weit or segelt(w)) then return end
  offen(t)
  t.hOk, t.t0 = nil, nil
  if zaehler or not t.alt then t.alt, t.boden = nil, nil vergessen(w, t) end
end
-- Knopf «Startpunkt». false = die Position ist noch nicht gut
function M.hier(w)
  local t = w.gp
  if not (w.tele and t.jetzt) or t.sat and t.sat < SAT_GUT then return false end
  t.P, t.weit, t.gut, t.alt = { t.jetzt[1], t.jetzt[2] }, true, true, nil
  local d = w.D.distance
  if d then d.m, d.n, d.summe, d.l = {}, 0, 0, nil end
  t.tSich = nil                                    -- im Flug gleich sichern
  return true
end
-- Knopf «Trip Reset»
function M.tripNull(w)
  local t, d = w.gp, w.D.trip
  if d and d.x == nil then return false end        -- ohne Trip im Layout: sein Zähler kommt trotzdem in die Modelldatei, darum auch auf 0
  t.vorT = (t.vorT or 0) + t.trip                  -- die Flugliste zählt den ganzen Flug
  t.trip, t.tSich = 0, nil
  if t.alt then t.alt.trip = 0 end
  if w.flugW and w.flugW.trip then w.flugW.trip = 0 end
  if d then d.m, d.n, d.summe, d.l = {}, 0, 0, nil end
  return true
end

local function grad(x, plus, minus) return string.format("%s %.5f°", x < 0 and minus or plus, x < 0 and -x or x) end
-- Fliegt das Modell? Nur sichere Zeichen. h = Höhe, grob = vom GPS. Gibt zurück, ob die Position schnell wandert.
local function luft(w, t, now, r, neu, sat, motor, h, grob)
  if h then
    local fest = motor or t.luft or t.alt
    local l = t.hr or {}
    t.hr = l
    if #l == 0 or now - l[#l].t >= 1 then
      l[#l + 1] = { h = h, t = now }
      if #l > OHNE_SAT_S + 1 then table.remove(l, 1) end
      local z = {}
      for i = 1, #l do z[i] = l[i].h end
      table.sort(z)
      t.tief = z[min(3, #z)]                       -- der tiefste Punkt der letzten 15 s, ohne einzelne Ausschläge
    end
    if not grob and h - t.tief > STEIG_M then t.luft = true end
    if t.boden == nil or not fest then t.boden = grob and h or t.tief end   -- ein Wurfstart zieht den Boden nicht mit
    -- Höhe vom GPS wandert auch am Boden: Der Nullpunkt folgt bis zum ersten Flug, 10 s verzögert, damit ein Start ihn nicht mitzieht
    if grob and not fest and not t.weit and not segelt(w) and #l > 10 then w.hStart = l[#l - 10].h end
    if h - t.boden > (grob and 2 * HOCH_M or HOCH_M) then t.luft = true end
  else t.hr = nil end
  -- schnell: 3 s lang, und nicht nur ein einzelner Sprung der Position
  local e, a, schnell = r[#r], r[#r - 3], false
  if a and neu then
    t.tempo = abstand(a, e) / (e.t - a.t)
    if t.tempo > TEMPO then
      local n = 0
      for i = #r - 2, #r do if abstand(r[i - 1], r[i]) > TEMPO / 2 then n = n + 1 end end
      schnell = n >= 2 and abstand(r[#r - 1], e) > TEMPO / 2
    end
  end
  -- wartet der alte Punkt und suchte das GPS erst, zählt das Tempo erst nach dem Einlaufen
  t.eil = t.alt and t.sucht and #r > 3 and #r <= EINLAUF_S and (t.tempo or 0) > TEMPO
  if schnell and not t.eil and (sat == nil or sat >= SAT_GUT) then t.luft = true end
  local flug = w.sg and w.sg.f or w.dl and w.dl.f
  -- Segler: Seine Landeerkennung allein genügt nicht (Hangwind), zusammen mit einem neuen Akku schon (M.akku)
  if flug then t.sgFlog, t.sgLand = true, nil elseif t.sgFlog and (w.sg or w.dl) then t.sgLand, t.sgFlog = true, nil end
  if t.luft and t.P then t.weit = true end         -- einmal geflogen: der Punkt bleibt
  if motor or segelt(w) or not ruhig(r, RUHIG_S) then t.tRuhe = nil else t.tRuhe = t.tRuhe or now end
  -- gelandet: 15 s ruhig auf der Höhe des Bodens. Ohne Höhe eine Minute, gegen den Hangwind kann ein Segler stillstehen.
  if t.luft and t.tRuhe and ruhig(r, OHNE_SAT_S) then
    local unten = h and max(h, t.boden) - min(h, t.boden) < HOCH_M
    -- fehlt der Punkt, würde er hier neu gesetzt: ein Segler kann auch tief im Hangwind stehen
    if now - t.tRuhe > 60 or t.P and (h == nil or unten) or unten and not (w.sg or w.dl) then t.luft, t.hr = nil, nil end
  end
  return schnell
end
-- an = es wird geflogen oder aufgezeichnet, motor = ein Antrieb läuft ("aus" = sicher keiner, nil = noch kein Wert dafür), h = Höhe, grob = sie kommt vom GPS
function M.lesen(w, now, s, zahl, an, motor, h, grob, setze)
  local t, c, D, still = w.gp, w.cfg, w.D, motor == "aus"
  if still then motor = nil end
  if not w.tele then
    if t.tWegS == nil then t.tWegS, t.von = now, t.p end
  elseif t.tWegS then
    if now - t.tWegS > 2 and t.sgLand and t.P == nil then t.luft, t.hr = nil, nil end   -- gelandet und ausgesteckt: jetzt darf der Punkt kommen
    if now - t.tWegS > 2 and steht(t) then t.boden, t.hr = nil, nil end
    if now - t.tWegS > LUECKE_S and (t.P or t.alt) then offen(t) end
    t.tWegS = nil
  end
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
  if not t.gelesen then holen(w, t) end
  if w.tele then
    t.t0 = t.t0 or now
    if grob and not t.hOk then h = nil end
    local schnell = luft(w, t, now, r, neu, sat, motor, h, grob)
    t.motor = motor and true or false
    -- Höhe vom GPS: bis es gut ist, gilt sie als Boden (werte.lua), aber nur, solange nichts auf einen Flug deutet
    if t.gut or t.luft or t.motor or schnell or segelt(w) or c.gps == nil and now - (t.t0 or now) > 25 then t.hOk = true end
    -- Platz = wo es zuletzt ohne Motor stand. Läuft er von Anfang an, zählt der erste Ort, aber nur, wenn das GPS erst suchte: Nach einem
    -- Neustart im Flug ist es sofort gut. Ein Heli ohne Höhe könnte dann schon schweben.
    if s("gps") ~= nil and (p == nil or sat and sat < SAT_GUT) then t.sucht = true end
    if p and not t.luft and (not motor or t.platz == nil and t.sucht and (h ~= nil or not w.L.equipment.heli)) then t.platz = { p[1], p[2] } end
    t.f = (an or motor or t.luft or c.gps == nil and w.rec == nil and w.boden == false) and true or false
  end
  local f, steigt = t.f, segelt(w)
  if w.tele then t.steigt = steigt end

  -- Neustart oder lange Lücke: Fliegt das Modell noch oder liegt es weit weg, gelten Punkt und Trip weiter
  if t.alt and w.tele then
    t.tAlt = t.tAlt or now
    if still then t.altAus = t.altAus or now end
    local a, seit, P = t.alt, now - t.tAlt, t.alt.P
    local weiter = t.luft or steigt or t.motor and not (t.altAus and now - t.altAus > 1)
    -- erst, wenn die Position das Tempo zeigt; nach einem Neustart sucht das Lua den GPS-Sensor noch einige Sekunden
    local vorbei = t.motor and not weiter and not t.eil and (t.sucht or #r > RUHIG_S or c.gps == nil and seit > 20)
    if not weiter and not vorbei and seit > 8 then
      if gut then
        weiter = P and abstand(P, p) > FERN_M and (a.von == nil or abstand(a.von, p) < 50)
        vorbei = not weiter
      elseif c.gps == nil then vorbei = seit > 20 end
    end
    if weiter and not (P or t.P) then t.luft = true end   -- es gab noch keinen Punkt: in der Luft keinen setzen, nach der Landung schon
    if weiter then t.P, t.weit, t.trip, t.vorT, t.alt = P or t.P, (P or t.P) ~= nil, t.trip + a.trip, a.vorT or t.vorT, nil merken(w, t, now)
    elseif vorbei then t.alt, t.boden = nil, h and (grob and h or t.tief) vergessen(w, t) end   -- der Boden von jetzt, gleich unten gebraucht
  end
  if t.alt == nil and p and w.tele and not t.weit then
    local setzen = gut and neu and not t.luft
    if t.motor and setzen then                     -- warmlaufen: nur, wenn der Punkt noch fehlt und das Modell am Platz steht
      setzen = t.P == nil and t.platz ~= nil and abstand(t.platz, p) < (h and 40 or PLATZ_M)
      if h then setzen = setzen and max(h, t.boden) - min(h, t.boden) < (grob and 8 or 3) end
    end
    if setzen then t.P = { r[#r - RUHIG_S][1], r[#r - RUHIG_S][2] }   -- der Ort vor 5 s: beim Losfliegen rutscht der Punkt nicht mit
    elseif t.motor and t.P and (sat == nil or sat >= SAT_GUT) and abstand(t.P, p) > WEIT_M then t.weit = true end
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
    local schritt = (t.tempo or 0) > 5 and 3 or SCHRITT_M      -- schnell: auch enge Kreise ganz zählen
    if weg and weg >= schritt and zaehlt then t.trip = t.trip + weg / 1000 end
    if weg == nil or weg >= schritt then t.tripP = p end
  end
  local fern = t.weit and p and t.P and abstand(t.P, p) > FERN_M     -- weit weg gelandet: gilt noch beim Suchen, auch nach einem Neustart
  if (f or steigt or fern) and w.tele and not t.alt then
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
  if w.tele and not t.luft and not t.weit and (c.gps or c.gpsSat) and (p == nil or t.P == nil) then
    if t.motor and gut then warten = w.de and { "Startpunkt setzen", "Start?" } or { "Set start point", "Start?" }   -- das GPS ist gut, der Punkt fehlt
    elseif sat then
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
