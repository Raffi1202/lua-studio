-- Rechengrenze von Ethos: paint, event, configure, create und write brechen nach 20'000 Befehlen ab. arg: Ordner, Fall, Layout …
local ordner, hier, fall = arg[1], arg[0]:match("^(.*)/"), arg[2]
local H = dofile(hier .. "/funke.lua")(ordner)
local K = H.kern()
local gi = debug.getinfo
-- Gezählt wird nur das Lua der Funke, nicht das nachgebaute Ethos
local function zahl(f, ...) local n = 0 debug.sethook(function() if gi(2, "S").source:find(ordner, 1, true) then n = n + 1 end end, "", 1) local ok, e = pcall(f, ...) debug.sethook() if not ok then error(e, 0) end return n end
if fall == "seiten" then                           -- jede Seite mit Werten gefüllt: Befehle von paint
  K.neu()
  local function auf(f, name) for i = 1, 200 do local n, v = debug.getupvalue(f, i) if n == name then return v end end error("fehlt: " .. name) end
  local malen = auf(K.wecke, "malen") local Z, z = auf(malen, "Z"), {}
  for i = 3, #arg do
    local L = load(arg[i])()
    local w = { L = L, l = Z.fenster(L.screen, H.W, H.H), F = Z.schriften(), seite = 1, de = true, modell = "Extra 330", uhr = "14:32", phase = "Normal", bilder = {}, rec = true, cfg = {}, dauer = {}, flOben = 0,
      fl = { rev = 1, liste = {}, ruht = true }, meldung = { t = "Zelle 3,31 V", c = L.colors.alarm }, D = {} }
    for n = 1, 30 do local e = { n = n, date = "24.12.", clock = "14:32" } for _, s in ipairs(L.pages) do for _, t in ipairs(s.tiles) do for _, c in ipairs(t.cols or {}) do e[c.id .. "." .. c.s] = 123.4 + n end end end w.fl.liste[n] = e end
    setmetatable(w.D, { __index = function(D, id)
      local v, l, k = L.values[id], {}, {} local hi = v and v.hi or 100
      for n = 1, id == "cylinderMax" and 5 or 12 do l[n] = hi * 0.6 + n end for n = 1, 40 do k[n] = n * 37 % 45 end
      local d = { v = v, x = hi * 0.6, m = { min = 1, max = hi, avg = hi / 2 }, liste = l, verlauf = k, regel = L.rules[id] } rawset(D, id, d) return d end })
    repeat malen(w, 0) until not w.job
    z[#z + 1] = zahl(K.zeichne, w)
  end
  return io.write(table.concat(z, " "))
end
-- Menü mit 100 Layouts und 1500 Bildern auf der Karte, Modelldatei von 6 Widgets mit allen Sensoren
for i = 1, 100 do H.dateien["layouts/projekt-mit-langem-namen-" .. i .. ".lua"] = arg[3] end
local listFiles = system.listFiles system.listFiles = function(o) local l = listFiles(o) for i = 1, 1500 do l[#l + 1] = "bild " .. i .. ".lua.bmp" end return l end
H.liste = { H.q("VFR", 0xF010, 1, UNIT_PERCENT, 98) }
local w = K.neu() local menue = zahl(H.menue, w) H.gleich(#H.zeilen[2].wahl, 101, "alle Layouts wählbar")
w.layout = "projekt-mit-langem-namen-7" H.lauf({ w }, 10)
local F = loadfile("speicher.lua")()
for nr = 1, F.WIDGETS do w.saetze[nr] = { ids = {}, ersatz = {} } for _, f in ipairs(F.FELDER) do w.saetze[nr].ids[f] = "61712:26:15:1" end end
w.ids, w.ersatz = w.saetze[1].ids, w.saetze[1].ersatz
for i, f in ipairs(F.FELDER) do w.cfg[f] = H.q("Sensor " .. i, 0x5000 + i, 3, 0, 1) end
w.dateiOffen, w.dauer.fluege = true, 4321
local text = F.text(w, w.dauer) assert(#text > 8192, "Datei nur " .. #text .. " Zeichen")
menue = math.max(menue, zahl(H.menue, w)) local schreibe = zahl(K.schreibe, w)
H.gleich(H.dateien[w.pfad] ~= nil, true, "gesichert")
H.dateien[w.pfad] = text local lies = zahl(K.lies, w) H.gleich(w.dauer.fluege, 4321, "Zähler am Ende der Datei") H.gleich(w.saetze[6].ids.trip, "61712:26:15:1", "sechstes Widget")
-- Schwerster Fall: 6 Widgets, Speicher von Ethos voll, das Modell wechselt mit Ungesichertem. Ethos bricht read nach 20'000 Befehlen ab (Simulator, 25.12.2026)
do
  local e = {} storage = { write = function(k, v) e[k] = v end, read = function(k) return e[k] end }
  for _ = 2, 6 do local x = K.neu() K.lies(x) x.cfg = w.cfg end
  for i, f in ipairs(F.FELDER) do w.cfg[f] = H.q("Sensor " .. i, 0x5000 + i, 3, 0, 1) for nr = 1, 6 do w.saetze[nr].ersatz[f] = true end end
  K.schreibe(w) w.dateiOffen = true
  lies = math.max(lies, zahl(K.lies, w)) H.gleich(w.cfg.strom ~= nil, true, "Sensor aus dem Speicher von Ethos")
  H.dateien["daten/anderes.txt"] = F.text(w, w.dauer) local pfad = model.path model.path = function() return "anderes.bin" end
  w.dateiOffen = true lies = math.max(lies, zahl(K.lies, w)) H.gleich(w.saetze[6].ids.trip, "61712:26:15:1", "anderes Modell ganz gelesen") model.path = pfad
end
if os.getenv("ZAHLEN") then io.stderr:write("Menü ", menue, ", sichern ", schreibe, ", lesen ", lies, "\n") end
assert(menue < 17000 and schreibe < 17000 and lies < 14000, "Menü " .. menue .. ", sichern " .. schreibe .. ", lesen " .. lies)
io.write("gut\n")
