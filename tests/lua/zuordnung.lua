-- Ordnet das Lua die Sensoren gleich zu wie der PC (sensors.ts)? Eingabe über stdin: return { { layout=, wahl=, sensoren = { { name, appId, phys, sub, band, einheit }, … } }, … }
-- Ausgabe je Fall eine Zeile: «feld=Nummer des Sensors» für jedes belegte Feld und «|» die Felder, die das Menü zeigt.
local W = dofile((arg[0]:gsub("[^/]*$", "")) .. "welt.lua")(arg[1])
UNIT_MILLIVOLT, UNIT_VOLT, UNIT_MILLIAMPERE, UNIT_AMPERE, UNIT_MILLIAMPERE_HOUR, UNIT_AMPERE_HOUR, UNIT_METER, UNIT_METER_PER_SECOND, UNIT_KILOMETER_PER_HOUR = 1, 2, 3, 4, 5, 6, 10, 16, 20
UNIT_CELSIUS, UNIT_FAHRENHEIT, UNIT_PERCENT, UNIT_MILLILITER, UNIT_RPM = 23, 24, 25, 38, 41
local faelle, felder = load(io.read("a"))(), nil
local lf = loadfile
for _, f in ipairs(faelle) do
  for k in pairs(W.fs) do W.fs[k] = nil end
  W.fs["layouts/lb-1.lua"], W.fs["/models/m.bin"] = f.layout, "x"
  if f.wahl then W.fs["wahl/lb-1_m.txt"] = f.wahl end
  W.modelle, W.name, W.log = {}, "m", {} W.H.meldungen = W.log W.H.tele.x = 1
  W.neuesModell("m", { { speicher = {} } })
  local nr = {}
  for i, s in ipairs(f.sensoren) do
    local q = W.sensor(s[1], s[2] > 0 and s[2] or nil, s[2] > 0 and s[3] or nil, s[6], 1, s[2] > 0 and s[4] >= 0 and s[4] or nil)   -- 255 und nil: siehe subOf in sensors.ts
    if s[2] <= 0 then q.appId, q.physId = nil, nil end
    if s[2] > 0 and s[4] < 0 then q.subId = function() return nil end end   -- wie Ethos: ohne Teilwert kommt nil
    q.band = s[2] > 0 and function() return s[5] end or nil
    nr[q] = i
  end
  W.start("m") W.lauf(f.dauer or 26)
  local w, z = W.ws[1].w, {}
  local ja = lf("bedarf.lua")().felder(w)
  felder = felder or lf("speicher.lua")().FELDER
  for _, k in ipairs(felder) do if w.cfg[k] ~= nil then z[#z + 1] = k .. "=" .. tostring(nr[w.cfg[k]]) end end
  local m = {} for _, k in ipairs(felder) do if ja[k] then m[#m + 1] = k end end
  local x = "" for _, l in ipairs(W.log) do if l:find("Fehler") or l:find("error") then x = "FEHLER " .. l:gsub("\n", " ") end end
  io.write(table.concat(z, " "), "|", table.concat(m, " "), "|", x, "\n")
end
