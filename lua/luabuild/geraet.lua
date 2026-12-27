-- Lua Studio V2: Werte von Flugreglern und Zusatzsensoren, die Ethos beim Suchen nicht als Sensor anlegt (DIY-Bereich 0x5000–0x53FF).
-- Dieselbe AppID heisst je Gerät etwas anderes, darum gilt nur, was in der Ausrüstung gewählt ist. Kommt ein Wert wirklich an, legt das
-- Lua den Sensor an, setzt ihn in ein leeres Feld und schreibt die Werte hinein: Sensoren aus einem Lua bekommen keine Funkwerte.
-- Quellen: Rotorflight und Betaflight telemetry/smartport.c, oXs_on_RP2040 sport.h (Stand 11.2026).
local M = {}
local floor = math.floor
local JE_LESEN, JE_RAHMEN, MIN_RAHMEN, FRISCH_S = 20, 8, 5, 10
local MAH = { "mah", "mAh", "mAh", "UNIT_MILLIAMPERE_HOUR", 100000 }   -- { Sensorfeld, Name deutsch, Name englisch, Einheit, grösster Wert, Zuschlag }; Zuschlag: openXsensor zählt mit 3D-Fix 100 zu den Satelliten
local GERAETE = {
  { name = "Rotorflight", kurz = "RF ", leser = { { 0x5130, 0x5131 }, { 0x5250, 0x5260 } }, [0x5250] = MAH, [0x5260] = { nil, "Zellen", "Cells", nil, 24 },
    [0x5130] = { "pid", "PID Profil", "PID profile", nil, 20 }, [0x5131] = { "rate", "Rate Profil", "Rate profile", nil, 20 } },
  { name = "Betaflight", kurz = "BF ", leser = { { 0x5250, 0x5250 } }, [0x5250] = MAH },
  { name = "openXsensor", kurz = "oXs ", leser = { { 0x5100, 0x5100 }, { 0x5123, 0x5123 } }, [0x5100] = { "gpsSat", "Sats", "Sats", nil, 100, 100 }, [0x5123] = MAH },
}
-- R: Kennung (AppID * 64 + Physical ID) -> { a, p, n = Zahl der Rahmen, t = Zeit, x = Wert }, S: Kennung -> Sensor in Ethos
function M.neu() return { L = {}, R = {}, S = {}, tS = {} } end
function M.geraet(w) return GERAETE[w.L and w.L.equipment.device or 0] end
local function rufe(q, f)
  if q == nil or type(q[f]) ~= "function" then return nil end
  local ok, v = pcall(q[f], q)
  if ok then return v end
  return nil
end
local function lebt(q, a) return q ~= nil and rufe(q, "appId") == a and rufe(q, "name") ~= "---" end

function M.lesen(w, now)
  local G, t = M.geraet(w), w.ge
  if G == nil or sport == nil or sport.getSensor == nil then return end
  if now - (t.tLeser or -100) >= 5 then            -- fehlende Leser alle 5 s neu versuchen
    t.tLeser = now
    for i, b in ipairs(G.leser) do
      if t.L[i] == nil then
        local ok, l = pcall(sport.getSensor, { appIdStart = b[1], appIdEnd = b[2] })
        if ok and l then t.L[i] = l end
      end
    end
  end
  for i = 1, #G.leser do
    for _ = 1, t.L[i] and JE_RAHMEN or 0 do
      local ok, f = pcall(t.L[i].popFrame, t.L[i])
      if not ok or not f then break end
      local a, p, x = rufe(f, "appId"), rufe(f, "physId"), rufe(f, "value")
      local d = type(a) == "number" and G[floor(a)]
      if d and d[6] and type(x) == "number" and x >= d[6] then x = x - d[6] end
      if d and type(x) == "number" and x == x and x >= 0 and x <= d[5] then
        a, p = floor(a), type(p) == "number" and floor(p) % 32 or 0x1B
        local k = a * 64 + p
        local r = t.R[k] or { a = a, p = p, n = 0 }
        t.R[k], r.n, r.t, r.x = r, r.n + 1, now, x
        if a == 0x5260 then                        -- Zellenzahl des Flugreglers: gilt, wenn sonst keine angegeben ist. Diese Nummer sendet nur Rotorflight.
          t.echt = true
          local z = x >= 1 and floor(x) or nil
          if z ~= t.zellen then t.zellen, w.neuAn = z, true end
        end
        local q = t.S[k]
        if q and now - (t.tS[k] or -9) >= 1 then t.tS[k] = now pcall(q.rawValue or q.value, q, x) end
      end
    end
  end
