-- Lua Studio V2: Turbine. Übernommen aus Jet 0.13 (kern.lua): Rahmen von JetCat, Xicoy und SportECU selbst lesen, Hersteller
-- erkennen, Statuscode in Text und Zustand wandeln, Kraftstoff aus ml und Tank rechnen, Laufzeit zählen.
-- Nur geladen, wenn das Layout einen Turbinenwert zeigt. Ethos legt für 0x5000–0x53FF, 0x4400–0x4406 und 0x0A10 keine
-- Sensoren an, und per Lua angelegte Sensoren bekommen am Sender keine Funkwerte: darum werden die Rahmen hier gelesen
-- (sport.getSensor + popFrame) und in vorhandene Sensoren dieser Kennung geschrieben.
local M = {}
local floor, max, min = math.floor, math.max, math.min
local GILT_S = 5         -- s: so lange gilt ein Wert der ECU ohne neue Daten
local STEHT_RPM = 1000   -- U/min: darunter steht die Turbine
local KUEHL_S = 120      -- s Stillstand nach dem Lauf, bis Drehen wieder als Start gilt: der Anlasser kühlt in Stössen
local LAUF_S = 30        -- s: ab dann zählt ein Lauf
local MAX_RAHMEN = 16    -- je Weckruf über alle Leser
local DIAG_N = 68        -- Kennungen für «Sensoren anlegen»: vier JetCat mit je 17 Parametern
M.WERTE = { "turbineRpm", "shaftRpm", "egt", "fuelPct", "fuelMl", "fuelFlow", "pump", "thrust", "ecuBattery", "ecuCurrent", "engineTime",
  "turbineState", "turbineRuns" }
-- Turbinenwerte, die ein Motor ohne Turbine auch hat: allein machen sie das Layout nicht zum Turbinen-Layout
local AUCH = { fuelPct = true, fuelMl = true, fuelFlow = true, ecuBattery = true, engineTime = true }
local BEREICH = { rpm = { 0, 400000 }, egt = { -60, 1300 }, ecu = { 0, 40 }, pumpe = { 0, 40 }, status = { -200, 200 }, ml = { 0, 100000 },
  proz = { 0, 100 }, fluss = { 0, 50000 }, schub = { 0, 10000 }, hoehe = { -1000, 20000 }, speed = { 0, 1500 }, welle = { 0, 400000 },
  strom = { -50, 500 }, strom2 = { -50, 500 }, soll = { 0, 400000 }, gas = { 0, 100 } }
local LESER = { { 0x5000, 0x53FF }, { 0x4400, 0x440F }, { 0x0A10, 0x0A1F } }
-- JetCat: Parameter (AppID mod 0x100) -> Feld, Teiler
local JC = { [0x00] = { "hoehe", 1 }, [0x01] = { "pumpe", 100 }, [0x02] = { "strom", 100 }, [0x04] = { "status", 1 }, [0x05] = { "ml", 1 },
  [0x06] = { "fluss", 1 }, [0x07] = { "schub", 10 }, [0x08] = { "soll", 1 }, [0x09] = { "speed", 1 }, [0x0A] = { "welle", 1 }, [0x0C] = { "egt", 1 },
  [0x0D] = { "rpm", 1 }, [0x0E] = { "ecu", 100 }, [0x0F] = { "strom2", 10 }, [0x10] = { "proz", 1 } }
local XC = { [0x4400] = { "egt", 1 }, [0x4401] = { "rpm", 1 }, [0x4402] = { "gas", 1 }, [0x4403] = { "ecu", 10 }, [0x4404] = { "pumpe", 10 },
  [0x4405] = { "proz", 1 }, [0x4406] = { "status", 1 } }
local PHYS_JC = { 0x1B, 0x0D, 0x14, 0x07 }       -- JetCat Slave 1–4
-- Feld -> Sensorfeld in w.cfg
local FELD = { rpm = "tRpm", welle = "tWelle", egt = "tEgt", ecu = "tEcu", pumpe = "tPumpe", status = "tStatus", ml = "tMl", proz = "tProz",
  fluss = "tFluss", schub = "tSchub", strom = "tStrom", gas = "tGas" }
