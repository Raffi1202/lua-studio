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
-- Schwerster Fall: 6 lebende Widgets, alle Felder, Listen und Zähler, Speicher von Ethos voll. Ethos bricht auch read nach 20'000 Befehlen
-- ab (Simulator, 25.12.2026). Rückrufe wie in main.lua: read = K.lese, den Rest holt der wakeup.
do
  local ws, lager, zu, ioo, lf = {}, {}, false, io.open, system.listFiles
  io.open = function(p, a) if zu and p:find("^daten/") then return nil end return ioo(p, a) end
  system.listFiles = function(o) if o == "daten" then return { "voll.txt" } end return lf(o) end
  local function ethos(k) local e = lager[k] or {} lager[k] = e storage = { write = function(n, v) e[n] = v end, read = function(n) return e[n] end } end
  for i, f in ipairs(F.FELDER) do w.cfg[f] = H.q("Sensor " .. i, 0x5000 + i, 3, 0, 1) for nr = 1, 6 do local x = w.saetze[nr] x.selbst = x.selbst or {} x.ids[f], x.ersatz[f], x.selbst[f] = "61712:26:15:1", true, true end end
  local d = {} for k in ("fluege mahNull laeufe tankMl tankPz tankMl2 tankPz2 tankMl3 tankPz3 tankMl4 tankPz4 ak starts wurfBest gasMl gasImp gasU sgT sgU sgH sgM ankP ankM mahP mahR mahV sgB flT flU flW flB flL flA reH sgL sgA sgN sgW azU azR azC azT azZ gpA gpB gpC gpD gpT gpV gpU gpH"):gmatch("%w+") do d[k] = 1234 end
  local voll = F.text(w, d) H.dateien["daten/voll.txt"], H.dateien["daten/anderes.txt"] = voll, voll
  local pfad, name = model.path, "voll.bin" model.path = function() return name end
  local function dreck() for i, x in ipairs(ws) do x.dateiOffen, x.tDatei, x.tOffen = true, nil, nil for k in pairs(x.dauer) do x.dauer[k] = x.dauer[k] + i end end end
  local function lese(k) ethos(k) lies = math.max(lies, zahl(K.lese, ws[k])) schreibe = math.max(schreibe, zahl(K.schreibe, ws[k])) for _ = 1, 4 do K.wecke(ws[k]) end end
  zu = true                                        -- die Karte klemmt beim Einschalten
  for k = 1, 6 do H.dateien["layouts/eigenes-" .. k .. ".lua"] = arg[3] ws[k] = K.neu() ethos(k) F.schreibe({ cfg = w.cfg, layout = "eigenes-" .. k, nr = k }) lese(k) end
  zu = false ethos(1) dreck() schreibe = math.max(schreibe, zahl(K.schreibe, ws[1])) H.gleich(H.dateien["daten/voll.txt"], voll, "write überschreibt nichts Ungelesenes")
  for _ = 1, 9 do H.t, H.uhr = H.t + 3, (H.uhr or 0) + 3 K.wecke(ws[1]) end
  for k = 1, 6 do H.gleich(ws[k].saetze[6].ids.trip, "61712:26:15:1", "nachgelesen, Widget " .. k) H.gleich(ws[k].layout, "eigenes-" .. k, "eigenes Layout") H.gleich(ws[k].cfg.strom ~= nil, true, "Sensor aus dem Speicher von Ethos") end
  dreck() lese(6) dreck() ethos(6) schreibe = math.max(schreibe, zahl(K.schreibe, ws[6]))
  name = "anderes.bin" dreck() lese(6) H.gleich(ws[6].pfad, "daten/anderes.txt", "anderes Modell") H.gleich(ws[6].saetze[6].ids.trip, "61712:26:15:1", "anderes Modell ganz gelesen")
  for k = 1, 2 do local x = K.neu() ethos(k == 1 and 6 or 9) if k == 1 then K.lese(x) end menue = math.max(menue, zahl(H.menue, x)) end
  local n = 0 for _ in pairs(ws[1].alle) do n = n + 1 end assert(n >= 6, "nur " .. n .. " lebende Widgets")
  model.path, io.open, system.listFiles = pfad, ioo, lf
end
if os.getenv("ZAHLEN") then io.stderr:write("Menü ", menue, ", sichern ", schreibe, ", lesen ", lies, "\n") end
assert(menue < 17500 and schreibe < 16000 and lies < 14500, "Menü " .. menue .. ", sichern " .. schreibe .. ", lesen " .. lies)
io.write("gut\n")
