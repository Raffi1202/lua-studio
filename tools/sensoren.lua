-- Gibt die Tabellen der Sensorsuche als JSON aus, für tools/sensoren-erzeugen.mjs. Aufruf: lua sensoren.lua <luabuild>. Die Einheiten haben die Nummern von Ethos.
local ordner = arg[1]
UNIT_MILLIVOLT, UNIT_VOLT, UNIT_MILLIAMPERE, UNIT_AMPERE, UNIT_MILLIAMPERE_HOUR, UNIT_AMPERE_HOUR, UNIT_METER, UNIT_METER_PER_SECOND, UNIT_KILOMETER_PER_HOUR = 1, 2, 3, 4, 5, 6, 10, 16, 20
UNIT_CELSIUS, UNIT_FAHRENHEIT, UNIT_PERCENT, UNIT_MILLILITER, UNIT_RPM = 23, 24, 25, 38, 41
local function lade(d) return assert(loadfile(ordner .. "/" .. d))() end
local function alle(f, ziel, gesehen)               -- lokale Tabellen eines Moduls, auch aus den Funktionen, die es benutzt
  if gesehen[f] then return ziel end
  gesehen[f] = true
  for i = 1, 255 do
    local n, x = debug.getupvalue(f, i)
    if not n then break end
    if type(x) == "function" then alle(x, ziel, gesehen) elseif type(x) == "table" and n ~= "_ENV" then ziel[n] = x end
  end
  return ziel
end
local function json(x)
  if type(x) == "table" then
    local z, n = {}, 0
    for _ in pairs(x) do n = n + 1 end
    if n == #x or x[1] ~= nil then
      local m = 0 for k in pairs(x) do m = math.max(m, k) end
      for i = 1, m do z[i] = json(x[i]) end
      return "[" .. table.concat(z, ",") .. "]"
    end
    local k = {} for s in pairs(x) do k[#k + 1] = s end table.sort(k)
    for i, s in ipairs(k) do z[i] = string.format("%q:%s", s, json(x[s])) end
    return "{" .. table.concat(z, ",") .. "}"
  elseif type(x) == "string" then return '"' .. x:gsub('[\\"]', "\\%0") .. '"' end
  return x == nil and "null" or tostring(x)
end
local S, B, M = alle(lade("suche.lua"), {}, {}), lade("bedarf.lua"), alle(lade("menue.lua"), {}, {})
local bedarf, aus = alle(B.felder, alle(B.basis, {}, {}), {}), {}
for _, n in ipairs({ "RANG", "BEC_AKKU", "FOLGE", "PFOLGE", "TURBINE", "TRANG", "TFOLGE", "GRANG", "GFOLGE", "ZYL", "GNAMEN", "HRPM", "HNAMEN", "KONKURRENZ", "TNAMEN", "REGELN" }) do aus[n] = assert(S[n], n) end
for _, n in ipairs({ "BRAUCHT", "GBRAUCHT", "RX", "DAZU" }) do aus[n] = assert(bedarf[n], n) end
aus.NAMEN, aus.KENNUNG, aus.TURBINENWERTE, aus.FELDER = assert(M.SENS), lade("kennung.lua"), lade("turbine.lua").WERTE, lade("speicher.lua").FELDER
io.write(json(aus))