M.FELD = FELD
local VS_TAB = { 3, 4, 5, 6, 7, 8, 1 }           -- Statustabelle hinter dem VSpeak-Converter: Kingtech … JetCat
local VS_ART = { 2, 0, 2, 2, 1, 2, 1 }           -- Kraftstoff ml: 1 Rest, 2 verbraucht, 0 unklar
local SAMMEL = { [1] = -40, [3] = -20 }          -- Sammelalarme (nur 2 s): der vorige Code bleibt stehen
M.NAMEN = { "JetCat", "Xicoy", "SportECU", "VSpeak-Converter" }
M.VS_NAMEN = { "Kingtech", "Swiwin", "PBS", "evoJet", "Hornet/Behotec", "Jakadofsky", "JetCat" }

local function gut(v) if type(v) ~= "number" or v ~= v or v > 1e7 or v < -1e7 then return nil end return v end
local function rufe(q, f)
  if q == nil or type(q[f]) ~= "function" then return nil end
  local ok, v = pcall(q[f], q)
  if ok then return v end
  return nil
end
local function imBereich(k, x)
  local b = BEREICH[k]
  if x == nil or (b and (x < b[1] or x > b[2])) then return nil end
  return x
end

-- Turbine im Modell oder Turbinenwerte im Layout? Beim Jet zählt sie die Flüge, auch wenn keine Kachel sie zeigt.
function M.braucht(L)
  if L.equipment.turbine then return true end
  for _, id in ipairs(M.WERTE) do if L.values[id] and not AUCH[id] then return true end end
  return false
end
function M.neu() return { R = { {}, {}, {}, {} }, n = 1, leser = {}, diag = {}, nDiag = 0, st = {}, zeit = 0, tb = { {}, {}, {}, {} }, ids = {} } end

-- Angabe am Sender (Menü) vor jener des Studios. Rückgabe: Hersteller 1 JetCat, 2 Xicoy, 3 SportECU, 4 VSpeak, 5 von Hand
-- (nil = noch nicht erkannt), ECU hinter dem VSpeak-Converter
function M.hersteller(w)
  local c, e, t = w.cfg.hersteller or 0, w.L and w.L.equipment.turbine or {}, w.tu
  if c == 0 then
    if (e.vspeak or 0) > 0 then return 4, e.vspeak end
    if (e.maker or 0) > 0 then return e.maker end
  elseif c >= 2 and c <= 4 then return c - 1
  elseif c >= 5 and c <= 11 then return 4, c - 4
  elseif c == 12 then return 5
  elseif c == 13 then return 3, nil, true end
  return t and t.erkannt
end
local function tabelle(w)
  local h, vs, hornet = M.hersteller(w)
  if h == 1 or h == 2 then return h end
  if h == 3 then return hornet and 7 or nil end
  if h == 4 then return VS_TAB[vs or 0] end
  return nil
end
local function kraftArt(w)
  local a = w.cfg.kraftArt or 0
  if a > 0 then return a end
  local h, vs = M.hersteller(w)
  if h == 1 or h == 3 or h == 5 then return 1 end
  if h == 4 then
    a = VS_ART[vs or 0]
    if a and a > 0 then return a end
  end
  return nil
end

-- Hersteller aus den AppIDs der zugewiesenen Sensoren, solange kein Rahmen kam. Der letzte erkannte bleibt.
local function erkennen(w)
  local t, ids = w.tu, {}
  if t.rahmen then t.erkannt = t.rahmen return end
  for _, k in pairs(FELD) do
    local a = gut(rufe(w.cfg[k], "appId"))
    if a then ids[floor(a)] = true end
  end
  local jc, e = ids[0x0210] and ids[0x0500], nil
  for id in pairs(ids) do
    if id >= 0x5000 and id <= 0x53FF then jc = true end
    if id >= 0x4400 and id <= 0x4406 then e = 2 end
  end
  if jc then e = 1 elseif e then e = 2
  elseif ids[0x0A10] then e = 3
  elseif ids[0x0410] and ids[0x0600] then e = 4
  elseif ids[0x0410] and ids[0x0900] then e = 3 end
  t.erkannt = e or t.erkannt
