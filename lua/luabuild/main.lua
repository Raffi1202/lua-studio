-- Lua Studio V2: zeigt Seiten, die mit dem Programm «Lua Studio V2» gestaltet wurden (Ordner layouts/).
-- Diese Datei meldet nur das Widget an. Die Arbeit steckt in kern.lua und wird erst beim ersten Gebrauch geladen.
local NAME = "Lua Studio V2"  -- Anzeigename in Ethos und Vorsatz aller Meldungen
local KEY = "luabld"        -- Schlüssel des Widgets: a-z/0-9, höchstens 7 Zeichen (Ethos)
local VERSION = "0.5.4"     -- die Versionsnummer steht nur hier
local INFO = "Lua Studio V2: your own telemetry pages for FrSky radios with Ethos."
-- Speicher (21.11.2026): Den Kern halten nur die Widget-Instanzen fest (w.kern). Hier steht er nur in einer
-- schwachen Tabelle. Verwirft Ethos beim Modellwechsel alle Instanzen, gibt die Müllabfuhr den ganzen Kern samt
-- Gestaltung und Bildern frei, ohne close-Ereignis. Mehrere Instanzen teilen sich denselben Kern.
local LAGER = setmetatable({}, { __mode = "v" })
local gemeldet = {}
local OFFEN = {}      -- noch nicht gesicherte Dateien; bleiben ebenso (kern.lua)
local ANGELEGT = {}   -- vom Lua angelegte Turbinen-Sensoren je Modell; bleibt, wenn der Kern verworfen wird (kern.lua)

-- Ethos ersetzt den Speicher eines Widgets bei jedem write. Ist dann die Karte weg, darf er nicht leer werden: Lesen und Schreiben bleiben geladen.
local ETHOS
local function ethos()
  if ETHOS == nil then
    local ok, F = pcall(function() return loadfile("speicher.lua")() end)
    if ok then ETHOS = { ausSpeicher = F.ausSpeicher, schreibe = F.schreibe } end
  end
  return ETHOS
end

-- Jeder Fehler einmal: ins Protokoll von Ethos und in «fehler.txt», damit ihn der Fehlerbericht in Lua Studio V2 mitnehmen kann.
-- Was vom letzten Einschalten darin steht, bleibt (die letzten 4000 Zeichen). Fehlende Bilder zählen eigen, sonst verdrängen sie den Rest.
local ALT, ZEILEN, ANZAHL, BILDER = nil, "", 0, 0
local function melde(wo, f)
  if gemeldet[wo] then return end
  gemeldet[wo] = true
  print(NAME .. ": Fehler in " .. wo .. ": " .. tostring(f))
  if wo:sub(1, 5) == "Bild " then BILDER = BILDER + 1 else ANZAHL = ANZAHL + 1 end
  if BILDER > 4 and wo:sub(1, 5) == "Bild " or ANZAHL > 12 then return end
  pcall(function()
    local v, ok, t = system.getVersion and system.getVersion() or {}, pcall(os.date, "%Y-%m-%d %H:%M:%S")
    ZEILEN = ZEILEN .. (ok and tostring(t) or "?") .. "  " .. wo .. ": " .. tostring(f):sub(1, 300) .. "\n"
    if ALT == nil then
      ALT = ""
      local a = io.open("fehler.txt", "r")
      if a then
        for _ = 1, 24 do
          local s = a:read(512)
          if type(s) ~= "string" or s == "" then break end
          ALT = ALT .. s
        end
        a:close()
        if #ALT > 4000 then ALT = ALT:sub(-4000):match("\n(.*)$") or "" end
      end
    end
    local d = io.open("fehler.txt", "w")
    if not d then return end
    d:write(ALT .. "Lua " .. VERSION .. ", Ethos " .. tostring(v.version or (v.major and v.major .. "." .. v.minor .. "." .. v.revision)) .. ", " .. tostring(v.board) .. "\n" .. ZEILEN)
    d:close()
  end)
end

