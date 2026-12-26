-- Funde aus dem Härtetest vom 25.12.2026, mit dem echten Kern. arg: Ordner, Fall, Layout, zweites Layout
local ordner, hier, fall = arg[1], arg[0]:match("^(.*)/"), arg[2]
local H = dofile(hier .. "/funke.lua")(ordner)
if fall:find("^mah_") or fall == "schnellwechsel" then H.antwort = "neu" end
local gleich, nah, q = H.gleich, H.nah, H.q
H.dateien["layouts/lb-1.lua"] = arg[3]
H.tele.an, H.tele.x = true, 1
local echt = io.open
local hoehe, vario = q("Altitude", 0x0100, 1, UNIT_METER, 0), q("VSpeed", 0x0110, 1, UNIT_METER_PER_SECOND, 0)
-- in s Sekunden auf die Höhe h, der Vario passt dazu
local function auf(w, h, s) local a = hoehe.x vario.x = (h - a) / s H.lauf({ w }, s, function(t) hoehe.x = a + (h - a) * math.min(1, t / s) end) vario.x = 0 end

if fall == "spaet" then                            -- Ethos findet den Tanksensor der Turbine erst 10 s nach den übrigen
  local proz = q("ESC fuel", 0x0600, 1, UNIT_PERCENT, 90)
  local tank = q("Tank %", 0x0600, 0x1B, UNIT_PERCENT, 55)
  H.liste = { q("ESC voltage", 0x0B50, 1, UNIT_VOLT, 24), q("Tmp RPM", 0x0500, 0x1B, UNIT_RPM, 0), q("Temp1", 0x0400, 0x1B, UNIT_CELSIUS, 60), q("Temp2", 0x0410, 0x1B, UNIT_CELSIUS, 1), proz }
  local w = H.start() H.lauf({ w }, 10) H.liste[#H.liste + 1] = tank H.lauf({ w }, 40)
  gleich(w.cfg.tProz, tank, "Kraftstoff vom Tanksensor")
  w = nil H.aus() w = H.start() H.lauf({ w }, 40) gleich(w.cfg.tProz, tank, "nach dem Neustart")
elseif fall == "hand" then                         -- von Hand gewählt: ein später gefundener Sensor ändert daran nichts
  local a, b = q("VFAS", 0x0210, 2, UNIT_VOLT, 24), q("ESC voltage", 0x0B50, 1, UNIT_VOLT, 24)
  H.liste = { a } local w = H.start() H.lauf({ w }, 20) gleich(w.cfg.uGes, a, "gefunden")
  H.menue(w)("Gesamtspannung").setze(a) H.liste[2] = b H.lauf({ w }, 40) gleich(w.cfg.uGes, a, "bleibt")
elseif fall == "landung" then                      -- gelandet 12 m (Segler) oder 4 m (DLG) über dem Start
  local dlg = arg[4] == "dlg"
  H.liste = { hoehe, vario } local w = H.start() H.lauf({ w }, 20) local ziel = dlg and 4 or 12
  for flug = 1, 2 do
    auf(w, 60 + ziel, dlg and 6 or 20) auf(w, 70, 20) auf(w, ziel, 40) H.lauf({ w }, 100)
    local zeit = w.zeit nah(zeit, dlg and 66 or 80, 6, "Flugzeit bis zum Aufsetzen") H.lauf({ w }, 60) gleich(w.zeit, zeit, "steht am Boden") gleich(w.dauer.fluege, flug, "Flüge")
  end
  auf(w, 60, dlg and 6 or 20) auf(w, 0, 40) H.lauf({ w }, 20) local zeit = w.zeit H.lauf({ w }, 60) gleich(w.zeit, zeit, "wieder unten gelandet") gleich(w.dauer.fluege, 3, "dritter Flug")
elseif fall == "gpshoehe" then                     -- ohne Fix meldet das GPS 0 m; Neustart der Funke in der Luft
  local h = q("GPS alt.", 0x0820, 1, UNIT_METER, 0) H.liste = { h }
  local w = H.start() H.lauf({ w }, 20) gleich(w.D.altitude.x, nil, "keine Höhe ohne Fix")
  h.x = 440 H.lauf({ w }, 10) nah(w.D.altitude.x, 0, 0.1, "am Boden 0 m") h.x = 0 H.lauf({ w }, 2) gleich(w.D.altitude.x, nil, "Fix verloren")
  for i = 1, 30 do h.x = 440 + i * 4 H.lauf({ w }, 1) end H.lauf({ w }, 70, function(t) h.x = 560 + math.floor(4 * math.sin(t / 5)) end) h.x = 560 H.lauf({ w }, 1) nah(w.D.altitude.x, 120, 0.1, "120 m") local zeit = w.zeit
  H.K.schreibe(w) w = nil H.aus() H.uhr = H.uhr + 15 w = H.start() H.lauf({ w }, 20) nah(w.D.altitude.x, 120, 1.1, "nach dem Neustart in der Luft") nah(w.zeit, zeit + 35, 12, "der Flug läuft weiter")
elseif fall == "lesefehler" then                   -- eine Datei, die beim Start nicht lesbar ist, wird nie überschrieben
  H.liste = { hoehe } local w = H.start() w.cfg.kapaz, w.dauer.fluege, w.dateiOffen = 2200, 9, true H.lauf({ w }, 5) local p = w.pfad assert(H.dateien[p]:find("kapaz=2200"), "gesichert")
  local listFiles = system.listFiles system.listFiles = function(o) if o == "daten" then return { "a.txt" } end return listFiles(o) end
  w = nil H.aus() local n = 0 io.open = function(d, a) if d == p and a == "r" then n = n + 1 if n < 3 then return nil end end return echt(d, a) end
  w = H.start() w.dateiOffen = true H.lauf({ w }, 20) io.open = echt gleich(w.cfg.kapaz, 2200, "Einstellung") gleich(w.dauer.fluege, 9, "Zähler") assert(H.dateien[p]:find("kapaz=2200"), "auf der Karte")
elseif fall == "abgebrochen" then                  -- halbe «.neu» vom allerersten Sichern gilt nicht
  H.dateien["daten/a.txt.neu"] = "layout=lb-1\nkapaz=22" local w = H.start() gleich(w.cfg.kapaz or 0, 0, "halbe Zahl") w.dateiOffen = true H.lauf({ w }, 5) assert(H.dateien["daten/a.txt"]:sub(-7) == "ende=1\n", "Schlusszeile") gleich(H.dateien["daten/a.txt.neu"], nil, "aufgeräumt")
elseif fall == "karte" then                        -- Karte klemmt, dann wechselt das Modell und Ethos verwirft das Widget
  local offen = {} H.kern().OFFEN = offen H.liste = { hoehe } local w = H.start() H.lauf({ w }, 5)
  local zu = true io.open = function(d, a) if a == "w" and zu then return nil end return echt(d, a) end
  w.cfg.kapaz, w.dateiOffen = 1300, true H.lauf({ w }, 5) w.cfg.kapaz, w.dateiOffen = 1400, true H.lauf({ w }, 3) w = nil H.aus() H.modell = "b" zu = false H.kern().OFFEN = offen
  w = H.start() H.lauf({ w }, 5) assert((H.dateien["daten/a.txt"] or ""):find("kapaz=1400"), "Angabe des verlassenen Modells") gleich(next(offen), nil, "nichts mehr offen") io.open = echt
elseif fall == "layoutwechsel" then                -- das Fenster gehört zum neuen Layout; die Suche hält das Bild nicht auf
  H.dateien["layouts/lb-2.lua"] = arg[4] H.dateien["daten/a.txt"] = "layout=lb-1\n" local w = H.start() H.lauf({ w }, 3) gleich(w.l.phase, nil, "ohne Leiste") 
  local z = H.menue(w)("Layout") for _, e in ipairs(z.wahl) do if e[1] ~= z.wahl[1][1] and e[2] == 2 then z.setze(2) end end H.lauf({ w }, 3) gleich(w.layout, "lb-2", "gewählt") assert(w.l.phase, "Leiste des neuen Layouts")
  w = nil H.aus() H.liste = {} for i = 1, 100 do H.liste[i] = q("Sensor " .. i, 0x5000 + i, 1, UNIT_VOLT, 1) end w = H.start() H.lauf({ w }, 0.5) assert(w.bild, "nach 0,5 s ein Bild")
elseif fall == "kaputt" then                       -- Kachel ohne Breite: Meldung statt Lua-Fehler
  local t, n = arg[3]:gsub("w=%d+", "", 1) assert(n == 1) H.dateien["layouts/lb-1.lua"] = t local w = H.start() H.lauf({ w }, 5) gleich(w.leer, "kaputt", "nicht lesbar") gleich(w.fehler, nil, "kein Fehler")
elseif fall == "ansagen" then                      -- vier Alarme gleichzeitig: die Warnung kommt trotzdem dran; nach gutem Wert nichts mehr
  local A, Z = loadfile("alarm.lua")(), { wert = function() return "" end, einheit = function() return "" end }
  local L = { alarms = {}, rules = {}, values = {}, colors = { warn = 1, alarm = 2 } } local w = { L = L, D = {}, meld = {}, de = true }
  for i = 1, 5 do local id = "w" .. i L.alarms[i], L.rules[id], L.values[id], w.D[id] = id, { warns = { { at = 10, sound = true } }, alarm = { at = 20, sound = true } }, { de = id, en = id }, { x = i < 5 and 30 or 15 } end
  local t, wann = 0, nil while t < 60 do t = t + 0.2 A.alle(w, t, Z) if w.meld.w5.tAns and not wann then wann = t end end assert(wann and wann < 20, "Warnung angesagt: " .. tostring(wann))
  local n = 0 system.playTone = function() n = n + 1 end for i = 1, 5 do w.D["w" .. i].x = 5 end t = t + 0.2 A.alle(w, t, Z) n = 0 while t < 90 do t = t + 0.2 A.alle(w, t, Z) end gleich(n, 0, "Ansagen nach gutem Wert")
  w = { L = L, D = { w1 = { x = 30 }, w2 = { x = 5 }, w3 = { x = 5 }, w4 = { x = 5 }, w5 = { x = 5 } }, meld = {}, de = true, tAnsage = 104 } for _, x in ipairs({ { 30, 2 }, { 15, 1 }, { 5, 20 } }) do w.D.w1.x = x[1] for _ = 1, x[2] * 5 do t = t + 0.2 w.tAnsage = x[1] == 5 and w.tAnsage or t A.alle(w, t, Z) end end gleich(n, 0, "Alarm, Warnung, gut: nichts mehr anzusagen")
elseif fall == "selten" then                        -- Ethos weckt nur alle 0,25 s: trotzdem suchen, zeichnen und sichern
  H.liste = { hoehe } local w = H.start() for _ = 1, 200 do H.t, H.uhr = H.t + 0.25, H.uhr + 0.25 H.K.wecke(w) end
  gleich(w.cfg.hoehe, hoehe, "gefunden") assert(w.bild, "gezeichnet") assert(H.dateien["daten/a.txt"], "gesichert") H.t = 20 for _ = 1, 8 do H.t = H.t + 0.25 H.K.wecke(w) end hoehe.x = 33 for _ = 1, 8 do H.t = H.t + 0.25 H.K.wecke(w) end gleich(w.D.altitude.x, 33, "nach einem Rücksprung der Uhr")
elseif fall == "turbine" then                      -- Jet ohne Turbinenkachel zählt; Heli mit Turbine: die Kopfdrehzahl bleibt am Kopf
  local dreh, kopf = q("Tmp RPM", 0x0500, 0x1B, UNIT_RPM, 0), q("Headspeed", 0x0500, 4, UNIT_RPM, 2000)
  H.liste = { dreh, q("Temp1", 0x0400, 0x1B, UNIT_CELSIUS, 600), kopf, q("ESC RPM", 0x0B60, 1, UNIT_RPM, 30000) } local w = H.start() H.lauf({ w }, 40)
  gleich(w.cfg.tRpm, dreh, "Turbine") if w.D.headSpeed then gleich(w.D.headSpeed.x, 2000, "Kopfdrehzahl") end
  dreh.x = 90000 H.lauf({ w }, 60) dreh.x = 0 H.lauf({ w }, 20) gleich(w.dauer.fluege, 1, "Flug gezählt") nah(w.zeit, 60, 5, "Flugzeit")
elseif fall == "kopf" then                          -- Heli ohne Governor-Kachel: Kopfdrehzahl, nicht die des Reglers, egal was zuerst kommt
  local esc, kopf = q("ESC RPM", 0x0B60, 1, UNIT_RPM, 30000), q("Headspeed", 0x0500, 4, UNIT_RPM, 2000)
  H.liste = { esc, kopf } local w = H.start() H.lauf({ w }, 20) gleich(w.D.headSpeed.x, 2000, "beide da") w = nil H.aus() H.dateien["daten/a.txt"] = nil
  H.liste = { esc } w = H.start() H.lauf({ w }, 20) H.liste = { esc, kopf } H.lauf({ w }, 40) gleich(w.D.headSpeed.x, 2000, "kommt später")
elseif fall == "zylinder" then                      -- nur Zylinder 2 in der Anzeige: er bekommt nicht den Sensor von Zylinder 1
  local c1, c2 = q("CHT 1", 0x0D00, 4, UNIT_CELSIUS, 140), q("CHT 2", 0x0D10, 4, UNIT_CELSIUS, 120) H.liste = { q("RPM", 0x0D20, 4, UNIT_RPM, 0) } local w = H.start() H.lauf({ w }, 20)
  H.liste = { H.liste[1], c1, c2 } H.lauf({ w }, 40) gleich(w.D.cylinder2.x, 120, "Zylinder 2")
elseif fall == "kreist" then                        -- DLG kreist 60 s lang auf genau 40 m: der Flug läuft weiter
  H.liste = { hoehe, vario } local w = H.start() H.lauf({ w }, 20) auf(w, 45, 4) auf(w, 40, 5) H.lauf({ w }, 60) local zeit = w.zeit assert(zeit > 60, "läuft weiter") auf(w, 0, 20) H.lauf({ w }, 20) nah(w.zeit, zeit + 20, 4, "Flugzeit")
elseif fall == "hang" then                         -- Segler 30 m unter dem Start, das GPS meldet Fahrt: nicht gelandet
  local v = q("GPS speed", 0x0830, 4, UNIT_KILOMETER_PER_HOUR, 0) H.liste = { hoehe, vario, v } local w = H.start() H.lauf({ w }, 20) v.x = 40
  auf(w, 40, 10) auf(w, -30, 30) H.lauf({ w }, 60) local zeit = w.zeit assert(zeit > 90, "fliegt weiter") v.x = 0 H.lauf({ w }, 60) nah(w.zeit, zeit, 5, "gelandet") gleich(w.dauer.fluege, 1, "ein Flug")
elseif fall == "seglernull" then                   -- «Auf 0» am Boden und in der Luft: Motorzeit und höchste Höhe beginnen neu
  local i = q("Current", 0x0200, 1, UNIT_AMPERE, 0) H.liste = { hoehe, vario, i } local w = H.start({ hoehe = hoehe, vario = vario, strom = i }, true) H.lauf({ w }, 12)
  local function null() H.menue(w)("Verbrauch, Flugzeit, Min/Max").knopf.press() for _, b in ipairs(H.dialog.buttons) do if b.label == "Auf 0" then b.action() end end H.lauf({ w }, 2) end
  i.x = 30 auf(w, 200, 20) i.x = 0 auf(w, 0, 40) H.lauf({ w }, 60) nah(w.D.engineTime.x, 20, 1, "Motorzeit") null() gleich(w.D.engineTime.x, 0, "Motorzeit am Boden") gleich(w.D.altitudeMax.x, nil, "höchste Höhe")
  i.x = 30 auf(w, 200, 20) i.x = 0 auf(w, 150, 20) null() auf(w, 0, 40) H.lauf({ w }, 60) gleich(w.D.engineTime.x, 0, "Motorzeit in der Luft") nah(w.zeit, 42, 4, "Flugzeit seither")
elseif fall == "fussweg" then                      -- Empfang weg, gelandet, nach 10 Minuten beim Modell: der Fussweg ist keine Flugzeit. Fliegt es weiter, zählt die Lücke
  for _, weiter in ipairs({ false, true }) do
    H.dateien["daten/a.txt"], hoehe.x = nil, 0 H.liste = { hoehe, vario } local w = H.start({ hoehe = hoehe, vario = vario }, true) H.lauf({ w }, 20) auf(w, 160, 20) auf(w, 20, 140)
    H.tele.an, H.tele.x, hoehe.an, vario.an = false, 0, false, false H.lauf({ w }, 600) H.tele.an, H.tele.x, hoehe.an, vario.an = true, 1, true, true hoehe.x = weiter and 60 or -5
    if weiter then auf(w, 0, 60) end H.lauf({ w }, 60) nah(w.zeit, weiter and 819 or 159, 6, weiter and "fliegt weiter" or "ohne Fussweg") gleich(w.dauer.fluege, 1, "ein Flug") w = nil H.aus()
  end
elseif fall == "quelle" then                       -- Höhe im Menü von Vario auf GPS und zurück: am Boden kein Flug, in der Luft bleibt die Höhe
  local g = q("GPS alt", 0x0820, 1, UNIT_METER, 450) H.liste = { hoehe, vario, g } local w = H.start({ hoehe = hoehe, vario = vario }, true) H.lauf({ w }, 20)
  H.menue(w)("Höhe").setze(g) H.lauf({ w }, 100) nah(w.D.altitude.x, 0, 0.5, "am Boden") gleich(w.zeit or 0, 0, "kein Flug") gleich(w.dauer.fluege or 0, 0, "nicht gezählt")
  H.menue(w)("Höhe").setze(hoehe) H.lauf({ w }, 10) auf(w, 100, 20) g.x = 550 H.menue(w)("Höhe").setze(g) H.lauf({ w }, 5) nah(w.D.altitude.x, 100, 1, "in der Luft") gleich(w.unterwegs, true, "unterwegs")
elseif fall == "boe" then                          -- gelandet, das Vario zuckt im Wind: die Flugzeit steht trotzdem
  H.liste = { hoehe, vario } local w = H.start({ hoehe = hoehe, vario = vario }, true) H.lauf({ w }, 20) auf(w, 150, 20) auf(w, 0, 100)
  H.lauf({ w }, 200, function(t, n) if n % 4 == 0 then hoehe.x, vario.x = 0.3 * math.sin(t * 7), t % 8 < 0.4 and 0.6 or 0.1 end end) nah(w.zeit, 119, 4, "Flugzeit")
elseif fall == "duene" then                        -- 5 Minuten weiche Bögen 15 m unter dem Start: kein Flugende
  H.liste = { hoehe, vario } local w = H.start({ hoehe = hoehe, vario = vario }, true) H.lauf({ w }, 20) auf(w, 20, 10) auf(w, -15, 20) local k = 2 * math.pi / 45
  H.lauf({ w }, 300, function(t, n) if n % 4 == 0 then hoehe.x, vario.x = -15 + 5 * math.sin(t * k), 5 * k * math.cos(t * k) end end) nah(w.zeit, 329, 5, "fliegt") vario.x = 0 H.lauf({ w }, 60) nah(w.zeit, 329, 8, "gelandet")
elseif fall == "handstart" then                    -- Segler mit GPS-Höhe, ohne Fahrt: auf 12 m geworfen, dann langsam gestiegen. Die Zeit unter 20 m zählt mit
  hoehe = q("GPS alt", 0x0820, 1, UNIT_METER, 440) H.liste = { hoehe } local w = H.start({ hoehe = hoehe }, true) H.lauf({ w }, 60) auf(w, 452, 4) auf(w, 470, 60) auf(w, 440, 60) H.lauf({ w }, 60) nah(w.zeit, 124, 15, "Flugzeit") gleich(w.dauer.fluege, 1, "ein Flug")
  -- 14 m hochgetragen und 5 Minuten gewartet: das Warten ist keine Flugzeit
  w = nil H.aus() H.dateien["daten/a.txt"] = nil w = H.start({ hoehe = hoehe }, true) H.lauf({ w }, 30) auf(w, 454, 30) H.lauf({ w }, 300) auf(w, 480, 10) H.lauf({ w }, 20) nah(w.zeit, 28, 8, "Warten zählt nicht")
elseif fall == "regler" then                        -- der Regler startet im Flug neu, sein mAh-Zähler springt auf 0: derselbe Akku. Am Boden nach dem Stillstand: neuer Akku
  local u, i, m = q("VFAS", 0x0210, 1, UNIT_VOLT, 24), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0) H.liste = { u, i, m }
  local function flieg(w, s, a) i.x = a H.lauf({ w }, s, function() m.x = m.x + a * 0.05 / 3.6 end) end
  local w = H.start({ uGes = u, strom = i, mah = m }, true) flieg(w, 10, 0) u.x = 22 flieg(w, 100, 60) local p = w.D.batteryPct.x m.x = 0 flieg(w, 10, 60)
  nah(w.D.batteryPct.x, p - 3.3, 1, "Akku % im Flug") nah(w.D.usedMah.x, 1833, 25, "mAh im Flug") gleich(w.dauer.fluege, 1, "ein Flug") flieg(w, 20, 0) u.x, m.x = 25.2, 0 flieg(w, 10, 0) nah(w.D.usedMah.x, 0, 1, "neuer Akku") nah(w.D.batteryPct.x, 100, 1, "voll")