end

-- Letzter Rahmen je AppID und Physical ID, für «Sensoren anlegen»:
-- { Physical ID, Zeit, glaubhaft?, AppID, Anzahl glaubhafte, Zeit des letzten glaubhaften }
local function merken(t, a, p, now, ok)
  local k = a * 64 + (p or 63)
  local e = t.diag[k]
  if e == nil then
    if t.nDiag >= DIAG_N then return end
    e = { p, now, ok, a, 0, 0 }
    t.diag[k], t.nDiag = e, t.nDiag + 1
  end
  e[2], e[3] = now, ok
  if ok then e[5], e[6] = e[5] + 1, now end
end

-- Xicoy: jede Physical ID ist eine Turbine, die kleinste ist Turbine 1 (gleich nach jedem Einschalten)
local function xicoyNr(t, p)
  local ids, n = t.ids, 1
  while ids[n] and ids[n] < p do n = n + 1 end
  if ids[n] == p then return n end
  if #ids >= #t.R then return #t.R end
  table.insert(ids, n, p)
  if #ids > 1 then                                 -- neue Turbine einreihen, die hinteren rücken nach
    table.insert(t.R, n, table.remove(t.R)) table.insert(t.tb, n, table.remove(t.tb))
    t.n = #ids
  end
  return n
end

-- S.Port-Rahmen lesen, abwechselnd je Leser einer. Auch ohne offene Seite nötig, sonst sind die Werte alt.
function M.rahmen(w, now)
  if sport == nil or sport.getSensor == nil then return end
  local t = w.tu
  local L = t.leser
  if now - (t.tLeser or -100) >= 5 then            -- fehlende Leser alle 5 s neu versuchen
    t.tLeser = now
    for i, b in ipairs(LESER) do
      if L[i] == nil then
        local ok, se = pcall(sport.getSensor, { appIdStart = b[1], appIdEnd = b[2] })
        if ok and se then L[i] = se end
      end
    end
  end
  local gelesen, leer, i = 0, 0, t.leserNr or 1
  while gelesen < MAX_RAHMEN and leer < #LESER do
    i = i % #LESER + 1
    local f = nil
    if L[i] then
      local ok, fr = pcall(L[i].popFrame, L[i])
      if ok then f = fr end
    end
    if not f then leer = leer + 1
    else
      leer, gelesen = 0, gelesen + 1
      local a, x, p = gut(rufe(f, "appId")), rufe(f, "value"), gut(rufe(f, "physId"))
      if type(x) == "number" and x >= 0x80000000 and x <= 0xFFFFFFFF then x = x - 0x100000000 end   -- Statuscodes sind negativ
      x = gut(x)
      p = p and floor(p) % 32 or nil
      if a and x then
        a = floor(a)
        local e, nr, herst, soll = nil, 1, nil, 0x1B
        if a >= 0x5000 and a <= 0x53FF then
          e, nr, herst = JC[a % 0x100], (a - 0x5000) // 0x100 + 1, 1
          soll = PHYS_JC[nr]
        elseif XC[a] then e, herst, soll = XC[a], 2, p      -- Xicoy von jeder ID (TeleX 0x1B, direkt am HubPro 0x0B)
        elseif a == 0x0A10 then e, herst = { "ml", 1 }, 3 end
        local ok = false
        if e and (p == nil or p == soll) then
          local wert = imBereich(e[1], x / e[2])
          if wert ~= nil then
            if herst < 3 then                      -- andere Marke, die bisherige schweigt seit 5 s: ihre Werte gelten nicht mehr
              if t.marke and t.marke ~= herst and now - t.tMarke > 5 then t.marke, t.n, t.ids = herst, 1, {} for k = 1, #t.R do t.R[k] = {} end end
              t.marke = t.marke or herst
              if t.marke == herst then t.tMarke = now end
              if herst == 2 and t.marke == 2 and p then nr = xicoyNr(t, p) end
            end
            local r = t.R[nr]
            r[e[1]], r[e[1] .. "_t"] = wert, now
            if nr > t.n then t.n = nr end
            t.rahmen, ok = herst, true
          end
        end
        merken(t, a, p, now, ok)
        local k = a * 64 + (p or 63)
        local q = ok and t.sensoren and (t.sensoren[k] or (t.diag[a * 64 + 0x1B] == nil and t.sensoren[a * 64 + 0x1B]))
        if q then                                  -- höchstens einmal je Sekunde in den Ethos-Sensor schreiben
          t.tSchreib = t.tSchreib or {}
          if now - (t.tSchreib[k] or -9) >= 1 then
            t.tSchreib[k] = now
            pcall(q.rawValue or q.value, q, x)
          end
        end
      end
    end
  end
  t.leserNr = i
