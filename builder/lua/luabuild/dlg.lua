-- Lua Studio V2: Wurfgleiter. Übernommen aus DLG 0.6 (kern.lua): Wurf und Landung erkennen, Wurfhöhe, Zahl der Starts, Arbeitszeit F3K.
-- Nur geladen, wenn das Layout einen dieser Werte zeigt oder das Modell ein DLG ist.
local M = {}
local floor, max, abs, min = math.floor, math.max, math.abs, math.min
local WURF_V = 4.0               -- m/s: ab diesem Steigen gilt es als Wurf
local WURF_S, WURF_M = 0.3, 1   -- s, m: so lange oder so viel muss es steigen, eine einzelne Vario-Spitze am Boden ist kein Wurf
local LUECKE_M = 10              -- m: so viel höher nach einer Empfangslücke war ein Wurf
local END_H = 2                  -- m: darunter und ruhig ist es gelandet
local RUHIG_S, NEU_RUHE_S = 5, 1.5   -- s: gelandet; ab dann darf ein neuer Wurf den alten Flug abschliessen
local WEG_M, NEU_S = 1, 2        -- so viele m über END_H bleiben so viele s für den neuen Wurf, sonst war es ein Tiefflug
local WURF_MAX_S = { 6, 15, 15 } -- s: spätestens dann ist der Wurf zu Ende (von selbst, Schalter, Flugphase)
local NULL_M = 20                -- m: von so hoch fällt es nicht in einem Schritt auf genau 0
local LIEGT_S, LIEGT_M, LIEGT_H = 20, 1, 10   -- s, m: so lange gleich hoch ist es gelandet, auch über dem Start
local LUECKE_S, OHNE_S = 3, 60
local HAND_M, WIEDER_M, STEIG_S = 2, 15, 3   -- m, m, s: 1,5 s so gleich hoch und dann so viel in so kurzer Zeit gestiegen: neuer Wurf, das schafft kein langsamer Gleitflug
local STEIG_M, STEIG_V = 20, 50  -- m, m/s: mehr auf einmal schafft kein Wurf, das ist ein Ausreisser
local ABLAUF_S = 4               -- s: so lange und die Verzögerung gilt die abgelaufene Arbeitszeit noch für den Alarm
local FORT_S = 900               -- s: so lange nach dem Wurf geht der Flug nach einem Neustart der Funke in der Luft weiter

function M.neu() return {} end
-- Poker (Aufgabe E): Zielzeit in s aus dem Widget-Menü, sonst vom Builder
function M.poker(w)
  local p = (w.L.equipment.dlg or {}).poker
  return p and ((w.cfg.pokerZiel or 0) > 0 and w.cfg.pokerZiel or p) or nil
end
local function gelandet(w, f, zeit)
  local t = w.dl
  if f.ziel and zeit and zeit >= f.ziel - 0.05 then
    t.treffer, t.ziel = (t.treffer or 0) + 1, nil
    if w.dauer.azU then w.dauer.azT, w.dauer.azZ, w.dateiOffen = t.treffer, nil, true end
  end
end

-- Laufende Arbeitszeit in der Modelldatei: Uhrzeit (Rest von 1 Mio. s) und Restzeit, bei Aufgabe C die verstrichene Zeit
local function merke(w, rest)
  local d, ok, u = w.dauer, pcall(os.time)
  d.azU, d.azR, d.azC, d.azT, d.azZ = nil, nil, nil, nil, nil   -- T, Z: Treffer und offenes Ziel beim Poker
  if w.dl.az and w.dl.az.an and ok and type(u) == "number" then d.azU, d.azR, d.azC = floor(u) % 1000000, rest, rest == nil and 0 or nil end
end
-- Nach einem Neustart der Funke läuft die Runde weiter, solange noch Zeit übrig ist
local function weiter(w)
  local t, d, ok, u = w.dl, w.dauer, pcall(os.time)
  if d.azU == nil or t.az then return end
  local seit = ok and type(u) == "number" and (floor(u) - d.azU) % 1000000 or 1e6
  local now = os.clock()
  if d.azR and seit < d.azR then t.az = { an = true, rest = d.azR - seit, t0 = now, tT = now }
  elseif d.azC and seit < 3600 then t.az = { an = true, t0 = now - seit, tT = now }
  else d.azU, d.azR, d.azC, d.azT, d.azZ, w.dateiOffen = nil, nil, nil, nil, nil, true end
  if t.az then t.azVor, t.treffer, t.ziel = true, d.azT or 0, d.azZ end
