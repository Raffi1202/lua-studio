-- Lua Studio V2: Heli. Übernommen aus Heli RF (kern.lua): Governor (AppID 0x5125) und Scharf (0x5122, Bit 0) stehen in eigenen Rahmen.
-- Ethos legt dafür keine Sensoren an, darum werden sie hier direkt gelesen. Ein Wert gilt 5 s. Eigene Sensoren mit diesen AppIDs
-- gelten, wenn keine Rahmen kommen. PID- und Raten-Profil sind gewöhnliche Sensoren (suche.lua).
local M = {}
local GOV, ARM, GILT_S = 0x5125, 0x5122, 5
function M.neu() return {} end
local function rufe(q, f) local ok, v = pcall(function() return q[f](q) end) if ok then return v end return nil end
function M.lesen(w, now, zahl, s, setze)
  local t = w.he
  if t.leser == nil and now - (t.tLeser or -100) >= 5 then
    t.tLeser = now
    if sport and sport.getSensor then
      local ok, se = pcall(sport.getSensor, { appIdStart = 0x5120, appIdEnd = 0x512F })
      if ok and se then t.leser = se end
    end
  end
  for _ = 1, t.leser and 16 or 0 do
    local ok, f = pcall(t.leser.popFrame, t.leser)
    if not ok or not f then break end
    local a, x = rufe(f, "appId"), rufe(f, "value")
    if type(x) == "number" then
      if a == GOV then t.g, t.tG = x, now elseif a == ARM then t.a, t.tA = x, now end
    end
  end
  -- In Ethos gelöscht (Name «---», keine AppID mehr) oder 30 s still, obwohl Telemetrie da ist: nochmals suchen
  for k, id in pairs({ qG = GOV, qA = ARM }) do
    if t[k] and (rufe(t[k], "appId") ~= id or rufe(t[k], "name") == "---") then t[k] = nil end
    local still = t[k] and w.tele and rufe(t[k], "state") == false
    t[k .. "T"] = still and (t[k .. "T"] or now) or nil
    if still and now - t[k .. "T"] >= 30 then t[k], t[k .. "T"] = nil, nil end
  end
  -- eigene Sensoren: die Liste in Stücken zu 20 durchsehen, alle 30 s neu
  if (t.qG == nil or t.qA == nil) and system.getSources and CATEGORY_TELEMETRY_SENSOR and (t.l or now - (t.tL or -100) >= 30) then
    if t.l == nil then
      local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
      t.l, t.i, t.tL = ok and type(l) == "table" and l or {}, 0, now
    else
      local bis = math.min(#t.l, t.i + 20)
      for i = t.i + 1, bis do
        local a = rufe(t.l[i], "appId")
        if a == GOV then t.qG = t.qG or t.l[i] elseif a == ARM then t.qA = t.qA or t.l[i] end
      end
      t.i = bis
      if bis >= #t.l then t.l = nil end
    end
  end
  -- Ausgefallener eigener Sensor: Ethos lässt den letzten Wert stehen und meldet state() == false
  local function wert(x, tx, q) if tx and now - tx <= GILT_S then return x end return q and rufe(q, "state") ~= false and zahl(q) or nil end
  local g, a = wert(t.g, t.tG, t.qG), wert(t.a, t.tA, t.qA)
  if not w.tele then g, a = nil, nil end
  setze("governor", g and g >= 0 and g <= 9 and math.floor(g + 0.5) or nil)
  setze("armed", a and math.floor(a) % 2 or nil)
  setze("pidProfile", s("pid")) setze("rateProfile", s("rate"))
end
return M