end

-- Statuscode -> Text, Zustand (1 aus, 2 Start, 3 läuft, 4 Fehler), Ansage
local function statusText(w, tab, code)
  if tab == nil or code == nil then return nil end
  local t, k = w.tu, tab * 1000 + code
  local e = t.st[k]
  if e == nil then
    local f = loadfile("status.lua")
    local ok, a, g, s = pcall(f and f() or error, tab, code, w.de and 1 or 2)
    e = ok and { a or false, g or false, s or false } or { false, false, false }
    t.st[k] = e
    f = nil
    collectgarbage()
  end
  return e[1] or nil, e[2] or nil, e[3] or nil
end
local PAUSE_ECU_S = 60                           -- s ohne Telemetrie
local function zustand(w, b, roh, tab, now)
  local code = roh and floor(roh + 0.5) or nil
  if code ~= nil and tab and SAMMEL[tab] == code then code = b.code end
  b.code = code
  b.text, b.g, b.ansage = statusText(w, tab, code)
  if b.g == nil and b.rpm then                     -- ohne bekannten Status zählt die Drehzahl
    local leer = (w.cfg.leerlauf or 0) > 0 and w.cfg.leerlauf or 10000
    -- lief: Zeit der letzten Drehung nach einem Lauf. Zum Abkühlen dreht sie weiter, auch in Stössen: das ist kein neuer Start
    if b.rpm >= leer or b.lief and b.rpm >= STEHT_RPM then b.lief = now elseif b.lief and now - b.lief > KUEHL_S then b.lief = nil end
    b.g = b.rpm >= leer and 3 or b.rpm < STEHT_RPM and 1 or not b.lief and 2 or b.rpm >= leer * 0.6 and 3 or 1
  end
  if b.text == nil and code ~= nil then b.text = "Code " .. code end
end

-- Rest in %, bei dem die ECU selbst steht. Eine ECU, die den Rest zählt, zählt nur bis 0; nil = zählt den Verbrauch oder sendet nichts
function M.stand(w)
  local t, art = w.tu, kraftArt(w)
  local tank = (w.cfg.tank or 0) > 0 and w.cfg.tank or w.L.equipment.tank or 0
  if art == 1 and t.rohMl and tank > 0 then return min(100, t.rohMl / tank * 100) end
  return t.rohPz
