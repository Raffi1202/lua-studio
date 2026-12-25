-- Schreiben dauert auf der SD-Karte über 50 ms: Ethos hält den wakeup darin an. Kommt dann write oder ein zweites Widget, darf es weder
-- einen Fehler noch eine falsche Datei geben (gemessen am X18RS, 25.12.2026). arg: Ordner, Layout
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gi = debug.getinfo
model.path = function() return "a.bin" end
H.dateien["layouts/l1.lua"] = arg[2]
local lager = {}
storage = { read = function(n) return lager[n] end, write = function(n, v) lager[n] = v end }
H.liste = {}
local w, K
local function lauf(s) for _ = 1, s / 0.05 do H.t = H.t + 0.05 H.uhr = (H.uhr or 0) + 0.05 K.wecke(w) end end
local meldungen, falsch, stellen = {}, 0, 0
for _, art in ipairs({ "write", "zweites Widget" }) do local n = 1
while true do
  H.aus() lager = {} H.t = H.t + 100
  local F = loadfile("speicher.lua")()
  H.dateien["daten/a.txt"] = F.text({ cfg = { kapaz = 1000 }, layout = "l1", dauer = { fluege = 10 } })
  F.schreibe({ cfg = {}, layout = "l1", nr = 1 })
  K = H.kern() local mel = 0
  K.melde = function(wo) if tostring(wo):find("schreiben") then mel = mel + 1 end end
  w = K.neu() K.lese(w) lauf(6)
  w.zaehle(w, "fluege") w.dateiOffen = true w.tDatei = 0
  local z, war = 0, false
  debug.sethook(function() if not war and gi(2, "S").source:find("speicher.lua", 1, true) then z = z + 1 if z == n then war = true debug.sethook() if art == "write" then K.schreibe(w) else local x = K.neu() K.lese(x) for _ = 1, 8 do K.wecke(x) end x.dateiOffen, x.tDatei = true, 0 K.wecke(x) end end end end, "", 1)
  for _ = 1, 3 do H.t = H.t + 0.05 H.uhr = H.uhr + 0.05 K.wecke(w) end
  debug.sethook()
  if not war then break end
  stellen = stellen + 1
  if mel > 0 then meldungen[#meldungen + 1] = n end
  lauf(14)
  local t = H.dateien["daten/a.txt"]
  if not (t and t:find("d_fluege=11", 1, true) and t:find("ende=1", 1, true)) then falsch = falsch + 1 end
  n = n + 5
end end
assert(stellen > 400, "nur " .. stellen .. " Haltestellen")
assert(#meldungen == 0 and falsch == 0, #meldungen .. " Fehlermeldungen, " .. falsch .. " falsche Dateien, erste bei " .. tostring(meldungen[1]))
io.write("gut\n")