elseif fall == "ruhe" then                          -- halb leerer Akku: Motor an, bevor 2 s Ruhe gemessen sind, oder 2,5 A Ruhestrom. Nie «voll»
  for _, x in ipairs({ { 1, 0 }, { 60, 2.5 } }) do H.dateien["daten/a.txt"] = nil local u, i, m = q("VFAS", 0x0210, 1, UNIT_VOLT, 22.2), q("Current", 0x0200, 1, UNIT_AMPERE, x[2]), q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0)
    H.liste = { u, i, m } local w = H.start({ uGes = u, strom = i, mah = m }, true) H.lauf({ w }, x[1]) i.x, u.x = 60, 21 H.lauf({ w }, 5) assert(w.D.batteryPct.x < 25, "nicht voll: " .. tostring(w.D.batteryPct.x)) w = nil H.aus() end
elseif fall == "schnitt" then                       -- Ø des Flugs ohne die Zeit am Boden davor und danach
  local i = q("Current", 0x0200, 1, UNIT_AMPERE, 0.5) H.liste = { i } local w = H.start({ strom = i }, true) H.lauf({ w }, 300) i.x = 40 H.lauf({ w }, 120) i.x = 0.5 H.lauf({ w }, 200) nah(w.D.current.m.avg, 40, 2.5, "Ø")
