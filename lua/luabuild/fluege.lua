-- Lua Studio V2: Flüge aufzeichnen. Nur geladen, wenn das Layout eine Flugliste hat. Ein Flug zählt ab 30 s (werte.lua) und
-- reicht bis zum nächsten Akku, zum nächsten Start der Turbine oder bis «Auf 0»: dieselbe Spanne wie Flugzeit und Min/Max.
-- Datei daten/<Modell>-fluege.txt: je Flug eine Zeile «n=12;date.last=23.12.;clock.last=14:35;usedMah.last=1840».
-- Mehrere Widgets desselben Modells teilen sich eine Liste (B); aufgezeichnet wird nur von einem (B.herr).
local M = {}
local HOECHST = 50       -- so viele Flüge bleiben
local SICHERN_S = 60     -- s: laufenden Flug ab und zu sichern
local RUHE_S = 10        -- s: nach dem Flug einmal nachsichern, danach auch am Boden höchstens jede Minute
local VOLL = {}          -- Pfad -> Liste, schwach: verschwindet mit dem letzten Widget
setmetatable(VOLL, { __mode = "v" })
local DB = { signalDb = true, signal2Db = true, rssi24 = true, rssi900 = true }   -- beim Eintrag steht «signalDb.ab»: so viel höher rechnet dBm intern (werte.lua), 0 = dB
local ZEILE = setmetatable({}, { __mode = "k" })   -- Flug -> { Nummer, Zeile in der Datei }, weg, sobald sich der Flug ändert

