-- Was die Ausrüstungsfragen auf der Funke bewirken. arg: Ordner, Fall, Layouts
local ordner, hier, fall = arg[1], arg[0]:match("^(.*)/"), arg[2]
local H = dofile(hier .. "/funke.lua")(ordner)
local gleich, nah = H.gleich, H.nah
H.dateien["layouts/lb-1.lua"] = arg[3]
local gesagt = {}
system.playFile = function(p) gesagt[#gesagt + 1] = p:match("([%w_]+)%.wav$") end
system.playNumber = function(x) gesagt[#gesagt + 1] = string.format("%g", x) end
for _, n in ipairs({ "phase_start", "phase_zoom", "phase_speed", "phase_thermik", "phase_strecke", "phase_landung", "phase_normal", "flugphase", "zielzeit" }) do H.dateien["audio/de/" .. n .. ".wav"] = "x" end
local function hoere(was, name) gleich(table.concat(gesagt, " "), was, name) gesagt = {} end
H.tele.an, H.tele.x = true, 1
local vfr = H.q("VFR", 0xF010, 1, UNIT_PERCENT, 98)
local function fehlerlos() for _, m in ipairs(H.meldungen) do assert(not m:find("Fehler") and not m:find("error"), m) end end
local w
if fall == "akku2" then                            -- Akku 2 mit eigener Akkuart: gleiche Spannung, anderer Füllstand
  local function zellen(phys, v) local q = H.q("Cells", 0x0300, phys, UNIT_VOLT, 2 * v) q.z = { v, v } return q end
  H.liste = { vfr, zellen(1, 3.6), zellen(2, 3.6) }
  w = H.start() H.lauf({ w }, 25)
  io.write(string.format("%.0f %.0f", w.D.batteryPct.x, w.D.battery2Pct.x)) fehlerlos() return
elseif fall == "vergaser" then                     -- 0x0900 ist ohne Steuergerät kein ECU-Akku, Temp. 2 ein Zylinder
  H.liste = { vfr, H.q("RPM", 0x0500, 4, UNIT_RPM, 4000), H.q("T1", 0x0400, 8, UNIT_CELSIUS, 100), H.q("T2", 0x0410, 8, UNIT_CELSIUS, 110), H.q("ADC3", 0x0900, tonumber(arg[4]) or 8, UNIT_VOLT, 7.4) }
  w = H.start() H.lauf({ w }, 25)
  io.write(w.cfg.ecuV and "ecu" or "-", " ", w.cfg.cht2 and "zwei" or "eins") fehlerlos() return
elseif fall == "phasen" then
  H.liste = { vfr } H.phase.text, H.phase.x = "Thermik", 2
  local function phase(t, n) H.phase.text, H.phase.x = t, n H.lauf({ w }, 2) end
  w = H.start() H.lauf({ w }, 25) hoere("", "beim Einschalten nichts")
  phase("Speed", 3) if arg[4] == "aus" then phase("Landung", 4) hoere("", "abgewählt") io.write("gut") return end
  hoere("phase_speed", "nach dem Namen") phase("Reise", 4) hoere("phase_strecke", "anderes Wort")
  phase("Quax", 5) hoere("flugphase 5", "unbekannter Name: Nummer wie in Ethos") phase("Grund", 0) hoere("phase_normal", "erste Phase")
  phase("landung ", 1) hoere("phase_zoom", "eigene Wahl, Leerzeichen am Rand") phase("Start", 2) hoere("", "eigene Wahl: aus") H.lauf({ w }, 20) hoere("", "ohne Wechsel still")
  local zwei = H.start() H.lauf({ w, zwei }, 25) gesagt = {} H.phase.text = "Speed" H.lauf({ w, zwei }, 2) hoere("phase_speed", "zwei Widgets, eine Ansage") fehlerlos()
elseif fall == "phasenworte" then                  -- arg[4]: je Zeile «Name=Datei»; jeder Name findet seine Ansage
  H.liste = { vfr } H.phase.text, H.phase.x = "Grund", 1
  for datei in arg[4]:gmatch("=([%w_]+)") do H.dateien["audio/de/" .. datei .. ".wav"] = "x" end
  w = H.start() H.lauf({ w }, 25) gesagt = {}
  for name, datei in arg[4]:gmatch("([^\n=]+)=([^\n]+)") do H.phase.text, H.phase.x = name, 7 H.lauf({ w }, 2) hoere(datei, name) end
  fehlerlos()
elseif fall == "phasenmenue" then                  -- im Widget-Menü ab- und wieder anwählen; die Wahl bleibt nach dem Neustart
  H.liste = { vfr } H.phase.text, H.phase.x = "Thermik", 2
  local function phase(t) H.phase.text = t H.lauf({ w }, 2) end
  local function stelle(x) local z = H.menue(w)("Flugphasen ansagen") assert(z, "Zeile im Menü") z.setze(x) H.lauf({ w }, 5) end
  w = H.start() H.lauf({ w }, 25) phase("Speed") hoere("phase_speed", "an")
  stelle(2) phase("Thermik") hoere("", "abgewählt")
  w = nil H.aus() w = H.start() H.lauf({ w }, 25) phase("Speed") hoere("", "nach dem Neustart abgewählt")
  stelle(1) hoere("", "Anwählen selbst sagt nichts") phase("Thermik") hoere("phase_thermik", "wieder an") fehlerlos()
elseif fall == "poker" then
  -- Wettbewerb: weder Höhe noch Vario an Bord, Start und Landung mit Schaltern
  local auf, ab = H.q("SA", nil, nil, nil, -1024, 7), H.q("SB", nil, nil, nil, -1024, 7)
  local function an(q, ja) q.an, q.x = ja, ja and 1024 or -1024 end
  H.liste = { vfr }
  w = H.start({ swStart = auf, swLand = ab }) an(auf, false) an(ab, false) H.lauf({ w }, 25)
  local function wurf(s) an(auf, true) H.lauf({ w }, 1) an(auf, false) H.lauf({ w }, s - 1) an(ab, true) H.lauf({ w }, 1) an(ab, false) H.lauf({ w }, 1) end
  wurf(10) hoere("", "ohne Arbeitszeit keine Zielzeit") nah(w.D.flightTime.x, 10, 0.6, "Flugzeit ohne Höhensensor") gleich(w.D.launches.x, 1, "Start gezählt") gleich(w.D.launchHeight.x, nil, "keine Wurfhöhe")
  w.DLG.arbeitszeit(w, H.t) H.lauf({ w }, 1)
  wurf(20) hoere("zielzeit 30", "Zielzeit des Studios") w.cfg.pokerZiel = 45 wurf(35) hoere("zielzeit 30", "nicht erreicht: das Ziel bleibt")
  wurf(50) hoere("zielzeit 45", "erreicht: neues Ziel aus dem Menü") wurf(50) hoere("zielzeit 45", "drittes Ziel") wurf(10) hoere("", "nach drei Treffern keines mehr")
  w.DLG.arbeitszeit(w, H.t) H.lauf({ w }, 1) w.DLG.arbeitszeit(w, H.t) H.lauf({ w }, 1) wurf(10) hoere("zielzeit 45", "neue Runde")
  local z = H.menue(w)("Poker Zielzeit (0 = PC)") assert(z, "Zeile im Menü") z.setze(90) gleich(w.cfg.pokerZiel, 90, "Menü") H.lauf({ w }, 5)
  w = nil H.aus() w = H.start() gleich(w.cfg.pokerZiel, 90, "nach dem Neustart") fehlerlos()
end
io.write("gut\n")
