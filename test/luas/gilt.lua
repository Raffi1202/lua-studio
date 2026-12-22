-- Liest Studio-Dateien mit der echten studio.lua eines Luas und gibt je Datei eine Zeile aus: was danach gilt
-- (Einstellungen, Grenzen, Ansage und Vibration je Grenze). Aufruf: lua gilt.lua <Ordner des Luas> <lua> <Datei> …
local ordner, L = arg[1] .. "/", arg[2]
local lf, ioo = loadfile, io.open
loadfile = function(p, ...) return lf(ordner .. p, ...) end
local ausgabe, cur = print, nil
print = function() end
lcd = { RGB = function(r, g, b) return r * 65536 + g * 256 + b end, getWindowSize = function() return 800, 480 end }
CATEGORY_CHANNEL, CATEGORY_TELEMETRY_SENSOR = 1, 2
model = { name = function() return "TEST" end, path = function() return "/m" end }
system = { getSources = function() return {} end, getSource = function() end, getVersion = function() return { board = "X", version = "26" } end,
  listFiles = function() return {} end, getLocale = function() return "de" end }
io.open = function(p, m)
  if p:find("TEST%." .. L .. "%.lua$") then return ioo(cur, m) end
  if p:sub(1, 1) == "/" then return ioo(p, m) end
  if p:find(":/") then return nil end
  return ioo(ordner .. p, m)
end
os.mkdir = function() return true end
local S = assert(loadfile("studio.lua"))()
local F, H = lf(ordner .. "felder.lua"), nil
F = F and F()
if L == "heli" then
  local gesehen = {}
  local function suche(f, t)
    for i = 1, 255 do
      local n, v = debug.getupvalue(f, i)
      if not n then return nil end
      if type(v) == "table" and v.ZAHLEN and v.ZELLE_WERK then return v end
      if type(v) == "function" and t > 0 and not gesehen[v] then gesehen[v] = true local r = suche(v, t - 1) if r then return r end end
    end
  end
  for _, f in pairs(assert(loadfile("kern.lua"))()) do if type(f) == "function" and not H then H = suche(f, 4) end end
end
local function text(v, tief)
  if type(v) == "function" then return "f" end
  if type(v) ~= "table" then return math.type(v) == "float" and string.format("%.4g", v) or type(v) == "number" and string.format("%.4g", v + 0.0) or tostring(v) end
  if (tief or 0) > 3 then return "{}" end
  local t = {}
  for k, x in pairs(v) do t[#t + 1] = tostring(k) .. "=" .. text(x, (tief or 0) + 1) end
  table.sort(t)
  return "{" .. table.concat(t, " ") .. "}"
end
for i = 3, #arg do
  cur = arg[i]
  local r
  if L:find("^gas") then
    local d, g = S.laden(cur, 1)
    assert(d, g)
    local st = S.pruefe(d, nil, F, {})
    local w = { cfg = F.standard() }
    S.anwenden(w, st, F)
    r = { zustand = "geladen", cfg = w.cfg, haken = {} }
    for k in pairs(S.GRENZ_FELD) do local e = st.gr["lua:" .. k] r.haken[k] = { ans = not e or e.ansage ~= false, vib = not e or e.vibration ~= false } end
  elseif L == "glider" then
    local w, si = { cfg = F.standard(), sp = 1, version = "x", fenster = {} }, {}
    for _ = 1, 900 do if S.schritt(w, function() return F end, si) then break end end
    local c = F.standard()
    for k, v in pairs(w.sd.ueber) do c[k] = v end
    r = { zustand = w.sd.status, cfg = c, mon = {}, haken = {} }
    for _, m in ipairs(w.sd.mon) do r.mon[m.key] = { m.richtung, m.warn, m.alarm, m.ans ~= false, m.vib ~= false } end
    for k, o in pairs(w.sd.opt) do if o.ans == false or o.vib == false then r.haken[k] = { o.ans ~= false, o.vib ~= false } end end
  elseif L == "heli" then
    local w, J = { cfg = H.standard(), v = {}, st = {} }, nil
    for _ = 1, 900 do J = S.schritt(w, H) if J then break end end
    S.anwenden(w, J, H)
    r = { zustand = J.zustand, cfg = w.cfg, gs = w.gs }
  else
    local w, J = { cfg = F.standard() }, nil
    for _ = 1, 900 do J = S.schritt(w, F) if J then break end end
    if S.anwenden then S.anwenden(w, J, F) else repeat until S.anwendenSchritt(w, J, F) end
    r = { zustand = J.zustand, cfg = w.cfg, haken = {} }
    local st = w.studio
    for n in pairs(S.UEBERWACHT) do
      local a, v = st.gAns[n], st.gVib[n]
      if v == nil then v = w.cfg.vibration end
      r.haken[n] = { a ~= false, v }
    end
  end
  ausgabe(text(r))
end