-- dBm laufen seit 0.4.1 intern um 140 höher, vorher waren es 120 (werte.lua). Fehlt der Datei die Zeile «ab=140», bekommen ihre Flüge mit
-- Empfang die Marke ab=120, bis der Sensor zeigt, ob er dBm liefert (nachruecken)
local function eintraege(text)
  local l, alt, wartet = {}, not (text or ""):find("ab=140", 1, true), nil
  for z in (text or ""):gmatch("[^\r\n]+") do
    local e, ganz, empf = {}, true, nil
    for k, v in z:gmatch("([%w%.]+)=([^;]*)") do
      if k == "date.last" or k == "clock.last" then e[k] = v
      else
        local x = tonumber(v)
        if x and x > -1e10 and x < 1e10 then e[k] = x else ganz = false end   -- auch gegen inf und nan
        if alt and DB[k:match("^%w+")] then empf = true end
      end
    end
    if e.n and e.n >= 1 and e.n < 1e6 and #l < HOECHST then
      e.n = math.floor(e.n)
      l[#l + 1] = e
      if empf then e.ab, z = 120, z .. ";ab=120" end
      wartet = wartet or e.ab
      if ganz and z:find("^n=%d+;") then ZEILE[e] = { e.n, z } end
    end
  end
  return l, wartet
end
-- Der Sensor hat sich gemeldet: Bei dBm rücken die alten Werte einmal um 20 nach, wie die Grenzen (M.ruecken in werte.lua)
local function nachruecken(B, empf)
  B.alt = nil
  for _, e in ipairs(B.liste) do
    if e.ab then
      e.ab = nil
      local neu = {}
      for k, x in pairs(e) do
        local id = k:match("^(%w+)%.")
        if DB[id] then
          local an = empf[id == "rssi900" and 2 or 1]
          if an == nil then an = empf[1] or empf[2] end   -- ein Band ohne Sensor wie das andere
          if an then e[k], neu[id] = x + 20, true end
        end
      end
      for id in pairs(neu) do e[id .. ".ab"] = 140 end   -- sonst hielte nachtragen sie noch für Werte mit 120
      ZEILE[e] = nil
    end
  end
  B.offen, B.rev = true, B.rev + 1
end
function M.oeffne(w, F)
  local pfad = w.pfad:gsub("%.txt$", "") .. "-fluege.txt"
  local B, von = VOLL[pfad], w.listeVon            -- von: das Modell lief bisher unter einem anderen Pfad, siehe speicher.lua
  if B and von and B.von ~= von then B, VOLL[pfad] = nil, nil end
  if B == nil then
    local text, fehler = nil, nil
    local q = pfad
    if von then q = F.listenDatei(von) end
    if q then text, fehler = F.hole(q) end
    if q and q ~= pfad and text == nil and fehler == nil and F.da(w.pfad) then text, fehler = F.hole(pfad) end   -- schon umbenannt (listeUm), dann ging die Funke aus
    B = { pfad = pfad, modell = w.pfad, von = von, offen = von and true or nil, unlesbar = fehler, rev = 0, felder = {}, dbm = {}, bezug = setmetatable({}, { __mode = "k" }), herr = setmetatable({}, { __mode = "v" }), alle = setmetatable({}, { __mode = "k" }) }   -- liste: ältester zuerst
    B.liste, B.alt = eintraege(text)
    -- war der letzte Flug beim Ausschalten noch offen, kann er nach einem kurzen Neustart weitergehen
    local z = B.liste[#B.liste]
    if z and z.t then B.fort = z end
    if VOLL[pfad] then B = VOLL[pfad] else VOLL[pfad] = B end   -- hielt Ethos beim Lesen an, war ein anderes Widget schneller
  end
  for _, s in ipairs(w.L.pages) do for _, t in ipairs(s.tiles) do for _, c in ipairs(t.cols or {}) do
    if c.id ~= "date" and c.id ~= "clock" then B.felder[c.id .. "." .. c.s] = { c.id, c.s } end
  end end end
  w.fl, w.flHalt = B, B                            -- flHalt: auch wenn ein Layout ohne Liste dazwischen kommt
  B.alle[w] = true
end
local function uhr() local ok, t = pcall(os.time) return ok and type(t) == "number" and t or nil end
-- Der Flugzähler gehört zum Modell: für alle Widgets gleich
local function zaehler(B, n) for y in pairs(B.alle) do for w in pairs(y.alle or { [y] = true }) do if w.pfad == B.modell then w.dauer.fluege, w.dateiOffen = n, true end end end end
-- Für den Neustart im Flug steht beim Eintrag, solange der Motor läuft: Uhrzeit, Motorlaufzeit, Wh (b: bei Flugbeginn), mAh-Sensor, mAh vor «Auf 0» oder einem Neustart des Reglers (p: dessen Nullpunkt), Laufzeit von Turbine oder Verbrenner und ob er lief
local function merke(w, e)
  local j, k = w.laufStand(w)
  if j and (j ~= j or j <= 0) then j = nil end
  if k ~= e.k and e.k then w.fl.merk = true end    -- an- oder abgestellt: gleich sichern
  e.t, e.z, e.w, e.b, e.m, e.v, e.j, e.k, e.g = uhr(), w.zeit, w.wh, w.whAb, w.mahHoch, w.mahVor, j, k, w.gs and w.gs.ml
  e.p = w.mahHoch and math.max(w.dauer.mahNull or 0, w.mahPlus or 0) or nil
  ZEILE[e] = nil
end
local function zu(e) e.p, e.t, e.z, e.w, e.b, e.m, e.v, e.j, e.k, e.g = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil ZEILE[e] = nil end   -- Motor aus oder Flug abgeschlossen
-- Ø über Neustart und Layoutwechsel: der bisherige Teil des Flugs zählt mit seiner Flugzeit mit (setze in werte.lua)
local function schnittAb(w, d, e, x)
  d.flug, d.n, d.summe = e, 0, 0
  d.m.avg, d.m.vorO, d.m.vorZ = x, x, math.max(1, w.zeit or 0)
end
local function weiter(w, f, s)
  if f.w then w.wh, w.whAlt, w.whDa = math.max(0, (w.wh or 0) - (w.whDa or 0)), nil, nil end   -- f.w enthält die Wh der Flüge davor schon
  local wh = (w.wh or 0) + (f.w or 0) + ((f.z or 0) >= 10 and math.max(0, (f.w or 0) - (f.b or 0)) / f.z * s or 0)
  if f.w and f.m and w.mahHoch and w.uZuletzt and w.mahHoch >= f.m then wh = f.w + (w.mahHoch - f.m) / 1000 * w.uZuletzt end   -- genauer: der mAh-Zähler lief weiter
  w.geflogen, w.zeit, w.wh, w.whAb, w.mahVor, w.mahBis, w.gezaehlt = true, (f.z or 0) + s, wh, f.b, f.v, f.p, true
  -- Min und Max gehen in der Kachel weiter, soweit sie in der Flugliste stehen
  for k, c in pairs(w.fl and w.fl.felder or {}) do
    local d, x = w.D[c[1]], f[k]
    if d and type(x) == "number" and c[1] ~= "fuelUsed" then
      if c[2] == "min" and d.m.max then d.m.min = math.min(d.m.min, x) elseif c[2] == "min" then d.vorN = x elseif c[2] == "max" then if d.m.min then d.m.max = math.max(d.m.max or x, x) else d.vorX = x end elseif c[2] == "avg" then schnittAb(w, d, f, x) end   -- ohne Messwert vorgemerkt
    end
  end
  if w.gs then w.gs.flug = (f["fuelUsed.last"] or 0) + (f.g and w.gs.ml and w.gs.ml - f.g or w.gs.nach or 0) end   -- g: Stand beim Sichern des Eintrags, er ist jünger als die Modelldatei
  w.laufWeiter(w, f.j, f.k, s)
end

local function datum(f)
  local ok, t = pcall(os.date, f)
  return ok and type(t) == "string" and t:gsub("[;=]", "") or "--"
end
-- Die anderen Widgets des Modells, die Werte zu diesem Flug beitragen können: { Widget, ob es seit dem vorigen Eintrag neu begonnen hat }.
-- Wer mitten im Flug neu beginnt, ist vielleicht schon beim nächsten und fehlt.
local AKKU = { usedMah = true, usedPct = true, energy = true, batteryPct = true }   -- zählen je Akku, nicht je Flug
local function helfer(w, e)
  local B, l = w.fl, {}
  for x in pairs(B.alle) do
    local b = B.bezug[x]                           -- { Flug, neuS }
    if b == nil or b[1] ~= e and b[2] ~= x.neuS then b = { e, x.neuS } B.bezug[x] = b end
    if x ~= w and x.fl == B and x.pfad == B.modell and b[2] == x.neuS and not x.vorstart and not x.tFall then l[#l + 1] = { x, b[1] == e } end
  end
  return l
end
-- Werte des laufenden Flugs nachführen; Rückgabe true, wenn sich etwas geändert hat
local function fuellen(haupt, e, now)
  local w = haupt
  if w.vorstart then return false end              -- der Antrieb läuft schon für den nächsten Flug (werte.lua)
  -- Segler: Nach der erkannten Landung bleibt der Eintrag stehen, der nächste Start gehört nicht mehr dazu
  if w.sg and w.L.equipment.glider and w.rec == nil then
    if w.sg.f then w.sg.flog, w.sg.tEnde = true, nil
    elseif w.sg.flog then
      w.sg.tEnde = w.sg.tEnde or os.clock()
      if os.clock() - w.sg.tEnde > 2 or os.clock() < w.sg.tEnde then return false end
    end
  end
  -- Turbine steht seit einer Minute: ab dann wird am Boden getankt und Akku gewechselt, der Eintrag bleibt stehen
  if w.tu and not w.L.equipment.glider and w.rec == nil and w.boden and w.tFlieg and now - w.tFlieg > 60 then return false end
  local neu, andere = false, helfer(w, e)
  if w.anVor then w.fl.spaet = nil end
  for k, f in pairs(haupt.fl.felder) do
    local frisch = true
    w = haupt
    if w.D[f[1]] == nil then                       -- sein Layout kennt den Wert nicht: von einem anderen Widget
      for _, y in ipairs(andere) do
        if y[1].D[f[1]] and (y[2] or AKKU[f[1]] and f[2] == "last") then w, frisch = y[1], y[2] break end
      end
    end
    local d = w.D[f[1]]
    if d then
      local x
      if f[2] == "avg" and d.flug ~= e then        -- die Kachel ist neu, der Flug nicht: Layoutwechsel oder ein anderes Widget schreibt weiter
        if e[k] then schnittAb(w, d, e, e[k]) else d.flug = e end
      end
      if f[2] == "last" then x = d.l elseif not w.fl.spaet then x = d.m[f[2]] end
      if f[1] == "fuelUsed" and w.gs and x and f[2] ~= "min" then if w.rec == false then x = e[k] else x = w.gs.flug end end   -- je Flug, nicht seit dem Tanken
      -- vor «Auf 0» oder einem Neustart des Reglers im selben Flug; der Höchstwert der Kachel stammt vielleicht noch von vorher
      if x and (w.mahVor or 0) > 0 and f[2] == "max" and (f[1] == "usedMah" or f[1] == "usedPct") then x = d.l end
      if x and w.mahVor and frisch and (f[2] == "last" or f[2] == "max") then
        if f[1] == "usedMah" then x = x + w.mahVor
        elseif f[1] == "usedPct" and w.A.kapaz > 0 then x = x + w.mahVor / w.A.kapaz * 100 end
      end
      if x and f[1] == "trip" and w.gp and w.gp.vorT then x = x + w.gp.vorT end
      -- nach einem Layoutwechsel beginnen Min und Max von vorn: der Eintrag behält die äussersten Werte
      if x and e[k] and f[2] == "max" then x = math.max(x, e[k]) elseif x and e[k] and f[2] == "min" then x = math.min(x, e[k]) end
      -- Motor aus und der Tank wird voller: nachgetankt, der Flug behält seinen Rest
      if x and e[k] and f[2] == "last" and not w.anVor and (f[1] == "fuelPct" or f[1] == "fuelMl") and x > e[k] then x = e[k] end
      if x ~= nil and x ~= e[k] then e[k], neu = x, true end
      if x ~= nil and DB[f[1]] then
        local a = f[1] .. ".ab"
        local ab = d.v.ab or e[a] or 0
        if e[a] ~= ab then e[a], neu = ab, true end
      end
    end
  end
  if neu then ZEILE[e] = nil end
  return neu
end
-- Flüge bis 0.4.0 haben keine Angabe «.ab»: Liefert der Sensor dBm, sind es dieselben, damals 120 höher
local function nachtragen(w, B)
  for k, f in pairs(B.felder) do
    local d = DB[f[1]] and w.D[f[1]]
    if d and d.v.ab and B.dbm[k] ~= B.liste then
      local l, a, neu = B.liste, f[1] .. ".ab", false
      for _, e in ipairs(l) do if e[k] and e[a] == nil then e[a], ZEILE[e], neu = 120, nil, true end end
      B.dbm[k] = l
      if neu then B.offen, B.rev = true, B.rev + 1 end
    end
  end
end
-- nach jeder Leserunde
function M.lauf(w, now)
  local B = w.fl
  local echt = os.clock()
  -- das Widget zeigt keine Liste mehr oder läuft seit 3 s nicht mehr (in Ethos gelöscht)
  if B.herr[1] and B.herr[1] ~= w and (B.herr[1].fl ~= B or echt - (B.herrT or echt) > 3) then B.herr[1] = nil end
  if B.herr[1] == nil then
    B.herr[1], B.neuS = w, w.gezaehlt and (B.akt or B.sperre) and w.neuS or B.neuS
    -- jedes Widget hat seine eigene Uhr (zeitU): die Zeiten der Liste auf die neue umstellen
    if B.t then B.t, B.tS = now, B.tS + now - B.t end
    B.tFort = nil
  end
  if B.herr[1] ~= w then return end
  B.herrT = echt
  if B.alt and w.empf then nachruecken(B, w.empf) end
  nachtragen(w, B)
  -- Neustart im Flug: lief der Motor beim letzten Sichern und läuft er beim ersten Telemetriewert schon, ist es derselbe Flug
  local f = B.fort
  if f and w.gezaehlt then B.fort = nil zu(f)
  elseif f and w.rec == false then B.fort, B.offen = nil, true zu(f)   -- Aufzeichnung per Schalter ist aus: er ist zu Ende
  elseif f and w.tele then
    B.tFort = B.tFort or now
    local t = uhr()
    local gleitet = f.k == 3                       -- der Motor war im Gleiten aus: die Pause zählt nicht zur Flugzeit
    if w.anVor or gleitet and w.hochAn then
      B.fort = nil
      if t and t >= f.t and t - f.t <= 180 and not (f.m and w.mahHoch and w.mahHoch < f.m - 5) then
        for x in pairs(B.alle) do if x.pfad == B.modell then
          weiter(x, f, gleitet and 0 or t - f.t)
          if x.hochAn then x.hStart, x.gleitet = 0, not w.anVor end
        end end
        B.akt, B.ruht, B.t, B.tS, B.neuS, B.rev = f, false, now, now, w.neuS, B.rev + 1
        B.merk = true                              -- gleich sichern: die Uhrzeit für den nächsten Neustart
        return                                     -- erst in der nächsten Leserunde: jetzt stehen Flugzeit und Wh in den Werten noch auf 0
      else zu(f) B.offen = true end
    elseif now - B.tFort > 8 then B.fort = nil zu(f) B.offen = true end
  end
  if B.akt and B.neuS ~= w.neuS then zu(B.akt) B.akt, B.offen, B.rev = nil, true, B.rev + 1 end
  if not w.gezaehlt then
    if B.akt then zu(B.akt) B.akt, B.offen, B.rev = nil, true, B.rev + 1 end
    B.sperre = nil
    return
  end
  if B.sperre and B.neuS ~= w.neuS then B.sperre = nil end   -- bei zwei Antrieben ist der nächste Flug sofort gezählt
  if B.sperre then return end                      -- der laufende Flug wurde gelöscht: bis zum nächsten nichts aufzeichnen
  local e = B.akt
  -- «Neuer Akku?» ist offen: bis zur Antwort bleibt der Eintrag von vorher stehen, ein inzwischen begonnener Flug zählt weiter
  local fragt = nil
  for x in pairs(w.alle or B.alle) do if x.pfad == w.pfad and (x.frage or x.dlg) then fragt = B.fragt or e or true end end
  B.fragt = fragt
  if e == nil then
    local l, n = B.liste[#B.liste], w.stand(w).fluege or 1
    if l and n <= l.n then n = l.n + 1 zaehler(B, n) end
    e = { n = n, ["date.last"] = datum("%d.%m."), ["clock.last"] = datum("%H:%M") }
    B.akt, B.ruht, B.neuS, B.liste[#B.liste + 1] = e, false, w.neuS, e
    B.spaet = not w.anVor                          -- dieses Layout kam erst nach der Landung: Min, Max und Ø zeigten nur den Stand am Boden
    while #B.liste > HOECHST do table.remove(B.liste, 1) end
    fuellen(w, e, now)
    if w.anVor and w.tele then merke(w, e) end
    B.offen, B.t, B.tS, B.rev = true, now, now, B.rev + 1
    return
  end
  if now - B.t < 1 and not B.merk then return end
  B.t = now
  -- Akkuwechsel: solange der mAh-Sensor von vorn beginnt oder die Telemetrie eben erst kam, gehören die Werte vielleicht schon zum nächsten Flug
  if not w.tFall and fragt ~= e and not (w.tTeleDa and now - w.tTeleDa < 3) and fuellen(w, e, now) then B.rev, B.neu = B.rev + 1, true end
  if B.merk then B.neu, B.tS = true, now - 999 end
  B.merk = nil
  -- Motor im Flug wieder an: nach 3 s sichern, sonst wäre der Flug bei einem Neustart in der nächsten Minute ein neuer
  if w.anVor and w.tele and e.t == nil then B.neu, B.tS = true, math.min(B.tS, now - SICHERN_S + 3) end
  if w.anVor and w.tele then
    if e.k == 3 then e.k, B.neu, B.tS = nil, true, math.min(B.tS, now - SICHERN_S + 30) end
    merke(w, e)
  elseif w.tele and e.t and w.gleitet then e.k, B.neu = nil, true merke(w, e) e.k = 3   -- gleitet: der Flug geht nach einem Neustart weiter
  elseif w.tele and e.t then zu(e) B.neu, B.ruht = true, false end
  -- sichern, sobald der Motor aus ist oder die Telemetrie weg, sonst jede Minute
  local ruht = not w.anVor or not w.tele
  if B.neu and ((ruht and not B.ruht) or now - B.tS >= (ruht and not B.nach and RUHE_S or SICHERN_S)) then
    B.nach = ruht and B.ruht
    B.offen, B.neu, B.tS = true, nil, now
  end
  if B.ruht ~= ruht then B.ruht, B.rev = ruht, B.rev + 1 end
end
-- Ein Flug als Zeile der Datei. Sie bleibt bis zur nächsten Änderung im Speicher: Sonst reichten write die 20'000 Befehle nur für rund 25 Flüge.
local function zeile(e)
  local z, n = ZEILE[e], e.n
  if z and z[1] == n then return z[2] end
  local neu = { false }                            -- ändert sich der Flug, während Ethos hier anhält, ist sie weg und die Zeile wird nicht behalten
  ZEILE[e] = neu
  local t = { "n=" .. string.format("%d", n) }
  for k, v in pairs(e) do
    -- grosse Zahlen (Uhrzeit) als ganze Zahl: Ethos schreibt %.3f ab 1e9 mit Exponent und verliert die Stellen
    if type(v) == "number" then v = math.abs(v) < 1e15 and v == math.floor(v) and string.format("%d", math.floor(v)) or string.format("%.3f", v):gsub("0+$", ""):gsub("%.$", "") end
    if k ~= "n" then t[#t + 1] = k .. "=" .. v end
  end
  local text = table.concat(t, ";")
  if ZEILE[e] == neu then neu[2] = text neu[1] = n end
  return text
end
-- So viele Befehle braucht sichern höchstens (gemessen: rund 30 je Flug, 45 je Feld, das noch keine Zeile hat)
function M.aufwand(B)
  local x = 1500
  for _, e in ipairs(B.liste) do
    local z = ZEILE[e]
    x = x + 40
    if not (z and z[1] == e.n) then for _ in pairs(e) do x = x + 50 end end
    if x > 20000 then break end
  end
  return x
end
function M.offen(B) return B.offen ~= nil and B.offen ~= B.fertig end   -- noch nicht auf der Karte
function M.sichern(B, F, sofort)                    -- sofort: aus write
  if B.unlesbar then                               -- beim Öffnen war die Datei nicht lesbar: erst nachholen, nie überschreiben
    local text, fehler = nil, nil
    local q = B.pfad
    if B.von then q = F.listenDatei(B.von) end
    if q then text, fehler = F.hole(q) end
    if fehler == true then return false end
    if fehler and (B.leer or 0) < 3 then B.leer = (B.leer or 0) + 1 return false end   -- dreimal leer: sie ist es
    local l, alt = eintraege(text)
    local n = #l > 0 and l[#l].n or 0
    if n > 0 then
      zu(l[#l])
      -- Ethos kann hier anhalten: Erst wenn alles steht, gilt die neue Liste. Hat ein anderes Widget schon nachgeholt, bleibt es dabei.
      for i, e in ipairs(B.liste) do if B.unlesbar then e.n = n + i l[#l + 1] = e end end
      while #l > HOECHST do table.remove(l, 1) end
      if B.unlesbar then
        B.liste, B.alt, B.unlesbar = l, alt, nil
        B.rev = B.rev + 1
        zaehler(B, l[#l].n)
      end
    else B.unlesbar = nil end
  end
  -- Die Marke steht für genau diesen Stand. Quittiert wird sie am Schluss mit einer einzigen Zuweisung: Hält Ethos irgendwo dazwischen an
  -- und ändert jemand die Liste, steht in B.offen etwas anderes, und sie bleibt offen.
  local marke = {}
  B.offen, B.neu = marke, nil
  local gut = F.datei(function()
    local z = {}
    for i, e in ipairs(B.liste) do z[i] = zeile(e) end
    return "# 2\nab=140\n" .. table.concat(z, "\n") .. (#z > 0 and "\n" or "") .. "ende=1\n"
  end, B.pfad, sofort)   -- erste und letzte Zeile: siehe speicher.lua
  if gut and B.von then                            -- ab jetzt gilt die eigene Datei
    B.von = nil
    for y in pairs(B.alle) do for w in pairs(y.alle or { [y] = true }) do if w.pfad == B.modell and w.listeVon then w.listeVon, w.dateiOffen = nil, true end end end
  end
  if gut then B.fertig = marke else B.offen = true end   -- überholt oder misslungen: nochmals
  return gut
end
-- Einen Flug löschen: spätere Nummern rücken nach, der Zähler geht um eins zurück
function M.loeschen(w, e)
  local B = w.fl
  for i, x in ipairs(B.liste) do
    if x == e then
      table.remove(B.liste, i)
      for k = i, #B.liste do B.liste[k].n = B.liste[k].n - 1 end
      if B.akt == e then B.akt, B.sperre = nil, true end
      if B.fort == e then B.fort = nil end
      zaehler(B, math.max(0, (w.stand(w).fluege or 0) - 1))
      B.offen, B.rev = true, B.rev + 1
      return true
    end
  end
  return false
end
-- Ganze Liste löschen: der Zähler beginnt wieder bei 0
function M.leeren(w)
  local B = w.fl
  B.liste, B.fort = {}, nil
  if B.akt then B.akt, B.sperre = nil, true end
  zaehler(B, 0)
  B.offen, B.rev = true, B.rev + 1
end
return M