elseif fall == "einheit" then                       -- Zähler in Ah, Kraftstoffdruck in PSI
  local m, d = q("Used", 0x0B50, 1, UNIT_AMPERE_HOUR, 2), q("Pressure", 0x0D30, 4, UNIT_PSI, 21.7557) H.liste = { m, d } local w = H.start({ mah = m, druck = d }, true) H.lauf({ w }, 5) m.x = 3 H.lauf({ w }, 5) nah(w.D.usedMah.x, 3000, 5, "mAh aus Ah") nah(w.D.fuelPressure.x, 1.5, 0.01, "bar")
elseif fall == "zweitank" then                      -- zwei Turbinen: % und ml von der mit dem kleinsten Rest, «Tank voll» gilt für beide
  local function s(a, b) return function(_, n) if n % 5 == 0 then for k, ml in ipairs({ a, b }) do local x, p = 0x5000 + (k - 1) * 256, k == 1 and 0x1B or 0x0D H.sende(x + 13, p, 0) H.sende(x + 12, p, 30) H.sende(x + 4, p, 0) H.sende(x + 5, p, ml) H.sende(x + 16, p, ml // 20) end end end end
  local w = H.start({}, true) H.lauf({ w }, 1) H.lauf({ w }, 10, s(1600, 1400)) nah(w.D.fuelMl.x, 1400, 1, "ml") nah(w.D.fuelPct.x, 70, 1, "%")
  assert(loadfile("werte.lua")().zurueck(w, "tank"), "Knopf") w.dateiOffen = true H.lauf({ w }, 3, s(1600, 1400)) nah(w.D.fuelMl.x, 2000, 1, "voll ml") nah(w.D.fuelPct.x, 100, 1, "voll %") H.lauf({ w }, 5, s(1500, 1100)) nah(w.D.fuelMl.x, 1700, 1, "Verbrauch der zweiten")
elseif fall == "kuehlt" then                        -- der Anlasser kühlt die Turbine nach dem Lauf: kein neuer Start, die Laufzeit steht
  local r = q("Tmp RPM", 0x0500, 0x1B, UNIT_RPM, 0) H.liste = { r } local w = H.start({ tRpm = r }, true) H.lauf({ w }, 3) r.x = 90000 H.lauf({ w }, 60) r.x = 2500 H.lauf({ w }, 60) nah(w.D.engineTime.x, 60, 2, "Laufzeit") gleich(w.D.turbineRuns.x, 1, "Läufe")
  for _ = 1, 6 do r.x = 0 H.lauf({ w }, 20) r.x = 3500 H.lauf({ w }, 8) gleich(w.tu.g, 1, "Kühlstoss") end nah(w.D.engineTime.x, 60, 2, "Laufzeit nach den Stössen") gleich(w.dauer.fluege, 1, "ein Flug")
  r.x = 0 H.lauf({ w }, 20) r.x = 90000 H.lauf({ w }, 40) nah(w.D.engineTime.x, 40, 2, "bald neu gestartet") gleich(w.D.turbineRuns.x, 2, "zweiter Lauf") gleich(w.dauer.fluege, 2, "zweiter Flug")
  r.x = 0 H.lauf({ w }, 130) r.x = 5000 H.lauf({ w }, 5) gleich(w.tu.g, 2, "Start nach langem Stillstand")
  -- «Auf 0» bei laufender Turbine: derselbe Lauf zählt nicht nochmals
  r.x = 90000 H.lauf({ w }, 45) gleich(w.D.turbineRuns.x, 3, "dritter Lauf") H.menue(w)("Verbrauch, Flugzeit, Min/Max").knopf.press() for _, b in ipairs(H.dialog.buttons) do if b.label == "Auf 0" then b.action() end end
  H.lauf({ w }, 45) nah(w.D.engineTime.x, 45, 2, "Laufzeit ab 0") gleich(w.D.turbineRuns.x, 3, "nach «Auf 0» noch derselbe Lauf")
elseif fall == "impulse" then                       -- Neustart im Flug: der Verbrauch seit dem letzten Sichern fehlt nicht
  local r, z = q("RPM", 0x0500, 4, UNIT_RPM, 4000), q("Pulse", 0x5102, 4, 0, 0) H.liste = { r, z } local w = H.start({ rpm = r, impulse = z }, true) H.lauf({ w }, 5) H.lauf({ w }, 100, function() z.x = z.x + 1 end) local v = w.D.fuelUsed.x assert(v > 1, "zählt: " .. tostring(v))
  w = nil H.aus() z.x = z.x + 100 H.uhr = H.uhr + 10 w = H.start({ rpm = r, impulse = z }, true) H.lauf({ w }, 5) nah(w.D.fuelUsed.x, v + 10, 1, "Verbrauch")
elseif fall:sub(1, 4) == "mah_" then                -- der Regler startete im Flug neu: der Zuschlag überlebt den Neustart der Funke, geht aber nie auf einen neuen Akku oder ein anderes Modell über
  local u, i, m = q("VFAS", 0x0210, 1, UNIT_VOLT, 25.2), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0) H.liste = { u, i, m } local cfg = { uGes = u, strom = i, mah = m }
  local function flieg(w, s, a) i.x = a H.lauf({ w }, s, function() m.x = m.x + a * 0.05 / 3.6 end) end
  local function akku(w, s) H.tele.an, H.tele.x = false, 0 H.lauf({ w }, s) m.x, u.x = 0, 25.2 H.tele.an, H.tele.x = true, 1 end
  local w = H.start(cfg, true) flieg(w, 10, 0) flieg(w, 100, 54) m.x = 0
  if fall == "mah_landung" then flieg(w, 4, 1) flieg(w, 10, 0) akku(w, 60) flieg(w, 20, 0) nah(w.D.usedMah.x, 0, 1, "neuer Akku") nah(w.D.batteryPct.x, 100, 1, "voll")
  else
    flieg(w, 100, 54) nah(w.D.usedMah.x, 3000, 40, "ein Akku")
    if fall == "mah_neustart" then w = nil H.aus() w = H.start(cfg, true) flieg(w, 20, 54) nah(w.D.usedMah.x, 3300, 40, "nach dem Neustart der Funke") gleich(w.dauer.fluege, 1, "ein Flug")
      flieg(w, 20, 0) akku(w, 60) flieg(w, 10, 0) nah(w.D.usedMah.x, 0, 1, "neuer Akku danach")
      flieg(w, 100, 54) m.x = 0 flieg(w, 50, 54) w = nil H.aus() m.x, u.x = 0, 25.2 w = H.start(cfg, true) flieg(w, 10, 0) nah(w.D.usedMah.x, 0, 1, "Akku bei ausgeschalteter Funke gewechselt")
    else H.modell = "b" m.x = 0 H.K.lies(w) for k, x in pairs(cfg) do w.cfg[k] = x end w.autoOffen = false H.lauf({ w }, 10) nah(w.D.usedMah.x or 0, 0, 1, "anderes Modell") end
  end
