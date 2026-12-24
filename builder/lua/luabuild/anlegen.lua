-- Lua Builder: Turbinen-Sensoren anlegen, übernommen aus Jet 0.13. Ethos legt die AppIDs von Xicoy (0x4400–0x4406) und JetCat
-- (0x5000–0x53FF) beim Suchen nicht an, weil sie nicht in FrSkys S.Port-Liste stehen. Sendet die ECU, wird angelegt, was
-- wirklich ankommt (w.tu.diag, mit echter Physical ID) und im Modell noch fehlt. Sendet sie nicht, der ganze Satz der gewählten Marke
-- (w.anMarke: 1 Xicoy, 2 JetCat) auf 0x1B. Die Werte schreibt turbine.lua danach selbst hinein. Gestartet wird von selbst (kern.lua).
-- w.angelegt: was in diesem Modell schon angelegt ist, für alle Widgets gemeinsam. Die Sensorliste von Ethos zeigt es erst nach
-- dem Neuladen des Modells, ohne dieses Verzeichnis entstünden Doppelte.
-- w.anlegen: "scan" = nur vorhandene Sensoren suchen, "los" = anlegen. Läuft in Schritten über mehrere wakeup-Aufrufe.
-- Rückgabe: nil = läuft noch, sonst Text (oder false) und Zahl der angelegten Sensoren.
local JE_LESEN, JE_AUFRUF = 20, 3
local MIN_RAHMEN = 5     -- so viele glaubhafte Rahmen braucht eine Kennung
local FRISCH_S = 10      -- und der letzte darf höchstens so viele Sekunden älter sein als der neueste
local ANTEIL = 0.25      -- weitere Physical ID derselben AppID: mindestens dieser Anteil der stärksten
local floor = math.floor
-- { Name deutsch, Name englisch, Einheit, Kommastellen, Sensorfeld }
local XICOY = { [0x4400] = { "EGT", "EGT", "UNIT_CELSIUS", 0, "tEgt" }, [0x4401] = { "RPM", "RPM", "UNIT_RPM", 0, "tRpm" },
  [0x4402] = { "Gas", "Throttle", "UNIT_PERCENT", 0, "tGas" }, [0x4403] = { "ECU V", "ECU V", "UNIT_VOLT", 1, "tEcu" },
  [0x4404] = { "Pumpe", "Pump", "UNIT_VOLT", 1, "tPumpe" }, [0x4405] = { "Tank", "Fuel", "UNIT_PERCENT", 0, "tProz" },
  [0x4406] = { "Status", "Status", nil, 0, "tStatus" } }
local JETCAT = { [0x00] = { "Hoehe", "Alt", "UNIT_METER", 0 }, [0x01] = { "Pumpe", "Pump", "UNIT_VOLT", 2, "tPumpe" },
  [0x02] = { "Strom", "Current", "UNIT_AMPERE", 2, "tStrom" }, [0x04] = { "Status", "Status", nil, 0, "tStatus" },
  [0x05] = { "Tank ml", "Fuel ml", "UNIT_MILLILITER", 0, "tMl" }, [0x06] = { "Fluss", "Flow", "UNIT_MILLILITER_PER_MINUTE", 0, "tFluss" },
  [0x07] = { "Schub N", "Thrust N", nil, 1, "tSchub" }, [0x08] = { "Soll RPM", "Set RPM", "UNIT_RPM", 0 },
  [0x09] = { "Speed", "Speed", "UNIT_KILOMETER_PER_HOUR", 0 }, [0x0A] = { "Welle", "Shaft", "UNIT_RPM", 0, "tWelle" },
  [0x0C] = { "EGT", "EGT", "UNIT_CELSIUS", 0, "tEgt" }, [0x0D] = { "RPM", "RPM", "UNIT_RPM", 0, "tRpm" },
  [0x0E] = { "ECU V", "ECU V", "UNIT_VOLT", 2, "tEcu" }, [0x0F] = { "Strom 2", "Current 2", "UNIT_AMPERE", 1 },
  [0x10] = { "Tank", "Fuel", "UNIT_PERCENT", 0, "tProz" } }