end
-- Funke im Flug neu gestartet: derselbe Flug. flU = Uhrzeit des Wurfs, bis zur Landung in der Modelldatei. Rückgabe: Sekunden seit dem Wurf
local function fortsetzen(w, h, unten)
  local d, ok, u = w.dauer, pcall(os.time)
  local seit = d.flU and ok and type(u) == "number" and (floor(u) - d.flU) % 1000000
  if seit and seit <= FORT_S and h > unten + WEG_M then w.dl.f = { t = max(3, seit), ruhig = 0 } return seit end
  if d.flU then d.flU, w.dateiOffen = nil, true end
end
-- Arbeitszeit starten oder beenden (Knopf). Aufgabe C hat keine, dort zählt die Zeit vorwärts.
function M.arbeitszeit(w)
  local t, s = w.dl, (w.L.equipment.dlg or {}).work or 600
  local now = os.clock()                           -- echte Uhr: im Menü oder in einer Rückfrage läuft die Zeit weiter
  w.dateiOffen = true
  if t.az and t.az.an then t.az.an = false merke(w) return false end
  t.az = { an = true, rest = s > 0 and s or nil, t0 = now, tT = now }
  merke(w, s > 0 and s or nil)
  return true
end
local function wurfEnde(w, f)
  local x = f.w and f.w.peak
  f.w = nil
  if x == nil then return end
  local d = w.dauer
  w.dl.wurf = x
  d.wurfBest, w.dateiOffen = max(d.wurfBest or 0, max(0, floor(x + 0.5))), true
  if w.fl then w.fl.merk = true end                -- Wurfhöhe gleich in die Flugliste, falls die Funke neu startet
end

-- In der Hand gefangen und wieder geworfen, ohne dass die Landung galt (über END_H oder zu kurz)? Rückgabe: { t = s seit dem Wurf, ende = Flugzeit beim Fangen }
local function wiederwurf(f, h, vs, zeit, dt, grenze)
  local k, a = f.kand, f.hand
  f.sturz = vs and vs < -WURF_V and 0 or (f.sturz or 0) + dt   -- s seit dem letzten schnellen Sinken: aus dem Schnellflug hochgezogen ist kein Wurf
  if h == nil then f.kand, f.hand = nil, nil return end
  if k then
    k.t = k.t + dt
    if h - k.h >= WIEDER_M then return k end
    if k.t > STEIG_S or h <= k.h then f.kand = nil end
  end
  if a and max(h, a.hi) - min(h, a.lo) <= HAND_M then
    a.t, a.hi = a.t + dt, max(h, a.hi)
    if h < a.lo - 0.3 then a.lo, a.z = h, zeit end   -- sinkt noch: später gefangen
    return
  end
  if a and h < a.hi - HAND_M then a.t, a.hi, a.lo, a.z = (a.t + dt) * HAND_M / (a.hi - h), h + HAND_M, h, zeit return end   -- sinkt: das Band geht mit
  if a and h > a.hi and a.t >= NEU_RUHE_S - 0.05 and f.sturz >= STEIG_S and a.hi <= grenze then f.kand = { h = a.hi, t = dt, ende = a.z } end
  f.hand = { t = 0, hi = h, lo = h, z = zeit }
end

