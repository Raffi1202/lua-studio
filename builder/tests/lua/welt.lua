-- Eigenes Umfeld: läuft über main.lua, mit Ablauf wie auf der Firmware gemessen (create + read je Widget, write rund 1,4 s nach model.dirty,
-- Modellwechsel = neue Instanzen). Aufruf: dofile(welt)(ordner des Lua)
return function(ordner)
  local hier = ordner:match("^(.*)/lua/luabuild$") .. "/tests/lua/funke.lua"
  local H = dofile(hier)(ordner)
  local W = { H = H, fs = H.dateien, t = 5, start0 = 5, modelle = {}, name = nil, ws = {}, log = {}, epoche = 1766500000, grenze = 20000, hoechst = {}, zaehlen = false, breite = 784, hoehe = 406, ops = 0 }
  local gi = debug.getinfo
  H.meldungen = W.log
  print = function(s) W.log[#W.log + 1] = tostring(s) end
  CATEGORY_SWITCH, CATEGORY_CHANNEL, CATEGORY_FLIGHT = 8, 9, 26
  for i, n in ipairs({ "KEY_ENTER_FIRST", "KEY_ENTER_BREAK", "KEY_ENTER_LONG", "KEY_ROTARY_LEFT", "KEY_ROTARY_RIGHT", "KEY_PAGE_FIRST", "KEY_PAGE_LONG", "KEY_PAGE_REPEAT", "KEY_PAGE_BREAK", "KEY_RTN_FIRST", "KEY_RTN_BREAK", "TOUCH_LONG" }) do _G[n] = 100 + i end
  os.clock = function() return W.t end
  os.time = function() return W.epoche + math.floor(W.t - W.start0) end
  os.date = function(f) local s = 52200 + math.floor(W.t - W.start0) if f == "%H:%M" then return string.format("%02d:%02d", s // 3600 % 24, s // 60 % 60) elseif f == "%d.%m." then return "25.12." end return "2026-12-25 14:30:00" end
  -- ===== Dateien =====  W.op(art, pfad, text) darf "fehler" zurückgeben, einen Fehler werfen (Strom weg) oder anhalten
  local function op(art, p, x) W.ops = W.ops + 1 if W.op then return W.op(art, p, x) end end
  local fs = H.dateien
  io.open = function(p, a)
    if a == "r" then
      if op("lies", p) == "fehler" then return nil, "x" end
      if fs[p] == nil then return nil, "x" end
      local i = 1
      return { read = function(_, n) local f = op("read", p) if f == "fehler" then return nil, "x" elseif f == "leer" then return end local t = fs[p] or "" if i > #t then return end local s = t:sub(i, i + n - 1) i = i + n return s end, close = function() end }
    end
    if op("auf", p) == "fehler" then return nil, "x" end
    fs[p] = ""
    return { write = function(f, s) local e, n = op("schreibe", p, s) if e == "fehler" then fs[p] = (fs[p] or "") .. s:sub(1, n or 0) return nil, "voll" elseif e == "halb" then fs[p] = (fs[p] or "") .. s:sub(1, n) return f end fs[p] = (fs[p] or "") .. s op("geschrieben", p) return f end, close = function() op("zu", p) end }
  end
  os.rename = function(a, b) if op("rename", a, b) == "fehler" then return nil, "x" end if fs[a] == nil or fs[b] ~= nil then return nil, "x" end fs[b], fs[a] = fs[a], nil op("renamed", a, b) return true end
  os.remove = function(a) if op("remove", a) == "fehler" then return nil, "x" end if fs[a] == nil then return nil, "x" end fs[a] = nil op("removed", a) return true end
  os.mkdir = function() end
  system.listFiles = function(o) if op("liste", o) == "fehler" then return nil end if o == "." then local r = { "main.lua" } for p in pairs(fs) do local n = p:match("^([^/]+)/") if n and not r[n] then r[n], r[#r + 1] = true, n end end return r end   -- wie Ethos 26.2.1: fehlt der Ordner, kommt nil
    local r = {} for p in pairs(fs) do local n = p:match("^" .. o .. "/([^/]+)$") if n then r[#r + 1] = n end end table.sort(r) return #r > 0 and r or nil end
  local lf = loadfile
  -- ===== Quellen =====
  local function M() return W.modelle[W.name] end
  W.schalter = {}                                  -- "SF" -> 0 oben, 1 Mitte, 2 unten
  local namen, pfeil = "ABCDEFGHIJ", { [0] = "↑", "-", "↓" }
  function W.stellung(m)                           -- Nummer der Stellung
    local q = H.q("S" .. namen:sub(m // 3 + 1, m // 3 + 1) .. pfeil[m % 3], nil, nil, nil, 0, 7)
    function q:member() return m end function q:state() return (W.schalter[m // 3] or 0) == m % 3 end function q:value() return self:state() and 1024 or -1024 end
    return q
  end
  function W.kanal(m) local q = H.q("K" .. m, nil, nil, nil, 0, 9) function q:member() return m end function q:value() return W.gas or -1024 end return q end
  function W.sensor(name, id, phys, einheit, x, sub) local q = H.q(name, id, phys, einheit, x) if sub then q.subId = function() return sub end end M().sensoren[#M().sensoren + 1] = q return q end
  function W.weg(q) q.geloescht = true for i, x in ipairs(M().sensoren) do if x == q then table.remove(M().sensoren, i) end end q.n = "---" q.x = 0 q.appId = function() return nil end end
  system.getSources = function(k) return { table.unpack(M().sensoren) } end
  system.getSource = function(s)
    if type(s) == "string" then for _, q in ipairs(M().sensoren) do if q.n == s then return q end end return nil end
    local k, m = s.category, s.member
    if k == 4 then return H.tele elseif k == 26 then return H.phase elseif k == 7 then return m >= 0 and m < 30 and W.stellung(m) or nil elseif k == 9 then return W.kanal(m)
    elseif k == 25 then local n = M().phasen[m + 1] return H.q(n and "FP" .. m .. " (" .. n .. ")" or "---", nil, nil, nil, 0, 25) end
  end
  model.path = function() return W.name .. ".bin" end
  model.name = function() return M().titel or W.name end
  model.dirty = function() if W.tSchreib == nil then W.tSchreib = W.t + 1.4 end end
  model.getTimer = function(i) return M().timer[i + 1] end
  local cs = model.createSensor
  model.createSensor = function() local s = cs() M().sensoren[#M().sensoren + 1] = s return s end
  function W.timer(...) M().timer = {} for i, n in ipairs({ ... }) do M().timer[i] = { n = n, x = i * 10, name = function(s) return s.n end, value = function(s) return s.x end } end end
  -- ===== Rückrufe =====
  local R
  system.registerWidget = function(r) R = r end
  W.main = nil
  local zahl = 0
  -- Rückruf mit Befehlszähler; über der Grenze bricht Ethos ab
  function W.ruf(name, w, ...)
    local e = W.ws[w] or w
    if name == "read" or name == "write" then
      local sp = e.platz.speicher
      if name == "write" then
        local neu, n = {}, 0
        storage.write = function(k, v) n = n + 1 if n > 51 then error("Max size reached") end if v == "" then error("leer") end neu[k] = v end
        e.platz.neu = neu
      else storage.read = function(k) local v = sp[k] return v end end
    end
    local n = 0
    if W.zaehlen then debug.sethook(function() if gi(2, "S").source:find(ordner, 1, true) then n = n + 1 if W.abbruch and n > W.grenze and name ~= "wakeup" then error("CPU limit", 0) end end end, "", 1) end
    local ok, r = pcall(R[name], e.w, ...)
    debug.sethook()
    if W.zaehlen and n > (W.hoechst[name] or 0) then W.hoechst[name] = n end
    W.zuletzt = n
    if name == "write" and e.platz.neu then e.platz.speicher, e.platz.neu = e.platz.neu, nil end
    storage.read, storage.write = function() end, function() end
    if not ok then error(r, 0) end
    return r
  end
  function W.neuesModell(name, plaetze) W.modelle[name] = { sensoren = {}, timer = {}, phasen = {}, plaetze = plaetze or { { speicher = {} } } } return W.modelle[name] end
  function W.anlegen() W.ws = {} for i, p in ipairs(M().plaetze) do
    if W.zaehlen then local n = 0 debug.sethook(function() if gi(2, "S").source:find(ordner, 1, true) then n = n + 1 end end, "", 1) W.ws[i] = { platz = p, w = R.create() } debug.sethook() W.hoechst.create = math.max(W.hoechst.create or 0, n)
    else W.ws[i] = { platz = p, w = R.create() } end
    if next(p.speicher) then W.ruf("read", i) end end end
  function W.start(name)                           -- Funke einschalten
    W.name = name or W.name
    W.epoche = W.epoche + math.floor(W.t - W.start0) + (W.pause or 5)
    W.t, W.start0, W.tSchreib, W.ws, R, H.offen, W.form = 5, 5, nil, {}, nil, nil, nil
    collectgarbage() collectgarbage()
    H.K = nil
    W.main = lf("main.lua")() W.main.init()
    W.anlegen()
  end
  function W.wechsel(name) if W.tSchreib then W.schreibe() end W.name = name W.ws = {} H.offen, H.dialog = nil, nil for k in pairs(form) do if k ~= "openDialog" then form[k] = nil end end W.anlegen() end   -- Ethos schreibt zuerst, was offen ist
  function W.schreibe() W.tSchreib = nil for i in ipairs(W.ws) do W.ruf("write", i) end end
  function W.lauf(s, je)
    for i = 1, math.floor(s / 0.05 + 0.5) do
      W.t = W.t + 0.05
      if je then je(i * 0.05, i) end
      for k in ipairs(W.ws) do W.ruf("wakeup", k) end
      if W.tSchreib and W.t >= W.tSchreib then W.schreibe() end
      local d = H.offen
      if d then d.wakeup() if H.antwort and W.t - d.seit * 0 > 0 then d.n = (d.n or 0) + 1 if d.n > 60 then H.offen = nil d.buttons[H.antwort == "neu" and 1 or 2].action() end end end
    end
  end
  -- ===== Menü =====  Zeilen mit Tafel: «Tafel/Zeile»
  local leer = function() end
  function W.menue(i)
    local Z, L = {}, {}
    local function feld(z) return setmetatable({}, { __index = function(_, k) if k == "suffix" or k == "decimals" or k == "step" or k == "default" or k == "enable" then return function(_, v) z[k] = v end end end }) end
    form.addLine = function(n, p) local z = { n = n, p = p and p.n or "", voll = (p and p.n .. "/" or "") .. n } Z[#Z + 1] = z if L[z.voll] == nil then L[z.voll] = z end return z end
    form.addStaticText = function(z, _, t) z.text = t z.art = "text" end
    form.addExpansionPanel = function(n) return { n = n, open = leer } end
    form.addChoiceField = function(z, _, l, g, s) z.art, z.wahl, z.hole, z.setze = "wahl", l, g, s return feld(z) end
    form.addSourceField = function(z, _, g, s) z.art, z.hole, z.setze = "quelle", g, s return feld(z) end
    form.addSwitchField = function(z, _, g, s) z.art, z.hole, z.setze = "schalter", g, s return feld(z) end
    form.addBooleanField = function(z, _, g, s) z.art, z.hole, z.setze = "ja", g, s return feld(z) end
    form.addNumberField = function(z, _, a, b, g, s) z.art, z.von, z.bis, z.hole, z.setze = "zahl", a, b, g, s return feld(z) end
    form.addButton = function(z, _, k) z.art, z.knopf = "knopf", k end
    W.ruf("configure", i)
    for _, z in ipairs(Z) do if z.setze then local s = z.setze z.setze = function(v) return W.zaehl("Setzer " .. z.voll, s, v) end end if z.knopf then local s = z.knopf.press z.press = function() return W.zaehl("Knopf " .. z.voll, s) end end end
    return function(n) return L[n] or error("Menüzeile fehlt: " .. n, 2) end, Z, L
  end
  function W.zaehl(was, f, ...)
    if not W.zaehlen then return f(...) end
    local n = 0
    debug.sethook(function() if gi(2, "S").source:find(ordner, 1, true) then n = n + 1 end end, "", 1)
    local ok, r = pcall(f, ...) debug.sethook()
    W.zuletzt = n
    if n > (W.hoechst[was] or 0) then W.hoechst[was] = n end
    if not ok then error(r, 0) end
    return r
  end
  form.openDialog = function(d) H.dialoge = H.dialoge + 1 H.dialog = d if d.wakeup then H.offen = d d.seit = W.t end return { close = function() d.zu = true if H.offen == d then H.offen = nil end end } end
  function W.ja() local d = H.dialog H.dialog = nil W.zaehl("Dialog " .. tostring(d.title), d.buttons[1].action) end
  function W.fehler() local r = {} for _, s in ipairs(W.log) do if s:find("Fehler in") then r[#r + 1] = s end end for i, e in ipairs(W.ws) do if e.w.fehler then r[#r + 1] = "w.fehler " .. i .. ": " .. tostring(e.w.fehler) end end return r end
  return W
end