-- 1 = Xicoy, 2 = JetCat, nil = keine Kennung zum Anlegen
local function marke(a)
  if XICOY[a] then return 1 end
  if a >= 0x5000 and a <= 0x53FF and JETCAT[a % 0x100] then return 2 end
  return nil
end
local function rufe(q, f)
  if q == nil or type(q[f]) ~= "function" then return nil end
  local ok, v = pcall(q[f], q)
  if ok then return v end
  return nil
end

-- Was angelegt wird: nur die Marke mit den meisten Kennungen (ein Modell hat eine Turbinenmarke)
local function plan(w, J)
  local D, neu, stark = w.tu.diag, 0, {}
  for _, e in pairs(D) do
    if e[6] > neu then neu = e[6] end
    if marke(e[4]) and e[5] > (stark[e[4]] or 0) then stark[e[4]] = e[5] end
  end
  local satz = not w.tu.rahmen and (w.anMarke == 1 and XICOY or w.anMarke == 2 and JETCAT)
  if satz then
    local liste, n = {}, 0
    for a, d in pairs(satz) do
      if satz == JETCAT then a = a + 0x5000 end
      if d[5] then
        n = n + 1
        if not J.hat[a] then
          liste[#liste + 1] = { a = a, p = 0x1B, k = a * 64 + 0x1B, name = ((satz == XICOY and "Xicoy " or "JetCat ") .. d[w.de and 1 or 2]):sub(1, 15),
            einheit = d[3] and _ENV[d[3]], stellen = d[4], feld = d[5] }
        end
      end
    end
    table.sort(liste, function(x, y) return x.a < y.a end)
    return liste, n
  end
  local q, anz, menge = {}, { 0, 0 }, { 0, 0 }
  for k, e in pairs(D) do
    local h = marke(e[4])
    if h and e[1] and e[5] >= MIN_RAHMEN and e[5] >= ANTEIL * stark[e[4]] and neu - e[6] <= FRISCH_S then
      q[#q + 1] = k
      anz[h], menge[h] = anz[h] + 1, menge[h] + e[5]
    end
  end
  local herst = (anz[1] > anz[2] or (anz[1] == anz[2] and menge[1] >= menge[2])) and 1 or 2
  local zahl, liste, gesehen = {}, {}, 0
  for _, k in ipairs(q) do if marke(D[k][4]) == herst then zahl[D[k][4]] = (zahl[D[k][4]] or 0) + 1 end end
  table.sort(q)
  for _, k in ipairs(q) do
    local a, p = D[k][4], D[k][1]
    if marke(a) == herst then
      gesehen = gesehen + 1
      -- ohne ECU auf 0x1B angelegt und die ECU sendet von anderswo: turbine.lua schreibt in jenen Sensor
      if not J.da[k] and (D[a * 64 + 0x1B] or not J.da[a * 64 + 0x1B]) then
        local d, vor, nr = XICOY[a], "Xicoy ", 1
        if not d then
          nr = (a - 0x5000) // 0x100 + 1
          d, vor = JETCAT[a % 0x100], nr == 1 and "JetCat " or "JC" .. nr .. " "
        end
        local name = (vor .. d[w.de and 1 or 2]):sub(1, 15)
        if zahl[a] > 1 then name = name:sub(1, 12) .. string.format(" %02X", p) end   -- zwei Geräte: Physical ID an den Namen
        liste[#liste + 1] = { a = a, p = p, k = k, name = name, einheit = d[3] and _ENV[d[3]], stellen = d[4], feld = nr == 1 and d[5] or nil }
      end
    end
  end
  return liste, gesehen
end

-- Neue Sensoren gleich zuordnen (die Sensorliste von Ethos zeigt sie erst nach dem Neuladen des Modells). Belegt bleibt, was
-- von Hand auf einen anderen Sensor gesetzt ist.
local function zuordnen(w, neu)
  local c = w.cfg
  for f, e in pairs(neu) do
    local q = c[f]
    local frei = q == nil and not (w.leerF and w.leerF[f])   -- im Menü geleert bleibt leer
    if q ~= nil then
      local a, n = rufe(q, "appId"), rufe(q, "name")
      frei = a == e.a or (a == nil and n == "---") or w.selbst[f] and type(a) == "number" and not marke(a)   -- die Suche hatte nur einen allgemeinen Sensor
    end
    if frei then c[f], w.ersatz[f] = e.q, nil end
  end
end

return function(w)
  local J, de = w.anJob, w.de
  if J == nil then
    J = { i = 0, da = {}, hat = {}, sensoren = {}, l = {}, neu = {}, n = 0 }
    if system.getSources and CATEGORY_TELEMETRY_SENSOR then
      local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
      if ok and type(l) == "table" then J.l = l end
    end
    w.anJob = J
    return nil
  end
  if J.i < #J.l then
    local bis = math.min(#J.l, J.i + JE_LESEN)
    for i = J.i + 1, bis do
      local a, p = rufe(J.l[i], "appId"), rufe(J.l[i], "physId")
      if type(a) == "number" then
        a = floor(a)
        local k = a * 64 + (type(p) == "number" and floor(p) % 32 or 63)
        J.da[k], J.hat[a] = true, true
        if marke(a) then J.sensoren[k] = J.l[i] end
      end
    end
    J.i = bis
    return nil
  end
  if J.liste == nil then
    for _, l in ipairs({ w.tu.sensoren or {}, w.angelegt or {} }) do      -- eben erst angelegte stehen noch nicht in der Liste
      for k, q in pairs(l) do
        local n = rufe(q, "name")
        if J.da[k] == nil and n ~= nil and n ~= "---" and rufe(q, "appId") == k // 64 then
          J.da[k], J.sensoren[k], J.hat[k // 64] = true, q, true
          local d = XICOY[k // 64] or (k // 64 >= 0x5000 and k // 64 <= 0x50FF and JETCAT[k // 64 % 0x100]) or nil
          if d and d[5] and (J.neu[d[5]] == nil or k % 64 == 0x1B) then J.neu[d[5]] = { q = q, a = k // 64 } end
        end
      end
    end
    zuordnen(w, J.neu)                             -- hat ein anderes Widget sie angelegt, gelten sie auch hier
    w.tu.sensoren = J.sensoren
    if w.anlegen == "scan" then return false end
    local gesehen
    J.liste, gesehen = plan(w, J)
    if gesehen == 0 then return de and "Keine Werte der ECU: ECU einschalten" or "No ECU values: switch the ECU on" end
    if #J.liste == 0 then return de and "Alle Sensoren sind schon angelegt" or "All sensors already exist" end
    if not (model and model.createSensor) then return de and "Sensoren anlegen nicht möglich" or "Cannot create sensors" end
    J.nr = 0
    return nil
  end
  for _ = 1, JE_AUFRUF do
    local s = J.liste[J.nr + 1]
    if not s then break end
    J.nr = J.nr + 1
    local ok, x = pcall(function()
      local x = SENSOR_TYPE_DIY and model.createSensor({ type = SENSOR_TYPE_DIY }) or model.createSensor()
      x:name(s.name)
      x:appId(s.a)
      x:physId(s.p)
      return x
    end)
    if ok and x then
      pcall(x.module, x, 0)
      if s.einheit then pcall(x.unit, x, s.einheit) pcall(x.protocolUnit, x, s.einheit) end
      if s.stellen > 0 then pcall(x.protocolDecimals, x, s.stellen) pcall(x.decimals, x, s.stellen) end
      pcall(x.minimum, x, -1000000000)             -- Grenzen weit, die Vorgabe 10'000 schnitt die Drehzahl ab
      pcall(x.maximum, x, 1000000000)
      w.tu.sensoren[s.k] = x
      if w.angelegt then w.angelegt[s.k] = x end
      J.n = J.n + 1
      if s.feld and (J.neu[s.feld] == nil or s.p == 0x1B) then J.neu[s.feld] = { q = x, a = s.a } end
    end
  end
  if J.nr < #J.liste then return nil end
  if J.n == 0 then return de and "Sensoren anlegen nicht möglich" or "Cannot create sensors" end
  zuordnen(w, J.neu)
  return string.format(de and "%d Sensoren angelegt" or "%d sensors created", J.n), J.n
end
