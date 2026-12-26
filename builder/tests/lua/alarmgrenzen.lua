-- Grenzen der Alarme im Widget-Menü: ändern, merken, neu laden, zurücksetzen, Rechengrenze.
-- Aufruf: lua alarmgrenzen.lua <Ordner> <Layout> <Layout mit anderer Spannungsgrenze> <Layout Zelle mit Vorgabe> <Layout voll> <Layout gemischt>
local H = dofile((arg[0]:gsub("[^/]*$", "")) .. "funke.lua")(arg[1])
local A, B, Z, V, G = arg[2], arg[3], arg[4], arg[5], arg[6]
local n, falsch = 0, 0
local s
local function fall(was, layout, f)
  for k in pairs(H.dateien) do H.dateien[k] = nil end
  H.dateien["layouts/lb-1.lua"], H.tele.an, H.tele.x, H.modell = layout, true, 1, "a"
  s = { u = H.q("VFAS", 0x0210, 1, UNIT_VOLT, 11.9) }
  H.liste = { s.u }
  local ok, e = pcall(f)
  n = n + 1 if not ok then falsch = falsch + 1 io.write(was, ": ", tostring(e), "\n") end
  H.aus()
end
local function start(cfg) local c = { uGes = s.u, zellenzahl = 3 } for k, v in pairs(cfg or {}) do c[k] = v end local w = H.start(c, true) H.lauf({ w }, 3) assert(w.L, "Layout geladen") return w end
local function neustart() H.aus() local w = H.start({ uGes = s.u }, true) H.lauf({ w }, 3) return w end
local function at(w, id) local r = w.L.rules[id or "packVoltage"] return r.warns[1].at, r.alarm.at end
local WARN, ALARM = "Gesamtspannung Warnung <", "Gesamtspannung Alarm <"
local function zeile(w, name) local z = H.menue(w)(name) return assert(z, "Zeile fehlt: " .. name) end