elseif fall == "luft" then                          -- der Regler startet im Gleitflug neu: 90 s nach dem Motor, während einer Lücke im Empfang, oder der Sensor meldet nur kurz 0. Immer derselbe Akku und derselbe Flug
  local u, i, m = q("VFAS", 0x0210, 1, UNIT_VOLT, 25.2), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0) H.liste = { u, i, m, hoehe, vario }
  local cfg = { uGes = u, strom = i, mah = m, hoehe = hoehe, vario = vario }
  local function motor(w, s, a) i.x = a H.lauf({ w }, s, function() m.x = m.x + a * 0.05 / 3.6 hoehe.x = hoehe.x + 0.1 end) i.x = 0 end
  local w0 = arg[4] == "segler" and 4 or 3          -- ohne Segler gilt der Flug mit dem Motor als abgeschlossen
  local function gleit(w, s) vario.x = -1 H.lauf({ w }, s, function() hoehe.x = hoehe.x - 0.05 end) end
  for art = 1, w0 do
    for k in pairs(H.dateien) do if k:find("^daten/") then H.dateien[k] = nil end end hoehe.x, m.x, u.x = 0, 0, 25.2
    local w = H.start(cfg, true) H.lauf({ w }, 10) motor(w, 110, 50) u.x = 23.4 nah(w.D.usedMah.x, 1528, 20, "vorher") local soll = 1528
    if art == 1 then gleit(w, 90) m.x = 0 gleit(w, 10)
    elseif art == 2 then gleit(w, 10) H.tele.an, H.tele.x = false, 0 gleit(w, 15) m.x = 0 H.tele.an, H.tele.x = true, 1 gleit(w, 10)
    elseif art == 3 then local alt = m.x m.x = 0 gleit(w, 4) m.x = alt gleit(w, 10)
    else gleit(w, 10) m.x = 0 gleit(w, 30) w = nil H.aus() w = H.start(cfg, true) gleit(w, 10) end   -- Funke neu, der Zähler steht noch auf 0
    nah(w.D.usedMah.x, soll, 25, "Fall " .. art) gleich(w.dauer.fluege, 1, "ein Flug, Fall " .. art) w = nil H.aus()
  end
