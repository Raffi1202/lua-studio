-- Sensoren von Flugreglern, die Ethos nicht selbst anlegt, und das Mithören unbekannter Sensoren
-- Aufruf: geraet.lua <Ordner> <Layout Heli mit Rotorflight> <Layout Elektro ohne Gerät> <Layout Elektro mit openXsensor> <Layout Heli, Gerät nur vorgewählt> <Layout Turbine>
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gleich = H.gleich
local function frisch(text) H.aus() H.dateien, H.liste, H.angelegt, H.meldungen, H.behalten, H.dialoge = { ["layouts/lb-1.lua"] = text }, {}, {}, {}, nil, 0 end
local function feld(w, k) return w.cfg[k] and w.cfg[k]:name() end
local function fehlerlos() for _, m in ipairs(H.meldungen) do assert(not m:find("Fehler") and not m:find("error"), m) end gleich(H.dialoge, 0, "keine Frage") end
local mah = 100
local function rf(_, i) if i % 4 == 0 then mah = mah + 1 for a, v in pairs({ [0x5250] = mah, [0x5260] = 6, [0x5130] = 2, [0x5131] = 3, [0x5122] = 1, [0x5125] = 4 }) do H.sende(a, 0x1B, v) end end end

-- Rotorflight sendet: vier Sensoren, zugeordnet, Werte laufen, Zellenzahl kommt vom Flugregler
frisch(arg[2]) local w = H.start() H.lauf({ w }, 5) gleich(#H.angelegt, 0, "ohne Gerät nichts") gleich(H.menue(w)("Sensoren von Rotorflight").text, "wenn er sendet", "Stand vorher")
H.lauf({ w }, 20, rf) gleich(#H.angelegt, 4, "vier angelegt") gleich(feld(w, "mah"), "RF mAh", "mAh") gleich(feld(w, "pid"), "RF PID Profil", "PID") gleich(feld(w, "rate"), "RF Rate Profil", "Rate") gleich(w.A.zellen, 6, "Zellenzahl vom Flugregler")
gleich(w.D.pidProfile.x, 2, "Profil") gleich(w.D.rateProfile.x, 3, "Raten") assert(w.D.usedMah.x and w.D.usedMah.x >= 0, "Verbrauch") gleich(H.menue(w)("Sensoren von Rotorflight").text, "angelegt", "Stand nachher")
for _, s in ipairs(H.angelegt) do gleich(s:physId(), 0x1B, "Physical ID") end
H.lauf({ w }, 40, rf) gleich(#H.angelegt, 4, "keine Doppelten") fehlerlos()
-- im Menü eine eigene Zellenzahl: sie geht vor
H.menue(w)("Zellenzahl (0 = wie im Builder)").setze(12) H.lauf({ w }, 3, rf) gleich(w.A.zellen, 12, "eigene Zahl geht vor") H.menue(w)("Zellenzahl (0 = wie im Builder)").setze(0) H.lauf({ w }, 3, rf) gleich(w.A.zellen, 6, "wieder vom Flugregler")
-- Feld im Menü geleert: bleibt leer
H.menue(w)("Verbraucht (mAh)").setze(nil) H.lauf({ w }, 20, rf) gleich(feld(w, "mah"), nil, "geleert bleibt leer") gleich(#H.angelegt, 4, "nichts neu")
-- in Ethos gelöscht: gleich wieder da
for _, s in ipairs(H.angelegt) do s.name, s.appId = function() return "---" end, function() return nil end end
H.lauf({ w }, 40, rf) gleich(#H.angelegt, 8, "nach dem Löschen wieder angelegt") gleich(feld(w, "pid"), "RF PID Profil", "wieder zugeordnet") fehlerlos()
-- Modell neu geladen, die Liste kennt sie jetzt: keine neuen, Werte laufen weiter
H.liste = { table.unpack(H.angelegt, 5) } H.behalten, w = nil, nil H.aus() w = H.start() H.lauf({ w }, 25, rf) gleich(#H.angelegt, 8, "neu geladen") gleich(w.D.pidProfile.x, 2, "Wert nach dem Neuladen") fehlerlos()
-- zwei Widgets gleichzeitig: keine Doppelten, beide haben sie
frisch(arg[2]) local a, b = H.start(), H.start() H.lauf({ a, b }, 25, rf) gleich(#H.angelegt, 4, "zwei Widgets") gleich(feld(a, "mah"), "RF mAh", "Widget 1") gleich(feld(b, "mah"), "RF mAh", "Widget 2") fehlerlos()
-- ein Regler liefert die mAh schon: sein Sensor bleibt im Feld
a, b = nil, nil frisch(arg[2]) local esc = H.q("ESC consumption", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 500) H.liste = { esc } w = H.start({ mah = esc }, true) H.lauf({ w }, 25, rf) gleich(feld(w, "mah"), "ESC consumption", "belegt bleibt") fehlerlos()
-- einzelne gestörte Rahmen und Unsinn legen nichts an
frisch(arg[2]) w = H.start() H.lauf({ w }, 15, function(_, i) if i == 4 then H.sende(0x5250, 0x1B, 7) end if i % 4 == 0 then H.sende(0x5130, 0x1B, 4000000000) end end) gleich(#H.angelegt, 0, "Unsinn") fehlerlos()
-- Ethos nimmt keinen Sensor mehr an (100 erreicht): eine Meldung, kein Dauerversuch
frisch(arg[2]) w = H.start() local alt, n = model.createSensor, 0 model.createSensor = function() n = n + 1 return nil end H.lauf({ w }, 40, rf) model.createSensor = alt gleich(n, 2, "ein Versuch in 40 s, auf beide Arten") fehlerlos()
-- openXsensor: dieselbe Nummer heisst dort etwas anderes
frisch(arg[4]) w = H.start() H.lauf({ w }, 20, function(_, i) if i % 4 == 0 then H.sende(0x5100, 0x12, 11) H.sende(0x5123, 0x12, 250) H.sende(0x5250, 0x12, 9) end end)
gleich(#H.angelegt, 2, "openXsensor") gleich(feld(w, "gpsSat"), "oXs Sats", "Satelliten") gleich(feld(w, "mah"), "oXs mAh", "mAh") fehlerlos()
-- mit 3D-Fix zählt openXsensor 100 dazu: 112 heisst 12
frisch(arg[4]) w = H.start() local sat = 112 local function oxs(_, i) if i % 4 == 0 then H.sende(0x5100, 0x12, sat) end end H.lauf({ w }, 20, oxs) gleich(feld(w, "gpsSat"), "oXs Sats", "mit Fix") gleich(w.D.satellites.x, 12, "zwölf Satelliten") sat = 7 H.lauf({ w }, 10, oxs) gleich(w.D.satellites.x, 7, "ohne Fix") fehlerlos()
-- Rotorflight nur vorgewählt: Kontronik und SM-Modellbau senden dieselben Nummern, angelegt wird erst mit der Zellenzahl von Rotorflight
frisch(arg[5]) w = H.start() H.lauf({ w }, 20, function(_, i) if i % 4 == 0 then H.sende(0x5130, 0x1B, 5) H.sende(0x5250, 0x1B, 900) end end) gleich(#H.angelegt, 0, "fremdes Gerät") gleich(feld(w, "mah"), nil, "kein fremder Verbrauch") fehlerlos()
frisch(arg[5]) w = H.start() H.lauf({ w }, 20, rf) gleich(#H.angelegt, 4, "Rotorflight erkannt") gleich(feld(w, "mah"), "RF mAh", "mAh vorgewählt") fehlerlos()
-- grosse Helis: bis 24 Zellen
frisch(arg[2]) w = H.start() H.lauf({ w }, 15, function(_, i) if i % 4 == 0 then H.sende(0x5260, 0x1B, 16) end end) gleich(w.A.zellen, 16, "16 Zellen") fehlerlos()
-- der gewählte Sensor fehlt kurz (in Ethos gelöscht und neu gesucht): Rotorflight setzt sich nicht an seine Stelle
do
  esc = H.q("ESC consumption", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 500)
  frisch(arg[2]) H.liste = { esc } w = H.start({ mah = esc }, true) H.lauf({ w }, 25, rf) gleich(feld(w, "mah"), "ESC consumption", "gewählt") local k = w.ids.mah assert(k and k:find("^2912:"), "gemerkt")
  esc.name, esc.appId, H.liste = function() return "---" end, function() return nil end, {} H.lauf({ w }, 15, rf) assert(feld(w, "mah") ~= "RF mAh", "verdrängt") gleich(w.ids.mah, k, "Kennung bleibt")
  H.liste = { H.q("ESC consumption", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 500) } H.lauf({ w }, 60, rf) gleich(w.ids.mah, k, "Kennung nach dem Suchen") gleich(feld(w, "mah"), "ESC consumption", "wieder da") H.dialoge = 0 fehlerlos()   -- nach einer Lücke im Verbrauch fragt das Lua nach dem Akku, auch ohne Gerät
end

-- Ohne gewähltes Gerät: nichts angelegt; «Sensoren suchen» hört mit und schreibt auf, was Ethos nicht kennt
frisch(arg[3]) H.liste = { H.q("Strom", 0x0200, 2, UNIT_AMPERE, 5), H.q("Eigener", 0x5210, 3, UNIT_AMPERE, 5) } w = H.start() H.lauf({ w }, 20, rf) gleich(#H.angelegt, 0, "kein Gerät gewählt") gleich(H.menue(w)("Sensoren von Rotorflight"), nil, "keine Zeile")
local function fremd(_, i) rf(_, i) if i % 4 == 0 then H.sende(0x5210, 3, 5) H.sende(0x5200, 4, 0xFFFFFFFE) H.sende(0x0420, 27, 77) H.sende(0x0A10, 5, 9) H.sende(0x0210, 6, 1200) end if i == 8 then H.sende(0x6000, 4, 1) end end
H.menue(w)("Sensoren suchen").knopf.press() H.lauf({ w }, 30, fremd) local t = H.dateien["wahl/fremd_a.txt"] assert(t, "Datei fehlt")
assert(t:match("^# 1\n") and t:match("\nende=1\n$"), t) for _, x in ipairs({ "21072:27:%d+:%d+", "21088:27:%d+:6", "20992:4:%d+:%-2", "1056:27:%d+:77", "2576:5:%d+:9" }) do assert(t:find("\n" .. x .. "\n"), x .. " fehlt in " .. t) end
gleich(t:find("\n21008:"), nil, "vorhandener Sensor") gleich(t:find("\n528:"), nil, "Ethos kennt 0x0210, auch vor dem Suchen") gleich(t:find("\n24576:"), nil, "einzelner Rahmen") gleich(w.lausch, nil, "fertig") fehlerlos()
-- Turbine: was das Lua selbst liest, ist nicht unbekannt; dieselbe Nummer mit unmöglichem Wert und fremde Nummern schon
frisch(arg[6]) H.liste = {} w = H.start() local function turbine(_, i) if i % 4 == 0 then H.sende(0x0A10, 0x1B, 777) H.sende(0x4401, 0x1B, 90000) H.sende(0x4400, 0x1B, 5000) H.sende(0x5111, 0x1B, 9) end end
H.lauf({ w }, 5, turbine) H.menue(w)("Sensoren suchen").knopf.press() H.lauf({ w }, 30, turbine) t = H.dateien["wahl/fremd_a.txt"] assert(t, "Datei fehlt")
gleich(t:find("\n2576:"), nil, "SportECU") gleich(t:find("\n17409:"), nil, "Xicoy Drehzahl") assert(t:find("\n17408:"), t) assert(t:find("\n20753:"), t)
-- Turbine Status: der letzte Zustand bleibt grau stehen, auch ohne Modell, und weicht dem ersten neuen
do
  local function status() for i, k in ipairs(w.L.pages[1].tiles) do if k.value == "turbineState" then local z = {} for _, x in ipairs(w.bild.t[i]) do if x[1] == 3 then z[#z + 1] = { x[4], x[6] } end end table.sort(z, function(a, b) return a[1] < b[1] end) return z end end error("Kachel fehlt") end
  local function wort(t) for _, x in ipairs(status()) do if x[1] == t then return x[2] end end error("«" .. t .. "» fehlt") end
  local function ecu(st) return function(_, i) if i % 4 == 0 then H.sende(0x4401, 0x1B, 90000) H.sende(0x4400, 0x1B, 600) H.sende(0x4406, 0x1B, st) end end end
  frisch(arg[6]) H.liste = {} w = H.start() H.lauf({ w }, 6) local grau = wort("--") H.lauf({ w }, 8, ecu(7)) assert(wort("Läuft") ~= grau, "farbig") H.lauf({ w }, 15) gleich(wort("Läuft"), grau, "ECU weg") gleich(w.D.turbineState.x, nil, "die Rechnung sieht ihn nicht")
  H.lauf({ w }, 8, ecu(11)) assert(wort("Abkühlen"), "neuer Zustand") H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 15) gleich(wort("Abkühlen"), grau, "Modell aus") H.tele.an, H.tele.x = true, 1
end
io.write("gut\n")