local function kern(w)
  local K = (type(w) == "table" and w.kern) or LAGER.k
  if K == nil then
    local f, e = loadfile("kern.lua")
    if not f then error(e, 0) end
    K = f()
    K.VERSION, K.NAME, K.INFO, K.ANGELEGT, K.OFFEN, K.melde, K.ETHOS = VERSION, NAME, INFO, ANGELEGT, OFFEN, melde, ethos()
    LAGER.k = K
  end
  if type(w) == "table" and w.kern == nil and w.cfg ~= nil then w.kern = K end
  return K
end

-- Ein Fehler im Skript darf die Funke nicht stören: einmal pro Stelle melden und weiterlaufen.
local function ruf(name, w, ...)
  local L = type(w) == "table" and w.L or nil
  local ok, a = pcall(function(...) return kern(w)[name](w, ...) end, ...)
  if ok then
    -- Geht derselbe Rückruf wieder, verschwindet seine Meldung; wakeup und paint tun nicht jedes Mal dasselbe, darum dort erst nach 10 s ohne Fehler
    local r = type(w) == "table" and w.ruf
    if r and r.name == name and (name ~= "wecke" and name ~= "zeichne" or os.clock() - r.t > 10) then
      if w.fehler == r.text then w.fehler = nil lcd.invalidate() end
      w.ruf = nil
    end
    return a
  end
  if L and w.L ~= L and name == "wecke" then return nil end   -- mitten im wakeup kam ein anderes Modell oder Layout
  melde(name, a)
  if type(w) == "table" then
    w.fehler = name .. ": " .. tostring(a)
    w.ruf = { name = name, text = w.fehler, t = os.clock() }
  end
  return nil
end

local function create()
  local ok, w = pcall(function() local K = kern() local n = K.neu() n.kern = K return n end)
  if ok and type(w) == "table" then return w end
  melde("create", w)
  return { fehler = "create: " .. tostring(w) }
end

-- Nach einem Neuladen der Skripte ruft Ethos die Rückrufe kurz mit w = nil auf (gemessen am Sender, 20.11.2026):
-- jeder Rückruf prüft darum zuerst, ob w ein fertiges Widget ist.
local function ok(w) return type(w) == "table" and w.cfg ~= nil end

-- create misslang, weil die Karte klemmte: die Werte von Ethos behalten, zurückgeben und alle 2 s nochmals versuchen
local function halb(was, w)
  if type(w) ~= "table" then return end
  if was == "read" then w.roh = ethos() and ETHOS.ausSpeicher()
  elseif was == "write" then if w.roh and ethos() then ETHOS.schreibe(w.roh) end
  elseif os.clock() >= (w.tNeu or 0) then
    w.tNeu = os.clock() + 2
    if pcall(function() w.kern = kern(w) w.kern.neu(w) end) then w.fehler = nil end
  end
end

local function paint(w)
  if type(w) ~= "table" then return end
  if w.cfg then ruf("zeichne", w) end
  if w.fehler then                             -- Fehler klein und sichtbar über dem Bild, unten links
    pcall(function()
      local f = tostring(w.fehler)
      if f == "Datei schreiben" then f = w.de and "Karte nicht beschreibbar" or "Card not writable" end   -- Kennung aus kern.lua
      local t = NAME .. ": " .. f
      local _, H = lcd.getWindowSize()
      lcd.font(FONT_S)
      lcd.color(lcd.RGB(0, 0, 0))
      lcd.drawFilledRectangle(0, H - 26, lcd.getTextSize(t) + 16, 26)
      lcd.color(lcd.RGB(239, 68, 68))
      lcd.drawText(8, H - 24, t)
    end)
  end
end

local function init()
  ethos()
  system.registerWidget({
    key = KEY,
    name = NAME,
    create = create,
    wakeup = function(w) if ok(w) then ruf("wecke", w) else halb("wakeup", w) end end,
    paint = paint,
    event = function(w, kat, wert, x, y) if ok(w) then return ruf("ereignis", w, kat, wert, x, y) end end,
    configure = function(w) if ok(w) then ruf("menue", w) end end,
    read = function(w) if ok(w) then ruf("lese", w) else halb("read", w) end end,
    write = function(w) if ok(w) then ruf("schreibe", w) else halb("write", w) end end,
    title = false,
  })
end

return { init = init }