elseif fall == "rueckfrage" then                    -- Spannung bleibt gleich: das Lua fragt nach. Bis zur Antwort läuft der Verbrauch weiter
  local u, i, m = q("VFAS", 0x0210, 1, UNIT_VOLT, 25.2), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 0) H.liste = { u, i, m }
  local cfg = { uGes = u, strom = i, mah = m } local ws = {}
  local function lauf(s, a) i.x = a or 0 H.lauf(ws, s, function() m.x = m.x + i.x * 0.05 / 3.6 end) end
  local function weg(s) H.tele.an, H.tele.x = false, 0 H.lauf(ws, s) m.x = 0 H.tele.an, H.tele.x = true, 1 end
  local function neu(n) for k in pairs(H.dateien) do if k:find("^daten/") then H.dateien[k] = nil end end H.aus() m.x, H.dialoge, H.dialog, H.antwort = 0, 0, nil, nil for k = 1, n do ws[k] = H.start(cfg, true) end ws[n + 1] = nil lauf(10) lauf(60, 54) lauf(20) weg(60) end
  local function mah(soll, was) for k, w in ipairs(ws) do nah(w.D.usedMah.x, soll, 3, was .. ", Widget " .. k) end end
  neu(2) lauf(6) gleich(H.dialoge, 1, "eine Frage für beide Widgets") gleich(H.dialog.title, "Neuer Akku?", "Titel") gleich(H.dialog.message, "Verbraucht bisher: 900 mAh", "Text") mah(900, "bis zur Antwort")
  H.offen = nil H.dialog.buttons[1].action() lauf(3) mah(0, "Neu") nah(ws[1].D.batteryPct.x, 100, 1, "voll") lauf(60, 54) mah(900, "danach") gleich(H.dialoge, 1, "nicht nochmals") gleich(ws[1].dauer.fluege, 2, "zweiter Flug")
  neu(2) lauf(6) H.offen = nil H.dialog.buttons[2].action() lauf(30) mah(900, "Derselbe") lauf(20, 54) mah(1200, "Derselbe, weiter") gleich(H.dialoge, 1, "nicht nochmals")
  neu(1) lauf(6) H.offen = nil lauf(30) mah(900, "mit RTN geschlossen") gleich(H.dialoge, 1, "nicht nochmals") weg(60) lauf(6) gleich(H.dialoge, 2, "beim nächsten Wechsel wieder")
  neu(1) lauf(6) assert(not H.dialog.zu, "offen") lauf(5, 54) gleich(H.dialog.zu, true, "der Motor schliesst das Feld") lauf(20) mah(975, "Motor an: derselbe") gleich(H.dialoge, 1, "danach keine Frage")
  neu(1) lauf(0.5) lauf(5, 54) lauf(20) gleich(H.dialoge, 0, "Motor läuft schon: keine Frage")
  neu(1) lauf(6) local alt = H.modell H.modell = "b" H.K.lies(ws[1]) gleich(H.dialog.zu, true, "anderes Modell") H.modell = alt
  neu(1) lauf(6) H.offen = nil H.dialog.buttons[1].action() lauf(5) H.aus() ws = { H.start(cfg, true) } lauf(10) nah(ws[1].D.usedMah.x, 0, 1, "Neu, Funke neu gestartet")
  neu(1) lauf(6) H.offen = nil lauf(30) H.aus() m.x = 0 ws = { H.start(cfg, true) } lauf(1.5) H.menue(ws[1])("Verbrauch, Flugzeit, Min/Max").knopf.press() for _, b in ipairs(H.dialog.buttons) do if b.label == "Auf 0" then b.action() end end H.offen = nil lauf(10) mah(0, "Auf 0 im Menü gleich nach dem Einschalten")
  local f = form.openDialog form.openDialog = nil neu(1) lauf(10) mah(0, "ohne Rückfrage entscheidet die Pause") form.openDialog = f
