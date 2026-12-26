-- Einstellungen im Widget-Menü, die der Builder auch kennt. Jede Wahl muss dasselbe ergeben wie dieselbe Angabe im Builder.
-- Aufruf: lua menuewahl.lua <Ordner> <Fälle>   Fälle: load()-Text { { name, basis, soll, frage = id, antwort = k | felder = { Zeile = Wert } }, … }
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
local n, falsch, u = 0, 0, nil
local function fall(was, layout, f)
  for k in pairs(H.dateien) do H.dateien[k] = nil end
  H.dateien["layouts/lb-1.lua"], H.tele.an, H.tele.x, H.modell = layout, true, 1, "a"
  u = H.q("VFAS", 0x0210, 1, UNIT_VOLT, 11.9) H.liste = { u }
  local ok, e = pcall(f) n = n + 1 if not ok then falsch = falsch + 1 io.write(was, ": ", tostring(e), "\n") end
  H.aus()
end
local function start() local w = H.start({ uGes = u }, true) H.lauf({ w }, 3) assert(w.L, "Layout geladen") return w end
local function neustart() H.aus() local w = H.start({ uGes = u }, true) H.lauf({ w }, 3) assert(w.L, "Layout geladen") return w end
local function zeile(w, name) local z = H.menue(w)(name) return assert(z, "Zeile fehlt: " .. name) end
-- alles ausser menu und vorher vergleichen; false, 0 und nil heissen im Layout dasselbe
local AUS = { menu = true, vorher = true, ecu = true, id = true, name = true }
local function vergleich(a, b, wo, tief)
  if type(a) == "table" and type(b) == "table" then
    local k = {} for x in pairs(a) do k[x] = true end for x in pairs(b) do k[x] = true end
    for x in pairs(k) do if not (tief == 0 and AUS[x]) then vergleich(a[x], b[x], wo .. "." .. tostring(x), tief + 1) end end
  elseif type(a) == "number" and type(b) == "number" then if math.abs(a - b) > 1e-6 then error(wo .. ": " .. a .. " statt " .. b, 0) end
  elseif (a or false) ~= (b or false) then error(wo .. ": " .. tostring(a) .. " statt " .. tostring(b), 0) end
end
local AL
local function layout(s) local L = load(s)() AL = AL or loadfile("alarm.lua")() AL.raenge(L) return L end   -- die Vorgabe der Priorität ergänzt das Lua beim Laden
local function kopie(t) if type(t) ~= "table" then return t end local r = {} for k, x in pairs(t) do r[k] = kopie(x) end return r end
local FAELLE, EXTRA = load(io.read("a"))()
for _, x in ipairs(FAELLE) do
  fall(x.name, x.basis, function()
    local soll, basis = layout(x.soll), layout(x.basis)
    local w = start()
    local A0 = kopie(w.A)
    vergleich(w.L, basis, "vorher", 0)
    local function stelle(zurueck)
      if x.frage then
        local q for _, y in ipairs(w.L.menu) do if y.id == x.frage then q = y end end
        local i for k, o in ipairs(q.opts) do if o.k == x.antwort then i = k end end
        zeile(w, q.de).setze(zurueck and 0 or i) H.gleich(zeile(w, q.de).hole(), zurueck and 0 or i, "Menü zeigt die Wahl")
      else for z, v in pairs(x.felder) do zeile(w, z).setze(zurueck and 0 or v) H.gleich(zeile(w, z).hole(), zurueck and 0 or v, z) end end
    end
    -- Ausrüstung: bei Zahlenfeldern steht sie in w.A, die Tabelle des Builders bleibt
    local function pruefe(wo)
      if x.felder then local L = kopie(w.L) L.equipment = soll.equipment vergleich(L, soll, wo, 0) else vergleich(w.L, soll, wo, 0) end
      local B = loadfile("werte.lua")().ausruestung({ L = soll, cfg = {} }) vergleich(w.A, B, wo .. " Ausrüstung", 1)
    end
    stelle() pruefe("gewählt") H.lauf({ w }, 5) w = neustart() pruefe("nach dem Neustart")
    local v = H.kern().neu() H.K.lies(v) v.layout = "lb-1" H.lauf({ w, v }, 3) vergleich(v.L.values, w.L.values, "zweites Widget", 1) vergleich(v.L.rules, w.L.rules, "zweites Widget", 1)
    stelle(true) H.lauf({ w, v }, 0.1) vergleich(w.L, basis, "wie im Builder", 0) vergleich(w.A, A0, "Ausrüstung zurück", 1) vergleich(v.L.values, basis.values, "zweites Widget zurück", 1)
    H.lauf({ w, v }, 5) assert(not H.dateien["daten/a.txt"]:find("\nwa_"), "Datei leer") w = neustart() vergleich(w.L, basis, "wieder Builder nach Neustart", 0)
  end)
