-- Lua Studio V2: Einstellungen. Die Sensoren stehen im Widget-Speicher von Ethos (feste Reihenfolge, unabhängig vom Layout),
-- alles andere in daten/<Modell>.txt: Layout, Zahlen, Schalter, Zähler. Aufbau wie in den anderen Luas (Speicher-Aufbau Linie).
local M = {}
local FORMAT = 4
-- Reihenfolge der Sensoren im Speicher. Neue kommen ans Ende, dann FORMAT erhöhen und die alte Anzahl hier behalten. Mit 54 sind beide Masken
-- (je BITS) voll: Der nächste Sensor braucht eine dritte.
M.SENS = { "uGes", "zellen", "strom", "mah", "proz", "rpm", "temp", "bec", "hoehe", "vario", "speed", "rssi", "lq", "rssi2", "vfr", "vfr2",
  "rxvfr", "zellen2", "bec2", "rxNr",
  "tRpm", "tWelle", "tEgt", "tEcu", "tPumpe", "tStatus", "tMl", "tProz", "tFluss", "tSchub", "tStrom", "tGas",                                                                                 -- FORMAT 2: Turbine
  "cht1", "cht2", "cht3", "cht4", "cht5", "druck", "ecuV", "impulse", "fluss", "kanal1", "kanal2", "kanal3", "kanal4", "kanal5", "kanal6", "kanal7",
  "kanal8", "pid", "rate", "zellen3", "rx2", "rssiX" }   -- FORMAT 3: Verbrenner, Heli, dritter Akku, zweiter Empfänger
