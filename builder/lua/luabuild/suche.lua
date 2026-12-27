-- Lua Studio V2: Sensoren automatisch zuweisen. Übernommen aus Electric 0.15.1 (suche.lua), dazu das Feld «rxNr».
-- Füllt nur leere Felder; was von Hand gesetzt ist, bleibt. Vorher wird jedes zugewiesene Telemetriefeld neu an
-- den Sensor der aktuellen Liste gebunden (gleiche AppID, Teilwert, Physical ID und Name); ohne Gegenstück wird es
-- frei und neu gesucht (0.3.1: nach «Alle Sensoren löschen» lieferten alte Verweise am Sender 0 und Alarm).
-- Stufe 1, Kennung: AppID + Teilwert -> Schlüssel (kennung.lua, gemeinsame Tabelle, nur während der Suche
--   geladen). Je Feld eine Rangfolge von Schlüsseln; der erste Schlüssel, zu dem es einen Sensor gibt, gewinnt.
--   Passen mehrere Sensoren (Instanzen, Physical IDs): zuerst der mit gültigem Wert, dann die niedrigste Instanz,
--   dann die niedrigste Physical ID. Dazu ein Hinweis «n Sensoren passen» im Menü.
-- Stufe 2, nur für Sensoren ohne Kennung (DIY 0x5xxx, berechnete, ELRS/CRSF): Name und Einheit als Rückfall.
-- Der Name allein ist kein Merkmal (gleichnamige Sensoren verschiedener Geräte).
-- Ethos begrenzt die Befehle je Aufruf («Max instructions count reached», am Sender mit 37 Sensoren, 20.11.2026):
-- Die Suche läuft darum in Schritten über mehrere wakeup-Aufrufe (Zustand in w.suchJob): je Aufruf höchstens
-- JE_AUFRUF Sensoren lesen bzw. eine Regel der Rückfallstufe. kennung.lua wird einmal nach Bereich indiziert
-- (je Sensor nur die Einträge seines 16er-Bereichs).
-- Rückgabe: nil = läuft noch (wieder aufrufen), sonst die Zahl der neu zugewiesenen Felder (fertig).
-- w.suchHinweis enthält je Feld den Hinweis (oder nichts).
local JE_AUFRUF = 10   -- Sensoren lesen je Aufruf
local JE_REGEL = 25    -- Sensoren je Aufruf in der Rückfallstufe

-- Rangfolge der Schlüssel je Feld. «kraftstoff» (0x0600) ist bei Betaflight/INAV verbrauchte mAh, sonst
-- Akku %: entschieden wird nach der Einheit des Sensors.
local RANG = {
  uGes = { "esc_u", "akku_u", "rb35_bat1_u", "bat1_u", "rb_bat1_u", "rb25_bat1_u", "sp_u", "d_akku_u" },
  zellen = { "zellen" },
  strom = { "esc_i", "strom", "rb35_bat1_i", "bat1_i", "rb_bat1_i", "sp_i", "rb25_i", "d_strom" },
  mah = { "esc_mah", "rb_bat1_mah", "kraftstoff_mah" },
  proz = { "kraftstoff_proz" },
  rpm = { "esc_rpm", "rpm" },
  temp = { "esc_temp", "sp_temp", "temp1" },
  bec = { "bec_u", "rx_batt", "rx_batt1", "bec2_u" },
  hoehe = { "hoehe", "rb35_hoehe", "gps_hoehe", "d_hoehe" },
  vario = { "vario", "rb35_vario", "d_vario" },
  speed = { "airspeed", "gps_speed" },
  rssi = { "rssi", "rx_rssi1", "d_rssi" },
  lq = { "rx_qualitaet" },
  rssi2 = { "rssi_b2" }, vfr = { "vfr" }, vfr2 = { "vfr_b2" }, rxvfr = { "rx_vfr" },   -- 0.10.0: zwei Bänder
  zellen3 = { "zellen" }, rx2 = { "vfr" }, rssiX = { "rssi" },   -- dritter Zellensensor, zweiter Empfänger im selben Band
  zellen2 = { "zellen" }, bec2 = { "rx_batt2", "rb35_bat2_u", "rb25_bat2_u", "rb_bat2_u", "rx_batt" },   -- zweiter Zellensensor (andere Physical ID), RxBatt 2, Akku 2 der RB, RxBatt des zweiten Empfängers
  gps = { "gps" }, gpsSat = { "gps_sat" }, gpsKurs = { "gps_kurs" }, trip = {},   -- nur mit einer GPS-Kachel; «Trip» hat keine Kennung
  rxNr = { "rx_nr" },                                -- Nummer des aktiven Empfängers
}
local BEC_AKKU = { "rx_batt", "rx_batt1", "bec_u", "bec2_u" }   -- eigener Empfängerakku: die Spannung am Empfänger vor jener des Reglers
local FOLGE = { "uGes", "zellen", "strom", "mah", "proz", "rpm", "temp", "bec", "hoehe", "vario", "speed", "rssi", "lq",
  "rssi2", "vfr", "vfr2", "rxvfr", "zellen2", "bec2", "rxNr", "zellen3", "rx2", "rssiX" }
local PFOLGE = { "gps", "gpsSat", "gpsKurs", "trip" }

-- Turbine (nur mit Turbinen-Layout, vor allen anderen Feldern; Rangfolge aus Jet 0.13). AppIDs von JetCat Slave 1, Xicoy
-- und SportECU gehören immer der Turbine. Allgemeine AppIDs (0x0500 Drehzahl, 0x0400 Temperatur …) nur von Physical ID
-- 0x1B; von einer anderen nur, wenn das Layout den passenden Wert von Motor oder Akku nicht zeigt (gemischte Modelle).
local TURBINE = { { 0x5001, 0x5001, nil, "jc_pumpe" }, { 0x5002, 0x5002, nil, "jc_strom" }, { 0x5004, 0x5004, nil, "jc_status" },
  { 0x5005, 0x5005, nil, "jc_ml" }, { 0x5006, 0x5006, nil, "jc_fluss" }, { 0x5007, 0x5007, nil, "jc_schub" }, { 0x500A, 0x500A, nil, "jc_welle" },
  { 0x500C, 0x500C, nil, "jc_egt" }, { 0x500D, 0x500D, nil, "jc_rpm" }, { 0x500E, 0x500E, nil, "jc_ecu" }, { 0x5010, 0x5010, nil, "jc_proz" },
  { 0x4400, 0x4400, nil, "xc_egt" }, { 0x4401, 0x4401, nil, "xc_rpm" }, { 0x4402, 0x4402, nil, "xc_gas" }, { 0x4403, 0x4403, nil, "xc_ecu" },
  { 0x4404, 0x4404, nil, "xc_pumpe" }, { 0x4405, 0x4405, nil, "xc_proz" }, { 0x4406, 0x4406, nil, "xc_status" }, { 0x0A10, 0x0A10, nil, "se_ml" } }
