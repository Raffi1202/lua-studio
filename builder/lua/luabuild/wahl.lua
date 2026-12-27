-- Lua Studio V2: Sensoren, die am PC gewählt wurden. Der Builder legt je Modell und Layout eine Datei «wahl/<Layout>_<Modell>.txt» ab. Jede Zeile gilt
-- genau einmal: Sie hat eine Nummer, und die höchste übernommene wird je Widget gemerkt (speicher.lua). Danach gilt wieder, was auf der Funke gewählt ist.
-- Zeilen: «feld@Nummer=AppID:PhysID:Teilwert:Band» (wie kennung() in kern.lua), «=n:Name» für berechnete und ELRS-Sensoren, «=-» leer lassen,
-- «=auto» wieder selbst suchen. «modell=» nennt das Modell: «model01.bin» gibt es auf jeder Funke, die Wahl gilt nur für das gemeinte. Geladen nur, wenn die Datei da ist.
local MERKT = 8                                    -- so viele Dateien (Stempel) bleiben je Widget
local BIT = { rssi = 1, vfr = 1, rxvfr = 1, rssi2 = 2, vfr2 = 2 }
-- Rückgabe: Zahl der übernommenen Felder; nil = nichts Neues oder nicht lesbar
return function(w, text, gibt, alle, kennung, ohne) -- gibt: Feld -> true, alle Sensorfelder; ohne: Felder, die für alle Widgets des Modells gemeinsam gelten
  if text:sub(1, 4) ~= "# 1\n" or text:sub(-7) ~= "\nende=1" and text:sub(-8) ~= "\nende=1\n" then return nil end
  local S = w.saetze[w.nr or 1]
  local st = text:match("\nstempel=(%w+)")
  if not st or not S then return nil end
  local soll, ist = text:match("\nmodell=%s*([^\r\n]-)%s*[\r\n]"), model and model.name and model.name()
  if soll and type(ist) == "string" and soll ~= ist:match("^%s*(.-)%s*$") then return nil end
  local bisher = tonumber(("," .. (S.st or "") .. ","):match("," .. st .. "%.(%d+),") or 0)
  local neu, n, namen, hoch = {}, 0, false, bisher
  for f, nr, k in text:gmatch("\n(%w+)@(%d+)=([^\r\n]+)") do
    nr = tonumber(nr)
    if nr > bisher and gibt[f] and (k == "-" or k == "auto" or k:match("^n:.") or k:match("^%d+:%-?%d+:%-?%d+:%-?%d+$")) then neu[f], n, namen, hoch = k, n + 1, namen or k:sub(1, 2) == "n:", math.max(hoch, nr) end
  end
  if n == 0 then return nil end
  local liste = {}
  if namen and system.getSources and CATEGORY_TELEMETRY_SENSOR then
    local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
    for _, q in ipairs(ok and type(l) == "table" and l or {}) do
      local okn, x = pcall(q.name, q)
      if okn and type(x) == "string" and liste[x] == nil and kennung(q) == nil then liste[x] = q end
    end
  end
  for f, k in pairs(neu) do
    w.cfg[f], w.ids[f], w.idVor[f], w.ersatz[f], w.selbst[f] = nil, nil, nil, nil, nil
    for x in pairs(alle) do if x == w or x.pfad == w.pfad then x.leerF = x.leerF or {} x.leerF[f] = k == "-" or nil end end
    if k:sub(1, 2) == "n:" then w.cfg[f] = liste[k:sub(3)] elseif k ~= "-" and k ~= "auto" then w.ids[f] = k end
    if BIT[f] then w.rssiAuto = k == "auto" and w.rssiAuto | BIT[f] or w.rssiAuto & ~BIT[f] end
  end
  local l = { st .. "." .. math.tointeger(hoch) }
  for x in (S.st or ""):gmatch("[%w%.]+") do if #l < MERKT and x:match("^(%w+)%.") ~= st then l[#l + 1] = x end end
  S.st = table.concat(l, ",")
  -- Kopfdrehzahl, GPS und Trip stehen ohne Kennung nur einmal in der Datei: in allen Widgets gleich
  for _, f in ipairs(neu and ohne or {}) do
    for x in pairs(neu[f] and w.ids[f] == nil and alle or {}) do if x ~= w and x.pfad == w.pfad and x.ids[f] == nil then x.cfg[f], x.selbst[f], x.ersatz[f] = w.cfg[f], nil, nil end end
  end
  w.holen, w.nSens, w.nSort, w.tFehlt = true, nil, nil, nil   -- gleich an der Kennung holen, den Rest sucht das Lua
  return n
end