end
for _, x in ipairs(FAELLE) do if x.frage == "rxPack" and x.antwort == "3:2" then
  local function setze(w, k) local q = w.L.menu[1] for i, o in ipairs(q.opts) do if o.k == k then zeile(w, q.de).setze(i) end end end
  fall(x.name .. " zwei Widgets", x.basis, function()
    local w = start() local v = H.kern().neu() H.K.lies(v) v.layout = "lb-1" H.lauf({ w, v }, 3) setze(w, "4:2") H.lauf({ w, v }, 0.1)
    H.gleich(v.cfg.wahl and v.cfg.wahl.rxPack, "4:2", "zweites Widget") vergleich(v.L.values, w.L.values, "zweites Widget", 1) H.gleich(v.A.typ, w.A.typ, "Akkuart")
  end)
  fall(x.name .. " Modelldatei erst später lesbar", x.basis, function()
    local w = start() setze(w, "4:2") H.lauf({ w }, 5) H.aus()
    local auf, liste, zu = io.open, system.listFiles, true
    io.open = function(p, a) if zu and p:find("^daten/") then return nil end return auf(p, a) end
    system.listFiles = function(o) if o == "daten" then return { "a.txt" } end return liste(o) end
    local function spaeter(k) zu = true w = H.start({ uGes = u }, true) H.lauf({ w }, 6) assert(not w.cfg.wahl, "Datei war noch nicht lesbar") if k then setze(w, k) end H.lauf({ w }, 6) zu = false H.lauf({ w }, 20) return w.cfg.wahl.rxPack end
    H.gleich(spaeter(), "4:2", "aus der Datei") H.aus() H.gleich(spaeter("5:4"), "5:4", "eben gewählt geht vor") io.open, system.listFiles = auf, liste
  end)
  fall(x.name .. " Antwort, die es im Layout nicht mehr gibt", x.basis, function()
    local w = start() w.cfg.wahl = { rxPack = "9:9", weg = "1" } w.dateiOffen = true H.lauf({ w }, 5) w = neustart() vergleich(w.L, layout(x.basis), "Builder", 0) H.gleich(zeile(w, w.L.menu[1].de).hole(), 0, "Menü") H.gleich(w.cfg.wahl.rxPack, "9:9", "bleibt gemerkt")
  end)