local TRANG = { tRpm = { "jc_rpm", "xc_rpm", "rpm" }, tEgt = { "jc_egt", "xc_egt", "temp1" }, tEcu = { "akku_u", "jc_ecu", "xc_ecu", "adc3" },
  tPumpe = { "jc_pumpe", "xc_pumpe", "adc4" }, tStatus = { "jc_status", "xc_status", "temp2" }, tMl = { "jc_ml", "se_ml", "kraftstoff_ml" },
  tProz = { "jc_proz", "xc_proz", "kraftstoff_proz" }, tFluss = { "jc_fluss" }, tSchub = { "jc_schub" }, tWelle = { "jc_welle" },
  tStrom = { "strom", "jc_strom" }, tGas = { "xc_gas" } }
local TFOLGE = { "tRpm", "tEgt", "tEcu", "tPumpe", "tStatus", "tMl", "tProz", "tFluss", "tSchub", "tWelle", "tStrom", "tGas" }
local PHYS_TURBINE = 0x1B
-- Verbrenner (aus Gas Engine ECU und Carb): Zylinder der Reihe nach, zuerst Gas Suite und AES II, dann Temp. 1/2 nach Physical ID
local GRANG = { rpm = { "gas_rpm", "aes_rpm1" }, ecuV = { "adc3" }, fluss = { "gas_fluss", "aes_fluss" } }
for i = 1, 8 do GRANG["kanal" .. i] = { "rb35_k" .. i .. "_i", "rb_k" .. i .. "_i" } end
local GFOLGE = { "rpm", "ecuV", "fluss", "kanal1", "kanal2", "kanal3", "kanal4", "kanal5", "kanal6", "kanal7", "kanal8" }
local ZYL = { gas_temp1 = 1, gas_temp2 = 2, aes_temp1 = 3, aes_temp2 = 4, aes_temp3 = 5, aes_temp4 = 6, aes_temp5 = 7, aes_temp6 = 8, aes_temp7 = 9, temp1 = 10, temp2 = 10 }
local GALLE = { "cht1", "cht2", "cht3", "cht4", "cht5", "druck", "ecuV", "impulse", "fluss", "kanal1", "kanal2", "kanal3", "kanal4", "kanal5", "kanal6", "kanal7", "kanal8" }
local GNAMEN = { { "druck", { "druck", "press" }, { "baro", "luft", "air" } } }
local HRPM = { "rpm", "esc_rpm" }          -- Heli: zuerst die Kopfdrehzahl, dann jene des Reglers
local HNAMEN = { { "rpm", { "headspeed", "head speed", "hspd" }, {} }, { "pid", { "pid prof", "pid_prof", "pidprof" }, {} }, { "rate", { "rate prof", "rate_prof", "rateprof", "rates prof" }, {} } }
-- allgemeiner Schlüssel -> Werte des Layouts, die ihn sonst brauchen; true = nie von einer anderen Physical ID
local KONKURRENZ = { rpm = { "rpm", "headSpeed" }, temp1 = { "escTemp" }, temp2 = true, strom = true, akku_u = { "packVoltage", "cellVoltage", "batteryPct", "power", "energy" },
  adc3 = {}, adc4 = {}, kraftstoff_proz = { "batteryPct", "usedMah" }, kraftstoff_ml = { "batteryPct", "usedMah" } }
local TNAMEN = { { "tEgt", { "egt" } }, { "tEcu", { "ecu" } }, { "tPumpe", { "pump" } }, { "tMl", { "fuel ml", "tank ml", "restfuel" } },
  { "tProz", { "fuel", "tank", "kraftstoff" } }, { "tWelle", { "shaft", "welle" } } }

-- Rückfall (Stufe 2): Namensteile, Ausschluss (ohne: für Namensteil und Einheit, ohneE: nur für die Einheit), Einheit
local REGELN = {
  { feld = "zellen", teile = { "cell", "zelle", "lipo", "flvs" }, ohne = { "rx" } },
  { feld = "uGes", teile = { "vfas", "volt", "spann", "vbat", "batt" }, ohne = { "rx", "adc", "cell", "zelle", "bec", "%" }, einheit = UNIT_VOLT },
  { feld = "strom", teile = { "curr", "strom", "amp" }, ohne = { "rx" }, einheit = UNIT_AMPERE },
  { feld = "mah", teile = { "consum", "mah", "verbrauch", "capa", "used" }, ohne = {}, einheit = UNIT_MILLIAMPERE_HOUR },
  { feld = "proz", teile = { "bat%", "batt%", "fuel", "charge", "remain", "akku %" }, ohne = { "rx", "lq", "rssi" } },
  { feld = "rpm", teile = { "rpm", "drehz", "headsp" }, ohne = {}, einheit = UNIT_RPM },
  { feld = "temp", teile = { "esc t", "esc_t", "temp esc", "regler" }, ohne = {} },
  { feld = "temp", teile = { "temp", "tmp" }, ohne = { "rx", "gps" }, einheit = UNIT_CELSIUS },
  { feld = "bec", teile = { "bec", "rxbt", "rx batt", "rx volt" }, ohne = {} },
  { feld = "hoehe", teile = { "alt", "höhe", "hoehe", "height" }, ohne = { "gps", "trip", "abst", "dist" }, einheit = UNIT_METER },
  { feld = "vario", teile = { "vspd", "vario", "vsi", "climb" }, ohne = {}, einheit = UNIT_METER_PER_SECOND },
  { feld = "speed", teile = { "speed", "gspd", "aspd" }, ohne = { "vspd", "head" }, einheit = UNIT_KILOMETER_PER_HOUR,
    ohneE = { "wind", "climb", "vario", "vsi", "vert" } },   -- über die Einheit allein: kein Wind, kein Steigen
  { feld = "rssi", teile = { "rssi", "1rss" }, ohne = {} },
  { feld = "lq", teile = { "link q", "rqly", "lq", "rx qual" }, ohne = {} },
  { feld = "trip", teile = { "trip" }, ohne = {}, gps = true },
  { feld = "gpsSat", teile = { "satel", "sats" }, ohne = {}, gps = true },
  { feld = "gpsKurs", teile = { "gps-k", "gps k", "course", "heading", "hdg", "cog" }, ohne = {}, gps = true },
  { feld = "gps", teile = { "gps" }, ohne = { "alt", "höhe", "hoehe", "ges", "spe", "spd", "zeit", "time", "date", "dist", "abst", "sat", "kurs", "clock", "fix", "dop", "course", "head", "hdg", "cog", "stat", "qual", "accu", "genau", "track", "num", "azi", "entf", "dist" }, gps = true },
}

