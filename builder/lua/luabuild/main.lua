-- Lua Builder: zeigt Seiten, die mit dem Programm «Lua Builder» gestaltet wurden (Ordner layouts/).
-- Diese Datei meldet nur das Widget an. Die Arbeit steckt in kern.lua und wird erst beim ersten Gebrauch geladen.
local NAME = "Lua Builder"  -- Anzeigename in Ethos und Vorsatz aller Meldungen
local KEY = "luabld"        -- Schlüssel des Widgets: a-z/0-9, höchstens 7 Zeichen (Ethos)
local VERSION = "0.2.0"     -- die Versionsnummer steht nur hier
local INFO = "Lua Builder: your own telemetry pages for FrSky radios with Ethos."
-- Speicher (21.11.2026): Den Kern halten nur die Widget-Instanzen fest (w.kern). Hier steht er nur in einer
-- schwachen Tabelle. Verwirft Ethos beim Modellwechsel alle Instanzen, gibt die Müllabfuhr den ganzen Kern samt
-- Gestaltung und Bildern frei, ohne close-Ereignis. Mehrere Instanzen teilen sich denselben Kern.
local LAGER = setmetatable({}, { __mode = "v" })
local gemeldet = {}
local ANGELEGT = {}   -- vom Lua angelegte Turbinen-Sensoren je Modell; bleibt, wenn der Kern verworfen wird (kern.lua)

-- Jeder Fehler einmal: ins Protokoll von Ethos und in «fehler.txt», damit ihn der Fehlerbericht im Lua Builder mitnehmen kann.
local ZEILEN, ANZAHL = "", 0
local function melde(wo, f)
  if gemeldet[wo] then return end
  gemeldet[wo], ANZAHL = true, ANZAHL + 1
  print(NAME .. ": Fehler in " .. wo .. ": " .. tostring(f))
  if ANZAHL > 12 then return end
  pcall(function()
    local v, ok, t = system.getVersion and system.getVersion() or {}, pcall(os.date, "%Y-%m-%d %H:%M:%S")
    ZEILEN = ZEILEN .. (ok and tostring(t) or "?") .. "  " .. wo .. ": " .. tostring(f) .. "\n"
    local d = io.open("fehler.txt", "w")
    if not d then return end
    d:write("Lua " .. VERSION .. ", Ethos " .. tostring(v.version or (v.major and v.major .. "." .. v.minor .. "." .. v.revision)) .. ", " .. tostring(v.board) .. "\n" .. ZEILEN)
    d:close()
  end)
end

local function kern(w)
  local K = (type(w) == "table" and w.kern) or LAGER.k
  if K == nil then
    local f, e = loadfile("kern.lua")
    if not f then error(e, 0) end
    K = f()
    K.VERSION, K.NAME, K.INFO, K.ANGELEGT, K.melde = VERSION, NAME, INFO, ANGELEGT, melde
    LAGER.k = K
  end
  if type(w) == "table" and w.kern == nil and w.cfg ~= nil then w.kern = K end
  return K
end

-- Ein Fehler im Skript darf die Funke nicht stören: einmal pro Stelle melden und weiterlaufen.
local function ruf(name, w, ...)
  local ok, a = pcall(function(...) return kern(w)[name](w, ...) end, ...)
  if ok then return a end
  melde(name, a)
  if type(w) == "table" then w.fehler = name .. ": " .. tostring(a) end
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

local function paint(w)
  if type(w) ~= "table" then return end
  if w.cfg then ruf("zeichne", w) end
  if w.fehler then                             -- Fehler klein und sichtbar über dem Bild, unten links
    pcall(function()
      local t = NAME .. ": " .. tostring(w.fehler)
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
  system.registerWidget({
    key = KEY,
    name = NAME,
    create = create,
    wakeup = function(w) if ok(w) then ruf("wecke", w) end end,
    paint = paint,
    event = function(w, kat, wert, x, y) if ok(w) then return ruf("ereignis", w, kat, wert, x, y) end end,
    configure = function(w) if ok(w) then ruf("menue", w) end end,
    read = function(w) if ok(w) then ruf("lies", w) end end,
    write = function(w) if ok(w) then ruf("schreibe", w) end end,
    title = false,
  })
end

return { init = init }