end end
local E = EXTRA                                    -- einzelne Layouts: { akku2, alt, segler, dlg, tank }
fall("Akku 2: ein Layout von früher fragt nicht danach und wendet nichts an", E.alt, function()
  local w = start() local r = w.L.rules.cell2Voltage local a, b = r.warns[1].at, r.alarm.at H.gleich(H.menue(w)("Akkuart Akku 2"), nil, "Zeile")
  w.cfg.akkuart2, w.cfg.zellenzahl2 = 3, 6 w.dateiOffen = true H.lauf({ w }, 5) w = neustart() r = w.L.rules.cell2Voltage H.gleich(w.cfg.akkuart2, 3, "gemerkt") H.gleich(r.warns[1].at, a, "Warnung") H.gleich(r.alarm.at, b, "Alarm") H.gleich(w.A.kenn2, 1, "Kennlinie")
end)
fall("Akku 2: Kennlinie folgt der Wahl", E.akku2, function() local w = start() H.gleich(w.A.kenn2, 1, "vorher") zeile(w, "Akkuart Akku 2").setze(3) H.gleich(w.A.kenn2, 3, "LiFe") end)
fall("Segler ohne Motor: nach dem Akku wird nur einmal gefragt", E.segler, function()
  local w = start() local m = H.menue(w) H.gleich(m("Akkuart"), nil, "Akkuart") H.gleich(m("Zellenzahl (0 = wie im Builder)"), nil, "Zellenzahl") assert(m("Akku vor dem BEC"), "Akku vor dem BEC")
  w.cfg.akkuart, w.cfg.zellenzahl = 3, 5 w.dateiOffen = true H.lauf({ w }, 5) w = neustart() vergleich(w.L, layout(E.segler), "alte Angabe wirkt nicht", 0) H.gleich(w.A.typ, 1, "Akkuart") H.gleich(w.A.zellen, 3, "Zellen")
end)
fall("Akku 2 bei unlesbarer Modelldatei: eben Gestelltes geht vor, der Rest kommt aus der Datei", E.akku2, function()
  local w = start() zeile(w, "Akkuart Akku 2").setze(2) zeile(w, "Kapazität (0 = wie im Builder)").setze(3000) H.lauf({ w }, 5) H.aus()
  local auf, liste, zu = io.open, system.listFiles, true
  io.open = function(p, a) if zu and p:find("^daten/") then return nil end return auf(p, a) end
  system.listFiles = function(o) if o == "daten" then return { "a.txt" } end return liste(o) end
  w = H.start({ uGes = u }, true) H.lauf({ w }, 6) assert((w.cfg.akkuart2 or 0) == 0, "Datei war noch nicht lesbar") zeile(w, "Akkuart Akku 2").setze(3) H.lauf({ w }, 6) zu = false H.lauf({ w }, 20) io.open, system.listFiles = auf, liste
  H.gleich(w.cfg.akkuart2, 3, "eben gestellt") H.gleich(w.cfg.kapaz, 3000, "aus der Datei") H.gleich(w.A.typ2, 3, "wirkt") w = neustart() H.gleich(w.cfg.akkuart2, 3, "gesichert")
end)
fall("Flugphasen ansagen: nein ist still, ja sagt an", E.dlg, function()
  local w = start() local gesagt = 0 system.playFile = function(p) if p:find("phase") then gesagt = gesagt + 1 end end H.dateien["audio/de/phase_speed.wav"], H.dateien["audio/de/phase_thermik.wav"] = "x", "x"
  local name = "Speed" H.phase.stringValue = function() return name end local function wechsel() for _, x in ipairs({ "Thermik", "Speed" }) do name = x H.lauf({ w }, 4) end end
  wechsel() assert(gesagt > 0, "Ansage kommt") zeile(w, "Flugphasen ansagen").setze(2) gesagt = 0 wechsel() H.gleich(gesagt, 0, "nein") zeile(w, "Flugphasen ansagen").setze(0) wechsel() assert(gesagt > 0, "wieder") system.playFile = function() end
end)
fall("altes Menü beantwortet nach einem Modellwechsel nichts", E.dlg, function()
  local w = start() local z = zeile(w, "Aufgabe") H.modell = "b" H.K.lies(w) w.layout = "lb-1" H.lauf({ w }, 5) z.setze(5) H.gleich(w.cfg.wahl, nil, "anderes Modell") H.gleich(w.L.equipment.dlg.work, 420, "Arbeitszeit")
end)
io.write(falsch == 0 and "gut " .. n .. "\n" or falsch .. " falsch\n")