local function gesperrte(w, modus)                   -- Feld -> true: diese Suche fasst es nicht an
  local z = {}
  if modus ~= "menue" then for f in pairs(w.leerF or {}) do z[f] = true end end
  if modus ~= "fehlt" and modus ~= "sort" then return z end
  local ja = loadfile("bedarf.lua")().felder(w, modus == "fehlt")
  if modus == "sort" then for f in pairs(w.selbst) do ja[f] = true end end   -- leere Felder nur, wenn das Layout sie braucht
  return setmetatable({}, { __index = function(_, f) return z[f] or not ja[f] end })
end

local function rufe(q, f)
  if type(q[f]) ~= "function" then return nil end
  local okf, v = pcall(q[f], q)
  if okf then return v end
  return nil
end

local function hat(name, teile)
  for _, m in ipairs(teile) do
    if name:find(m, 1, true) then return true end
  end
  return false
end

-- Fragt das Layout nach dem Empfängerakku? Beim Segler nur, wenn er direkt am Empfänger hängt (sonst ist das Feld der BEC).
local function akkuDirekt(w)
  local e = w.L.equipment
  if not (w.D.rxBattery or w.D.rxBatteryPct) then return false end
  if e.glider and not e.glider.free then return e.rxPack ~= nil and not e.rxPack.from end
  return not w.D.bec
end

local function mah(e) return e == UNIT_MILLIAMPERE_HOUR or UNIT_AMPERE_HOUR ~= nil and e == UNIT_AMPERE_HOUR end   -- Verbrauch, auch auf Ah gestellt
-- Passt die Art eines Schlüssels zur Einheit des Sensors? (nur für Sensoren ohne Teilwert)
local function passt(key, e)
  if e == nil then return false end
  if key:find("_u$") or key:find("batt") then return e == UNIT_VOLT end
  if key:find("_i$") or key:find("strom") then return e == UNIT_AMPERE end
  if key:find("mah") then return mah(e) end
  if key:find("rpm") then return e == UNIT_RPM end
  if key:find("temp") then return e == UNIT_CELSIUS end
  return false
end

local function hex(x)
  if type(x) ~= "number" or x ~= x or x < 0 or x > 65535 then return "?" end
  return string.format("%04X", math.floor(x))
end

-- Bereich einer AppID im Index: einzelne IDs unter 0x0100 und ab 0xF000, sonst der 16er-Block
local function bereich(id)
  if id < 0x0100 or id >= 0xF000 then return id end
  return id - id % 16
end

-- Neu verteilen (Härtetest 25.12.2026): Ethos findet Sensoren nacheinander. Was die Suche selbst eingetragen hat (w.selbst), sucht sie
-- darum neu, wenn später weitere dazukommen («sort», kern.lua: nie im Flug) oder bei «Sensoren suchen». Das Ergebnis ist dann dasselbe,
-- wie wenn alle von Anfang an da gewesen wären. Von Hand Gewähltes bleibt, auch die Empfangsquelle wechselt nie. Gerechnet wird mit einer
-- Kopie der Zuweisungen, damit unterwegs kein Wert verschwindet.
local BLEIBT = { rssi = true, rssi2 = true, vfr = true, vfr2 = true, rxvfr = true, lq = true, rx2 = true, rssiX = true, rxNr = true }
local function kopie(w, J)
  J.c, J.vor, J.war, J.nachId = {}, {}, {}, {}
  for f, q in pairs(w.cfg) do J.c[f], J.vor[f] = q, q end
end
-- Gerade selbst angelegt: steht vielleicht noch nicht in der Liste von Ethos
local function eigen(w, q) for _, x in pairs(w.angelegt or {}) do if x == q then return rufe(q, "name") ~= "---" end end return false end
local function freigeben(w, J, alle, ist)
  if J.modus ~= "sort" and J.modus ~= "menue" then return end
  for _, f in ipairs(alle) do                      -- fehlt ein gemerkter Sensor, geht es nur um ihn (Vertretung)
    if w.ersatz[f] or w.ids[f] and not ist[w.ids[f]] and not eigen(w, J.c[f]) then return end
  end
  local kopf = w.D.headSpeed ~= nil and w.gs ~= nil and J.c.kopf == nil   -- die Kopfdrehzahl zieht unten samt Teiler um
  if kopf and J.c.rpm ~= nil then                  -- steht dort die Drehzahl des Reglers, zieht nichts um
    local a, n = rufe(J.c.rpm, "appId"), rufe(J.c.rpm, "name")
    kopf = type(a) ~= "number" or a & 0xFFF0 == 0x0500 or type(n) == "string" and hat(n:lower(), HNAMEN[1][2])
  end
  for _, f in ipairs(alle) do
    if w.selbst[f] and J.c[f] ~= nil and not eigen(w, J.c[f]) and not BLEIBT[f] and not (kopf and f == "rpm") then
      J.war[f], J.c[f], J.neu = w.ids[f] or false, nil, true
    end
  end