end
-- Knopf «Tank voll»; false = die ECU sendet keinen Kraftstoff
function M.voll(w)
  local t, d = w.tu, w.dauer
  if t.rohMl == nil and t.rohPz == nil then return false end
  local art = kraftArt(w)
  if art == nil and t.rohPz == nil then return false, M.hersteller(w) and "art" or "marke" end
  if t.rohPz == nil and (w.cfg.tank or 0) <= 0 and (w.L.equipment.tank or 0) <= 0 then return false, "groesse" end   -- voll ist unbekannt
  local p = M.stand(w)
  if p and p <= 10 then return false, "ecu" end
  if t.rohMl then d.tankMl = floor(t.rohMl + 0.5) + 1 end
  if t.rohPz then d.tankPz = floor(t.rohPz + 0.5) + 1 end
  for n = 2, t.n do
    local b = t.tb[n]
    if b.rohMl then d["tankMl" .. n] = floor(b.rohMl + 0.5) + 1 end
    if b.rohPz then d["tankPz" .. n] = floor(b.rohPz + 0.5) + 1 end
  end
  t.fl = nil
  for _, id in ipairs({ "fuelMl", "fuelPct" }) do local e = w.D[id] if e then e.m, e.n, e.summe = {}, 0, 0 end end
  return true
end

-- Lief beim letzten Sichern noch eine Turbine, und die Funke war nur kurz aus? Dann ist ein Fehlerstatus gleich nach dem Einschalten neu.
local function liefEben(w)
  if w.gezaehlt then return false end
  local f, d, ok, u = w.fl and w.fl.fort, w.dauer, pcall(os.time)
  if not ok or type(u) ~= "number" then return false end
  if w.fl then return f and (f.k or 0) > 0 and f.t ~= nil and u >= f.t and u - f.t <= 180 or false end
  return not w.fortDa and (d.flA or 0) > 0 and d.flU ~= nil and (floor(u) - d.flU) % 1000000 <= 180
end

