-- Turbinen-Sensoren entstehen von selbst, ohne Frage und ohne Doppelte; fehlende Sensoren sucht das Lua laufend
local ordner, hier = arg[1], arg[0]:match("^(.*)/")
local H = dofile(hier .. "/funke.lua")(ordner)
local gleich = H.gleich
local layout = arg[2]                              -- Jet-Layout aus dem Builder, Hersteller automatisch
local function frisch(text) H.aus() H.dateien, H.liste, H.angelegt, H.meldungen, H.behalten, H.dialoge = { ["layouts/lb-1.lua"] = text or layout }, {}, {}, {}, nil, 0 end
local function feld(w, k) return w.cfg[k] and w.cfg[k]:name() end
local function xicoy(phys, status) return function(_, i) if i % 4 == 0 then for a, v in pairs({ [0x4400] = 610, [0x4401] = 0, [0x4402] = 20, [0x4403] = 79, [0x4404] = 31, [0x4405] = 50, [0x4406] = status or 0 }) do H.sende(a, phys, v) end end end end
local function fehlerlos() for _, m in ipairs(H.meldungen) do assert(not m:find("Fehler"), m) end gleich(H.dialoge, 0, "keine Frage") end

-- ECU sendet: Marke erkannt, alle sieben angelegt, mit der echten Physical ID; ein zweites Mal kommt nichts dazu
frisch() local w = H.start() H.lauf({ w }, 5) gleich(#H.angelegt, 0, "ohne ECU nichts") H.lauf({ w }, 15, xicoy(0x0B))
gleich(#H.angelegt, 7, "Xicoy angelegt") gleich(H.angelegt[1]:physId(), 0x0B, "Physical ID") gleich(feld(w, "tEgt"), "Xicoy EGT", "zugeordnet") gleich(w.D.egt.x, 610, "Wert da")
H.lauf({ w }, 40, xicoy(0x0B)) gleich(#H.angelegt, 7, "keine Doppelten") fehlerlos()
-- Menü: kein Knopf und keine Frage mehr, nur der Stand
local z = H.menue(w)("Turbinen-Sensoren") gleich(z.knopf, nil, "kein Knopf") gleich(z.text, "angelegt", "Stand")
-- in Ethos alle gelöscht: das Lua legt sie gleich wieder an, einmal
for _, s in ipairs(H.angelegt) do s.name, s.appId = function() return "---" end, function() return nil end end
H.lauf({ w }, 40, xicoy(0x0B)) gleich(#H.angelegt, 14, "nach dem Löschen wieder angelegt") gleich(feld(w, "tEgt"), "Xicoy EGT", "wieder zugeordnet") gleich(feld(w, "tRpm"), "Xicoy RPM", "Drehzahl")
H.lauf({ w }, 40, xicoy(0x0B)) gleich(#H.angelegt, 14, "keine Doppelten danach") fehlerlos()

-- Zwei Widgets, Widget neu gebaut, Kern verworfen, ohne dass Ethos die Liste nachführt: es bleibt bei sieben, beide haben die Sensoren
frisch() local a, b = H.start(), H.start() H.lauf({ a, b }, 25, xicoy(0x1B)) gleich(#H.angelegt, 7, "zwei Widgets") gleich(feld(a, "tRpm"), "Xicoy RPM", "Widget 1") gleich(feld(b, "tRpm"), "Xicoy RPM", "Widget 2")
local c = H.start() H.lauf({ a, b, c }, 25, xicoy(0x1B)) gleich(#H.angelegt, 7, "neues Widget")
a, b, c = nil, nil, nil H.aus() w = H.start() H.lauf({ w }, 25, xicoy(0x1B)) gleich(#H.angelegt, 7, "Kern verworfen")
-- Modell neu geladen: die Liste kennt sie jetzt
H.liste, H.behalten = H.angelegt, nil w = nil H.aus() w = H.start() H.lauf({ w }, 25, xicoy(0x1B)) gleich(#H.angelegt, 7, "Modell neu geladen") fehlerlos()

-- Kommt später eine Kennung dazu, wird nur sie ergänzt; bei drehender Turbine wartet das Lua
frisch() w = H.start() H.lauf({ w }, 15, function(_, i) if i % 4 == 0 then for _, r in ipairs({ { 0x500D, 0 }, { 0x500C, 25 }, { 0x5004, 0 } }) do H.sende(r[1], 0x1B, r[2]) end end end)
gleich(#H.angelegt, 3, "JetCat: was ankommt") H.lauf({ w }, 15, function(_, i) if i % 4 == 0 then for _, r in ipairs({ { 0x500D, 0 }, { 0x500C, 25 }, { 0x5004, 0 }, { 0x500E, 760 } }) do H.sende(r[1], 0x1B, r[2]) end end end)
gleich(#H.angelegt, 4, "eine dazu") gleich(H.angelegt[4]:appId(), 0x500E, "ECU-Akku") fehlerlos()

-- Xicoy im Builder gewählt, ECU aus: der ganze Satz, die leeren Sensoren zeigen «kein Wert»; danach sendet die ECU von 0x0B in dieselben
frisch(arg[4]) w = H.start() H.lauf({ w }, 15) gleich(#H.angelegt, 7, "ohne ECU") gleich(w.D.fuelPct.x, nil, "Tank 0 ist kein Messwert") gleich(w.D.egt.x, nil, "EGT")
H.lauf({ w }, 20, xicoy(0x0B)) gleich(#H.angelegt, 7, "dieselben Sensoren") gleich(w.D.fuelPct.x, 50, "Wert") fehlerlos()
-- JetCat gewählt, ECU aus: warten, sie kann auch Standard-Sensoren senden
frisch(arg[5]) w = H.start() H.lauf({ w }, 15) gleich(#H.angelegt, 0, "JetCat wartet") gleich(H.menue(w)("Turbinen-Sensoren").text, "automatisch, sobald die ECU sendet", "Stand im Menü")

-- Fehlende Sensoren: ein eingerichtetes Modell bekommt einen Sensor dazu, das Lua findet ihn; belegte und geleerte Felder bleiben
frisch() local rpm, strom, volt = H.q("RPM", 0x0500, 4, UNIT_RPM, 900), H.q("Strom", 0x0200, 2, UNIT_AMPERE, 5), H.q("Volt", 0x0210, 2, UNIT_VOLT, 24)
H.dateien["layouts/lb-1.lua"] = arg[3] H.liste = { rpm } w = H.start({ rpm = rpm }, true) H.lauf({ w }, 25) gleich(feld(w, "strom"), nil, "noch keiner da")
H.liste = { rpm, strom, volt } H.lauf({ w }, 25) gleich(feld(w, "strom"), "Strom", "gefunden") gleich(w.D.current.x, 5, "Wert") gleich(feld(w, "uGes"), "Volt", "Spannung") gleich(w.cfg.rpm, rpm, "belegt bleibt")
z = H.menue(w)("Strom") z.setze(nil) gleich(w.cfg.strom, nil, "von Hand geleert") H.liste[#H.liste + 1] = H.q("Temp", 0x0400, 5, UNIT_CELSIUS, 40) H.lauf({ w }, 25) gleich(feld(w, "strom"), nil, "bleibt leer") gleich(feld(w, "temp"), nil, "Regler gehört nicht zum Layout")
H.lauf({ w }, 5) w = nil H.aus() w = H.start({ rpm = rpm }) H.lauf({ w }, 25) gleich(feld(w, "strom"), nil, "auch nach dem Neustart leer") H.menue(w)("Sensoren suchen").knopf.press() H.lauf({ w }, 20) gleich(feld(w, "strom"), "Strom", "Knopf «Suchen» füllt es wieder") fehlerlos()
-- Von Hand gewählter Sensor: in Ethos gelöscht und neu gesucht, er sitzt wieder im selben Feld; auch nach einem Neustart dazwischen
frisch() H.dateien["layouts/lb-1.lua"] = arg[3]
local function satz() return H.q("Strom", 0x0200, 2, UNIT_AMPERE, 5), H.q("Strom", 0x0200, 7, UNIT_AMPERE, 9) end
local function loeschen() for _, s in ipairs(H.liste) do s.n, s.an, s.appId = "---", false, function() return nil end end H.liste = {} end
local s1, s2 = satz() H.liste = { s1, s2 } w = H.start() H.lauf({ w }, 25) gleich(w.cfg.strom, s1, "Suche nimmt die tiefere ID")
H.menue(w)("Strom").setze(s2) H.lauf({ w }, 40) gleich(w.D.current.x, 9, "von Hand")
loeschen() H.lauf({ w }, 25) gleich(w.cfg.strom, nil, "gelöscht") s1, s2 = satz() H.liste = { s1 } H.lauf({ w }, 1) H.liste = { s1, s2 } H.lauf({ w }, 30)
gleich(w.cfg.strom, s2, "wieder der von Hand gewählte") gleich(w.D.current.x, 9, "Wert")
loeschen() H.lauf({ w }, 70) w = nil H.aus() w = H.start({ temp = H.q("Temp", 0x0400, 5, UNIT_CELSIUS, 40) }) s1, s2 = satz() H.liste = { s1, s2 } H.lauf({ w }, 30) gleich(w.cfg.strom, s2, "auch nach dem Neustart")
-- im Menü geleert: die Kennung ist vergessen, das Feld bleibt leer; «Suchen» nimmt danach wieder den ersten
H.menue(w)("Strom").setze(nil) H.lauf({ w }, 5) loeschen() s1, s2 = satz() H.liste = { s1, s2 } H.lauf({ w }, 40) gleich(w.cfg.strom, nil, "geleert bleibt leer") fehlerlos()
io.write("gut\n")