elseif fall == "ausfall" then                      -- die Telemetrie reisst im Flug ab oder die ECU verstummt. Am Boden ausgesteckt bleibt es still. arg 4: Modell
  local art, da = arg[4], {} H.antwort = "neu" H.dateien["audio/de/telemetrie_weg.wav"], H.dateien["audio/de/ecu_weg.wav"] = "x", "x"
  system.playFile = function(p) da[#da + 1] = p:match("([%w_]+)%.wav$") end
  local function n(name) local z = 0 for _, x in ipairs(da) do if x == name then z = z + 1 end end return z end
  local function still(was) gleich(n("telemetrie_weg") + n("ecu_weg"), 0, was) end
  local function weg(ws, s, je) H.tele.an, H.tele.x = false, 0 H.lauf(ws, s, je) end
  local function wieder(ws, s) H.tele.an, H.tele.x = true, 1 H.lauf(ws, s) end
  if art == "electric" then
    local u, i, m = q("VFAS", 0x0210, 1, UNIT_VOLT, 23), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B50, 1, UNIT_MILLIAMPERE_HOUR, 0) H.liste = { u, i, m }
    local ws = { H.start({ uGes = u, strom = i, mah = m }, true), H.start({ uGes = u, strom = i, mah = m }, true) }
    H.lauf(ws, 10) weg(ws, 60) still("am Boden ausgesteckt") wieder(ws, 10)
    i.x = 40 H.lauf(ws, 60) weg(ws, 1.5) wieder(ws, 5) still("kurzer Aussetzer") weg(ws, 1.8) gleich(ws[1].meldung, nil, "noch nichts")
    weg(ws, 1) gleich(ws[1].meldung.t, "Keine Telemetrie", "Leiste") gleich(n("telemetrie_weg"), 1, "eine Ansage für beide Widgets") weg(ws, 60) gleich(n("telemetrie_weg"), 3, "höchstens drei") gleich(ws[2].meldung.t, "Keine Telemetrie", "Leiste bleibt")
    wieder(ws, 5) gleich(ws[1].meldung and ws[1].meldung.t, nil, "wieder da") H.lauf(ws, 10) da = {} weg(ws, 5) gleich(n("telemetrie_weg"), 1, "neuer Ausfall") wieder(ws, 10) da = {}
    i.x = 0 H.lauf(ws, 5) weg(ws, 60) still("5 s nach dem Motor ausgesteckt") wieder(ws, 20)
    i.x = 4 H.lauf(ws, 1) weg(ws, 30) still("Servos ziehen beim Ausstecken") wieder(ws, 20)
    i.x = 40 H.lauf(ws, 20) for _, w in ipairs(ws) do w.L.lost = nil end weg(ws, 30) still("Layout von früher") gleich(ws[1].meldung, nil, "Leiste leer") wieder(ws, 10) for _, w in ipairs(ws) do w.L.lost = {} end weg(ws, 30) still("alles aus") gleich(ws[1].meldung.t, "Keine Telemetrie", "nur Leiste")
    -- Motorschalter steht noch auf «an», der Strom sagt: er steht
    local sw = q("SA", nil, nil, nil, 1024, 5) i.x = 0 for _, w in ipairs(ws) do w.L.lost = { sound = true, speech = true } w.cfg.swMotor = sw end wieder(ws, 30) da = {} weg(ws, 60) still("Schalter an, Motor steht") for _, w in ipairs(ws) do w.cfg.swMotor = nil end wieder(ws, 20)
    for _ = 1, 8 do i.x = 40 H.lauf(ws, 2) i.x = 0 H.lauf(ws, 1) end da = {} weg(ws, 5) gleich(n("telemetrie_weg"), 1, "kurze Gasstösse") wieder(ws, 20)
    i.x = 40 H.lauf(ws, 20) da = {} for _ = 1, 15 do weg(ws, 3) wieder(ws, 1) end gleich(n("telemetrie_weg"), 3, "Wackelkontakt: höchstens drei") wieder(ws, 20)
    -- verschieden eingestellte Widgets: das zweite vibriert nur und nimmt dem ersten die Ansage nicht weg
    ws[1].L.lost, ws[2].L.lost = { vib = true }, { speech = true } da = {} weg(ws, 40) gleich(n("telemetrie_weg"), 3, "eines vibriert nur") for _, w in ipairs(ws) do w.L.lost = { sound = true, speech = true } end wieder(ws, 20)
    i.x = 0 H.lauf(ws, 30) for _ = 1, 4 do i.x = 4 H.lauf(ws, 1) i.x = 0.4 H.lauf(ws, 2) end da = {} weg(ws, 30) still("Servoproben") wieder(ws, 10) ws = nil H.aus()
    -- ohne Stromsensor: Drehzahl oder Höhe zeigen, dass das Modell steht; die Drehzahl allein zeigt den Lauf
    local r, z = q("RPM", 0x0500, 1, UNIT_RPM, 0), q("SA", nil, nil, nil, 1024, 5)
    for _, c in ipairs({ { rpm = r, swMotor = z }, { hoehe = hoehe, swMotor = z } }) do H.liste = { c.rpm or hoehe } local w = H.start(c, true) if not w.anVor then H.lauf({ w }, 1) if not w.anVor then z.x = -1024 end end H.lauf({ w }, 30) da = {} weg({ w }, 30) still("Schalter an, " .. (c.rpm and "Drehzahl 0" or "Höhe 0")) wieder({ w }, 5) w = nil H.aus() end
    H.dateien["daten/a.txt"] = nil H.liste = { r } local w = H.start({ rpm = r }, true) H.lauf({ w }, 5) r.x = 6000 H.lauf({ w }, 40) nah(w.zeit, 40, 2, "Flugzeit nur mit Drehzahl") da = {} weg({ w }, 5) gleich(n("telemetrie_weg"), 1, "nur mit Drehzahl")
  elseif art == "jet" then
    local r = q("Tmp RPM", 0x0500, 0x1B, UNIT_RPM, 0) H.liste = { r } local ws = { H.start({ tRpm = r }, true) } H.lauf(ws, 3) weg(ws, 20) still("vor dem Start") wieder(ws, 10)
    r.x = 90000 H.lauf(ws, 30) r.an = false H.lauf(ws, 5) gleich(ws[1].meldung.t, "Keine ECU-Daten", "Leiste") gleich(n("ecu_weg"), 1, "ECU") gleich(n("telemetrie_weg"), 0, "nicht die Telemetrie") r.an = true H.lauf(ws, 5) gleich(ws[1].meldung, nil, "wieder da") da = {}
    weg(ws, 5) gleich(n("telemetrie_weg"), 1, "Telemetrie") gleich(n("ecu_weg"), 0, "nicht die ECU") r.an = true wieder(ws, 5) da = {}
    r.x = 0 H.lauf(ws, 20) r.an = false H.lauf(ws, 20) still("abgestellt, ECU aus") weg(ws, 60) still("abgestellt, Empfänger aus") ws = nil H.aus()
    -- zwei Turbinen: eine fällt aus, die andere läuft weiter. Und beim Jet wechseln sich beide Meldungen ab
    for nr = 1, 2 do
      H.liste = {} local w, st, dr = H.start({}, true), { 13, 13 }, { 90000, 90000 }
      local function jet(s) H.lauf({ w }, s, function(_, i) if i % 10 == 0 then for k = 1, 2 do local a, p = 0x5000 + (k - 1) * 256, k == 1 and 0x1B or 0x0D H.sende(a + 13, p, dr[k]) H.sende(a + 4, p, st[k]) H.sende(a + 12, p, 600) end end end) end
      wieder({ w }, 1) jet(40) st[nr], dr[nr] = -7, 5000 jet(10) st[nr], dr[nr] = 0, 0 jet(15) gleich(w.tu.dreht, true, "die andere läuft, T" .. nr) da = {} weg({ w }, 5) gleich(n("telemetrie_weg"), 1, "Ausfall mit einer Turbine, T" .. nr)
      H.tele.an, H.tele.x = true, 1 jet(20) da = {} for _ = 1, 10 do weg({ w }, 4) H.tele.an, H.tele.x = true, 1 H.lauf({ w }, 4) end assert(n("telemetrie_weg") <= 3 and n("ecu_weg") <= 3, "Wackelkontakt mit ECU") w = nil H.aus()
    end
  else                                             -- Segler ohne Motor: nur die Höhe sagt, ob er fliegt
    H.liste = { hoehe, vario } local w = H.start({ hoehe = hoehe, vario = vario }, true) H.lauf({ w }, 20) weg({ w }, 30) still("vor dem Start") wieder({ w }, 10)
    auf(w, 100, 20) auf(w, 80, 60) weg({ w }, 5) gleich(n("telemetrie_weg"), 1, "in der Luft") wieder({ w }, 5) da = {} auf(w, 0, 60) H.lauf({ w }, 8) weg({ w }, 60) still("8 s nach der Landung ausgesteckt") wieder({ w }, 20)
    auf(w, 70, 30) H.lauf({ w }, 40) da = {} weg({ w }, 5) gleich(n("telemetrie_weg"), 1, "40 s auf gleicher Höhe geflogen") wieder({ w }, 20) auf(w, 20, 30) H.lauf({ w }, 12) da = {} weg({ w }, 60) still("20 m höher gelandet, nach 12 s ausgesteckt")
    -- Hangflug tief und unter dem Start, mit Schalter für die Aufzeichnung
    for _, h in ipairs({ 8, -25 }) do wieder({ w }, 20) auf(w, 0, 10) local z = q("SB", nil, nil, nil, 1024, 5) w.cfg.swAufz = z auf(w, 30, 10) auf(w, h, 20) for _ = 1, 5 do auf(w, h + 4, 6) auf(w, h, 6) end da = {} weg({ w }, 5) gleich(n("telemetrie_weg"), 1, "Hangflug auf " .. h .. " m") end
  end