-- Alle Turbinenwerte. s(feld) liest ein Sensorfeld geprüft und umgerechnet, setze(id, x) legt den Wert ab.
function M.lesen(w, now, dt, s, setze)
  local t, c = w.tu, w.cfg
  local tele, D = w.tele, w.D
  M.rahmen(w, now)
  if now - (t.tErk or -9) >= 2 then t.tErk = now erkennen(w) end
  local v = {}
  -- Kam der Wert schon als Rahmen, gilt danach kein Sensor mehr als Ersatz (sonst springt er): Ausfall = Strich
  local function hol(r, k)
    local z = r[k .. "_t"]
    if z == nil then return nil, false end
    return tele and now - z <= GILT_S and r[k] or nil, true
  end
  for k, feld in pairs(FELD) do
    local x, da = hol(t.R[1], k)
    if not da and k == "strom" then x, da = hol(t.R[1], "strom2") end   -- 0x0F gilt nur, solange 0x02 nie kam
    if not da then
      x = imBereich(k, s(feld))
      -- selbst angelegter Sensor, in den noch kein Rahmen geschrieben wurde: seine 0 ist kein Messwert
      if x == 0 then
        local a = rufe(c[feld], "appId")
        if type(a) == "number" and (a >= 0x4400 and a <= 0x4406 or a >= 0x5000 and a <= 0x53FF) then x = nil end
      end
    end
    v[k] = x
  end
  local f = max(1, c.rpmMal or 1)
  if v.rpm then v.rpm = v.rpm * f end
  if v.welle then v.welle = v.welle * f end
  -- «Tank voll» am Sender: ab dem Stand von damals zählen. Setzt die ECU selbst zurück (Wert springt zur vollen Seite), gilt wieder sie.
  -- dauer.tankMl und tankPz: Stand + 1, 0 = nicht gesetzt
  local d, art0 = w.dauer, kraftArt(w)
  t.rohMl, t.rohPz = v.ml, v.proz
  for n = 2, t.n do t.tb[n].rohMl, t.tb[n].rohPz = hol(t.R[n], "ml"), hol(t.R[n], "proz") end
  if v.ml and (d.tankMl or 0) > 0 and art0 then
    local n = d.tankMl - 1
    local neu = (art0 == 2 and v.ml < n - 5) or (art0 == 1 and v.ml > n + 50)
    t.tNeuMl = neu and (t.tNeuMl or now) or nil    -- erst nach 3 s: ein einzelner Ausreisser löscht «Tank voll» nicht
    if neu then if now - t.tNeuMl >= 3 then d.tankMl, w.dateiOffen = 0, true else v.ml = nil end
    elseif art0 == 2 then v.ml = max(0, v.ml - n)
    else
      local g = (c.tank or 0) > 0 and c.tank or (w.L.equipment.tank or 0) > 0 and w.L.equipment.tank or n
      v.ml = v.ml <= g / 100 and 0 or max(0, g - max(0, n - v.ml))   -- die ECU ist bei 0: weiter zählt sie nicht, also leer melden
    end
  end
  if v.proz and (d.tankPz or 0) > 0 then
    local neuPz = v.proz > d.tankPz + 2
    t.tNeuPz = neuPz and (t.tNeuPz or now) or nil
    if neuPz and now - t.tNeuPz < 3 then v.proz = nil   -- ein einzelner Ausreisser löscht «Tank voll» nicht
    elseif neuPz then                              -- zwei Xicoy, erst eine sendet: es kann Turbine 2 sein, der Stand bleibt
      if t.marke ~= 2 or #t.ids ~= 1 or (d.tankPz2 or 0) <= 0 then d.tankPz, w.dateiOffen = 0, true end
    else v.proz = v.proz <= 1 and 0 or max(0, 100 - max(0, d.tankPz - 1 - v.proz)) end
  end
  -- Kraftstoff: % von der ECU, sonst aus ml und Tankgrösse; ml = Rest im Tank
  local tank = (c.tank or 0) > 0 and c.tank or (w.L.equipment.tank or 0) > 0 and w.L.equipment.tank or nil
  local art, rest = kraftArt(w), nil
  if v.ml then
    if art == 1 then rest = v.ml elseif art == 2 and tank then rest = max(0, tank - v.ml) end
  end
  if v.proz == nil and rest and tank and t.R[1].proz_t == nil and not w.aus.tProz then v.proz = max(0, min(100, rest / tank * 100)) end
  -- ml ohne Angabe, ob Rest oder Verbrauch (Xicoy, Swiwin): dann aus den %
  if rest == nil and v.proz and tank and (t.R[1].ml_t == nil or art == nil) and not w.aus.tMl then rest = v.proz * tank / 100 end
  if ((d.tankMl or 0) > 0 or (d.tankPz or 0) > 0) and (v.proz == 0 or rest == 0) then v.proz, rest = v.proz and 0, rest and 0 end   -- leer ist leer
  -- Fluss aus der Änderung der ml, wenn die ECU keinen sendet: Zeit zwischen zwei Wertwechseln, geglättet
  local x, fl = rest, t.fl
  if v.fluss == nil and x and t.g == 3 then
    -- dt > 1: das Lua stand still (Menü), now zählt davon nur 1 s. Neu messen, die ersten 2 s können noch alte Werte kommen
    if fl == nil or x > fl[2] + 0.5 or dt > 1 then t.fl = { nil, x, nil, 10, dt > 1 and now + 2 or nil }
    elseif now < (fl[5] or 0) then fl[2] = x
    elseif x < fl[2] then
      if fl[1] == nil then fl[1], fl[2] = now, x
      elseif now - fl[1] >= 2 then
        local dz = now - fl[1]
        local q = (fl[2] - x) / dz * 60
        if q > 5000 then fl[1], fl[3] = nil, nil
        else fl[3], fl[4] = fl[3] and fl[3] * 0.6 + q * 0.4 or q, max(10, dz * 2) end
        fl[1], fl[2] = fl[3] and now or nil, x
      end
    end
    fl = t.fl
    if fl[3] and now - fl[1] > fl[4] then fl[1], fl[3] = nil, nil end
    v.fluss = fl[3]
  else t.fl = nil end

  -- Zustand; bei mehreren Turbinen gilt der kritischste Wert (höchste EGT, tiefster Kraftstoff und Akku, Fehler zuerst)
  local b1 = t.tb[1]
  b1.rpm = v.rpm
  zustand(w, b1, v.status, tabelle(w), now)
  if v.rpm or v.egt or v.status or t.n < 2 and b1.g ~= nil then b1.tD = now end   -- tD: letzte Daten je Turbine
  local schlimm, nr = b1, 1
  for n = 2, t.n do
    local b, r = t.tb[n], t.R[n]
    b.rpm = hol(r, "rpm")
    if b.rpm then b.rpm = b.rpm * f end
    zustand(w, b, (hol(r, "status")), t.marke == 2 and 2 or 1, now)
    local e, p, u = hol(r, "egt"), hol(r, "proz"), hol(r, "ecu")
    if b.rpm or e or hol(r, "status") then b.tD = now end
    local m, pn, mn = b.rohMl, (d["tankPz" .. n] or 0) - 1, (d["tankMl" .. n] or 0) - 1
    if p and pn >= 0 then                          -- «Tank voll» gilt für jede Turbine ab ihrem eigenen Stand
      local neu = p > pn + 3
      b.tNeuPz = neu and (b.tNeuPz or now) or nil  -- wie bei Turbine 1 erst nach 3 s
      if neu then if now - b.tNeuPz >= 3 then d["tankPz" .. n], w.dateiOffen = 0, true else p = nil end
      else p = p <= 1 and 0 or max(0, 100 - max(0, pn - p)) end
    end
    if m and art == 1 then
      if mn >= 0 then
        local neu = m > mn + 50
        b.tNeuMl = neu and (b.tNeuMl or now) or nil
        if neu then if now - b.tNeuMl >= 3 then d["tankMl" .. n], w.dateiOffen = 0, true else m = nil end
        else m = m <= (tank or mn) / 100 and 0 or max(0, (tank or mn) - max(0, mn - m)) end
      end
    elseif m and art == 2 and tank then
      if mn >= 0 then
        local neu = m < mn - 5
        b.tNeuMl = neu and (b.tNeuMl or now) or nil
        if neu then if now - b.tNeuMl >= 3 then d["tankMl" .. n], w.dateiOffen = 0, true else m = nil end
        else m = max(0, m - mn) end
      end
      m = m and max(0, tank - m)
    else m = nil end
    if p == nil and m and tank then p = max(0, min(100, m / tank * 100)) elseif m == nil and p and tank then m = p * tank / 100 end
    if m and (rest == nil or m < rest) then rest = m end
    if e and (v.egt == nil or e > v.egt) then v.egt = e end
    if p and (v.proz == nil or p < v.proz) then v.proz = p end
    if u and (v.ecu == nil or u < v.ecu) then v.ecu = u end
    if b.g and b.g > (schlimm.g or 0) then schlimm, nr = b, n end   -- Fehler vor läuft vor Start vor aus
  end
  local g, text = schlimm.g, schlimm.text
  if nr > 1 and text then text = "T" .. nr .. " " .. text end
  if g ~= nil then t.g = g end   -- ohne Daten bleibt der letzte Zustand gemerkt
  t.tDaten, t.stumm = now, nil                     -- alarm.lua: «Keine ECU-Daten», wenn im Lauf eine verstummt
  -- Nach einer langen Pause wartet es auf neue Daten: der Empfänger kann ohne ECU eingeschaltet sein
  local lang = w.tele and t.tWeg and now - t.tWeg > PAUSE_ECU_S
  t.tWeg = not w.tele and (t.tWeg or now) or nil
  -- je Turbine: b.z letzter Zustand. dreht = irgendeine läuft, t.absch[n] = Turbine n ist im Lauf ausgefallen:
  -- Ansage und rote Leiste, bis sie wieder dreht (wie Jet)
  local dreht, voll = false, false
  for n = 1, t.n do
    local b = t.tb[n]
    if b.g == 4 and (b.z == 2 or b.z == 3 or b.z ~= 4 and liefEben(w)) then
      if t.absch == nil then t.absch = {} end
      t.absch[n] = { text = (n > 1 and "T" .. n .. " " or "") .. tostring(b.text or (w.de and "Fehler" or "fault")), ansage = b.ansage or 6, neu = true }
    end
    if b.g == 2 and b.ansage then                  -- wartet, Test, Kalibrieren: beginnt keinen Lauf, einer im Gang geht weiter
      if b.z ~= 2 and b.z ~= 3 or b.rpm and b.rpm < STEHT_RPM then b.z = 1 end
    elseif b.g then b.z = b.g end
    if b.z == 2 or b.z == 3 then
      dreht, voll = true, voll or b.z == 3
      if t.absch then t.absch[n] = nil end
    end
    if lang then b.tD = nil end
    if not w.tele then b.tD = b.tD and now
    elseif b.tD and (b.z == 2 or b.z == 3) and b.tD < t.tDaten then t.tDaten, t.stumm = b.tD, t.n > 1 and n or nil end
  end

  -- Laufzeit: ein neuer Lauf beginnt, wenn die Turbine nach dem Stillstand wieder dreht
  if voll then t.lief = true end                   -- werte.lua: ein Fehlstart ist kein Flug
  if g ~= nil and dreht then
    if not t.dreht then                             -- Segler: in der Luft neu gestartet zählt zum selben Flug
      if not t.imFlug then t.zeit, w.vorstart = 0, w.gezaehlt end   -- vorstart: der alte Eintrag der Flugliste bleibt stehen
      t.dreht, t.vorher, t.gezaehlt, t.tZaehl = true, t.zeit, nil, nil
    end
    if dt <= 1800 then t.zeit = t.zeit + dt end     -- auch wenn das Lua kurz stillstand (Menü)
    -- eine Lücke im Lauf zählt mit, ob Empfang oder nur ECU
    if t.tZaehl then t.zeit = t.zeit + max(0, now - t.tZaehl - dt) end
    t.tZaehl = now
    if not t.gezaehlt and voll and t.zeit - (t.vorher or 0) >= LAUF_S then
      t.gezaehlt, w.dateiOffen = true, true
      w.zaehle(w, "laeufe")
    end
  elseif g ~= nil then                             -- dreht sie noch, zählt «Aus» erst nach 3 s: ein einzelner falscher Statuscode beendet keinen Lauf
    t.tSteht = t.tSteht or now
    if v.rpm and v.rpm < STEHT_RPM or now - t.tSteht >= 3 then t.dreht = nil end
  end
  if dreht or not t.dreht then t.tSteht = nil end
  -- Kraftstoff kam schon und fehlt im Lauf, die übrigen ECU-Daten sind da (alarm.lua)
  if v.proz or v.ml or rest or t.tKraft and not (tele and t.dreht) then t.tKraft = now end
  t.kraftWeg = t.tKraft and now - t.tKraft >= 3 or nil
  setze("turbineRpm", v.rpm) setze("shaftRpm", v.welle) setze("egt", v.egt) setze("fuelPct", v.proz) setze("fuelMl", rest)
  setze("fuelFlow", v.fluss) setze("pump", v.pumpe) setze("thrust", v.schub) setze("ecuBattery", v.ecu) setze("ecuCurrent", v.strom)
  setze("engineTime", t.zeit) setze("turbineRuns", w.dauer.laeufe or 0) setze("turbineState", g)
  if D.turbineState then
    local z = D.turbineState
    z.text = text
    if g ~= nil and tele then z.rest, z.restText = g, text end   -- fällt die ECU aus, steht der letzte Zustand grau da (kern.lua, anzeige)
  end
  if D.ecuBattery then D.ecuBattery.alarm = v.ecu and v.ecu >= 1 and v.ecu or false end   -- ECU-Akku noch nicht angesteckt
  if D.engineTime then D.engineTime.alarm = tele and D.engineTime.x or false end
  -- JetCat liefert Höhe und Speed, Xicoy das Gas: Ersatz, wenn kein eigener Sensor da ist
  local h, sp = hol(t.R[1], "hoehe"), hol(t.R[1], "speed")
  return h, sp, v.gas
end

return M
