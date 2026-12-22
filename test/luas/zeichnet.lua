-- Zeichnet eine Studio-Datei mit der echten ansicht.lua (Glider platz.lua) eines Luas auf ein nachgebildetes Display und
-- gibt aus, was auf jedem Platz steht: «Platz <Tab> T <Tab> Farbe <Tab> Text» bzw. «Platz <Tab> F <Tab> Farbe» (Fläche).
-- Aufruf: lua zeichnet.lua <Ordner des Luas> <lua> <Datei> <Breite> <Höhe> <hell 0/1> <Schlüssel=Wert=Zustand> …
-- Zustand: 0 in Ordnung, 1 Warnung, 2 Alarm, - nicht überwacht.
local ordner, L, datei, B, H, hell = arg[1] .. "/", arg[2], arg[3], tonumber(arg[4]), tonumber(arg[5]), arg[6] == "1"
local WERT, ST0 = {}, {}
for i = 7, #arg do
  local k, x, s = arg[i]:match("^(.-)=(.-)=(.-)$")
  WERT[k], ST0[k] = tonumber(x), tonumber(s)
end
local lf, ioo, schreib = loadfile, io.open, print
print = function(...) io.stderr:write(table.concat({ ... }, " "), "\n") end
loadfile = function(p, ...) return lf(ordner .. p, ...) end
io.open = function(p, m)
  if p:find("TEST%." .. L .. "%.lua$") then return ioo(datei, m) end
  if p:sub(1, 1) == "/" then return ioo(p, m) end
  if p:find(":/") then return nil end
  return ioo(ordner .. p, m)
end
os.mkdir = function() return true end
local HOEHE, schrift, farbe, plaetze = { 12, 14, 17, 20, 25, 34, 42 }, 4, 0, {}
local function wo(x, y) for i, p in ipairs(plaetze) do if x >= p.x and x < p.x + p.b and y >= p.y and y < p.y + p.h then return i end end end
local function flaeche(x, y) local i = wo(x, y) if i then schreib(i .. "\tF\t" .. string.format("%06x", farbe)) end end
FONT_XXS, FONT_XS, FONT_S, FONT_STD, FONT_L, FONT_XL, FONT_XXL, LEFT, CENTERED, RIGHT = 1, 2, 3, 4, 5, 6, 7, 0, 1, 2
CATEGORY_CHANNEL, CATEGORY_TELEMETRY_SENSOR = 1, 2
lcd = setmetatable({
  RGB = function(r, g, b) return r * 65536 + g * 256 + b end, getWindowSize = function() return B, H end,
  font = function(f) schrift = f end, color = function(f) farbe = f end, darkMode = function() return not hell end,
  getTextSize = function(t) local _, n = tostring(t):gsub("[^\128-\191]", "") return n * HOEHE[schrift] * 0.45, HOEHE[schrift] end,
  drawText = function(x, y, t, a)
    local b = lcd.getTextSize(t)
    local i = wo(a == RIGHT and x - 1 or x, y + HOEHE[schrift] / 2)
    if i then schreib(i .. "\tT\t" .. string.format("%06x", farbe) .. "\t" .. t) end
  end,
  drawFilledRectangle = function(x, y, b, h) if b > 0 and h > 0 then flaeche(x + b / 2, y + h / 2) end end,
  drawAnnulusSector = function(x, y) flaeche(x, y) end, drawLine = function(x, y) flaeche(x, y) end,
}, { __index = function() return function() end end })
model = { name = function() return "TEST" end, path = function() return "/m" end }
system = { getSources = function() return {} end, getSource = function() end, listFiles = function() return {} end, getLocale = function() return "de" end,
  getVersion = function() return { board = "X18RS", version = "26.2.0", lcdWidth = 800 } end }
local function lade(n) return assert(loadfile(n))() end
local function ueberall(t) return setmetatable(t or {}, { __index = function(_, k) return tostring(k) end }) end   -- fehlende Texte: ihr Name

local S, Z = lade("studio.lua"), lade("zeichnen.lua")
local F = lf(ordner .. "felder.lua")
F = F and F()
local T = ueberall({ scharf = "SCHARF", motorAus = "MOTOR AUS", sicher = "SICHER", zMin = "Min", zMax = "Max", zMittel = "Ø",
  govN = { [0] = "AUS", "LEERLAUF", "HOCHLAUF", "WIEDERANLAUF", "AKTIV", "HOLD", "DREHZAHL VERLOREN", "AUTOROTATION", "BAILOUT", "BYPASS" } })
