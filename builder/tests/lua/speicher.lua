-- Sensorspeicher: höchstens 51 Einträge wie Ethos, alte Dateien (Format 1 und 2) bleiben lesbar, jede Belegung kommt gleich zurück
local ordner = arg[1]
io.open = function() return nil end
model = { path = function() return "test.bin" end }
CATEGORY_NONE, CATEGORY_TELEMETRY_SENSOR = 0, 3
local lager, folge = {}, {}
storage = {
  read = function(n) local e = table.remove(folge, 1) assert(e and e[1] == n, "Reihenfolge: " .. n .. " statt " .. tostring(e and e[1])) return e[2] end,
  write = function(n, v) assert(#lager < 51, "Max size reached") lager[#lager + 1] = { n, v } end }
local function q(n) local s = {} for f, x in pairs({ name = n, category = 3, appId = 1, state = true, value = 1 }) do s[f] = function() return x end end return s end
local SP = dofile(ordner .. "/speicher.lua")
local function lies() local w = {} SP.lies(w) assert(#folge == 0, "Rest: " .. #folge) return w.cfg end
-- Format 1 und 2: alle Felder in fester Reihenfolge, 0 = leer
for fmt, n in pairs({ [1] = 20, [2] = 32 }) do
  folge = { { "fmt", fmt } } for i = 1, n do folge[#folge + 1] = { "q" .. i, i % 3 == 0 and 0 or q(SP.SENS[i]) } end folge[#folge + 1] = { "ende", 4711 }
  local c = lies() for i, k in ipairs(SP.SENS) do local soll = i <= n and i % 3 ~= 0 assert((c[k] ~= nil) == soll and (not soll or c[k]:name() == k), "Format " .. fmt .. " " .. k) end
end
-- jede Belegung: leer, je ein Feld, zufällig; alle 54: die ersten 47 bleiben
local function hin(an)
  local w = { cfg = {}, dauer = {} } for k in pairs(an) do w.cfg[k] = q(k) end
  lager = {} SP.schreibe(w) assert(lager[#lager][1] == "ende", "Ende fehlt") folge = lager return lies()
end
local function gleich(an) local c = hin(an) for _, k in ipairs(SP.SENS) do assert((c[k] ~= nil) == (an[k] == true) and (c[k] == nil or c[k]:name() == k), k) end end
gleich({}) for _, k in ipairs(SP.SENS) do gleich({ [k] = true }) end
math.randomseed(1) for _ = 1, 300 do local an, n = {}, 0 for _, k in ipairs(SP.SENS) do if n < 47 and math.random() < 0.7 then an[k], n = true, n + 1 end end gleich(an) end
local voll = {} for _, k in ipairs(SP.SENS) do voll[k] = true end
local c, n = hin(voll), 0 for i, k in ipairs(SP.SENS) do if c[k] then n = n + 1 assert(i <= 47 and c[k]:name() == k, k) end end assert(n == 47, "voll: " .. n)
io.write("gut\n")