end

-- Neue Sensoren gleich zuordnen: die Sensorliste von Ethos zeigt sie erst nach dem Neuladen des Modells. Belegtes und Geleertes bleibt,
-- ebenso ein Feld, dessen gewählter Sensor nur gerade fehlt: Den holt kern.lua zurück, sobald es ihn wieder gibt.
local function frei(w, G, f)
  local a = tonumber(tostring(w.ids[f] or ""):match("^(%d+):"))
  return w.cfg[f] == nil and not (w.leerF and w.leerF[f]) and (w.ids[f] == nil or a ~= nil and G[a] ~= nil)
end
local function zuordnen(w, G, t)
  local neu = false
  for k, q in pairs(t.S) do
    local d = G[k // 64]
    local f = d and d[1]
    if f and frei(w, G, f) and lebt(q, k // 64) then w.cfg[f], w.ersatz[f], neu = q, nil, true end
  end
  return neu
end
local function anlegen(w, G, r)
  local d = G[r.a]
  local ok, x = pcall(function()
    local x = SENSOR_TYPE_DIY and model.createSensor({ type = SENSOR_TYPE_DIY }) or model.createSensor()
    x:name(G.kurz .. d[w.de and 2 or 3])
    x:appId(r.a)
    x:physId(r.p)
    return x
  end)
  if not ok or not x then return nil end
  pcall(x.module, x, 0)
  local e = d[4] and _ENV[d[4]]
  if e then pcall(x.unit, x, e) pcall(x.protocolUnit, x, e) end
  pcall(x.minimum, x, 0)
  pcall(x.maximum, x, d[5])
  pcall(x.rawValue or x.value, x, r.x)
  return x
end
-- Ein kleiner Schritt je Aufruf. A: in diesem Modell schon Angelegtes, für alle Widgets gemeinsam.
-- Rückgabe: nil = nichts zu tun, false = in Arbeit, Zahl = so viele Sensoren neu (0: nur zugeordnet), "voll" = Ethos nimmt keinen mehr an
function M.pflegen(w, now, A)
  local G, t = M.geraet(w), w.ge
  local J = t.J
  if G == nil or not J and now < (t.tPflege or 0) then return nil end
  if w.L.equipment.deviceGuess and not t.echt then return nil end   -- nur vorgewählt: Kontronik und SM-Modellbau nutzen dieselben Nummern
  if J == nil then
    t.tPflege = now + 2
    local offen = false
    for k, r in pairs(t.R) do
      if t.S[k] and not lebt(t.S[k], r.a) then t.S[k] = nil end   -- in Ethos gelöscht
      if t.S[k] == nil and r.n >= MIN_RAHMEN and now - r.t <= FRISCH_S then offen = true end
    end
    if not offen then return zuordnen(w, G, t) and 0 or nil end
    local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
    t.J = { l = ok and type(l) == "table" and l or {}, i = 0, n = 0 }
    return false
  end
  if J.i < #J.l then
    local bis = math.min(#J.l, J.i + JE_LESEN)
    for i = J.i + 1, bis do
      local a, p = rufe(J.l[i], "appId"), rufe(J.l[i], "physId")
      local k = type(a) == "number" and G[floor(a)] and floor(a) * 64 + (type(p) == "number" and floor(p) % 32 or 0x1B)
      if k and lebt(J.l[i], a) then t.S[k] = J.l[i] end
    end
    J.i = bis
    return false
  end
  for k, r in pairs(t.R) do
    if t.S[k] == nil and lebt(A[k], r.a) then t.S[k] = A[k] end   -- eben erst angelegt, auch von einem anderen Widget: noch nicht in der Liste
    if t.S[k] == nil and r.n >= MIN_RAHMEN and now - r.t <= FRISCH_S then
      local x = model and model.createSensor and anlegen(w, G, r)
      if not x then t.J, t.tPflege = nil, now + 60 return "voll" end
      t.S[k], A[k], J.n = x, x, J.n + 1
      return false
    end
  end
  zuordnen(w, G, t)
  t.J = nil
  return J.n
end
-- Fürs Widget-Menü: Name des Geräts, sind Sensoren da?
function M.stand(w) local G = M.geraet(w) return G and G.name, next(w.ge.S) ~= nil end
M.GERAETE = GERAETE
return M
