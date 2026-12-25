-- Grenzen der Alarme im Widget-Menü: ändern, merken, neu laden, zurücksetzen, Rechengrenze.
-- Aufruf: lua alarmgrenzen.lua <Ordner> <Layout> <Layout mit anderer Spannungsgrenze> <Layout Zelle mit Vorgabe> <Layout voll>
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
local A, B, Z, V = arg[2], arg[3], arg[4], arg[5]
local n, falsch = 0, 0
local s
local function fall(was, layout, f)
  for k in pairs(H.dateien) do H.dateien[k] = nil end
  H.dateien["layouts/lb-1.lua"], H.tele.an, H.tele.x, H.modell = layout, true, 1, "a"
  s = { u = H.q("VFAS", 0x0210, 1, UNIT_VOLT, 11.9) }
  H.liste = { s.u }
  local ok, e = pcall(f)
  n = n + 1 if not ok then falsch = falsch + 1 io.write(was, ": ", tostring(e), "\n") end
  H.aus()
end
local function start(cfg) local c = { uGes = s.u, zellenzahl = 3 } for k, v in pairs(cfg or {}) do c[k] = v end local w = H.start(c, true) H.lauf({ w }, 3) assert(w.L, "Layout geladen") return w end
local function neustart() H.aus() local w = H.start({ uGes = s.u }, true) H.lauf({ w }, 3) return w end
local function at(w, id) local r = w.L.rules[id or "packVoltage"] return r.warns[1].at, r.alarm.at end
local WARN, ALARM = "Gesamtspannung Warnung <", "Gesamtspannung Alarm <"
local function zeile(w, name) local z = H.menue(w)(name) return assert(z, "Zeile fehlt: " .. name) end