elseif fall == "bec" then                            -- 3S LiPo vor dem BEC, 8,4 V am Empfänger. arg 4: Sensor am Akku («volt», «ohne»), «direkt» ohne BEC
  local art = arg[4] local rx, m = q("RxBatt", 0xF104, 24, UNIT_VOLT, 8.4), nil
  H.liste = { rx, hoehe, vario }
  if art == "volt" then m = q("VFAS", 0x0210, 2, UNIT_VOLT, 11.4) H.liste[4] = m end
  local w = H.start({}, false) H.lauf({ w }, 30)
  gleich(w.cfg.bec, rx, "Empfänger") if art == "volt" then gleich(w.cfg.uGes, m, "Akku davor gefunden") nah(w.D.rxBatteryPct.x, 50, 1, "3,8 V je Zelle") m.x = 10.5 H.lauf({ w }, 5) nah(w.D.rxBatteryPct.x, 5, 3, "3,5 V je Zelle")
    m.an = false H.lauf({ w }, 10) gleich(w.D.rxBatteryPct.x, nil, "Sensor weg: nicht aus dem BEC gerechnet")
  elseif art == "ohne" then gleich(w.D.rxBatteryPct.x, nil, "ohne Sensor am Akku kein Wert")
  else rx.x = 7.6 H.lauf({ w }, 5) nah(w.D.rxBatteryPct.x, 50, 1, "direkt: 3,8 V je Zelle") end
  nah(w.D.rxBattery.x, art == "direkt" and 7.6 or 8.4, 0.01, "Spannung am Empfänger")
elseif fall == "schnellwechsel" then                -- neuer Akku in 30 s, der Motorschalter blieb an
  local u, i, m, sw = q("VFAS", 0x0210, 1, UNIT_VOLT, 25.2), q("Current", 0x0200, 1, UNIT_AMPERE, 0), q("Used", 0x0B60, 1, UNIT_MILLIAMPERE_HOUR, 0), q("SA", nil, nil, nil, -1024, 5) H.liste = { u, i, m }
  local function flieg(w, s, a) i.x = a H.lauf({ w }, s, function() m.x = m.x + a * 0.05 / 3.6 end) end
  local w = H.start({ uGes = u, strom = i, mah = m, swMotor = sw }, true) flieg(w, 1, 0) if not w.anVor then sw.x = 1024 end flieg(w, 100, 54) flieg(w, 10, 0)
  H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 30) m.x, u.x = 0, 25.2 H.tele.an, H.tele.x = true, 1 flieg(w, 10, 0) nah(w.D.usedMah.x, 0, 1, "neuer Akku")
elseif fall == "maxspaet" then                      -- Neustart im Flug, der Sensor meldet sich erst nach 1 s: Max und Min bleiben
  local v, i = q("Speed", 0x0A00, 1, UNIT_KILOMETER_PER_HOUR, 0), q("Current", 0x0200, 1, UNIT_AMPERE, 0) H.liste = { v, i } local cfg = { speed = v, strom = i }
  local w = H.start(cfg, true) H.lauf({ w }, 10) i.x, v.x = 30, 180 H.lauf({ w }, 60) v.x = 60 H.lauf({ w }, 60) w = nil H.aus() v.an = false w = H.start(cfg, true) H.lauf({ w }, 1) v.an = true H.lauf({ w }, 15) nah(w.D.speed.m.max, 180, 1, "Max")
elseif fall == "phantom" then                       -- 12 m höher gelandet, Funke am Boden neu gestartet: kein neuer Flug
  H.liste = { hoehe, vario } local cfg = { hoehe = hoehe, vario = vario } local w = H.start(cfg, true) H.lauf({ w }, 10) auf(w, 72, 20) auf(w, 80, 30) auf(w, 12, 40) H.lauf({ w }, 120) gleich(w.dauer.fluege, 1, "ein Flug")
  w = nil H.aus() H.uhr = H.uhr + 300 w = H.start(cfg, true) H.lauf({ w }, 120) gleich(w.dauer.fluege, 1, "bleibt einer") nah(w.zeit, 0, 1, "keine Flugzeit")
elseif fall == "dreimal" then                       -- dreimal hintereinander neu gestartet: ein Flug
  local u, i = q("VFAS", 0x0210, 1, UNIT_VOLT, 24), q("Current", 0x0200, 1, UNIT_AMPERE, 0) H.liste = { u, i } local cfg = { uGes = u, strom = i } local w = H.start(cfg, true) H.lauf({ w }, 10) i.x = 30 H.lauf({ w }, 110) local soll = 110
  for _ = 1, 3 do w = nil H.aus() H.uhr = H.uhr + 45 w = H.start(cfg, true) H.lauf({ w }, 50) soll = soll + 95 nah(w.zeit, soll, 2, "Flugzeit") gleich(w.dauer.fluege, 1, "ein Flug") end
