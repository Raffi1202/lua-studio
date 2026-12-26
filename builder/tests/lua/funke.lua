-- Nachgebautes Ethos für Tests mit dem echten Kern: Uhr, Dateien im Speicher, Sensorliste, Rahmen, Menü. Aufruf: dofile(…)(ordner)
return function(ordner)
  local H = { t = 100, uhr = 1766500000, dateien = {}, liste = {}, angelegt = {}, meldungen = {}, modell = "a", dialoge = 0, W = 784, H = 406 }
  local lade, datum, format = loadfile, os.date, string.format
  -- Ethos schreibt %.nf ab 1e9 mit Exponent (gemessen am X18RS)
  string.format = function(f, ...) local x = ... if type(x) == "number" and math.abs(x) > 1e9 and f:find("^%%%.%df$") then f = f:gsub("f$", "e") end return format(f, ...) end
  loadfile = function(p) if H.dateien[p] then return load(H.dateien[p], p) end return lade(ordner .. "/" .. p) end
  os.clock, os.time, os.mkdir = function() return H.t end, function() return math.floor(H.uhr) end, function() end
  os.date = function(f) return datum(f, math.floor(H.uhr)) end
  io.open = function(p, a)
    if a == "r" then
      local t, i = H.dateien[p], 1
      return t and { read = function(_, n) local s = t:sub(i, i + n - 1) i = i + n return s end, close = function() end }
    end
    H.dateien[p] = ""
    return { write = function(_, s) H.dateien[p] = H.dateien[p] .. s return true end, close = function() end }
  end
  os.rename = function(a, b) H.dateien[b], H.dateien[a] = H.dateien[a], nil return true end
  os.remove = function(a) H.dateien[a] = nil return true end
  print = function(s) H.meldungen[#H.meldungen + 1] = tostring(s) end
  CATEGORY_NONE, CATEGORY_TELEMETRY_SENSOR, CATEGORY_SYSTEM_EVENT, CATEGORY_SYSTEM, CATEGORY_FLIGHT, CATEGORY_SWITCH_POSITION = 0, 3, 4, 5, 6, 7
  SYSTEM_EVENT_TELEMETRY_ACTIVE, MAIN_VOLTAGE, FLIGHT_CURRENT_MODE, SENSOR_TYPE_DIY, OPTION_CELL_COUNT, OPTION_CELL_INDEX = 1, 1, 1, 2, 1000, function(i) return i end
  OPTION_LATITUDE, OPTION_LONGITUDE = 8, 16
  for i, u in ipairs({ "VOLT", "AMPERE", "RPM", "CELSIUS", "PERCENT", "MILLIAMPERE_HOUR", "MILLILITER", "FAHRENHEIT", "METER", "METER_PER_SECOND", "KILOMETER_PER_HOUR", "MILLILITER_PER_MINUTE", "SECOND", "MINUTE", "KILOMETER", "AMPERE_HOUR", "PSI" }) do _ENV["UNIT_" .. u] = i end
  EVT_KEY, EVT_TOUCH, TOUCH_START, TOUCH_END, TOUCH_MOVE = 1, 2, 10, 11, 12
  for i, k in ipairs({ "ENTER_FIRST", "ENTER_BREAK", "ROTARY_LEFT", "ROTARY_RIGHT", "RTN_FIRST", "RTN_BREAK", "PAGE_FIRST", "PAGE_LONG", "PAGE_REPEAT", "PAGE_BREAK" }) do _ENV["KEY_" .. k] = i end
  for i, f in ipairs({ "XS", "S", "STD", "M", "L", "XL", "XXL", "BOLD", "ITALIC" }) do _ENV["FONT_" .. f] = i end
  CENTERED = 1
  local hoehe, schrift, leer = { 13, 16, 20, 24, 30, 46, 60 }, 3, function() end
  lcd = { RGB = function(r, g, b) return r * 65536 + g * 256 + b end, font = function(f) schrift = f end, isVisible = function() return true end, getWindowSize = function() return H.W, H.H end,
    getTextSize = function(s) return math.floor((utf8.len(s) or #s) * (hoehe[schrift] or 20) * 0.52), hoehe[schrift] or 20 end, loadBitmap = function() return {} end }
  for _, f in ipairs({ "color", "invalidate", "drawFilledRectangle", "drawRectangle", "drawText", "drawFilledCircle", "drawAnnulusSector", "drawLine", "drawBitmap" }) do lcd[f] = leer end
  -- Sensor oder Schalter: x = Wert, kat = Kategorie
  function H.q(name, id, phys, einheit, x, kat)
    local s = { x = x or 0, n = name, an = true }
    function s:name() return self.n end function s:appId() return id end function s:physId() return phys end function s:subId() return id and 0 end
    function s:unit() return einheit end function s:value(o) if self.geo then return o and self.geo[o.options // 8] or self.geo[1] + self.geo[2] end if o and self.z then return o.options == 1000 and #self.z or self.z[o.options] end return self.x end
    function s:category() return kat or 3 end function s:state() return self.an end function s:member() return 1 end function s:options() return 0 end
    function s:minimum() return -1024 end function s:maximum() return 1024 end function s:stringValue() return self.text or "" end
    return s
  end
  H.tele, H.phase = H.q("Tele", nil, nil, nil, 1, 4), H.q("Phase", nil, nil, nil, 0, 6)
  local DIY = { "name", "appId", "physId", "module", "unit", "protocolUnit", "decimals", "protocolDecimals", "minimum", "maximum", "rawValue" }
  model = { path = function() return H.modell .. ".bin" end, name = function() return H.modell end, dirty = leer, getTimer = function(i) return H.timer and H.timer[i + 1] end, createSensor = function()
    local s, r = {}, {}
    for _, f in ipairs(DIY) do s[f] = function(_, v) if v ~= nil then r[f] = v end return r[f] end end
    s.value, s.category, s.state, s.subId = function() return r.rawValue or 0 end, function() return 3 end, function() return true end, leer
    H.angelegt[#H.angelegt + 1] = s
    return s
  end }
  -- jeder Leser hat seine eigene Warteschlange
  local leser = setmetatable({}, { __mode = "k" })
  function H.sende(a, p, v) for l, b in pairs(leser) do if a >= b.appIdStart and a <= b.appIdEnd then l.r[#l.r + 1] = { a = a, p = p, v = v } end end end
  sport = { getSensor = function(b)
    local l = { r = {} }
    leser[l] = b
    function l:popFrame()
      local f = table.remove(self.r, 1)
      return f and { appId = function() return f.a end, physId = function() return f.p end, value = function() return f.v end }
    end
    return l
  end }
  system = { getLocale = function() return "de" end, playTone = leer, playFile = leer, playNumber = leer, playHaptic = leer, getSources = function() return { table.unpack(H.liste) } end,
    listFiles = function() local r = { ".." } for p in pairs(H.dateien) do if p:find("^layouts/") then r[#r + 1] = p:sub(9) end end return r end,
    getSource = function(s) if type(s) ~= "table" then return nil end return s.category == 4 and H.tele or s.category == 6 and H.phase or nil end }
  storage = { read = leer, write = leer }
  -- Speicher von Ethos je Widget: wird der Reihe nach gelesen
  function H.sichere(w) local l = {} storage.write = function(n, v) l[#l + 1] = { n, v } end H.K.schreibe(w) storage.write = leer return l end
  function H.lade(w, l) local i = 0 storage.read = function(n) i = i + 1 assert(l[i] and l[i][1] == n, "Reihenfolge " .. n) return l[i][2] end H.K.lies(w) storage.read = leer end
  -- Menü: merkt sich Knöpfe und Texte je Zeile
  form = { openDialog = function(d) if d.title == "Frühere Einstellungen?" then return { close = leer } end   -- H.start kennt den Speicher von Ethos nicht; geprüft in umzug.lua
    H.dialoge, H.dialog, H.offen = H.dialoge + 1, d, d.wakeup and d d.seit = H.t return { close = function() d.zu = true if H.offen == d then H.offen = nil end end } end }
  function H.menue(w)
    H.zeilen = {}
    form.addLine = function(n) H.zeilen[#H.zeilen + 1] = { n = n } return H.zeilen[#H.zeilen] end
    form.addStaticText = function(z, _, t) z.text = t end
    form.addExpansionPanel = function() return { open = leer } end
    for _, f in ipairs({ "addChoiceField", "addSourceField", "addSwitchField", "addNumberField", "addBooleanField" }) do form[f] = function(z, _, a, b, c, d) z.art = f z.wahl, z.setze = type(a) == "table" and a or nil, f == "addNumberField" and d or f == "addChoiceField" and c or b if f == "addChoiceField" then z.hole = b elseif f == "addBooleanField" then z.hole = a elseif f == "addNumberField" then z.hole, z.von, z.bis = c, a, b end return H.feld end end
    form.addButton = function(z, _, k) z.knopf = k end
    H.K.menue(w)
    return function(n) for _, z in ipairs(H.zeilen) do if z.n == n then return z end end end
  end
  function H.kern() if not H.K then H.K = loadfile("kern.lua")() H.K.VERSION, H.K.NAME, H.K.ANGELEGT = "0", "LB", H.behalten or {} H.behalten = H.K.ANGELEGT end return H.K end
  -- Widget wie nach dem Start der Funke; cfg: zugewiesene Quellen und Zahlen; eingerichtet: nicht von vorn suchen
  function H.start(cfg, eingerichtet)
    local K = H.kern()
    local w = K.neu()
    K.lies(w)
    for k, v in pairs(cfg or {}) do w.cfg[k] = v end
    if eingerichtet then w.autoOffen, w.turbDa = false, true end
    return w
  end
  -- Timer von Ethos: Name und Sekunden
  function H.uhren(...) H.timer = {} for i, x in ipairs({ ... }) do H.timer[i] = { x = x[2], name = function() return x[1] end, value = function(s) return s.x end } end end
  function H.aus() H.K, H.offen = nil, nil collectgarbage() collectgarbage() H.t = 5 end
  function H.lauf(ws, s, je)
    for i = 1, math.floor(s / 0.05 + 0.5) do
      H.t, H.uhr = H.t + 0.05, H.uhr + 0.05
      if je then je(i * 0.05, i) end
      for _, w in ipairs(ws) do H.kern().wecke(w) end
      local d = H.offen                              -- Rückfrage: der Pilot antwortet nach 3 s, wenn der Test es will («neu», «alt»)
      if d then d.wakeup() if H.antwort and H.t - d.seit > 3 then H.offen = nil d.buttons[H.antwort == "neu" and 1 or 2].action() end end
    end
  end
  function H.gleich(a, b, was) if a == b or type(a) == "number" and type(b) == "number" and math.abs(a - b) < 1e-6 then return end error(was .. ": " .. tostring(a) .. " statt " .. tostring(b), 2) end
  function H.nah(a, b, tol, was) if type(a) ~= "number" or math.abs(a - b) > tol then error(was .. ": " .. tostring(a) .. " statt " .. b, 2) end end
  return H
end