local w = { cfg = F and F.standard() or {}, sp = 1, version = "x", fenster = {}, v = { st = {} }, st = {}, g = {}, dauer = {}, tb = { {} }, T = T, zs = {}, ziele = {}, tB = 1, phaseName = "Name der Flugphase" }
local function wertErsetzen(M) local alt = M.wert M.wert = function(w2, k, ...) local _, e, d, n = alt(w2, k, ...) return WERT[k], e, d, n end end
local function farbenRechnen(an, f)      -- wie studioFarben in kern.lua
  for _, q in ipairs(an.plaetze) do
    local roh = q.hintergrund ~= nil
    for _, k in ipairs({ "farbe", "farbeWarn", "farbeAlarm", "hintergrund" }) do if q[k] then f(q, k, roh) end end
    for _, s in ipairs(q.stufen or {}) do f(s, "farbe", roh) end
  end
end
-- Lokale Funktion oder Tabelle des Kerns über die Upvalues suchen
local function finde(f, t, name, gesehen)
  for i = 1, 255 do
    local n, v = debug.getupvalue(f, i)
    if not n then return nil end
    if n == name then return v end
    if type(v) == "function" and t > 0 and not gesehen[v] then gesehen[v] = true local r = finde(v, t - 1, name, gesehen) if r then return r end end
  end
end
local function symbole(roh)                -- Format 2: «Einheit am Wert» prüft studio_symbole.lua
  if not roh then return end
  w.sym = lade("studio_symbole.lua")
  w.sym.start(roh)
