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
local function kopie(t) if type(t) ~= "table" then return t end local r = {} for k, x in pairs(t) do r[k] = kopie(x) end return r end
local FAELLE = load(io.read("a"))()
for _, x in ipairs(FAELLE) do
  fall(x.name, x.basis, function()
    local soll, basis = load(x.soll)(), load(x.basis)()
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
    local w = start() w.cfg.wahl = { rxPack = "9:9", weg = "1" } w.dateiOffen = true H.lauf({ w }, 5) w = neustart() vergleich(w.L, load(x.basis)(), "Builder", 0) H.gleich(zeile(w, w.L.menu[1].de).hole(), 0, "Menü") H.gleich(w.cfg.wahl.rxPack, "9:9", "bleibt gemerkt")
  end)
end end
io.write(falsch == 0 and "gut " .. n .. "\n" or falsch .. " falsch\n")