end
-- Ergebnis übernehmen. Was inzwischen im Menü geändert wurde, geht vor. Ein Feld, das nichts Neues fand, behält seinen Sensor.
local function fertig(w, J)
  local n, weg, felder = 0, {}, { "kopf" }          -- «kopf» auch ohne Governor-Kachel
  for _, f in ipairs(J.alle or {}) do if f ~= "kopf" then felder[#felder + 1] = f end end
  -- Von Hand darf derselbe Sensor auch noch in ein zweites Feld: dem ersten nimmt ihn das nicht weg
  for _, f in ipairs(felder) do if J.c[f] ~= nil and (J.c[f] ~= J.vor[f] or w.selbst[f]) then weg[w.kennung(J.c[f]) or J.c[f]] = true end end
  for _, f in ipairs(felder) do
    local alt, x = J.vor[f], J.c[f]
    if x == nil and J.war[f] and not weg[J.war[f]] then x = alt weg[J.war[f]] = true end
    if w.cfg[f] == alt then
      local gleich = J.war[f] and x ~= nil and w.kennung(x) == J.war[f]
      if gleich and w.qAlt and w.qAlt[f] == alt then w.qAlt[f] = x end
      -- vertritt er nur einen von Hand gewählten (Kennung gemerkt, aber nicht selbst gefunden), bleibt das Feld eine Wahl von Hand
      if x ~= nil and (alt == nil or J.war[f] ~= nil) and not J.nachId[f] and (w.ids[f] == nil or w.selbst[f] or J.war[f]) then w.selbst[f] = true end
      if (x == nil) ~= (alt == nil) or x ~= nil and w.kennung(x) ~= w.kennung(alt) then n = n + 1 end
      if J.war[f] ~= nil and not gleich then w.ids[f], w.idVor[f] = nil, nil end   -- kern.lua merkt gleich den neuen
      w.cfg[f] = x
    end
  end
  for _, k in ipairs({ "kopfT", "teiler" }) do if J.c[k] ~= J.vor[k] then w.cfg[k] = J.c[k] end end
  return n
end

-- Start: Sensorliste holen, kennung.lua laden und indizieren (eine Liste von Einträgen je Bereich)
local function start(w)
  local J = { schritt = "lesen", i = 0, S = {}, nach = {}, n = 0, regel = 0, modus = w.suche, sperre = gesperrte(w, w.suche) }
  for f in pairs(w.ersatz) do J.sperre[f] = false end
  kopie(w, J)
  w.suchHinweis = {}
  if system.getSources and CATEGORY_TELEMETRY_SENSOR then
    local ok, liste = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
    if ok and type(liste) == "table" then J.liste = liste end
  end
  J.liste = J.liste or {}
  J.index, J.ki = {}, 0
  J.schritt = "index"                                -- 0.7.1: Index in Stücken (Befehlsgrenze wakeup, A2)
  return J
end

-- Schlüssel eines Sensors über den Index
local function schluessel(J, s)
  if type(s.id) ~= "number" or s.id ~= s.id or s.id < 0 or s.id > 65535 then return nil end
  local l = J.index[bereich(math.floor(s.id))]
  if l == nil then return nil end
  local erster = nil
  for _, k in ipairs(l) do
    if s.id >= k[1] and s.id <= k[2] then
      if type(s.teil) == "number" then
        if k[3] == nil or k[3] == s.teil then return k[4] end
      else
        -- Ohne Teilwert (gemessen 26.2: per Lua angelegte Sensoren liefern subId = nil): den Eintrag nehmen,
        -- dessen Art zur Einheit passt; sonst den ersten (Teilwert 0).
        erster = erster or k[4]
        if passt(k[4], s.einheit) then return k[4] end
      end
    end
  end
  return erster
end

-- Entscheid 10.12.2026 (Korrektur 3): Im Betrieb wechselt die Empfangsquelle nie. VFR/RX VFR (bzw. VFR 2. Band) darf
-- nur eingetragen werden, wenn kein RSSI-Feld belegt ist, wenn RSSI in dieser Suche eingetragen wurde (Einrichten),
-- oder bei «Suchen» (Menü), solange das RSSI von einer Suche stammt (Merker). Die Hintergrundsuche füllt VFR nie
-- neben ein belegtes RSSI; von Hand gewähltes RSSI (kein Merker) bleibt auch bei «Suchen».
local function vfrErlaubt(w, J, c, feld)
  local bit = (feld == "vfr" or feld == "rxvfr") and 1 or (feld == "vfr2" and 2 or 0)
  if bit == 0 then return true end
  local rs                                       -- je Band getrennt (bit 1: rssi, bit 2: rssi2; kein Rückfall aufs andere Feld)
  if bit == 1 then rs = c.rssi else rs = c.rssi2 end
  if rs == nil then return true end
  if (J.auto or 0) & bit ~= 0 then return true end
  if J.modus == "fehlt" then return true end       -- hier sind nur Felder von Werten frei, die gerade keine Quelle haben: nichts wechselt
  -- 2. Band: Das RSSI hat die Suche selbst eingetragen, sein VFR erschien nur später. Vor dem Flug darf es dazu, sonst fehlte es für immer.
  if J.modus == "auto" or J.modus == "sort" then return bit == 2 and not w.gezaehlt and (w.rssiAuto or 0) & 2 ~= 0 end
  return (w.rssiAuto or 0) & bit ~= 0
end

-- Segler mit Motor, Empfängerakku hinter einem BEC: Misst der einzige Zellensensor diesen Akku? Nur, wenn seine Zellenzahl dazu passt
-- und die Zellenzahl (Menü vor Layout) oder die Gesamtspannung des Antriebs nicht. Gleiche Spannung wie der Antrieb: Er misst den Antrieb.
local function amEmpfaenger(w, J, c, s)
  local e = w.L.equipment
  local rp, zahl, wahl = e.rxPack, e.cells or 0, w.cfg.zellenzahl or 0
  if not rp or rp.from ~= 2 or #J.nach.zellen > 1 or OPTION_CELL_COUNT == nil then return false end
  if wahl > 0 and not (e.onePack and e.cells) then zahl = wahl end
  local ok, n = pcall(s.q.value, s.q, { options = OPTION_CELL_COUNT })
  if not ok or n ~= rp.cells or zahl == n then return false end
  local u, summe = c.uGes and rufe(c.uGes, "value"), rufe(s.q, "value")
  if type(u) ~= "number" or type(summe) ~= "number" or summe < 1 then return zahl > 0 end
  if UNIT_MILLIVOLT ~= nil and rufe(c.uGes, "unit") == UNIT_MILLIVOLT then u = u / 1000 end
  if zahl > 0 then return math.abs(u - summe) > summe * 0.04 end
  return u > summe * 1.25
end

local function setze(J, c, feld, s, w)
  if c[feld] ~= nil or s.vergeben or J.sperre[feld] then return false end
  if w and not vfrErlaubt(w, J, c, feld) then return false end
  c[feld] = s.q
  s.vergeben = true
  J.n = J.n + 1
  -- Merker (Entscheid 10.12.2026): die Suche hat RSSI eingetragen; kommt später VFR, nimmt das Lua VFR (kern.lua)
  if feld == "rssi" then J.auto = (J.auto or 0) | 1 elseif feld == "rssi2" then J.auto = (J.auto or 0) | 2 end
  return true
end

-- Ausgebauter Sensor, der noch in der Liste steht: «Sensoren suchen» nimmt den ersten Schlüssel mit einem lebenden Sensor. Beim
-- Neuverteilen («sort») bleibt es dabei, solange der bisherige lebt; von selbst wechselt nichts (der Regler hat vielleicht nur noch
-- keinen Akku). Die Empfängerversorgung (RB, SP) ist kein Ersatz. nil = gewöhnliche Rangfolge
local function lebender(J, feld, rang)
  local ok = J.modus == "menue"
  for _, s in ipairs(J.modus == "sort" and J.war[feld] and J.S or {}) do ok = ok or s.ken == J.war[feld] and s.lebt end
  if not ok then return nil end
  for i, key in ipairs(rang) do
    -- Höhe und Vario der RB-35 sind vollwertig, und was schon zugewiesen ist und lebt, bleibt
    local stellt = i > 1 and (key:find("^rb") or key:find("^bat1") or key:find("^sp_")) and not key:find("hoehe$") and not key:find("vario$")
    for _, s in ipairs(J.nach[key] or {}) do
      if s.lebt and not s.vergeben and (not stellt or J.modus == "sort" and s.ken == J.war[feld]) then return key end
    end
  end
  return nil
end

-- Felder, in denen jetzt ein anderer Sensor sitzt als der gemerkte: nur Vertretung, die gemerkte Kennung bleibt (kern.lua)
local function vertreten(w, J)
  for _, f in ipairs(J.alle or {}) do
    local q, k = w.cfg[f], w.ids[f]
    w.ersatz[f] = q ~= nil and k ~= nil and w.kennung(q) ~= k or nil
  end
end

return function(w)
  local J = w.suchJob
  if J == nil then
    w.suchJob = start(w)
    return nil
  end
  local c = J.c

  if J.schritt == "index" then                       -- kennung.lua laden, dann je Aufruf höchstens 50 Einträge
    if J.K == nil then
      local okK, K = pcall(function() local f = loadfile("kennung.lua") return f and f() end)
      J.K = (okK and type(K) == "table") and K or {}
      return nil
    end
    local K = J.K
    if w.tu and not J.turb then
      J.turb = true
      for _, k in ipairs(TURBINE) do K[#K + 1] = k end
    end
    local bis = math.min(#K, J.ki + 50)
    for i = J.ki + 1, bis do
      local k = K[i]
      if type(k[1]) == "number" then
        local b = bereich(k[1])
        local l = J.index[b] or {}
        l[#l + 1] = k
        J.index[b] = l
      end
    end
    J.ki = bis
    if bis >= #K then J.K, J.schritt = nil, "lesen" end
    return nil
  end

  if J.schritt == "lesen" then                       -- je Aufruf höchstens JE_AUFRUF Sensoren
    local bis = math.min(#J.liste, J.i + JE_AUFRUF)
    for i = J.i + 1, bis do
      local q = J.liste[i]
      local name = rufe(q, "name")
      local s = { q = q, name = type(name) == "string" and string.lower(name) or "", roh = type(name) == "string" and name or "?",
        id = rufe(q, "appId"), teil = rufe(q, "subId"), phys = rufe(q, "physId"), einheit = rufe(q, "unit") }
      local wert = rufe(q, "value")
      s.ken = w.kennung(q)
      s.wert = type(wert) == "number" and wert == wert and wert ~= 0
      s.lebt = type(wert) == "number" and wert == wert and rufe(q, "state") ~= false   -- 0 gilt auch (Motor steht)
      s.lebt = wert ~= nil and rufe(q, "state") ~= false                 -- 0 ist auch ein Wert, ein stummer Sensor nicht
      s.key = schluessel(J, s)
      if s.key == "kraftstoff" then
        s.kraft = not mah(s.einheit)
        s.key = mah(s.einheit) and "kraftstoff_mah" or "kraftstoff_proz"
      end
      -- 0.10.0 (Issue #2): RSSI/VFR des zweiten Bands (TD 900 MHz = Band 1, LoRa = Band 2) über band() der Quelle
      -- (gemessen 26.2). Ohne band(): Reihenfolge, der zweite Sensor derselben Art ist das zweite Band.
      if s.key == "rssi" or s.key == "vfr" then
        local b = rufe(q, "band")
        J.zahl = J.zahl or {}
        J.zahl[s.key] = (J.zahl[s.key] or 0) + 1
        if (type(b) == "number" and b ~= 0) or (b == nil and J.zahl[s.key] > 1) then s.key = s.key .. "_b2" end
      end
      J.S[#J.S + 1] = s
      if s.key then
        local l = J.nach[s.key] or {}
        l[#l + 1] = s
        J.nach[s.key] = l
      end
    end
    J.i = bis
    if J.i >= #J.liste then J.schritt, J.index, J.liste = "kennung", nil, nil end
    return nil
  end

  if J.schritt == "kennung" then                     -- Stufe 1: Kennung mit Rangfolge (kleine Listen)
    -- Zuerst neu binden (siehe oben); Quellen ausserhalb der Telemetrie (Kanäle, Schalter) bleiben.
    -- mit Band: gleich benannte RSSI/VFR von 2,4 GHz und 900 MHz unterscheiden sich nur darin
    local function kenn(id, teil, phys, name, b)
      return tostring(id) .. ":" .. tostring(teil) .. ":" .. tostring(phys) .. ":" .. tostring(name) .. ":" .. tostring(b)
    end
    -- eben vom Lua angelegt: steht erst nach dem Neuladen des Modells in der Liste
    local da = {}
    for _, s in ipairs(J.S) do
      local k = kenn(s.id, s.teil, s.phys, s.roh, rufe(s.q, "band"))
      da[k] = da[k] or {}
      da[k][#da[k] + 1] = s                          -- zwei Module: gleiche Kennung bei beiden Empfängern
    end
    local alle = {}
    for _, l in ipairs({ FOLGE, w.tu and TFOLGE or {}, w.gs and GALLE or {}, w.he and { "pid", "rate", "kopf" } or w.D.headSpeed and { "kopf" } or {}, w.gp and PFOLGE or {} }) do for _, feld in ipairs(l) do alle[#alle + 1] = feld end end
    J.alle = alle
    -- Ist ein gemerkter Sensor zurück, den gerade ein anderer vertritt, werden alle Vertretungen neu verteilt
    local zurueck = false
    local ist = {}
    for _, s in ipairs(J.S) do if s.ken then ist[s.ken] = true end end
    for f in pairs(J.modus ~= "turb" and w.ersatz or {}) do zurueck = zurueck or ist[w.ids[f]] == true end
    for f in pairs(zurueck and w.ersatz or {}) do c[f] = nil end
    freigeben(w, J, alle, ist)
    for _, feld in ipairs(#J.S > 0 and alle or {}) do      -- ohne Sensorliste nichts leeren
      local q = c[feld]
      local kat = q ~= nil and rufe(q, "category") or nil
      if q ~= nil and (kat == nil or kat == CATEGORY_TELEMETRY_SENSOR or (CATEGORY_NONE ~= nil and kat == CATEGORY_NONE)) then
        local name = rufe(q, "name")
        local l = da[kenn(rufe(q, "appId"), rufe(q, "subId"), rufe(q, "physId"), type(name) == "string" and name or "?", rufe(q, "band"))] or {}
        -- Bei gleicher Kennung: dasselbe Objekt, sonst das erste freie. Doppelt belegen darf nur eine Wahl von Hand.
        local s, band, frei = nil, nil, nil
        local ken = #l > 1 and w.kennung(q) or nil     -- mit Band: 2,4 GHz und 900 MHz nie vertauschen
        for _, x in ipairs(l) do
          if x.q == q and (not x.vergeben or x.hand or not w.selbst[feld]) then s = x break end
          if not x.vergeben then
            if ken ~= nil and x.ken == ken then band = band or x end
            frei = frei or x
          end
        end
        s = s or band or frei or l[1]
        if s and (not s.vergeben or s.hand or not w.selbst[feld]) then
          -- derselbe Sensor, nur ein neues Objekt: Höchst-/Tiefstwerte bleiben (kern.lua vergleicht mit w.qAlt)
          if w.qAlt and w.qAlt[feld] == q then w.qAlt[feld] = s.q end
          c[feld], s.vergeben, s.hand = s.q, true, s.hand or not w.selbst[feld]
          s.turb = s.turb or feld:find("^t%u") ~= nil   -- eine Turbinen-Zuweisung nimmt sonst keine zweite Turbinen-Zeile
        elseif J.modus ~= "fehlt" and not eigen(w, q) then
          c[feld] = nil
        end
      end
    end
    -- Zuerst dieselben Sensoren wie vor dem Löschen, über die gemerkte Kennung (kern.lua), auch von Hand gewählte.
    -- leerF zählt hier nicht: Es gilt für alle Widgets des Modells, wer das Feld selbst geleert hat, hat keine Kennung mehr
    for _, feld in ipairs(alle) do
      local ken = c[feld] == nil and J.war[feld] == nil and w.ids and w.ids[feld]
      ken = ken and ist[ken] and ken
      local s = nil
      for _, x in ipairs(ken and J.S or {}) do
        -- von Hand darf derselbe Sensor in zwei Feldern stehen (Drehzahl und Kopfdrehzahl beim Verbrenner-Heli); ein freier geht vor
        if ken == x.ken and (not x.vergeben or s == nil and (x.hand or not w.selbst[feld])) then
          s = x
          if not x.vergeben then break end
        end
      end
      if s then
        c[feld], s.vergeben, s.turb, J.nachId[feld], J.n = s.q, true, feld:find("^t%u") ~= nil, true, J.n + 1
        if feld == "rssi" then J.auto = (J.auto or 0) | 1 elseif feld == "rssi2" then J.auto = (J.auto or 0) | 2 end
      end
    end
    -- Zwei Regler nie mischen: Es zählt, ob der Regler (Physical ID und Instanz) als Ganzes liefert, nicht das einzelne Feld.
    -- Sonst bleibt der bisherige für alle Felder, auch wenn er gerade schweigt; nur «Sensoren suchen» nimmt dann einen, der liefert.
    local belegt, regler, je, stamm = {}, {}, {}, nil
    for _, k in pairs(J.war) do if k then belegt[k] = true end end
    for _, s in ipairs(J.S) do
      if s.key and s.key:find("^esc_") then
        s.regler = (s.phys or 99) * 16 + (s.id or 0) % 16
        if s.wert and s.lebt then regler[s.regler] = true end
        if s.ken then je[s.ken] = s.regler end
      end
    end
    for _, f in ipairs({ "uGes", "strom", "mah", "rpm", "temp" }) do
      local k = J.war[f] or c[f] ~= nil and w.kennung(c[f])
      stamm = stamm or k and je[k] or nil
    end
    if stamm and (J.modus ~= "menue" or next(regler) == nil) then regler[stamm] = true end
    for _, s in ipairs(J.S) do if s.regler then s.wert = regler[s.regler] == true end end
    -- Zwei Akkus, beide angesteckt: Akku 1 ist die tiefere Physical ID, egal welcher zuerst kam. Passen verschiedene Zellenzahlen schon zum Builder, bleibt es.
    local A, n1, n2 = w.A or {}, #(w.zn or {}), #(w.zn2 or {})
    local passt = n1 ~= n2 and n1 > 0 and n2 > 0 and (A.zellen or A.zellen2) and (A.zellen or n1) == n1 and (A.zellen2 or n2) == n2
    local zwei = A.eigen2 and not passt
    local function vor(a, b, feld)
      local war = not (a.regler and b.regler) and J.war[feld]            -- gleich gut: der bisherige bleibt
      if zwei and a.wert and b.wert and feld:find("^zellen") then war = nil end
      -- «Sensoren suchen»: Ist der bisherige stumm, gewinnt ein lebender, den noch kein anderes Feld hat
      if war and J.modus == "menue" and a.lebt ~= b.lebt then
        local x, y = a, b
        if b.lebt then x, y = b, a end
        if y.ken == war and not belegt[x.ken] then return x == a end
      end
      if war and (a.ken == war) ~= (b.ken == war) then return a.ken == war end
      if a.wert ~= b.wert then return a.wert end                         -- (a) liefert gerade einen Wert
      if a.regler ~= b.regler and (a.regler == stamm or b.regler == stamm) then return a.regler == stamm end
      local ia, ib = (a.id or 0) % 16, (b.id or 0) % 16
      if ia ~= ib then return ia < ib end                                -- (b) niedrigste Instanz
      return (a.phys or 99) < (b.phys or 99)                             -- (c) niedrigste Physical ID
    end
    if w.tu then
      -- 0x0600: beim VSpeak-Converter ml, sonst Kraftstoff %. Ethos legt ihn immer mit «%» an, die Einheit sagt darum nichts. Es zählt die
      -- Wahl der ECU, bei «automatisch» Status 0x0410 und Akku 0x0900 ohne JetCat-Akku 0x0210 auf derselben Physical ID (ein FAS stört nicht).
      local h, tb = w.TURB.hersteller(w), w.L and w.L.equipment.turbine or {}
      if (w.cfg.hersteller or 0) == 0 and (tb.vspeak or 0) == 0 and (tb.maker or 0) == 0 then h = nil end   -- nur vermutet, nicht gewählt
      local function auf(key, s) for _, x in ipairs(J.nach[key] or {}) do if x.phys == s.phys then return true end end return false end
      for _, s in ipairs(J.S) do
        local vs = s.kraft and (h == 4 and (s.phys == PHYS_TURBINE or auf("temp2", s)) or auf("temp2", s) and auf("adc3", s) and not auf("akku_u", s))
        if vs and (s.einheit ~= UNIT_PERCENT or h == nil or h == 3 or h == 4) then
          if s.id % 16 == 0 then
            J.nach.kraftstoff_ml = J.nach.kraftstoff_ml or {}
            table.insert(J.nach.kraftstoff_ml, s)
            s.ml = true
          else s.turb, s.vergeben = true, true end         -- zweiter Wert «Thro»: meist Gas %, nur von Hand
        end
      end
      local function darf(s, key)
        local k = KONKURRENZ[key]
        if k == nil or s.phys == PHYS_TURBINE then return true end
        if k == true or key == "akku_u" and (J.nach.jc_ecu or J.nach.xc_ecu) then return false end   -- die ECU meldet ihren Akku selbst
        if key == "akku_u" and #J.nach.akku_u > 1 and s.phys ~= nil and c.tRpm ~= nil and rufe(c.tRpm, "physId") == s.phys then return true end   -- gleiches Gerät wie die Turbinendrehzahl
        for _, id in ipairs(k) do if w.L.values[id] then return false end end
        return not s.vergeben
      end
      for _, feld in ipairs(TFOLGE) do
        for _, nur in ipairs({ true, false }) do                         -- zuerst die Turbinen-ID, dann die übrigen
          for _, key in ipairs(c[feld] == nil and not J.sperre[feld] and TRANG[feld] or {}) do
            local beste, anz = nil, 0
            for _, s in ipairs(J.nach[key] or {}) do
              if not s.turb and darf(s, key) and not (nur and s.phys ~= PHYS_TURBINE) and not (key == "kraftstoff_proz" and s.ml) then
                anz = anz + 1
                if beste == nil or vor(s, beste, feld) then beste = s end
              end
            end
            if beste then
              c[feld], beste.vergeben, beste.turb, J.n = beste.q, true, true, J.n + 1
              if anz > 1 then w.suchHinweis[feld] = { anz, beste.roh, beste.phys, hex(beste.id) } end
              break
            end
          end
        end
      end
      for _, r in ipairs(TNAMEN) do                                      -- ohne Kennung: nach dem Namen
        for _, s in ipairs(c[r[1]] == nil and not J.sperre[r[1]] and J.S or {}) do
          if not s.key and not s.vergeben and hat(s.name, r[2]) and not hat(s.name, { "flow", "rx" }) then
            c[r[1]], s.vergeben, J.n = s.q, true, J.n + 1
            break
          end
        end
      end
    end
    if J.modus == "turb" then local n = fertig(w, J) w.suchJob = nil vertreten(w, J) return n end             -- nur die Turbine kam dazu: der Rest bleibt
    local function nimm(feld, s) c[feld], s.vergeben, J.n = s.q, true, J.n + 1 end
    if w.gs then
      local l, zyl = {}, (w.L.equipment.gas or {}).cylinders or 5
      local carb = (w.L.equipment.gas or {}).carb                        -- Vergaser: kein Steuergerät
      local ecu = {}                                                     -- SportECU, Hornet: 0x0410 vom selben Gerät (Physical ID) ist der Status, keine Temperatur
      for _, k in ipairs({ "adc3", "adc4" }) do for _, s in ipairs(not carb and J.nach[k] or {}) do ecu[s.phys or 99] = true end end
      for k in pairs(ZYL) do
        for _, s in ipairs(J.nach[k] or {}) do if not s.vergeben and not (k == "temp2" and ecu[s.phys or 99]) then l[#l + 1] = s end end
      end
      table.sort(l, function(a, b)
        if ZYL[a.key] ~= ZYL[b.key] then return ZYL[a.key] < ZYL[b.key] end
        if (a.phys or 99) ~= (b.phys or 99) then return (a.phys or 99) < (b.phys or 99) end
        return (a.id or 0) < (b.id or 0)
      end)
      for _, s in ipairs(J.S) do if not s.key and not s.vergeben and (s.einheit == UNIT_CELSIUS or UNIT_FAHRENHEIT ~= nil and s.einheit == UNIT_FAHRENHEIT) and hat(s.name, { "cht", "zyl", "cyl" }) then l[#l + 1] = s end end
      local n = 1
      for i = 1, zyl do
        local feld = "cht" .. i
        if c[feld] == nil and l[n] then             -- zeigt das Layout diesen Zylinder nicht, bleibt sein Sensor übrig und rückt nicht nach
          if not J.sperre[feld] then nimm(feld, l[n]) end
          n = n + 1
        end
      end
      for _, feld in ipairs(GFOLGE) do
        for _, key in ipairs(c[feld] == nil and not J.sperre[feld] and not (carb and feld == "ecuV") and GRANG[feld] or {}) do
          local beste = nil
          for _, s in ipairs(J.nach[key] or {}) do if not s.vergeben and (beste == nil or vor(s, beste, feld)) then beste = s end end
          if beste then nimm(feld, beste) break end
        end
      end
      for _, s in ipairs(c.impulse == nil and not J.sperre.impulse and J.S or {}) do if s.id == 0x5102 and not s.vergeben then nimm("impulse", s) break end end
    end
    -- Heli mit Verbrenner: neben der Motordrehzahl (oben) die Kopfdrehzahl, zuerst nach dem Namen
    local kopf = w.D.headSpeed ~= nil and w.gs ~= nil
    if kopf and c.kopf == nil and not J.sperre.kopf then
      local mot = nil
      -- Der Verbrenner kam später dazu: bisher stand die Kopfdrehzahl im Feld «Drehzahl». Sie zieht um, der Motor bekommt seine eigene.
      for _, k in ipairs(GRANG.rpm) do for _, x in ipairs(mot == nil and J.nach[k] or {}) do if not x.vergeben then mot = x break end end end
      for _, x in ipairs(mot and c.rpm ~= nil and J.S or {}) do
        if x.q == c.rpm and (x.key == "rpm" or hat(x.name, HNAMEN[1][2])) then
          c.kopf, c.rpm, mot.vergeben, J.n = x.q, mot.q, true, J.n + 2
          w.ids.rpm, w.ids.kopf, w.idVor.rpm, w.idVor.kopf, w.ersatz.rpm, w.ersatz.kopf = nil, nil, nil, nil, nil, nil   -- wird gleich neu gemerkt
          c.kopfT, c.teiler = c.teiler, 1          -- der Teiler gehört zur Kopfdrehzahl
          break
        end
      end
      -- Zeigt das Layout nur noch die Kopfdrehzahl und gibt es nur einen Drehzahlsensor, zieht er ebenfalls um, wie beim ersten Einrichten
      local x = mot == nil and w.D.rpm == nil and w.selbst.rpm and #(J.nach.rpm or {}) == 1 and J.nach.rpm[1]
      if x and x.q == c.rpm then
        c.kopf, c.rpm, J.n = x.q, nil, J.n + 1
        w.ids.rpm, w.ids.kopf, w.idVor.rpm, w.idVor.kopf, w.ersatz.rpm, w.ersatz.kopf = nil, nil, nil, nil, nil, nil
        c.kopfT, c.teiler = c.teiler, 1
      end
    end
    if kopf and c.kopf == nil and not J.sperre.kopf then
      local beste = nil
      for _, s in ipairs(J.S) do if not s.vergeben and hat(s.name, HNAMEN[1][2]) then beste = s break end end
      for _, s in ipairs(beste == nil and J.nach.rpm or {}) do if not s.vergeben and (beste == nil or vor(s, beste, "kopf")) then beste = s end end
      if beste then nimm("kopf", beste) end
    end
    local heli = w.he or w.L.equipment.heli or w.D.headSpeed   -- heli.lua ist nur mit Governor, Armed oder Profil geladen
    local namen = {}
    for _, l in ipairs({ w.gs and GNAMEN or {}, heli and HNAMEN or {} }) do for _, r in ipairs(l) do namen[#namen + 1] = r end end
    for _, r in ipairs(namen) do
      for _, s in ipairs(c[r[1]] == nil and not J.sperre[r[1]] and not (kopf and r[1] == "rpm") and J.S or {}) do
        if not s.key and not s.vergeben and hat(s.name, r[2]) and not hat(s.name, r[3]) then nimm(r[1], s) break end
      end
    end
    local folge = {}
    for _, l in ipairs({ FOLGE, w.gp and PFOLGE or {} }) do for _, f in ipairs(l) do folge[#folge + 1] = f end end
    for _, feld in ipairs(folge) do
      if c[feld] == nil and not J.sperre[feld] then
        local rang = heli and not kopf and feld == "rpm" and HRPM or feld == "bec" and akkuDirekt(w) and BEC_AKKU or RANG[feld]
        local nur = lebender(J, feld, rang)
        for _, key in ipairs(nur and { nur } or rang) do
          local beste, anz = nil, 0
          -- derselbe Sensor doppelt in der Liste: gleiche Physical ID und gleiche AppID (an zwei Empfängern darf die Physical ID gleich sein)
          local function doppelt(s, q) return q ~= nil and s.phys == rufe(q, "physId") and s.id == rufe(q, "appId") end
          for _, s in ipairs(J.nach[key] or {}) do
            if not s.vergeben and not (feld == "zellen2" and (c.zellen == nil and not amEmpfaenger(w, J, c, s) or doppelt(s, c.zellen)))
              and not (feld == "zellen" and amEmpfaenger(w, J, c, s)) and not (feld == "bec2" and key == "rx_batt" and (c.bec == nil or rufe(c.bec, "appId") ~= s.id))
              and not (feld == "zellen3" and (c.zellen2 == nil or doppelt(s, c.zellen) or doppelt(s, c.zellen2))) and not (feld == "rx2" and c.vfr == nil) and not (feld == "rssiX" and c.rssi == nil) then
              anz = anz + 1
              if beste == nil or vor(s, beste, feld) then beste = s end
            end
          end
          if beste then
            if setze(J, c, feld, beste, w) and anz > 1 then
              local h = { anz, beste.roh, beste.phys, hex(beste.id) }
              -- 0.14.0: Menütext schon hier (configure < 10'000 mit Kopfleiste); gleich wie menue.lua
              local ph, passt = h[3], w.T and w.T.mPasst
              if passt then
                local px = (type(ph) == "number" and ph == ph and ph >= 0 and ph <= 65535) and string.format("%02X", math.floor(ph)) or "?"
                h[5] = string.format(passt, tostring(h[1]), tostring(h[2]) .. " P" .. px .. "/" .. tostring(h[4]))
              end
              w.suchHinweis[feld] = h
            end
            break
          end
        end
      end
    end
    J.schritt, J.nach = "rueckfall", nil
    return nil
  end

  -- Stufe 2: Regel für Regel (erst alle Namensteile, dann alle Einheiten), je Aufruf höchstens JE_REGEL Sensoren,
  -- nur Sensoren ohne Kennung
  if J.regel == 0 then J.regel, J.pos = 1, 0 end
  local nr = J.regel
  if nr <= 2 * #REGELN then
    local r = REGELN[nr <= #REGELN and nr or nr - #REGELN]
    local nachName = nr <= #REGELN
    local fertig = c[r.feld] ~= nil or J.sperre[r.feld] or (not nachName and r.einheit == nil) or r.gps and not w.gp
    if not fertig then
      local bis = math.min(#J.S, J.pos + JE_REGEL)
      for k = J.pos + 1, bis do
        local s = J.S[k]
        if not s.key and not s.vergeben and not hat(s.name, r.ohne) and not (r.feld == "proz" and mah(s.einheit))
          and ((nachName and hat(s.name, r.teile)) or ((not nachName) and s.einheit == r.einheit and not hat(s.name, r.ohneE or {}))) then
          setze(J, c, r.feld, s)
          fertig = true
          break
        end
      end
      J.pos = bis
      if J.pos >= #J.S then fertig = true end
    end
    if fertig then J.regel, J.pos = nr + 1, 0 end
    if J.regel <= 2 * #REGELN then return nil end
  end
  -- ELRS/Crossfire: «Rx Batt» ohne Kennung mit mehr als 9 V ist kein BEC, sondern der Antriebsakku, wenn es sonst keine Spannung gibt
  for _, s in ipairs(c.uGes == nil and c.zellen == nil and not J.sperre.uGes and J.S or {}) do
    local bec = s.q == c.bec and (J.vor.bec == nil or w.selbst.bec)
    if not s.key and (bec or not s.vergeben) and hat(s.name, { "rxbt", "rx batt", "rx volt" })
      and ((tonumber(rufe(s.q, "value")) or 0) > 9 or s.q == J.vor.uGes or s.ken and s.ken == J.war.uGes) then
      if bec then c.bec, J.war.bec = nil, J.war.bec or w.ids.bec end
      c.uGes, s.vergeben, J.n = s.q, true, J.n + 1
      break
    end
  end
  local n = fertig(w, J)
  w.suchJob = nil
  vertreten(w, J)
  if J.auto then w.rssiAuto, w.dateiOffen = (w.rssiAuto or 0) | J.auto, true end   -- Merker in der Datei (FORMAT 5)
  return n
end