fall("Zeilen zeigen die Grenzen des Builders", A, function()
  local w = start() local g, a = at(w)
  H.gleich(zeile(w, WARN).hole(), math.floor(g * 10 + 0.5), "Warnung") H.gleich(zeile(w, ALARM).hole(), math.floor(a * 10 + 0.5), "Alarm")
end)
fall("geänderte Warnung meldet sich, nach der Verzögerung", A, function()
  local w = start() H.lauf({ w }, 15) H.gleich(w.meldung, nil, "noch still")
  zeile(w, WARN).setze(125) H.gleich((at(w)), 12.5, "gilt sofort")
  H.lauf({ w }, 5) H.gleich(w.meldung, nil, "vor der Verzögerung") H.lauf({ w }, 7) assert(w.meldung, "Meldung fehlt")
  zeile(w, WARN).setze(100) H.lauf({ w }, 4) H.gleich(w.meldung, nil, "wieder gut")
end)
fall("bleibt nach Neustart und nach erneutem Laden desselben Layouts", A, function()
  local w = start() local _, a = at(w) zeile(w, WARN).setze(125) H.lauf({ w }, 5)
  assert(H.dateien["daten/a.txt"]:find("gr_lb-1=packVoltage:1u=", 1, true), "steht in der Datei")
  w = neustart() H.gleich((at(w)), 12.5, "nach dem Neustart") H.gleich(select(2, at(w)), a, "Alarm unverändert") H.gleich(zeile(w, WARN).hole(), 125, "Menü")
  for _ = 1, 3 do zeile(w, WARN).setze(126) H.lauf({ w }, 5) w = neustart() end H.gleich((at(w)), 12.6, "mehrmals")
end)
fall("neue Grenze aus dem Builder geht vor, die alte kommt nie zurück", A, function()
  local w = start() local g = at(w) zeile(w, WARN).setze(125) zeile(w, ALARM).setze(90) H.lauf({ w }, 5)
  H.dateien["layouts/lb-1.lua"] = B w = neustart() assert(math.abs(at(w) - g) > 0.05 and at(w) ~= 12.5, "Warnung " .. at(w)) H.gleich(select(2, at(w)), 9, "Alarm bleibt, der Builder hat ihn nicht geändert")
  H.lauf({ w }, 5) H.dateien["layouts/lb-1.lua"] = A w = neustart() H.gleich((at(w)), g, "alte Änderung ist weg")
end)
fall("Builder setzt eine Warnung davor oder nimmt sie weg: die eigene geht mit", A, function()
  local w = start() local g = at(w) zeile(w, WARN).setze(125) H.lauf({ w }, 5)
  local C, n = A:gsub("(packVoltage={below=true.-warns={)", "%1{at=" .. g + 2 .. ",show=true},", 1) H.gleich(n, 1, "Layout") H.dateien["layouts/lb-1.lua"] = C w = neustart()
  H.gleich(w.L.rules.packVoltage.warns[1].at, g + 2, "neue Warnung") H.gleich(w.L.rules.packVoltage.warns[2].at, 12.5, "eigene") H.lauf({ w }, 5)
  H.dateien["layouts/lb-1.lua"] = A w = neustart() H.gleich((at(w)), 12.5, "wieder die erste")
end)
fall("Wert des Builders eingestellt: keine Änderung mehr gespeichert; Knopf setzt alle zurück", A, function()
  local w = start() local g, a = at(w) zeile(w, WARN).setze(125) zeile(w, WARN).setze(math.floor(g * 10 + 0.5)) H.gleich((at(w)), g, "genau der Builder")
  H.lauf({ w }, 5) assert(not H.dateien["daten/a.txt"]:find("gr_", 1, true), "Datei leer")
  zeile(w, WARN).setze(125) zeile(w, ALARM).setze(120) H.lauf({ w }, 5) zeile(w, "Alle Alarme").knopf.press() H.gleich((at(w)), 12.5, "erst nach der Rückfrage")
  H.dialog.buttons[1].action() H.gleich((at(w)), g, "Warnung") H.gleich(select(2, at(w)), a, "Alarm") H.lauf({ w }, 5) w = neustart() H.gleich((at(w)), g, "bleibt so")
end)
fall("zweites Widget desselben Modells", A, function()
  local w = start() local x = H.kern().neu() H.K.lies(x) x.layout = "lb-1" H.lauf({ w, x }, 5) zeile(w, WARN).setze(125) H.gleich((at(x)), 12.5, "anderes Widget")
  local y = H.kern().neu() H.K.lies(y) y.layout = "lb-1" H.lauf({ w, x, y }, 5) H.gleich((at(y)), 12.5, "neu eingesetzt")
end)
fall("anderes Layout und anderes Modell haben eigene Grenzen", A, function()
  local w = start() local g = at(w) H.dateien["layouts/lb-2.lua"] = A zeile(w, WARN).setze(125) local alt = zeile(w, WARN)
  w.layout, w.L, w.tLade = "lb-2", nil, 0 alt.setze(130) H.lauf({ w }, 5) H.gleich((at(w)), g, "anderes Layout") alt.setze(130) H.gleich((at(w)), g, "altes Menü ändert nichts")
  w.layout, w.L, w.tLade = "lb-1", nil, 0 H.lauf({ w }, 5) H.gleich((at(w)), 12.5, "zurück")
  H.modell = "b" H.K.lies(w) w.layout = "lb-1" H.lauf({ w }, 5) H.gleich((at(w)), g, "anderes Modell")
end)
fall("Akkuart im Menü: ihre Vorgabe gilt, die eigene Grenze war für die alte", Z, function()
  local w = start() local r = w.L.rules.cellVoltage local g = r.warns[1].at local name = "Zelle Warnung <"
  local z for _, x in ipairs((H.menue(w) and H.zeilen)) do if x.n and x.n:find("^Zell.*Warnung") then z, name = x, x.n end end assert(z, "Zeile Zelle")
  z.setze(360) H.gleich(r.warns[1].at, 3.6, "eigene")
  zeile(w, "Akkuart").setze(3) H.gleich(r.warns[1].at, r.types[3][1], "LiFe") H.gleich(zeile(w, name).hole(), math.floor(r.types[3][1] * 100 + 0.5), "Menü LiFe")
  zeile(w, "Akkuart").setze(0) H.gleich(r.warns[1].at, g, "wieder Builder")
end)
-- Jede Zeile einzeln verstellen: nur ihre Grenze darf sich ändern, um genau einen Schritt der Anzeige, danach wieder genau der Builder
for _, de in ipairs({ true, false }) do fall("alle Arten von Werten " .. (de and "deutsch" or "englisch"), G, function()
  local w = start() w.de = de w.L.values.signalDb.ab = 120
  local soll, felder = {}, {}
  for _, id in ipairs(w.L.alarms) do local r, v = w.L.rules[id], w.L.values[id]
    for i = 1, #r.warns + 1 do soll[#soll + 1] = { s = r.warns[i] or r.alarm, d = v.d or 0, ab = v.ab or 0, id = id, i = i, n = #r.warns, unter = r.below, name = de and v.de or v.en, u = v.t and "s" or not de and v.ue or v.u } end end
  local add = form.addNumberField
  H.feld = setmetatable({}, { __index = function(_, k) return function(_, x) local z = felder[#felder] if z then z[k] = x end end end })
  local menue = H.K.menue H.K.menue = function(x) local a = form.addNumberField form.addNumberField = function(z, ...) felder[#felder + 1] = z return a(z, ...) end return menue(x) end
  H.menue(w) H.K.menue, H.feld = menue, nil
  local l = {} for _, z in ipairs(felder) do if z.n:find("[<>]$") then l[#l + 1] = z end end
  H.gleich(#l, #soll, "Zahl der Zeilen") assert(#l >= 12)
  for k, z in ipairs(l) do local x = soll[k] local alt, da = {}, x.id .. " " .. x.i .. " «" .. z.n .. "»"
    H.gleich(z.n:sub(1, #x.name), x.name, da) H.gleich(z.n:sub(-1), x.unter and "<" or ">", da .. " Seite") H.gleich(z.n:find(de and "Alarm" or "alarm", #x.name, true) ~= nil, x.i > x.n, da .. " Art")
    if x.n > 1 and x.i <= x.n then H.gleich(z.n:match("(%d) ?[<>]$"), tostring(x.i), da .. " Nummer") end
    H.gleich(z.decimals or 0, x.d, da .. " Kommastellen") H.gleich(z.suffix, x.u and " " .. x.u, da .. " Einheit") H.nah(z.hole(), (x.s.at - x.ab) * 10 ^ x.d, 0.51, da .. " Anzeige")
    for j, y in ipairs(soll) do alt[j] = y.s.at end
    z.setze(z.von) H.nah(x.s.at, z.von / 10 ^ x.d + x.ab, 1e-6, da .. " unterster Wert") z.setze(z.default - 1)
    for j, y in ipairs(soll) do H.nah(y.s.at, alt[j] - (j == k and 10 ^ -x.d or 0), 0.51 * 10 ^ -x.d, da .. " ändert " .. y.id .. " " .. y.i) end
    z.setze(z.default) for j, y in ipairs(soll) do H.gleich(y.s.at, alt[j], da .. " zurück") end
  end
  form.addNumberField = add
end) end
fall("Vario negativ, Bereich reicht", G, function() local w = start() w.de = true
  local z = zeile(w, "Vario Warnung <") assert(z.von < 0 and z.hole() < 0, "negativ") z.setze(-35) H.nah(w.L.rules.vario.warns[1].at, -3.5, 1e-6, "Vario")
  z = zeile(w, "Flugzeit Warnung 1 >") assert(z.bis >= 1800, "Flugzeit nur bis " .. z.bis)
end)
fall("Modelldatei erst später lesbar: im Menü Gestelltes geht vor, der Rest kommt aus der Datei", A, function()
  local w = start() zeile(w, WARN).setze(118) zeile(w, ALARM).setze(100) H.lauf({ w }, 5) H.aus()
  local auf, liste, zu = io.open, system.listFiles, true
  io.open = function(p, a) if zu and p:find("^daten/") then return nil end return auf(p, a) end
  system.listFiles = function(o) if o == "daten" then return { "a.txt" } end return liste(o) end
  w = H.start({ uGes = s.u }, true) H.lauf({ w }, 6) assert(select(2, at(w)) ~= 10, "Datei war noch nicht lesbar") zeile(w, ALARM).setze(115) H.lauf({ w }, 6) zu = false H.lauf({ w }, 20)
  local g, a = at(w) io.open, system.listFiles = auf, liste H.gleich(a, 11.5, "eben gestellt") H.gleich(g, 11.8, "aus der Datei") w = neustart() H.gleich(select(2, at(w)), 11.5, "gesichert") H.gleich((at(w)), 11.8, "gesichert")
end)
fall("Schalterzeilen: Stellung statt Schalter, alte Auswahl wird zur unteren Stellung", arg[7], function()
  CATEGORY_SWITCH, CATEGORY_ALWAYS_ON = 9, 1 local quelle = system.getSource
  local lage = 0                                   -- SF: 0 oben, 1 Mitte, 2 unten; wie Ethos: ein ganzer Schalter liefert bei state immer false
  local ZEICHEN = { [0] = "↑", "-", "↓" }
  local function sw(k, m, o) o = o or 0 local i, um = k == 9 and m or m // 3, o & 1 == 1 if i > 9 then return nil end
    local n = "S" .. ("ABCDEFGHIJ"):sub(i + 1, i + 1) local q = H.q(k == 9 and (um and "-" or "") .. n or (um and "!" or "") .. n .. ZEICHEN[m % 3], nil, nil, nil, 0, k)
    function q:member() return m end function q:options() return o end function q:minimum() return -100 end function q:maximum() return 100 end
    function q:state() if k == 9 then return false end return (lage == m % 3) ~= um end function q:value() if k == 9 then return (lage - 1) * (um and -100 or 100) end return q:state() and 100 or -100 end return q end
  local ein = H.q("EIN", nil, nil, nil, 0, 1) function ein:member() return 0 end function ein:minimum() return -1e9 end function ein:maximum() return 1e9 end
  local kanal = H.q("K3 (Gas)", nil, nil, nil, -500, 8) function kanal:member() return 2 end
  system.getSource = function(s) if type(s) == "table" then local k = s.category if k == 9 or k == 7 then return sw(k, s.member, s.options) elseif k == 1 then return ein elseif k == 8 then return kanal end end return quelle(s) end
  local function datei(z) H.dateien["daten/a.txt"] = H.dateien["daten/a.txt"]:gsub("q_swMotor=[^\n]*", "q_swMotor=" .. z):gsub("q_gas=[^\n]*", "q_gas=9,5,0") end
  local w = start() w.dateiOffen = true H.lauf({ w }, 5)
  -- in der Datei, Name danach, «Motor aus» in den Lagen oben, Mitte, unten
  for _, x in ipairs({ { "9,5,0", "SF↓", false, false, true }, { "9,5,1", "SF↑", true, false, false }, { "7,15,0", "SF↑", true, false, false }, { "7,16,0", "SF-", false, true, false }, { "7,17,0", "SF↓", false, false, true },
    { "7,15,1", "!SF↑", false, true, true }, { "1,0,0", "EIN", true, true, true }, { "8,2,0", "K3 (Gas)", false, false, false } }) do
    datei(x[1]) w = neustart() H.gleich(w.cfg.swMotor:name(), x[2], x[1])
    for l = 0, 2 do lage = l H.lauf({ w }, 1) H.gleich(w.D.motorState.x == 0, x[3 + l], x[1] .. " Lage " .. l) end
  end
  datei("9,5,0") w = neustart() H.gleich(w.cfg.gas:name(), "SF", "Gas bleibt eine Quelle")
  zeile(w, "Motor aus bei").setze(sw(7, 15)) H.lauf({ w }, 5) assert(H.dateien["daten/a.txt"]:find("q_swMotor=7,15,0", 1, true), "gespeichert") w = neustart() H.gleich(w.cfg.swMotor:name(), "SF↑", "nach dem Neustart")
  H.gleich(zeile(w, "Motor aus bei").art, "addSwitchField", "Feld für Stellungen") H.gleich(zeile(w, "Gaskanal").art, "addSourceField", "Gas: Quelle")
  datei("9,12,0") w = neustart() H.gleich(w.cfg.swMotor, nil, "Schalter gibt es nicht") system.getSource, CATEGORY_SWITCH, CATEGORY_ALWAYS_ON = quelle, nil, nil
end)
-- Melden: Ein/Aus, Ton, Ansage, Vibration, Verzögerung. Oben wählen, darunter einstellen
local function waehle(w, name) local z = zeile(w, "Einstellen") for _, x in ipairs(z.wahl) do if x[1] == name then z.setze(x[2]) return H.zeilen end end error("Auswahl fehlt: " .. name) end
local function feld(zeilen, name) for _, z in ipairs(zeilen) do if z.n == name then return z end end error("Zeile fehlt: " .. name) end
local WARTE = "Verzögerung (ganzer Wert)"
fall("Melden: Zeilen zeigen den gewählten Schritt, jede ändert nur ihn", G, function()
  local w = start() w.de = true
  local s1, s2, al = w.L.rules.usedMah.warns[1], w.L.rules.usedMah.warns[2], w.L.rules.usedMah.alarm
  local z = waehle(w, "Verbraucht Warnung 2 >")
  H.gleich(feld(z, "Eingeschaltet").hole(), true, "ein") H.gleich(feld(z, "Ton").hole(), true, "Ton") H.gleich(feld(z, "Ansage").hole(), false, "Ansage")
  feld(z, "Ton").setze(false) feld(z, "Ansage").setze(true) feld(z, "Vibration").setze(true)
  assert(not s2.sound and s2.speech and s2.vib and not s2.aus, "Warnung 2") assert(s1.sound and not s1.speech and al.sound and not al.vib, "andere unverändert")
  H.gleich(feld(z, "Ton").hole(), false, "Zeile Ton") feld(z, "Einstellen").setze(1) H.gleich(feld(z, "Ton").hole(), w.L.rules[w.L.alarms[1]].warns[1].sound or false, "erste Zeile")
  z = waehle(w, "Verbraucht Alarm >") feld(z, "Eingeschaltet").setze(false) assert(al.aus and al.sound, "Alarm aus, Ton gemerkt") feld(z, "Eingeschaltet").setze(true) assert(not al.aus, "wieder ein")
  feld(z, WARTE).setze(20) H.gleich(w.L.rules.usedMah.wait, 20, "Verzögerung") H.gleich(w.L.rules.rpm.wait, nil, "anderer Wert")
  H.lauf({ w }, 5) local d = H.dateien["daten/a.txt"] assert(d:find("usedMah:2n=1>6>600", 1, true) and d:find("usedMah:wy=1>20", 1, true) and not d:find("usedMah:an", 1, true), d:match("gr_[^\n]*"))
  w = neustart() s2 = w.L.rules.usedMah.warns[2] assert(not s2.sound and s2.speech and s2.vib, "nach Neustart") H.gleich(w.L.rules.usedMah.wait, 20, "nach Neustart")
  z = waehle(w, "Verbraucht Warnung 2 >") feld(z, "Ton").setze(true) feld(z, "Ansage").setze(false) feld(z, "Vibration").setze(false) feld(z, WARTE).setze(1) H.lauf({ w }, 5) assert(not H.dateien["daten/a.txt"]:find("gr_", 1, true), "wie im Builder: nichts gespeichert")
end)
fall("Priorität im Menü: gilt, bleibt nach dem Neustart, der Builder geht vor", A, function()
  local P = "Priorität (ganzer Wert)" local w = start() local z = waehle(w, WARN) H.gleich(feld(z, P).hole(), 1, "Vorgabe") feld(z, P).setze(3) H.gleich(w.L.rules.packVoltage.prio, 3, "gilt") H.lauf({ w }, 5)
  assert(H.dateien["daten/a.txt"]:find("packVoltage:pz=1>3", 1, true), "Datei") w = neustart() z = waehle(w, WARN) H.gleich(feld(z, P).hole(), 3, "nach Neustart")
  H.dateien["layouts/lb-1.lua"] = A:gsub("packVoltage={below=true,", "packVoltage={prio=2,below=true,") w = neustart() H.gleich(w.L.rules.packVoltage.prio, 2, "Builder umgestellt")
  H.dateien["layouts/lb-1.lua"] = A w = neustart() z = waehle(w, WARN) feld(z, P).setze(2) H.lauf({ w }, 5) feld(z, P).setze(1) H.lauf({ w }, 5) assert(not H.dateien["daten/a.txt"]:find("packVoltage:p", 1, true), "wie im Builder: nichts gespeichert")
  feld(z, P).setze(3) zeile(w, "Alle Alarme").knopf.press() H.dialog.buttons[1].action() H.gleich(w.L.rules.packVoltage.prio, 1, "zurückgesetzt")
end)
fall("ausgeschaltet: keine Meldung, keine Farbe, die übrigen gelten; der Knopf holt alles zurück", A, function()
  local w = start() local Z = loadfile("zeichnen.lua")() local C = w.L.colors local toene, r = 0, w.L.rules.packVoltage system.playTone = function() toene = toene + 1 end
  zeile(w, WARN).setze(125) zeile(w, ALARM).setze(100) H.lauf({ w }, 14) assert(w.meldung and toene > 0, "Warnung kommt")
  local z = waehle(w, WARN) feld(z, "Eingeschaltet").setze(false) H.lauf({ w }, 4) H.gleich(w.meldung, nil, "laufende Warnung geht aus") H.gleich(Z.lageFarbe(11.9, r, C), nil, "Farbe") H.gleich(Z.lage(11.9, r), 0, "Lage")
  toene = 0 zeile(w, ALARM).setze(120) H.lauf({ w }, 14) assert(w.meldung and toene > 0, "Alarm gilt weiter") H.gleich(w.meldung.c, C.alarm, "Alarmfarbe")
  z = waehle(w, ALARM) feld(z, "Eingeschaltet").setze(false) toene = 0 H.lauf({ w }, 15) H.gleich(w.meldung, nil, "alles aus") H.gleich(toene, 0, "still")
  H.lauf({ w }, 5) w = neustart() r = w.L.rules.packVoltage assert(r.warns[1].aus and r.alarm.aus, "nach dem Neustart aus")
  zeile(w, "Alle Alarme").knopf.press() H.dialog.buttons[1].action() assert(not r.warns[1].aus and not r.alarm.aus, "zurückgesetzt") H.nah((at(w)), 11.1, 1e-6, "Grenze") system.playTone = function() end
end)
fall("Striche im Tank ohne ausgeschaltete Warnungen", A, function()
  local Z, C, v = loadfile("zeichnen.lua")(), { warn = 1, alarm = 2 }, { lo = 0, hi = 100 } local r = { below = true, warns = { { at = 40 }, { at = 30 } }, alarm = { at = 20 } }
  local function z() local l = {} for i, x in ipairs(Z.tankMarken(r, v, C)) do l[i] = math.floor(x.teil * 100 + 0.5) .. ":" .. x.farbe end return table.concat(l, " ") end
  H.gleich(z(), "40:1 30:1", "alle") r.warns[1].aus = true H.gleich(z(), "30:1", "erste aus") r.warns[2].aus = true H.gleich(z(), "20:2", "beide aus") r.alarm.aus = true H.gleich(z(), "", "alles aus")
end)
fall("Warnung dazwischen aus: der Alarm kommt, sie selbst nie", G, function()
  local w = start() w.de = true local AL = loadfile("alarm.lua")() local r = w.L.rules.usedMah r.wait = 2 r.warns[2].aus = true r.warns[3].aus = true
  local m, gesehen = { s = 0 }, {} for i = 0, 200 do local x = i < 20 and 0 or i < 60 and 450 or i < 100 and 800 or 950 AL.fuehre(m, r, x, i * 0.1) gesehen[m.s] = true end
  assert(gesehen[1] and gesehen[4] and not gesehen[2] and not gesehen[3], "Stufen") H.gleich(m.s, 4, "Alarm")
  m, gesehen = { s = 0 }, {} for i = 0, 100 do AL.fuehre(m, r, i < 5 and 0 or i < 12 and 700 or 950, i * 0.1) gesehen[m.s] = true end assert(gesehen[4] and not gesehen[2] and not gesehen[3], "schneller Anstieg")
  -- Warnung 2 war aktiv, wird ausgeschaltet, dann ein Funkloch: danach darf sie sich auch nicht kurz melden
  r.wait, r.warns[2].aus = 10, false m, gesehen = { s = 0 }, {} for i = 0, 150 do AL.fuehre(m, r, 700, i * 0.1) end H.gleich(m.s, 2, "aktiv") r.warns[2].aus = true
  for i = 151, 190 do AL.fuehre(m, r, nil, i * 0.1) end for i = 191, 400 do AL.fuehre(m, r, 950, i * 0.1) gesehen[m.s] = true end assert(gesehen[4] and not gesehen[2] and not gesehen[3], "nach dem Funkloch")
end)
fall("neue Angabe aus dem Builder geht auch beim Melden vor; Akkuart lässt es stehen", A, function()
  local w = start() local z = waehle(w, WARN) feld(z, "Eingeschaltet").setze(false) z = waehle(w, ALARM) feld(z, "Ton").setze(false) feld(z, WARTE).setze(30) H.lauf({ w }, 5)
  H.dateien["layouts/lb-1.lua"] = B w = neustart() local r = w.L.rules.packVoltage assert(not r.warns[1].aus, "Grenze umgestellt: Warnung wieder ein") assert(not r.alarm.sound, "Alarm unverändert") H.gleich(r.wait, 30, "Verzögerung")
  H.lauf({ w }, 5) H.dateien["layouts/lb-1.lua"] = A:gsub("wait=10", "wait=12") w = neustart() r = w.L.rules.packVoltage H.gleich(r.wait, 12, "Builder hat die Verzögerung umgestellt") assert(not r.warns[1].aus, "kommt nicht zurück")
end)
fall("Akkuart im Menü: eine ausgeschaltete Warnung bleibt aus", Z, function()
  local w = start() local r, name = w.L.rules.cellVoltage for _, x in ipairs(zeile(w, "Einstellen").wahl) do name = name or x[1] end
  local z = waehle(w, name) feld(z, "Eingeschaltet").setze(false) zeile(w, "Akkuart").setze(3) assert(r.warns[1].aus, "LiFe") z = waehle(w, name) feld(z, "Ton").setze(false) H.lauf({ w }, 5) w = neustart() r = w.L.rules.cellVoltage assert(r.warns[1].aus and not r.warns[1].sound, "Neustart") zeile(w, "Akkuart").setze(0) assert(r.warns[1].aus, "wieder Builder")
  local g = r.warns[1].at zeile(w, "Akkuart").setze(3) zeile(w, name).setze(250) H.gleich(r.warns[1].at, 2.5, "eigene bei LiFe") zeile(w, "Akkuart").setze(0) H.gleich(r.warns[1].at, g, "Grenze des Builders zurück")
end)
fall("Builder dreht unter und über um, gleiche Zahl: nichts Eigenes gilt mehr", A, function()
  local w = start() local z = waehle(w, WARN) feld(z, "Eingeschaltet").setze(false) feld(z, WARTE).setze(60) H.lauf({ w }, 5)
  H.dateien["layouts/lb-1.lua"] = A:gsub("below=true", "below=false") w = neustart() local r = w.L.rules.packVoltage assert(not r.below, "umgedreht") assert(not r.warns[1].aus, "Warnung ist ein") H.gleich(r.wait, 10, "Verzögerung")
  H.lauf({ w }, 14) assert(w.meldung, "meldet sich")
end)
fall("Builder ändert nur die Meldung: seine gilt", A, function()
  local w = start() local z = waehle(w, WARN) feld(z, "Eingeschaltet").setze(false) H.lauf({ w }, 5)
  H.dateien["layouts/lb-1.lua"] = A:gsub("sound=true", "sound=true,vib=true") w = neustart() assert(not w.L.rules.packVoltage.warns[1].aus, "Warnung ist ein")
end)
fall("Verzögerung mehrmals nacheinander", A, function() local w = start() local r = w.L.rules.packVoltage
  local z = waehle(w, WARN) for _, x in ipairs({ 20, 35, 0, 60, 10, 5 }) do feld(z, WARTE).setze(x) H.gleich(r.wait, x, "Verzögerung") H.gleich(feld(z, WARTE).hole(), x, "Zeile") end
end)
fall("beschädigte Angaben zum Melden gelten nicht", A, function()
  local w = start() local g = at(w) H.lauf({ w }, 5) local d = H.dateien["daten/a.txt"]
  for _, x in ipairs({ "wz=10>1e6", "wz=10>-5", "1m=1>99999>" .. g, "1m=1>-3>" .. g, "1m=1>9", "1m=1>9>1", "wm=1>9>" .. g, "1z=10>20" }) do
    H.dateien["daten/a.txt"] = d:gsub("\nende=1", "\ngr_lb-1=packVoltage:" .. x .. "\nende=1") w = neustart() local r = w.L.rules.packVoltage H.gleich(r.wait, 10, x) assert(not r.warns[1].aus and r.warns[1].sound, x)
  end
end)
fall("altes Menü ändert beim Melden nach einem Modellwechsel nichts", A, function()
  local w = start() local z = waehle(w, WARN) H.modell = "b" H.K.lies(w) w.layout = "lb-1" H.lauf({ w }, 5)
  feld(z, "Eingeschaltet").setze(false) feld(z, WARTE).setze(40) feld(z, "Eingeschaltet").hole() feld(z, WARTE).hole() local r = w.L.rules.packVoltage assert(not r.warns[1].aus and r.wait == 10, "anderes Modell")
end)
fall("altes Menü ändert nach einem Modellwechsel nichts", A, function()
  local w = start() local g = at(w) local z = zeile(w, WARN) H.modell = "b" H.K.lies(w) w.layout = "lb-1" H.lauf({ w }, 5) z.setze(130) H.gleich((at(w)), g, "anderes Modell")
end)
fall("kaputte Zeile in der Datei schadet nicht", A, function()
  local w = start() local g = at(w) H.lauf({ w }, 5) local d = H.dateien["daten/a.txt"]
  for _, x in ipairs({ "gr_lb-1=", "gr_lb-1=packVoltage:9u=1>2;nix:1u=1>2;packVoltage:au=abc>1;;x", "gr_lb-1=packVoltage:1o=" .. g .. ">1", "gr_lb-1=packVoltage:1u=" .. g .. ">1e99" }) do
    H.dateien["daten/a.txt"] = d:gsub("\nende=1", "\n" .. x .. "\nende=1") w = neustart() H.gleich((at(w)), g, x)
  end
end)
for nr, V in ipairs({ V, arg[8] }) do fall("schwerster Fall " .. nr .. ": Menü, sichern, einlesen", V, function()
  local gi = debug.getinfo
  local function zahl(f, ...) local n = 0 debug.sethook(function() if gi(2, "S").source:find(arg[1], 1, true) then n = n + 1 end end, "", 1) local ok, e = pcall(f, ...) debug.sethook() if not ok then error(e, 0) end return n end
  local w = start()
  for i = 1, 100 do H.dateien["layouts/x-" .. i .. ".lua"] = V end
  local feld = setmetatable({}, { __index = function() return function() end end })
  local F = loadfile("speicher.lua")() for i, f in ipairs(F.FELDER) do w.cfg[f] = H.q("Sensor " .. i, 0x5000 + i, 3, 0, 1) end
  w.layout, w.L, w.tLade = "lb-1", nil, 0 H.lauf({ w }, 10)
  -- jede Warnung auch anders gemeldet, jede Verzögerung geändert, Akku 2 gesetzt
  -- mehr als die 38 Zeilen lassen sich auf der Funke nicht ändern
  local W, c, letzte = loadfile("werte.lua")(), 0, nil
  for _, id in ipairs(w.L.alarms) do for _, i in ipairs({ 1, 2, 3, 4, 5, "a" }) do if c < (nr == 1 and 38 or 28) then c = c + 1 letzte = id W.meldungSetzen(w, "lb-1", id, i, 4, not w.L.rules[id].alarm.vib) W.grenzeSetzen(w, "lb-1", id, i, 7) W.warteSetzen(w, "lb-1", id, 1, 33) W.prioSetzen(w, "lb-1", id, 1, w.L.rules[id].prio % 3 + 1) end end end
  w.cfg.akkuart2, w.cfg.zellenzahl2, w.cfg.akkuart, w.cfg.zellenzahl, w.cfg.tank, w.cfg.kapaz = 3, 6, 4, 6, 900, 5000
  local an = zahl(W.anpassen, w) H.gleich(w.L.rules[letzte].wait, 33, "angewendet")
  H.feld = feld local m = zahl(H.menue, w) local k, z = 0, H.zeilen
  for _, x in ipairs(z) do if x.von then assert(x.hole() >= x.von and x.hole() <= x.bis, x.n .. " ausserhalb") end end
  local e = 0 for _, x in ipairs(z) do if x.n and x.n:find(" [<>]$") and x.setze then k = k + 1 e = math.max(e, zahl(x.setze, x.hole() + 1)) end end
  local m2 = zahl(H.menue, w) local wr = zahl(H.K.schreibe, w) H.feld = nil
  if os.getenv("ZAHLEN") then io.stderr:write(k, " Zeilen, Menü ", m, "/", m2, ", ändern ", e, ", sichern ", wr, ", anpassen ", an, "\n") end
  assert(k == (nr == 1 and 38 or 28) and H.zeilen and math.max(m, m2) < 17500 and e < 5000 and wr < 16000 and an < 17500, k .. " Zeilen, Menü " .. m .. "/" .. m2 .. ", ändern " .. e .. ", sichern " .. wr .. ", anpassen " .. an)
end) end
io.write(falsch == 0 and "gut " .. n .. "\n" or falsch .. " falsch\n")