-- sw = { start, land, wurf } (Schalter, nil = keiner). zeit = Flugzeit bisher. Rückgabe: fliegt es, Flugzeit bis zur Landung, neuer Flug, dessen Flugzeit bisher
function M.lesen(w, now, dt, h, vs, sw, zeit, setze)
  local t, e, d = w.dl, w.L.equipment.dlg or {}, w.dauer
  local f, ende, neu = t.f, nil, nil
  -- Fällt die Höhe im Flug von über 20 m in einem Schritt auf genau 0, liefert der Sensor nichts: Das ist keine Landung
  if not f or not w.tele then t.hVor = nil
  elseif h == 0 and (t.hVor or 0) > NULL_M then h = nil
  elseif h then t.hVor = h end
  if not t.geladen then t.geladen = true weiter(w) end
  if t.null and h then t.null = max(0, min(t.null, h)) if t.null == 0 then t.null = nil end end
  local unten = END_H + (t.null or 0)   -- Boden der letzten Landung über dem Start
  local fort = nil
  if not t.fortDa and w.tele and h and w.L.equipment.dlg then
    t.fortDa = true
    if f == nil then fort = fortsetzen(w, h, unten) f = t.f end
  end
  local azAn = t.az ~= nil and t.az.an
  if azAn and not t.azVor then t.treffer, t.ziel = 0, nil end   -- neue Runde
  t.azVor = azAn
  local sch = min(dt, 1)
  -- Ohne Vario-Sensor zeigt die Höhe selbst, wie schnell es steigt: über je eine halbe Sekunde. Die Höhe vom GPS springt dafür zu sehr
  local vw = vs
  if vs == nil and w.cfg.vario == nil and h and not w.gpsH then
    local seit = now - (t.vT or -9)
    if seit > 2 then t.vT, t.vH, t.vs = now, h, nil elseif seit >= 0.5 then t.vT, t.vH, t.vs = now, h, (h - t.vH) / seit end
    vw = t.vs
  end
  if f then                                        -- vorgemerkte Landung wieder löschen?
    f.t = f.t + dt
    if f.landT then
      if f.weg then
        f.weg = f.weg + sch
        if f.weg > NEU_S or (h and h < unten) then f.landT, f.weg = nil, nil end
      elseif h and h > unten + WEG_M then f.weg = 0
      elseif h == nil and w.tele and (f.ohneH or 0) >= LUECKE_S then f.landT = nil end
    end
  end
  -- Wurf in einer Empfangslücke: danach ist es viel höher als davor. Bis 3 s danach, so lange kann noch der alte Wert dastehen
  local g = t.vorL
  if not w.tele then if t.hL and g ~= t.hL then t.vorL, t.daL = t.hL, nil end
  elseif g then t.daL = t.daL or now if now - t.daL > 3 then t.vorL = nil end end
  local inL = g and w.tele and h and h - g[1] >= LUECKE_M and h - g[1] >= WURF_V * (now - g[2])
  if w.tele and h then t.hL = { h, now } end
  local los, landS = false, e.land == 2 and sw.land ~= nil   -- Schalter gewählt, aber auf der Funke keiner gesetzt: automatisch
  if f == nil or (not landS and f.landT) then
    if e.start == 2 and sw.start ~= nil then los = sw.start and t.sVor == false and now - (w.tTeleWeg or now) < LUECKE_S   -- Modell aus: kein Start
    elseif w.tele and vw ~= nil and vw >= (vs and WURF_V or WURF_V + 1) then
      local s = t.steigt or { t = -sch, h0 = h }   -- so lange steigt es schon, gehört zum Flug
      s.t, s.h, s.v = s.t + sch, h and max(h, s.h or h) or s.h, max(s.v or vw, vw)
      los, t.steigt = inL or s.t >= WURF_S - 0.01 or h ~= nil and s.h0 ~= nil and h - s.h0 >= WURF_M, s
    else los, t.steigt = inL, nil end
  else t.steigt = nil end
  t.sVor = sw.start
  -- mit Motor (F5K) steigt er auch ohne Wurf so schnell
  local kand = not los and f and not f.w and w.tele and e.start ~= 2 and e.land ~= 2 and not w.L.equipment.electric and wiederwurf(f, h, vs, zeit, sch, unten + LIEGT_H) or nil
  if f and not w.tele then f.kand, f.hand = nil, nil end   -- nach einem Aussetzer springt die Höhe, das ist kein Wurf
  local st = los and t.steigt
  local vor = kand and kand.t or st and st.t or 0
  if los or kand then
    if f then if f.w then wurfEnde(w, f) end ende = kand and kand.ende or f.landT gelandet(w, f, ende) end
    f, neu, sch = { t = vor, w = { peak = st and st.h or h, t = vor, h = h, tH = vor }, ruhig = 0 }, true, 0
    t.f, t.vMax, t.steigt, t.vorL = f, st and vs and st.v or nil, nil, nil
    local lh = w.D.launchHeight                    -- nach dem Akkuwechsel steht der letzte Wurf des alten Akkus noch da
    if lh then lh.m, lh.n, lh.summe, lh.l = {}, 0, 0, nil end
    w.zaehle(w, "starts")
    local ok, u = pcall(os.time)
    if w.L.equipment.dlg then d.flU, t.fortDa = ok and type(u) == "number" and floor(u) % 1000000 or nil, true end   -- sonst gehört flU dem Motorflug (werte.lua)
    w.dateiOffen = true
    zeit = vor
    -- Die Zielzeit gilt ab dem Wurf und bleibt, bis sie geflogen ist; nach drei Treffern gibt es keine mehr
    if azAn and (t.treffer or 0) < 3 then
      t.ziel = t.ziel or M.poker(w)
      f.ziel, t.sage = t.ziel, t.ziel
      if d.azU and t.ziel and d.azZ ~= t.ziel then d.azZ, w.dateiOffen = t.ziel, true end
    end
  end
  if f then
    local ww = f.w
    if ww then
      ww.t = ww.t + sch
      -- Startschalter schon beim Ausdrehen: das Wurfende zählt erst ab dem Steigen, ohne Steigen nach 15 s
      if vs and vs >= WURF_V and not ww.steigt then ww.steigt, ww.t = true, 0 end
      if h and h ~= ww.h and (ww.h == nil or h - ww.h <= STEIG_M + STEIG_V * (f.t - ww.tH)) then ww.h, ww.tH = h, f.t end
      if ww.h and (ww.peak == nil or ww.h > ww.peak) then ww.peak = ww.h end
      local art, aus = e.throwEnd or 1, false
      if art == 2 and w.cfg.swWurf == nil then art = 1 end   -- noch kein Schalter gewählt: von selbst
      if art == 2 then
        if sw.wurf then ww.an = true end
        aus = ww.an and sw.wurf == false
      elseif art == 3 then
        ww.phase = ww.phase or w.phase
        aus = w.phase ~= nil and w.phase ~= ww.phase and not (vs and vs >= WURF_V)   -- Start, dann Zoom: steigt noch
      else
        if vs and not ww.steigt then art = 2 end
        aus = ww.steigt and ww.t >= 0.5 and vw ~= nil and vw < 0
      end
      if aus or ww.t >= (WURF_MAX_S[art] or 6) then wurfEnde(w, f) end
    end
    if f.t >= 3 then
      if h == nil then
        f.ohneH = (f.ohneH or 0) + sch
        if f.ohneH >= LUECKE_S then f.ruhig = 0 end
      else
        f.ohneH = nil
        local still = (vs == nil or abs(vs) < 0.5)
        -- GPS hinkt bis 3 s nach: erst eine Ruhe mit Fahrt über Grund, die länger dauert, ist keine Landung
        if w.saust and f.ruhig > 4 then f.ruhig, f.unten, f.landT, f.weg = 0, false, nil, nil end
        if not still or w.saust and (f.lT or 0) > 4 or f.lT == nil or max(h, f.lHi) - min(h, f.lLo) > LIEGT_M then f.lT, f.lHi, f.lLo, f.lZ = 0, h, h, zeit
        else f.lT, f.lHi, f.lLo = f.lT + sch, max(h, f.lHi), min(h, f.lLo) end
        if f.lT >= LIEGT_S and h >= unten and h <= unten + LIEGT_H and not landS then f.ruhig, f.unten, f.landT, f.tRuhe, t.null = RUHIG_S, true, f.lZ, f.lZ, h
        elseif h < unten and still then
          if f.ruhig == 0 and not f.unten then f.tRuhe = zeit end
          f.ruhig, f.unten = f.ruhig + sch, true
          if f.ruhig >= NEU_RUHE_S - 0.05 and f.landT == nil then f.landT, f.weg = f.tRuhe, nil end
        else f.ruhig, f.unten = 0, false end
      end
    end
    f.ohneT = w.tele and 0 or (f.ohneT or 0) + sch
    local zu = nil
    if landS then
      if sw.land == true and t.lVor == false then zu = zeit end
    elseif h and f.ruhig >= RUHIG_S then zu = f.landT or f.tRuhe end
    if zu == nil and f.ohneT >= OHNE_S and (f.unten or f.landT) then zu = f.landT or f.tRuhe or zeit end
    if zu then
      if f.w then wurfEnde(w, f) end
      t.f, ende = nil, zu
      if w.L.equipment.dlg then d.flU, w.dateiOffen = nil, true end
      gelandet(w, f, zu)
    end
  end
  t.lVor = sw.land
  local a, x = t.az, (e.work or 600) > 0 and (e.work or 600) or 0
  if a then
    local echt = os.clock()
    if a.rest then
      if a.an then a.rest = max(0, a.rest - max(0, echt - a.tT)) if a.rest <= 0 then a.an, a.aus, w.dateiOffen = false, echt, true merke(w) end end
      a.tT, x = echt, a.rest
    else
      if a.an then a.zeit = echt - a.t0 end
      x = a.zeit or 0
    end
  end
  -- im Steigen steht noch der vorige Wurf da; in Min/Max zählt er nicht mehr mit
  if t.f and t.f.w then if w.D.launchHeight then w.D.launchHeight.x = t.wurf end else setze("launchHeight", t.wurf) end
  setze("launchBest", (d.wurfBest or 0) > 0 and d.wurfBest or nil) setze("launches", d.starts or 0) setze("workingTime", x)
  if w.D.workingTime then                          -- Warnungen nur, solange die Zeit läuft, und kurz nach dem Ablauf: knapp unter 0, damit auch die Grenze 0:00 gilt
    local r = w.L.rules.workingTime
    w.D.workingTime.alarm = a and (a.an and x or a.aus and os.clock() - a.aus < (r and r.wait or 1) + ABLAUF_S and -0.001) or false
  end
  return t.f ~= nil, ende, neu, fort, vor
end

return M