end
if L == "glider" then
  for _ = 1, 900 do if S.schritt(w, function() return F end, {}) then break end end
  local P, an = lade("platz.lua"), nil
  for _, a in ipairs(w.sd.ansichten) do if a.breite == B and a.hoehe == H then an = a end end
  Z.design(hell)
  w.sd.mon, w.sd.monSet = {}, nil
  for k in pairs(ST0) do w.sd.mon[#w.sd.mon + 1] = { key = k } end
  for k, x in pairs(WERT) do w.zs[k] = { n = 1, sum = x, min = x, max = x } end
  w.wert = function(_, _, k) return WERT[k] end
  w.zustandVon = function(_, k) return (ST0[k] or 0) > 0 and ST0[k] or nil end
  plaetze = an.plaetze
  local Lo = Z.layout(B, H)
  P.vorbereiten(w, Lo, Z, an, 99) P.zeichne(w, Lo, Z, an)
elseif L:find("^gas") then
  local A, WE = lade("ansicht.lua"), lade("werte.lua")
  local st = S.pruefe(assert(S.laden(datei, 1)), nil, F, WE)
  w.cfg, w.tk, w.akku = F.standard(), {}, { {}, {}, {} }
  w.studio = { st = st, WERTE = WE, q = {}, namen = {}, grenze = {} }
  local alt = A.wert
  A.wert = function(w2, k) local _, e, d, n, z = alt(w2, k) return WERT[k], e, d, n, z end
  -- Grenzen und Stufe rechnet das Lua selbst (studioGrenzen im Kern, A.stufe)
  S.anwenden(w, st, F)
  local gerechnet = false
  for _, f in pairs(lade("kern.lua")) do
    if type(f) == "function" and not gerechnet then
      local g = finde(f, 5, "studioGrenzen", {})
      if g then g(w, S) gerechnet = true end
    end
  end
  assert(gerechnet, "studioGrenzen nicht gefunden")
  Z.farben(hell)
  Z.punkt = false
  local pos = { a = 0, p = 1 }
  for _ = 1, 900 do if A.farben(w, hell, pos) then break end end
  local an = A.waehle(st.ansichten, B, H)
  plaetze = an.plaetze
  -- «zylinder» und «tank» mit den Beispielwerten der Vorschau
  w.nZyl, w.hoch, w.meld = 2, { cht1 = 151, cht2 = 147 }, {}
  w.v.cht1, w.v.cht2, w.v.chtDiff = 142, 138, 4
  w.g = { chtVon = 0, chtBis = 250, chtWarn = 200, tank = 2500, tankRes = 15 }
  w.tk = { proz = 72, rest = 1830, verbr = 720, fluss = 38, restMin = 48 }
  w.cfg.impulse = true
  A.zeichne(w, Z.layout(B, H), Z, an, 0, lade("seite1.lua"))
elseif L == "heli" then
  local HE, LAUF, A = nil, lade("studiolauf.lua"), lade("ansicht.lua")
  local gesehen = {}
  local function suche(f, t, name)
    for i = 1, 255 do
      local n, v = debug.getupvalue(f, i)
      if not n then return nil end
      if name and n == name then return v end
      if not name and type(v) == "table" and v.ZAHLEN and v.ZELLE_WERK then return v end
      if type(v) == "function" and t > 0 and not gesehen[v] then gesehen[v] = true local r = suche(v, t - 1, name) if r then return r end end
    end
  end
  local K = lade("kern.lua")
  local function finde(name) gesehen = {} for _, f in pairs(K) do if type(f) == "function" then local r = suche(f, 4, name) if r then return r end end end end
  HE = finde()
  w.cfg = HE.standard()
  local J
  for _ = 1, 900 do J = S.schritt(w, HE) if J then break end end
  S.anwenden(w, J, HE)
  symbole(J.roh)
  finde("farben")()                      -- Z und C im Kern anlegen (dunkel)
  local ZK = finde("Z") or Z
  ZK.design(hell)
  if ZK.punkt ~= nil then ZK.punkt = false end
  local C, SCH = ZK.C, {}
  for i, h in ipairs(HOEHE) do SCH[i] = { i, h } end
  local gov = { [0] = "grau", "grau", "orange", "orange", "gruen", "neben", "rot", "neben", "orange", "orange" }   -- GOV_FARBE in kern.lua
  local ZS = { C = C, CD = ZK.CD, hell = hell, T = T, sp = 2, SCHRIFT = SCH, WERTE = w.studio.WERTE,
    SF = hell and { [C.gruen] = C.sGruen, [C.orange] = C.sOrange, [C.rot] = C.sRot } or {},
    govText = function(g) if g == nil then return "", C.grau end return T.govN[g], C[gov[g]] end }
  wertErsetzen(LAUF.wert and LAUF or S)
  local ST = LAUF.wert and LAUF or S
  for k, x in pairs(WERT) do w.studio.zx[k] = { x, x, x, 1 } end
  for k, s in pairs(ST0) do
    local d = w.studio.WERTE[k:sub(5)]
    if d and d.u then w.v.st[d.u] = s else w.studio.st[k] = s end
  end
  local an = w.studio.ansichten[B .. "x" .. H]
  an.s = an.s or ZK.layout(B, H).s
  plaetze = an.plaetze
  for _ = 1, 40 do A.vorbereiten(w, ZS, an, ST, 99) end
  A.zeichne(w, ZS, an, an.s, function() end)
else
  local A, J = lade("ansicht.lua"), nil
  for _ = 1, 900 do J = S.schritt(w, F) if J then break end end
  if S.anwenden then S.anwenden(w, J, F) else repeat until S.anwendenSchritt(w, J, F) end
  symbole(J.roh)
  Z.design(hell)
  wertErsetzen(S)
  for k, x in pairs(WERT) do w.studio.zx[k] = { x, x, x, 1 } end
  for k, s in pairs(ST0) do
    local d = S.WERTE[k:sub(5)]
    if d and d.u and L == "dlg" then w.v[d.u .. "Warn"], w.v[d.u .. "Alarm"], w.g[d.u .. "Warn"] = s == 1, s == 2, true
    elseif d and d.u then w.st[d.u] = s else w.studio.st[k] = s end
  end
  local an, Lo = w.studio.ansichten[B .. "x" .. H], Z.layout(B, H)
  plaetze = an.plaetze
  if L == "jet" then
    S.design(w.studio, hell, Z.C, Z.CD)
    w.tb = { { gruppe = WERT["lua:status"], text = ({ "aus", "Start", "läuft", "Fehler" })[WERT["lua:status"] or 1] } }
    A.vorbereiten(w, Lo, Z, an, S, 99) A.werte(w, Lo, Z, an, S, 99) A.zeichne(w, Lo, Z, an, S)
  elseif L == "dlg" then
    w.v.phase, w.v.phaseName = 1, "Thermik"
    farbenRechnen(an, function(o, k, roh) if hell and not roh then o[k] = Z.hellFarbe(o[k]) end end)
    A.vorbereiten(w, Lo, Z, an, S, 99) A.werte(w, Lo, Z, an, S) A.werte(w, Lo, Z, an, S) A.werte(w, Lo, Z, an, S) A.zeichne(w, Lo, Z, an, S)
  else
    farbenRechnen(an, function(o, k, roh) Z.studioFarbe(o[k], roh) end)
    A.vorbereiten(w, Lo, S, an, 99)
    local aus = schreib
    schreib = function() end A.zeichne(w, Lo, Z, an, S) schreib = aus    -- eigene Farben gelten ab dem zweiten Bild
    A.werte(w, Lo, Z, S, an) A.zeichne(w, Lo, Z, an, S)
  end
end