local SENS = M.SENS              -- ausSpeicher und schreibe kommen ohne M aus: Diese zwei bleiben im Arbeitsspeicher, der Rest nicht (main.lua)
-- Diese Felder stehen nur mit ihrer Kennung in der Modelldatei (der Widget-Speicher ist voll): nach dem Start holt die Suche sie zurück
M.FELDER = { table.unpack(M.SENS) }
M.OHNE = { "kopf", "gps", "gpsSat", "gpsKurs", "trip" }
for _, f in ipairs(M.OHNE) do M.FELDER[#M.FELDER + 1] = f end
M.WIDGETS = 6                    -- so viele Widgets desselben Modells merken sich ihre Sensoren einzeln
-- Kennungen: je Widget ein fertiges Muster «i2_strom=<strom>», gsub setzt sie ein. Eine Schleife über alle Felder aller Widgets kostet
-- zu viel: Ethos bricht auch read nach 20'000 Befehlen ab (im Simulator gemessen 25.12.2026).
local FELD, MUSTER = {}, {}
for _, f in ipairs(M.FELDER) do FELD[f] = true end
for nr = 1, M.WIDGETS do MUSTER[nr] = (table.concat(M.FELDER, "|") .. "|"):gsub("(%w+)|", "\ni" .. (nr > 1 and nr or "") .. "_%1=<%1>") end
-- FORMAT 4: vor den Sensoren das Layout, damit zwei Widgets im selben Modell je ihr eigenes behalten
local ANZAHL = { [1] = 20, [2] = 32 }
-- Ethos nimmt je Widget höchstens 51 Einträge an (gemessen 26.2.0, «Max size reached»). Seit FORMAT 3 stehen darum nur belegte Felder darin; m1 und m2
-- sagen, welche (ein Bit je Feld, je 27). Mit fmt, m1, m2, lay und ende und der Länge des Layout-Namens bleiben sicher 42; was darüber liegt, findet die Suche wieder.
-- Auch der Pfad des Modells steht dort: Rund 5 Zeichen brauchen den Platz eines Sensors (gemessen 26.12.2026). Über LANG Zeichen bleibt er weg.
local BITS, HOECHSTENS, LANG = 27, 42, 60
M.KANAL = { "swMotor", "gas", "swChoke", "swAus", "swStart", "swLand", "swWurf", "swAufz" }
-- Zahlen: Name, kleinster, grösster Wert; 0 = Angabe des Studios. true: mit Kommastellen
M.ZAHLEN = { { "akkuart", 0, 5 }, { "zellenzahl", 0, 14 }, { "kapaz", 0, 50000 }, { "teiler", 1, 30, true },
  { "hersteller", 0, 13 }, { "tank", 0, 50000 }, { "leerlauf", 0, 200000 }, { "rpmMal", 1, 100 }, { "kraftArt", 0, 2 }, { "mlImp", 0, 10000 }, { "pokerZiel", 0, 900 }, { "kopfT", 1, 30, true }, { "uhr", 0, 32 }, { "uhrZ", 0, 32 }, { "prozArt", 0, 4 },
  { "akkuart2", 0, 5 }, { "zellenzahl2", 0, 14 }, { "ecuart", 0, 4 }, { "ecuzellen", 0, 6 } }

local function istQuelle(v)
  local t = type(v)
  if not (t == "userdata" or (t == "table" and type(v.value) == "function")) then return false end
  if CATEGORY_NONE then
    local ok, k = pcall(v.category, v)
    if ok and k == CATEGORY_NONE then return false end
  end
  return true
end
M.istQuelle = istQuelle
function M.istTelemetrie(v)
  if not istQuelle(v) then return false end
  if CATEGORY_TELEMETRY_SENSOR == nil then return true end
  local ok, k = pcall(v.category, v)
  return ok and k == CATEGORY_TELEMETRY_SENSOR
end
local function ganz(x)
  if type(x) == "number" and x == x and x > -1e9 and x < 1e9 and x == math.floor(x) then return math.floor(x) end
  return nil
end
-- Schalter und Kanäle als Text «Kategorie,Nummer,Optionen», ein Telemetriesensor als «n:Name»
local function quelleText(v)
  if not istQuelle(v) then return "" end
  local okc, k = pcall(v.category, v)
  k = okc and ganz(k) or nil
  if k == nil then return "" end
  if CATEGORY_TELEMETRY_SENSOR and k == CATEGORY_TELEMETRY_SENSOR then
    local okn, n = pcall(v.name, v)
    return (okn and type(n) == "string" and n ~= "" and n ~= "---" and not n:find("[\r\n]")) and "n:" .. n or ""
  end
  local okm, m = pcall(v.member, v)
  m = okm and ganz(m) or nil
  if m == nil then return "" end
  local oko, o = pcall(v.options, v)
  return k .. "," .. m .. "," .. (oko and ganz(o) or 0)
end
local function quelleAus(s)
  if s == "" or not system.getSource then return nil end
  local ok, q
  local name = s:match("^n:(.+)$")
  if name then ok, q = pcall(system.getSource, name)
  else
    local k, m, o = s:match("^(%-?%d+),(%-?%d+),(%-?%d+)$")
    if not k then return nil end
    ok, q = pcall(system.getSource, { category = tonumber(k), member = tonumber(m), options = tonumber(o) })
  end
  if not (ok and istQuelle(q)) then return nil end
  local okn, n = pcall(q.name, q)
  if not okn or type(n) ~= "string" or n == "" or n == "---" then return nil end
  return q
end

-- Bis 0.3 liess sich ein ganzer Schalter wählen («SF»), es galt still die untere Stellung. Jetzt steht sie da: «SF↓», je Schalter drei Nummern; umgekehrt («-SF») die obere
local function stellung(q)
  if q == nil or CATEGORY_SWITCH == nil or CATEGORY_SWITCH_POSITION == nil then return q end
  local ok, k = pcall(q.category, q)
  if not ok or k ~= CATEGORY_SWITCH then return q end
  local okm, m = pcall(q.member, q)
  local oko, o = pcall(q.options, q)
  local um = ((oko and ganz(o) or 0) & 1) == 1
  local oks, s = pcall(system.getSource, { category = CATEGORY_SWITCH_POSITION, member = (okm and ganz(m) or -1) * 3 + (um and 0 or 2) })
  if not (oks and istQuelle(s)) then return q end
  local a, n = select(2, pcall(q.name, q)), select(2, pcall(s.name, s))
  return type(a) == "string" and a ~= "" and type(n) == "string" and n == a:gsub("^%-", "") .. (um and "↑" or "↓") and s or q
end

local function modellPfad()                        -- «MOTOR/Extra»; nil: Ethos nennt keinen
  local ok, p = pcall(model.path)
  return ok and type(p) == "string" and p ~= "" and not p:find("%c") and p:gsub("%.bin$", "") or nil
end
local function dateiZu(p) return "daten/" .. p:gsub("[^%w%-]", "_") .. ".txt" end
function M.pfad()
  local p = modellPfad()
  if not p then
    local ok2, n = pcall(model.name)
    p = (ok2 and type(n) == "string" and n ~= "") and n or "modell"
  end
  return dateiZu(p)
end
local function da(p)
  local ok, f = pcall(io.open, p, "r")
  if not (ok and f) then return false end
  pcall(f.close, f)
  return true
end
-- Einen fehlenden Ordner meldet Ethos als nil, genau wie eine Karte, die gerade klemmt (gemessen 26.12.2026). Nur wenn der Skriptordner sich
-- auflisten lässt und den Ordner nicht enthält, gibt es ihn wirklich nicht. Sonst gilt jede Datei als «da, aber nicht lesbar».
local UNKLAR = setmetatable({}, { __index = function() return true end })
local function imOrdner(ordner)                     -- Name -> true
  if type(system and system.listFiles) ~= "function" then return {} end
  local okl, l = pcall(system.listFiles, ordner)
  if not (okl and type(l) == "table" and #l > 0) then
    local oko, o = pcall(system.listFiles, ".")
    if not (oko and type(o) == "table" and #o > 0) then return UNKLAR end
    for _, n in ipairs(o) do if n == ordner then return UNKLAR end end
    return {}
  end
  local drin = {}
  for _, n in ipairs(okl and type(l) == "table" and l or {}) do drin[n] = true end
  return drin
end
-- Zweiter Wert true: die Datei ist da, lässt sich aber nicht lesen. Dann darf sie niemand überschreiben (Härtetest 25.12.2026).
local function liesDatei(pfad, laenge, drin)               -- laenge: so viele Zeichen werden erwartet, sonst höchstens 128 KB (6 Widgets mit allen Sensoren: rund 9 KB, 50 Flüge mit 50 Spalten: 61 KB)
  local ok, f = pcall(io.open, pfad, "r")
  if not ok or not f then
    local ordner, name = pfad:match("^(.*)/([^/]+)$")
    if (drin or imOrdner(ordner))[name] then return nil, true end
    return nil
  end
  local t = {}
  for i = 1, laenge and laenge // 512 + 2 or 256 do
    local ok2, s, e = pcall(f.read, f, 512)
    if not ok2 or s == nil and e ~= nil then pcall(f.close, f) return nil, true end
    if type(s) ~= "string" or s == "" then break end
    t[i] = s
  end
  pcall(f.close, f)
  if #t == 0 then return nil, "leer" end
  return table.concat(t)
end
-- Beide Dateien des Modells enden mit dieser Zeile. Fehlt sie in der «.neu», brach das Schreiben ab: sie gilt nicht.
-- Lua bis 0.2.0 schrieb weder die Kopfzeile noch den Schluss: so eine «.neu» gilt wie damals.
local KOPF, SCHLUSS = "# 2\n", "ende=1\n"
local function ganzDa(t) return t ~= nil and (t:sub(-#SCHLUSS) == SCHLUSS or t:sub(1, #KOPF) ~= KOPF and t:sub(-1) == "\n" and (t:find("^q_swWurf=") or t:find("\nq_swWurf=") or t:find("^n=") or t:find("\nn=")) ~= nil) end
-- Zwischendateien: «.neu» schreibt der wakeup, «.sof» der Rückruf write, während ein wakeup mitten im Schreiben steht
M.ZWISCHEN = { ".sof", ".neu" }
-- Beschädigt (Stromausfall, Fehler der Karte): Nullbytes darin, der Schluss fehlt oder gar keine unserer Dateien
local function defekt(t)
  return t:find("\0", 1, true) ~= nil or not ganzDa(t) and (t:sub(1, #KOPF) == KOPF or not (t:find("layout=", 1, true) or t:find("^n=") or t:find("\nn=")))
end
-- Inhalt einer Datei, sonst der ihrer vollständigen Zwischendatei. Zweiter Wert true: gerade nicht lesbar; "leer": da, aber ohne Inhalt.
-- Dritter Wert true: beschädigt, es gelten nur die ganzen Zeilen. Ob sie wirklich leer ist oder nur nichts herkam, zeigt erst ein zweiter Versuch.
function M.hole(ziel)
  local ordner, name = ziel:match("^(.*)/([^/]+)$")
  local drin = not da(ziel) and imOrdner(ordner) or nil   -- nur einmal auflisten
  local t, fehler = liesDatei(ziel, nil, drin)
  for _ = 1, 2 do if fehler == "leer" then t, fehler = liesDatei(ziel) end end   -- nur ein Aussetzer? Sonst gälte unten vielleicht ein älterer Rest
  for _ = 1, 2 do if t and defekt(t) then t = liesDatei(ziel) or t end end
  local kaputt = t ~= nil and defekt(t)
  if t and not kaputt or fehler == true then return t, fehler end
  -- Vielleicht ist eine Zwischendatei der einzige Stand: Geht sie gerade nicht auf oder kommt nichts her, später nochmals lesen
  for _, e in ipairs(M.ZWISCHEN) do
    if drin and drin[name .. e] or da(ziel .. e) then
      local z, f = liesDatei(ziel .. e, nil, drin)
      if ganzDa(z) then return z, nil, kaputt end
      if fehler ~= true then fehler = f or fehler end
    end
  end
  if kaputt then return t:match("^.*\n") or "", nil, true end
  return nil, fehler
end

-- Verschieben in einen anderen Ordner und Klonen ändern den Pfad des Modells und damit den Namen seiner Datei (Firmware 26.2.1, gemessen 26.12.2026).
-- Darum steht im Widget-Speicher, unter welchem Pfad das Modell zuletzt lief (mp). Stimmt er nicht mehr, gelten die Einstellungen des bisherigen Pfads.
-- «herkunft=» in der neuen Datei heisst: schon übernommen. Ohne diese Zeile stammt sie von einem gelöschten Modell gleichen Namens.
local ORTE = { "/models/", "RADIO:/models/", "SD:/models/", "NAND:/models/" }
-- Gehört eine Datei nicht mehr dem Modell an diesem Ort, bleibt sie unter anderem Namen liegen, gelöscht wird sie nicht:
-- «-frueher»: beiseitegelegt bei «Neu beginnen» (kern.lua) oder weil ein anderes Modell hierher zog. Vielleicht liegt ihr Modell inzwischen in einem
--   anderen Ordner und wurde dort noch nie geöffnet. Es bekommt alles zurück.
-- «-weg»: ihr Modell ist umgezogen und hat alles mitgenommen. Nur ein Klon, der noch nie offen war, holt hier seine Einstellungen.
-- Solange es eine davon gibt, steht vor dem Pfad im Widget-Speicher ein «/»: Dieses Modell lief erst danach hier, ihm gehören sie nicht.
local FRUEHER, WEG = "-frueher", "-weg"
local function da2(p) return da(p) or da(p) end     -- ein einzelner Aussetzer der Karte zählt nicht
local function marke(p) return p and p:sub(1, 1) ~= "/" and (da2(dateiZu(p .. FRUEHER)) or da2(dateiZu(p .. WEG))) and "/" .. p or p end
M.marke, M.da = marke, da2
local function verschoben(alt)                     -- true: das Modell liegt nicht mehr am alten Ort. Sonst, auch wenn es unklar ist: ein Klon
  local neu, hier = modellPfad(), false
  for _ = 1, 2 do for _, o in ipairs(ORTE) do     -- zweimal: ein einzelner Aussetzer der Karte zählt nicht
    if da(o .. alt .. ".bin") then return false end
    hier = hier or neu ~= nil and da(o .. neu .. ".bin")
  end end
  return hier
end
-- Inhalt für die Datei «pfad» eines Modells, das zuletzt unter «alt» lief. Rückgabe: Text, Fehler wie M.hole und, wenn übernommen wurde, der
-- bisherige Pfad und ob unter «pfad» noch die Datei eines anderen Modells liegt
function M.quelle(pfad, alt, ersatz)
  local text, fehler = ersatz, nil
  if text == nil then text, fehler = M.hole(pfad) end
  local rein = alt and alt:gsub("^/", "")
  local von = alt and dateiZu(rein)
  if not von or von == pfad or fehler == true or text and ("\n" .. text):find("\nherkunft=" .. alt .. "\n", 1, true) then return text, fehler end
  local ort, art = rein, nil
  if rein == alt then
    if da2(dateiZu(rein .. FRUEHER)) then ort, art = rein .. FRUEHER, "ganz" elseif da2(dateiZu(rein .. WEG)) then ort, art = rein .. WEG, "klon" end
  end
  local t, f = M.hole(dateiZu(ort))
  if t == nil then if f then return nil, f end return text, fehler end
  t = ("\n" .. t):gsub("\nherkunft=[^\n]*", ""):gsub("\nfrage=[^\n]*", "")
  -- Ein Klon ist ein neues Modell: Einstellungen ja, Zähler und Flugliste nicht
  if art == "klon" or art == nil and not verschoben(rein) then t = t:gsub("\nd_[^\n]*", ""):gsub("\nlisteVon=[^\n]*", "") .. "listeVon=-\n"
  elseif not t:find("\nlisteVon=") then t = t .. "listeVon=" .. ort .. "\n" end
  return t .. "herkunft=" .. alt .. "\n", nil, ort, text ~= nil
end
local function listeZu(p) return (p:gsub("%.txt$", "-fluege.txt")) end
local ALLES = { ".sof", ".neu", "" }
local function loesche(p) for _, e in ipairs(ALLES) do if da2(p .. e) then pcall(os.remove, p .. e) end end return not da(p) end
local function umbenennen(a, b)                    -- löscht nie etwas. Rückgabe true: a gibt es nicht mehr
  for _, e in ipairs({ "", ".neu", ".sof" }) do if da2(a .. e) then
    pcall(os.rename, a .. e, b .. e)
    if da(a .. e) or not da2(b .. e) then return false end
  end end
  return true
end
-- Zuerst macht die Liste am Ziel Platz, zuletzt die Einstellungen. Fehlen diese dort, ist eine Liste am Ziel schon unsere (zweiter Anlauf, Stromausfall).
local function platz(b) return not da2(b) or loesche(listeZu(b)) and loesche(b) end
-- Einstellungen und Flugliste dieses Pfads beiseitelegen. Rückgabe false: die Karte klemmt
function M.beiseite(pfad)
  local b = pfad:gsub("%.txt$", FRUEHER .. ".txt")
  -- eine leere oder abgebrochene Zwischendatei ist kein Stand: Sonst machte der zweite Anlauf dem ersten das Beiseitegelegte weg
  if not (da2(pfad) or ganzDa((liesDatei(pfad .. ".neu"))) or ganzDa((liesDatei(pfad .. ".sof")))) then return loesche(listeZu(pfad)) end   -- keine Einstellungen: eine Liste ohne sie gehört niemandem mehr
  return platz(b) and umbenennen(listeZu(pfad), listeZu(b)) and umbenennen(pfad, b)
end
-- Fertig umgezogen: Am alten Ort bleiben nur die Einstellungen als «-weg» liegen, sonst erbte sie ein neues Modell mit demselben Namen («model01»).
-- Nach einem Klon bleibt alles, wie es ist.
function M.altWeg(w, alt)
  local p, fr = dateiZu(alt), alt:sub(-#FRUEHER) == FRUEHER
  if p == w.pfad or alt:sub(-#WEG) == WEG or not da2(w.pfad) or not (fr or verschoben(alt)) then return end
  if not loesche(listeZu(p)) then return end
  local b = dateiZu((fr and alt:sub(1, -#FRUEHER - 1) or alt) .. WEG)
  if b == w.pfad or not loesche(b) then return end
  umbenennen(p, b)
end
-- Umgezogen, aber kein Widget zeigt die Flugliste: Dann zieht nur die Datei um. Rückgabe false: noch nicht, später nochmals
function M.listeUm(pfad, von)
  local a, b = listeZu(dateiZu(von)), listeZu(pfad)
  if a == b or not da2(a) and (imOrdner("daten")[a:sub(7)] == nil) then return true end
  if von:sub(-#FRUEHER) ~= FRUEHER and not verschoben(von) then return false end
  return loesche(b) and umbenennen(a, b)
end
-- Flugliste: noch die des bisherigen Pfads, bis sie unter dem neuen geschrieben ist. false: ein Klon, sie beginnt leer
function M.listenDatei(von) return von ~= "-" and dateiZu(von):gsub("%.txt$", "") .. "-fluege.txt" end

-- Nur der Speicher von Ethos: Sensoren, eigenes Layout und Nummer. Mehr darf read nicht tun, Ethos bricht es nach 20'000 Befehlen ab.
function M.ausSpeicher()
  local r, eigen = { cfg = {}, da = false }, nil   -- fmt: 0, wenn das Widget noch nie gespeichert hat
  local c = r.cfg
  if storage and storage.read then
    local function hol(n) local ok, v = pcall(storage.read, n) if ok then return v end end
    local fmt = hol("fmt") or 0
    r.fmt = fmt
    local n, m = ANZAHL[fmt], nil
    if fmt == 3 or fmt == FORMAT then n, m = #SENS, { ganz(hol("m1")), ganz(hol("m2")) } end
    if fmt == FORMAT then eigen = hol("lay") end
    if n and (m == nil or m[1] and m[2]) then
      local q = {}
      for i = 1, n do
        if m == nil or m[(i - 1) // BITS + 1] >> ((i - 1) % BITS) & 1 == 1 then q[i] = hol("q" .. i) end
      end
      if hol("ende") == 4711 then
        for i = 1, n do
          c[SENS[i]] = istQuelle(q[i]) and q[i] or nil
          r.da = r.da or c[SENS[i]] ~= nil
        end
      end
    end
  end
  if type(eigen) == "string" and #eigen > 1 then   -- «=» vorn, damit nie ein leerer Text im Speicher steht
    local l, nr, mp = eigen:match("^=(.-)|(%d)|(.+)$")
    if not l then l, nr = eigen:match("^=(.-)|(%d)$") end
    r.layout, r.nr, r.mp = l or eigen:sub(2), tonumber(nr or 1), mp
  end
  return r
end
-- Rückgabe true, wenn die Sensoren schon gesucht oder von Hand gesetzt sind (sonst sucht das Lua selbst)
-- ersatz: neuerer Text, der noch nicht auf der Karte ist; roh: Ergebnis von M.ausSpeicher; ohneSaetze: ein anderes Widget des Modells hat sie schon
function M.lies(w, neu, ersatz, roh, ohneSaetze)
  roh = roh or not neu and M.ausSpeicher() or { cfg = {}, da = false }
  local c, da = { teiler = 1 }, roh.da
  for f, q in pairs(roh.cfg) do c[f] = q end
  w.cfg, w.dauer, w.layout, w.rssiAuto, w.turbDa, w.leerF = c, {}, "", 0, nil, {}
  -- Je Widget ein Satz, die Nummer steht in seinem Ethos-Speicher. ids: Feld -> Kennung des zuletzt zugewiesenen Sensors (kern.lua),
  -- ersatz: Feld -> true, vertritt nur den gemerkten Sensor, der noch fehlt (suche.lua)
  -- selbst: Feld -> true, von der Suche zugewiesen, nicht von Hand
  w.saetze, w.nr = { { ids = {}, ersatz = {}, selbst = {} } }, nil
  w.pfad, w.mp = M.pfad(), marke(modellPfad())
  local text, fehler
  text, fehler, w.geholt, w.fremd = M.quelle(w.pfad, roh.mp, ersatz)
  if text then da = M.ausText(w, text, ohneSaetze) or da end
  if roh.layout then w.layout, w.nr = roh.layout, roh.nr end
  if neu then w.rssiAuto, w.turbDa, da = 0, nil, false end   -- noch keine Sensoren: selbst suchen
  return da, fehler
end
-- Steht der Pfad des Modells noch nicht im Speicher von Ethos (nach einem Update), gingen beim Verschieben die Einstellungen verloren
function M.pfadFehlt(n) return n.mp ~= nil and #n.mp <= LANG and n.roh ~= nil and n.roh.mp ~= n.mp end
-- Inhalt der Modelldatei übernehmen; Rückgabe wie M.lies
function M.ausText(w, text, ohneSaetze)
  local c, da = w.cfg, false
  local Z, ids = {}, {}
  for nr = 1, M.WIDGETS do ids[nr > 1 and tostring(nr) or ""] = {} end
  text = "\n" .. text
  if not ohneSaetze then for a, f, k in text:gmatch("\ni([2-6]?)_(%w+)=(%-?%d+:%-?%d+:%-?%d+:%-?%d+)%f[\r\n\0]") do
    if FELD[f] then ids[a][f] = k end
  end end
  for k, v in text:gsub("\ni%d?_[^\n]*", ""):gmatch("[\r\n]([%w_]+)=([^\r\n]*)") do Z[k] = v end
  da = Z.such == "1"
  for _, f in ipairs(M.ZAHLEN) do
    local x = tonumber(Z[f[1]] or "")
    if x and x >= f[2] and x <= f[3] then c[f[1]] = f[4] and x or math.floor(x) end
  end
  for _, k in ipairs(M.KANAL) do
    local q = quelleAus(Z["q_" .. k] or "")
    if k ~= "gas" then q = stellung(q) end
    c[k] = q
  end
  c.gasInv = Z.gasInv == "1"
  w.herkunft, w.listeVon, w.fragt = Z.herkunft, Z.listeVon, Z.frage == "1"
  w.phasen, w.modellN = Z.phasen, Z.modell       -- nur für das Studio, siehe phasenLesen in kern.lua
  -- Grenzen der Alarme, auf der Funke geändert: je Layout eine Zeile, zerlegt wird sie erst bei Gebrauch (werte.lua)
  for lay, s in text:gmatch("\ngr_([%w%-]+)=([^\r\n]+)") do c.grenzen = c.grenzen or {} c.grenzen[lay] = s end
  if c.grenzen and not c.grenzen.ab then c.grenzen.ab = "120" end   -- «gr_ab»: um so viel liefen dBm intern höher, als diese Grenzen entstanden (werte.lua)
  for id, k in text:gmatch("\nwa_(%w+)=([%w:%.]+)") do c.wahl = c.wahl or {} c.wahl[id] = k end   -- Fragen des Studios, im Menü anders beantwortet
  c.uhrN = Z.uhrN ~= "" and Z.uhrN or nil        -- Name des Timers der Stoppuhr
  if w.layout == "" then w.layout = Z.layout or "" end
  w.turbDa = Z.turb == "1" or nil
  for f in (Z.leer or ""):gmatch("%w+") do w.leerF[f] = true end   -- im Menü geleert: die Suche lässt diese Felder leer
  for nr = 1, ohneSaetze and 0 or M.WIDGETS do
    local a = nr > 1 and tostring(nr) or ""
    local x = { ids = ids[a], ersatz = {}, selbst = {} }
    for f in (Z["ers" .. a] or ""):gmatch("%w+") do x.ersatz[f] = x.ids[f] and true or nil end
    for f in (Z["von" .. a] or ""):gmatch("%w+") do x.selbst[f] = true end
    x.st = (Z["st" .. a] or ""):match("^[%w,%.]+$")  -- Stempel der vom PC übernommenen Sensorwahl (wahl.lua)
    if nr == 1 or next(x.ids) or next(x.selbst) or x.st then w.saetze[nr] = x end   -- «von» steht oft vor der ersten Kennung da
  end
  for _, f in ipairs(M.OHNE) do c[f] = c[f] or quelleAus(Z["q_" .. f] or "") end   -- berechneter Sensor ohne Kennung
  local a = tonumber(Z.auto or "")
  if a and a >= 0 and a <= 3 then w.rssiAuto = math.floor(a) end
  for _, k in ipairs({ "fluege", "dbm", "mahNull", "laeufe", "tankMl", "tankPz", "tankMl2", "tankPz2", "tankMl3", "tankPz3", "tankMl4", "tankPz4", "ak", "starts", "wurfBest", "gasMl", "gasImp", "gasU", "sgT", "sgU", "sgH", "sgM", "ankP", "ankM", "ankA", "mahP", "mahR", "mahV", "whP", "sgB", "flT", "flU", "flW", "flB", "flL", "flA", "reH", "sgL", "sgA", "sgN", "sgW", "azU", "azR", "azC", "azT", "azZ", "gpA", "gpB", "gpC", "gpD", "gpT", "gpV", "gpU", "gpH", "hsN", "hsU" }) do
    local x = tonumber(Z["d_" .. k] or "")
    if x and x >= 0 and x < 1e7 then w.dauer[k] = math.floor(x) end
  end
  return da
end
-- Rückgabe: so viele zugewiesene Sensoren hatten keinen Platz
function M.schreibe(w, mp)                         -- mp: Pfad des Modells, zu dem die Einstellungen gehören
  mp = mp or w.mp
  if mp and #mp > LANG then mp = nil end
  local platz = HOECHSTENS - (mp and math.ceil((#mp + 3) / 4.5) or 0)
  if not (storage and storage.write) then return end
  local m, l, weg = { 0, 0 }, {}, 0
  for i, k in ipairs(SENS) do
    if istQuelle(w.cfg[k]) then
      local b = (i - 1) // BITS + 1
      if #l < platz then m[b], l[#l + 1] = m[b] | 1 << ((i - 1) % BITS), i else weg = weg + 1 end
    end
  end
  pcall(storage.write, "fmt", FORMAT) pcall(storage.write, "m1", m[1]) pcall(storage.write, "m2", m[2]) pcall(storage.write, "lay", "=" .. (w.layout or "") .. ((mp or (w.nr or 1) > 1) and "|" .. (w.nr or 1) or "") .. (mp and "|" .. mp or ""))
  for _, i in ipairs(l) do pcall(storage.write, "q" .. i, w.cfg[SENS[i]]) end
  pcall(storage.write, "ende", 4711)
  return weg
end
function M.text(w, dauer)                            -- dauer: Zähler aller Widgets des Modells
  local c, z = w.cfg, { "# Lua Builder: Einstellungen dieses Modells", "layout=" .. (w.layout or ""):gsub("[\r\n]", "") }
  for _, f in ipairs(M.ZAHLEN) do local x = c[f[1]] or f[2] z[#z + 1] = f[1] .. "=" .. (f[4] and string.format("%.4g", x) or string.format("%d", math.floor(x))) end
  z[#z + 1] = "gasInv=" .. (c.gasInv and "1" or "0")
  for _, k in ipairs({ "herkunft", "listeVon" }) do if w[k] then z[#z + 1] = k .. "=" .. w[k] end end
  if w.fragt then z[#z + 1] = "frage=1" end        -- «Frühere Einstellungen?» ist noch nicht beantwortet (kern.lua)
  if w.phasen then z[#z + 1] = "modell=" .. (w.modellN or "") z[#z + 1] = "phasen=" .. w.phasen end
  local ab = false
  for lay, g in pairs(c.grenzen or {}) do
    if type(g) == "table" then
      local l = {}
      for k, x in pairs(g) do l[#l + 1] = string.format(x[3] and "%s=%.9g>%.9g>%.9g" or "%s=%.9g>%.9g", k, x[1], x[2], x[3]) end
      table.sort(l)
      g = table.concat(l, ";")
    end
    if g ~= "" and lay ~= "ab" then z[#z + 1], ab = "gr_" .. lay .. "=" .. g, true end
  end
  if ab then z[#z + 1] = "gr_ab=" .. (c.grenzen.ab or "140") end
  for id, k in pairs(c.wahl or {}) do if k ~= "" then z[#z + 1] = "wa_" .. id .. "=" .. k end end
  if c.uhrN then z[#z + 1] = "uhrN=" .. c.uhrN:gsub("[\r\n]", " ") end
  z[#z + 1] = "such=" .. (w.autoOffen and "0" or "1")
  if w.turbDa then z[#z + 1] = "turb=1" end
  local l = {}
  for f in pairs(w.leerF or {}) do l[#l + 1] = f end
  table.sort(l)
  if #l > 0 then z[#z + 1] = "leer=" .. table.concat(l, ",") end
  z[#z + 1] = "auto=" .. string.format("%d", w.rssiAuto or 0)
  for nr = 1, M.WIDGETS do
    local a, x = nr > 1 and nr or "", (w.saetze or {})[nr] or { ids = {}, ersatz = {}, selbst = {} }
    if next(x.ids) then
      local t = MUSTER[nr]:gsub("<(%w+)>", x.ids):gsub("\n[^\n]*>", "")   -- was keine Kennung hat, fällt weg
      if t ~= "" then z[#z + 1] = t:sub(2) end
    end
    if x.st then z[#z + 1] = "st" .. a .. "=" .. x.st end
    for k, s in pairs({ ers = x.ersatz, von = x.selbst }) do   -- «von»: von der Suche
      l = {}
      for f in pairs(s) do l[#l + 1] = f end
      table.sort(l)
      if #l > 0 then z[#z + 1] = k .. a .. "=" .. table.concat(l, ",") end
    end
  end
  for _, f in ipairs(M.OHNE) do if c[f] and not (w.ids and w.ids[f]) then z[#z + 1] = "q_" .. f .. "=" .. quelleText(c[f]) end end
  for _, k in ipairs(M.KANAL) do z[#z + 1] = "q_" .. k .. "=" .. quelleText(c[k]) end
  for k, x in pairs(dauer or w.dauer) do z[#z + 1] = "d_" .. k .. "=" .. string.format("%d", math.floor(x)) end
  return KOPF .. table.concat(z, "\n") .. "\n" .. SCHLUSS
end
-- Sicher schreiben: erst die Zwischendatei, zurücklesen, dann das Original ersetzen (os.rename überschreibt am X18RS nicht).
-- noch() == false: Ethos hielt hier an, und inzwischen hat jemand Neueres geschrieben. Das bleibt dann stehen, Rückgabe nil.
-- Zweiter Wert von noch(): die Zwischendatei gehört trotzdem noch diesem Vorgang, sonst schreibt gerade ein anderer hinein.
-- kaputt: Das Original ist beschädigt, es bleibt als «.defekt» liegen.
function M.datei(text, ziel, noch, sofort, kaputt)
  noch = noch or function() return true end
  if type(text) == "function" then text = text() end   -- fluege.lua gibt eine Funktion, siehe SP() in kern.lua
  if os and os.mkdir then pcall(os.mkdir, "daten") end
  local neu = ziel .. (sofort and ".sof" or ".neu")
  if not da(ziel) then for _, e in ipairs(M.ZWISCHEN) do
    local z = ziel .. e
    if da(z) and not da(ziel) then
      local t, f = liesDatei(z)
      if f == true then return false end             -- gerade nicht lesbar: nicht wegwerfen
      if ganzDa(t) then
        pcall(os.rename, z, ziel)
        if not da(ziel) then return false end
      else pcall(os.remove, z) end                   -- abgebrochen: gilt nicht
    end
  end end
  if not noch() then return nil end
  local ok, f = pcall(io.open, neu, "w")
  if not ok or not f then return false end
  local okw, r = pcall(f.write, f, text)
  pcall(f.close, f)
  if not (okw and r) or liesDatei(neu, #text) ~= text then
    local gilt, mein = noch()
    if gilt or mein then pcall(os.remove, neu) end
    if gilt then return false end
    return nil
  end
  local sof = ziel .. ".sof"
  if not sofort and da(sof) and noch() then        -- Rest eines früheren write: Er ist älter und würde sonst nach einem Stromausfall gelten
    pcall(os.remove, sof)
    if da(sof) and noch() then return false end      -- das Original bleibt, bis es geht
  end
  local alt = da(ziel)
  local gilt, mein = noch()
  if not gilt then if mein then pcall(os.remove, neu) end return nil end
  if alt and kaputt then pcall(os.remove, ziel .. ".defekt") pcall(os.rename, ziel, ziel .. ".defekt") end
  if alt and (not kaputt or da(ziel)) then pcall(os.remove, ziel) end
  if noch() or not da(ziel) then pcall(os.rename, neu, ziel) end   -- fehlt das Original jetzt, ist der ältere Stand besser als keiner
  gilt, mein = noch()
  if not gilt then
    if mein and da(ziel) then pcall(os.remove, neu) end
    return nil
  end
  return da(ziel) and not da(neu)
end

return M