elseif fall == "altesneu" then                      -- beim alten Lua fiel beim Sichern der Strom aus: nur die vollständige «.neu» ist da, ohne Kopf und Schluss
  H.liste = { hoehe } local w = H.start({ hoehe = hoehe }, true) H.lauf({ w }, 5) w.dauer.fluege, w.dateiOffen = 87, true H.lauf({ w }, 30) w = nil H.aus()
  local p = "daten/a.txt" local t = assert(H.dateien[p], "gesichert"):gsub("^# 2\n", ""):gsub("ende=1\n$", "") H.dateien[p], H.dateien[p .. ".neu"] = nil, t w = H.start() H.lauf({ w }, 5) gleich(w.dauer.fluege, 87, "Flüge")
  w = nil H.aus() H.dateien[p], H.dateien[p .. ".neu"] = nil, t:sub(1, #t - 3) w = H.start() H.lauf({ w }, 5) gleich(w.dauer.fluege or 0, 0, "halbe Datei gilt nicht")
elseif fall == "vspitze" then                      -- DLG: eine Vario-Spitze am Boden ist kein Wurf
  H.liste = { hoehe, vario } local w = H.start() H.lauf({ w }, 20) auf(w, 45, 3) auf(w, 0, 40) H.lauf({ w }, 20)
  gleich(w.dauer.starts, 1, "Starts") local zeit = w.zeit vario.x = 6 H.lauf({ w }, 0.2) vario.x = 0 H.lauf({ w }, 10)
  gleich(w.dauer.starts, 1, "Starts nach der Spitze") gleich(w.zeit, zeit, "Flugzeit bleibt") nah(w.D.launchHeight.x, 45, 1, "Wurfhöhe bleibt")
  auf(w, 30, 3) auf(w, 0, 30) H.lauf({ w }, 20) gleich(w.dauer.starts, 2, "zweiter Wurf")
elseif fall == "wurfluecke" then                   -- DLG: der Wurf fällt in eine Empfangslücke
  H.liste = { hoehe, vario } local w = H.start() H.lauf({ w }, 20) H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 5) hoehe.x, H.tele.an, H.tele.x = 54, true, 1
  auf(w, 30, 20) gleich(w.dauer.starts, 1, "Starts") nah(w.zeit, 20, 4, "Flugzeit") H.tele.an, H.tele.x = false, 0 H.lauf({ w }, 5) H.tele.an, H.tele.x = true, 1 auf(w, 0, 20) H.lauf({ w }, 20) gleich(w.dauer.starts, 1, "Lücke im Gleiten") nah(w.zeit, 45, 6, "Flugzeit am Schluss")
elseif fall == "gaspause" then                     -- E-Segler: kurze Gaspause beim Start; ein einzelner Ausreisser der Höhe
  local sw = q("SA", nil, nil, nil, 1024, 5) H.liste = { hoehe, vario } local w = H.start({ hoehe = hoehe, vario = vario, swMotor = sw }, true) H.lauf({ w }, 10) if w.anVor then sw.x = -1024 H.lauf({ w }, 5) end
  sw.x = -sw.x auf(w, 12, 3) sw.x = -sw.x H.lauf({ w }, 1) sw.x = -sw.x auf(w, 160, 20) sw.x = -sw.x H.lauf({ w }, 5) nah(w.D.releaseHeight.x, 160, 3, "Ausklinkhöhe")
  hoehe.x = 900 H.lauf({ w }, 0.2) hoehe.x = 160 H.lauf({ w }, 20) nah(w.D.altitudeMax.x, 160, 3, "höchste Höhe ohne Ausreisser")
  sw.x = -sw.x auf(w, 200, 10) sw.x = -sw.x H.lauf({ w }, 5) nah(w.D.releaseHeight.x, 160, 3, "späterer Motorlauf ändert nichts") nah(w.D.altitudeMax.x, 200, 3, "höchste Höhe danach")
elseif fall == "ortslandung" then                  -- Segler: Höhensensor fällt im Flug aus, das GPS zeigt den Stillstand
  local gps = q("GPS", 0x0800, 14, 55, 0) gps.geo = { 47.1, 8.2 }
  function gps:value(o) return o and o.options == OPTION_LATITUDE and self.geo[1] or o and o.options == OPTION_LONGITUDE and self.geo[2] or self.x end
  H.liste = { hoehe, vario, gps, q("GPS Satellites", 0x0860, 14, 0, 12) } local w = H.start() H.lauf({ w }, 30) auf(w, 100, 20) H.lauf({ w }, 20) hoehe.weg, vario.weg = true, true hoehe.x, vario.x = nil, nil
  local zeit = w.zeit H.lauf({ w }, 60, function(s) gps.geo = { 47.1 + s * 0.0001, 8.2 } end) nah(w.zeit, zeit + 60, 3, "fliegt weiter") H.lauf({ w }, 90) nah(w.zeit, zeit + 60, 5, "am Boden gelandet") gleich(w.boden, true, "am Boden")
elseif fall == "gleiten" then                      -- Elektromodell: Funke im Gleiten kurz aus, derselbe Flug
  local i, u = q("Current", 0x0B50, 2, UNIT_AMPERE, 0), q("VFAS", 0x0210, 2, UNIT_VOLT, 24) H.liste = { hoehe, i, u } local c = { hoehe = hoehe, strom = i, uGes = u } local w = H.start(c, true)
  H.lauf({ w }, 10) i.x = 20 auf(w, 80, 40) vario.x = 0 i.x = 0 H.lauf({ w }, 20) local zeit, wh = w.zeit, w.wh nah(zeit, 40, 25, "Flugzeit")
  H.K.schreibe(w) w = nil H.aus() H.uhr = H.uhr + 5 w = H.start(c, true) H.lauf({ w }, 10) i.x = 20 H.lauf({ w }, 30) nah(w.zeit, zeit + 30, 12, "derselbe Flug") gleich(w.dauer.fluege, 1, "ein Flug") assert(w.wh > wh, "Wh zählen weiter: " .. tostring(w.wh) .. " statt über " .. tostring(wh))
  i.x = 0 auf(w, 0, 20) H.lauf({ w }, 60) H.K.schreibe(w) w = nil H.aus() H.uhr = H.uhr + 60 w = H.start(c, true) H.lauf({ w }, 10) i.x = 20 H.lauf({ w }, 20) nah(w.zeit, 20, 5, "nach der Landung ein neuer Flug")
elseif fall == "fes" then                          -- FES mit Turbine, ECU beim Einrichten stromlos: der Flugakku gehört nicht der ECU
  local fas, strom = q("VFAS", 0x0210, 2, UNIT_VOLT, 24), q("Current", 0x0200, 2, UNIT_AMPERE, 20) H.liste = { fas, strom } local w = H.start() H.lauf({ w }, 30)
  gleich(w.cfg.uGes, fas, "Flugakku") gleich(w.cfg.tEcu, nil, "ECU-Akku noch leer") nah(w.D.power.x, 480, 1, "Leistung")
else error("Fall " .. tostring(fall)) end
io.write("gut\n")
