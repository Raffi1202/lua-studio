-- Lua Builder: Wurfgleiter. Übernommen aus DLG 0.6 (kern.lua): Wurf und Landung erkennen, Wurfhöhe, Zahl der Starts, Arbeitszeit F3K.
-- Nur geladen, wenn das Layout einen dieser Werte zeigt oder das Modell ein DLG ist.
local M = {}
local floor, max, abs, min = math.floor, math.max, math.abs, math.min
local WURF_V = 4.0               -- m/s: ab diesem Steigen gilt es als Wurf
local END_H = 2                  -- m: darunter und ruhig ist es gelandet
local RUHIG_S, NEU_RUHE_S = 5, 1.5   -- s: gelandet; ab dann darf ein neuer Wurf den alten Flug abschliessen
local WEG_M, NEU_S = 1, 2        -- so viele m über END_H bleiben so viele s für den neuen Wurf, sonst war es ein Tiefflug
local WURF_MAX_S = { 6, 15, 15 } -- s: spätestens dann ist der Wurf zu Ende (von selbst, Schalter, Flugphase)
local LUECKE_S, OHNE_S = 3, 60

function M.neu() return {} end
-- Poker (Aufgabe E): Zielzeit in s aus dem Widget-Menü, sonst vom Builder
function M.poker(w)
  local p = (w.L.equipment.dlg or {}).poker
  return p and ((w.cfg.pokerZiel or 0) > 0 and w.cfg.pokerZiel or p) or nil
end
local function gelandet(t, f, zeit) if f.ziel and zeit and zeit >= f.ziel - 0.05 then t.treffer, t.ziel = (t.treffer or 0) + 1, nil end end

-- Arbeitszeit starten oder beenden (Knopf). Aufgabe C hat keine, dort zählt die Zeit vorwärts.
function M.arbeitszeit(w, now)
  local t, s = w.dl, (w.L.equipment.dlg or {}).work or 600
  if t.az and t.az.an then t.az.an = false return false end
  t.az = { an = true, rest = s > 0 and s or nil, t0 = now, tT = now }
  return true
end
local function wurfEnde(w, f)
  local x = f.w and f.w.peak
  f.w = nil
  if x == nil then return end
  local d = w.dauer
  w.dl.wurf = x
  d.wurfBest, w.dateiOffen = max(d.wurfBest or 0, max(0, floor(x + 0.5))), true
end

-- sw = { start, land, wurf } (Schalter, nil = keiner). zeit = Flugzeit bisher. Rückgabe: fliegt es, Flugzeit bis zur Landung, neuer Flug
function M.lesen(w, now, dt, h, vs, sw, zeit, setze)
  local t, e, d = w.dl, w.L.equipment.dlg or {}, w.dauer
  local f, ende, neu = t.f, nil, nil
  local azAn = t.az ~= nil and t.az.an
  if azAn and not t.azVor then t.treffer, t.ziel = 0, nil end   -- neue Runde
  t.azVor = azAn
  local sch = min(dt, 1)
  if f then                                        -- vorgemerkte Landung wieder löschen?
    f.t = f.t + dt
    if f.landT then
      if f.weg then
        f.weg = f.weg + sch
        if f.weg > NEU_S or (h and h < END_H) then f.landT, f.weg = nil, nil end
      elseif h and h > END_H + WEG_M then f.weg = 0
      elseif h == nil and w.tele and (f.ohneH or 0) >= LUECKE_S then f.landT = nil end
    end
  end
  local los = false
  if f == nil or (e.land ~= 2 and f.landT) then
    if e.start == 2 then los = sw.start == true and t.sVor == false
    else los = w.tele and vs ~= nil and vs >= WURF_V end
  end
  t.sVor = sw.start
  if los then
    if f then if f.w then wurfEnde(w, f) end ende = f.landT gelandet(t, f, ende) end
    f, neu, sch = { t = 0, w = { peak = h, t = 0 }, ruhig = 0 }, true, 0
    t.f = f
    d.starts, w.dateiOffen = (d.starts or 0) + 1, true
    zeit = 0
    -- Die Zielzeit gilt ab dem Wurf und bleibt, bis sie geflogen ist; nach drei Treffern gibt es keine mehr
    if azAn and (t.treffer or 0) < 3 then
      t.ziel = t.ziel or M.poker(w)
      f.ziel, t.sage = t.ziel, t.ziel
    end
  end
  if f then
    local ww = f.w
    if ww then
      ww.t = ww.t + sch
      if h and (ww.peak == nil or h > ww.peak) then ww.peak = h end
      local art, aus = e.throwEnd or 1, false
      if art == 2 then
        if sw.wurf then ww.an = true end
        aus = ww.an and sw.wurf == false
      elseif art == 3 then
        ww.phase = ww.phase or w.phase
        aus = w.phase ~= nil and w.phase ~= ww.phase
      else aus = ww.t >= 0.5 and vs ~= nil and vs < 0 end
      if aus or ww.t >= (WURF_MAX_S[art] or 6) then wurfEnde(w, f) end
    end
    if f.t >= 3 then
      if h == nil then
        f.ohneH = (f.ohneH or 0) + sch
        if f.ohneH >= LUECKE_S then f.ruhig = 0 end
      else
        f.ohneH = nil
        if h < END_H and (vs == nil or abs(vs) < 0.5) then
          if f.ruhig == 0 and not f.unten then f.tRuhe = zeit end
          f.ruhig, f.unten = f.ruhig + sch, true
          if f.ruhig >= NEU_RUHE_S - 0.05 and f.landT == nil then f.landT, f.weg = f.tRuhe, nil end
        else f.ruhig, f.unten = 0, false end
      end
    end
    f.ohneT = w.tele and 0 or (f.ohneT or 0) + sch
    local zu = nil
    if e.land == 2 then
      if sw.land == true and t.lVor == false then zu = zeit end
    elseif h and f.ruhig >= RUHIG_S then zu = f.landT or f.tRuhe end
    if zu == nil and f.ohneT >= OHNE_S and (f.unten or f.landT) then zu = f.landT or f.tRuhe or zeit end
    if zu then
      if f.w then wurfEnde(w, f) end
      t.f, ende = nil, zu
      gelandet(t, f, zu)
    end
  end
  t.lVor = sw.land
  local a, x = t.az, (e.work or 600) > 0 and (e.work or 600) or 0
  if a then
    if a.rest then
      if a.an then a.rest = max(0, a.rest - max(0, now - a.tT)) if a.rest <= 0 then a.an = false end end
      a.tT, x = now, a.rest
    else
      if a.an then a.zeit = now - a.t0 end
      x = a.zeit or 0
    end
  end
  setze("launchHeight", t.wurf) setze("launchBest", (d.wurfBest or 0) > 0 and d.wurfBest or nil) setze("launches", d.starts or 0) setze("workingTime", x)
  if w.D.workingTime then w.D.workingTime.alarm = a and a.an and x or false end   -- Warnungen nur, solange die Zeit läuft
  return t.f ~= nil, ende, neu
end

return M