fall("Zeilen zeigen die Grenzen des Builders", A, function()
  local w = start() local g, a = at(w)
  H.gleich(zeile(w, WARN).hole(), math.floor(g * 10 + 0.5), "Warnung") H.gleich(zeile(w, ALARM).hole(), math.floor(a * 10 + 0.5), "Alarm")
end)
fall("geänderte Warnung meldet sich, nach der Verzögerung", A, function()
  local w = start() H.lauf({ w }, 15) H.gleich(w.meldung, nil, "noch still")
  zeile(w, WARN).setze(125) H.gleich((at(w)), 12.5, "gilt sofort")
  H.lauf({ w }, 5) H.gleich(w.meldung, nil, "vor der Verzögerung") H.lauf({ w }, 7) assert(w.meldung, "Meldung fehlt")
  zeile(w, WARN).setze(100) H.lauf({ w }, 4) H.gleich(w.meldung, nil, "wieder gut")
end)
fall("bleibt nach Neustart und nach erneutem Laden desselben Layouts", A, function()
  local w = start() local _, a = at(w) zeile(w, WARN).setze(125) H.lauf({ w }, 5)
  assert(H.dateien["daten/a.txt"]:find("gr_lb-1=packVoltage:1u=", 1, true), "steht in der Datei")
  w = neustart() H.gleich((at(w)), 12.5, "nach dem Neustart") H.gleich(select(2, at(w)), a, "Alarm unverändert") H.gleich(zeile(w, WARN).hole(), 125, "Menü")
  for _ = 1, 3 do zeile(w, WARN).setze(126) H.lauf({ w }, 5) w = neustart() end H.gleich((at(w)), 12.6, "mehrmals")
end)
fall("neue Grenze aus dem Builder geht vor, die alte kommt nie zurück", A, function()
  local w = start() local g = at(w) zeile(w, WARN).setze(125) zeile(w, ALARM).setze(90) H.lauf({ w }, 5)
  H.dateien["layouts/lb-1.lua"] = B w = neustart() assert(math.abs(at(w) - g) > 0.05 and at(w) ~= 12.5, "Warnung " .. at(w)) H.gleich(select(2, at(w)), 9, "Alarm bleibt, der Builder hat ihn nicht geändert")
  H.lauf({ w }, 5) H.dateien["layouts/lb-1.lua"] = A w = neustart() H.gleich((at(w)), g, "alte Änderung ist weg")
end)
fall("Wert des Builders eingestellt: keine Änderung mehr gespeichert; Knopf setzt alle zurück", A, function()
  local w = start() local g, a = at(w) zeile(w, WARN).setze(125) zeile(w, WARN).setze(math.floor(g * 10 + 0.5)) H.gleich((at(w)), g, "genau der Builder")
  H.lauf({ w }, 5) assert(not H.dateien["daten/a.txt"]:find("gr_", 1, true), "Datei leer")
  zeile(w, WARN).setze(125) zeile(w, ALARM).setze(120) H.lauf({ w }, 5) zeile(w, "Alle Grenzen").knopf.press() H.gleich((at(w)), 12.5, "erst nach der Rückfrage")
  H.dialog.buttons[1].action() H.gleich((at(w)), g, "Warnung") H.gleich(select(2, at(w)), a, "Alarm") H.lauf({ w }, 5) w = neustart() H.gleich((at(w)), g, "bleibt so")
end)
fall("zweites Widget desselben Modells", A, function()
  local w = start() local x = H.kern().neu() H.K.lies(x) x.layout = "lb-1" H.lauf({ w, x }, 5) zeile(w, WARN).setze(125) H.gleich((at(x)), 12.5, "anderes Widget")
  local y = H.kern().neu() H.K.lies(y) y.layout = "lb-1" H.lauf({ w, x, y }, 5) H.gleich((at(y)), 12.5, "neu eingesetzt")
end)
fall("anderes Layout und anderes Modell haben eigene Grenzen", A, function()
  local w = start() local g = at(w) H.dateien["layouts/lb-2.lua"] = A zeile(w, WARN).setze(125) local alt = zeile(w, WARN)
  w.layout, w.L, w.tLade = "lb-2", nil, 0 alt.setze(130) H.lauf({ w }, 5) H.gleich((at(w)), g, "anderes Layout") alt.setze(130) H.gleich((at(w)), g, "altes Menü ändert nichts")
  w.layout, w.L, w.tLade = "lb-1", nil, 0 H.lauf({ w }, 5) H.gleich((at(w)), 12.5, "zurück")
  H.modell = "b" H.K.lies(w) w.layout = "lb-1" H.lauf({ w }, 5) H.gleich((at(w)), g, "anderes Modell")
end)
fall("Akkuart im Menü: ihre Vorgabe gilt, die eigene Grenze war für die alte", Z, function()
  local w = start() local r = w.L.rules.cellVoltage local g = r.warns[1].at local name = "Zelle Warnung <"
  local z for _, x in ipairs((H.menue(w) and H.zeilen)) do if x.n and x.n:find("^Zell.*Warnung") then z, name = x, x.n end end assert(z, "Zeile Zelle")
  z.setze(360) H.gleich(r.warns[1].at, 3.6, "eigene")
  zeile(w, "Akkuart").setze(3) H.gleich(r.warns[1].at, r.types[3][1], "LiFe") H.gleich(zeile(w, name).hole(), math.floor(r.types[3][1] * 100 + 0.5), "Menü LiFe")
  zeile(w, "Akkuart").setze(0) H.gleich(r.warns[1].at, g, "wieder Builder")
end)
fall("kaputte Zeile in der Datei schadet nicht", A, function()
  local w = start() local g = at(w) H.lauf({ w }, 5) local d = H.dateien["daten/a.txt"]
  for _, x in ipairs({ "gr_lb-1=", "gr_lb-1=packVoltage:9u=1>2;nix:1u=1>2;packVoltage:au=abc>1;;x", "gr_lb-1=packVoltage:1o=" .. g .. ">1", "gr_lb-1=packVoltage:1u=" .. g .. ">1e99" }) do
    H.dateien["daten/a.txt"] = d:gsub("\nende=1", "\n" .. x .. "\nende=1") w = neustart() H.gleich((at(w)), g, x)
  end
end)
fall("schwerster Fall: Menü, sichern, einlesen", V, function()
  local gi = debug.getinfo
  local function zahl(f, ...) local n = 0 debug.sethook(function() if gi(2, "S").source:find(arg[1], 1, true) then n = n + 1 end end, "", 1) local ok, e = pcall(f, ...) debug.sethook() if not ok then error(e, 0) end return n end
  local w = start()
  for i = 1, 100 do H.dateien["layouts/x-" .. i .. ".lua"] = V end
  local feld = setmetatable({}, { __index = function() return function() end end })
  local F = loadfile("speicher.lua")() for i, f in ipairs(F.FELDER) do w.cfg[f] = H.q("Sensor " .. i, 0x5000 + i, 3, 0, 1) end
  w.layout, w.L, w.tLade = "lb-1", nil, 0 H.lauf({ w }, 10)
  H.feld = feld local m = zahl(H.menue, w) local k, z = 0, H.zeilen
  for _, x in ipairs(z) do if x.von then assert(x.hole() >= x.von and x.hole() <= x.bis, x.n .. " ausserhalb") end end
  local e = 0 for _, x in ipairs(z) do if x.n and x.n:find(" [<>]$") and x.setze then k = k + 1 e = math.max(e, zahl(x.setze, x.hole() + 1)) end end
  local m2 = zahl(H.menue, w) local wr = zahl(H.K.schreibe, w) H.feld = nil
  if os.getenv("ZAHLEN") then io.stderr:write(k, " Zeilen, Menü ", m, "/", m2, ", ändern ", e, ", sichern ", wr, "\n") end
  assert(k == 40 and H.zeilen and math.max(m, m2) < 17500 and e < 14000 and wr < 16000, k .. " Zeilen, Menü " .. m .. "/" .. m2 .. ", ändern " .. e .. ", sichern " .. wr)
end)
io.write(falsch == 0 and "gut " .. n .. "\n" or falsch .. " falsch\n")
