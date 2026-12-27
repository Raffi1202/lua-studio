-- Lua Builder: Sensoren, die am PC gewählt wurden. Der Builder legt je Modell und Layout eine Datei «wahl/<Layout>_<Modell>.txt» ab. Sie gilt genau
-- einmal: Ihr Stempel wird je Widget gemerkt (speicher.lua), danach gilt wieder, was auf der Funke gewählt ist.
-- Zeilen: «feld=AppID:PhysID:Teilwert:Band» (wie kennung() in kern.lua), «feld=n:Name» für berechnete und ELRS-Sensoren, «feld=-» leer lassen,
-- «feld=auto» wieder selbst suchen. Geladen nur, wenn die Datei da ist.
local MERKT = 8                                    -- so viele Stempel bleiben je Widget
local BIT = { rssi = 1, vfr = 1, rxvfr = 1, rssi2 = 2, vfr2 = 2 }
-- Rückgabe: Zahl der übernommenen Felder; nil = nichts Neues oder nicht lesbar
return function(w, text, gibt, alle, kennung)       -- gibt: Feld -> true, alle Sensorfelder
  if text:sub(1, 4) ~= "# 1\n" or text:sub(-7) ~= "\nende=1" and text:sub(-8) ~= "\nende=1\n" then return nil end
  local S = w.saetze[w.nr or 1]
  local st = text:match("\nstempel=(%w+)")
  if not st or not S or ("," .. (S.st or "") .. ","):find("," .. st .. ",", 1, true) then return nil end
  local neu, n, namen = {}, 0, false
  for f, k in text:gmatch("\n(%w+)=([^\r\n]+)") do
    if gibt[f] and (k == "-" or k == "auto" or k:match("^n:.") or k:match("^%d+:%-?%d+:%-?%d+:%-?%d+$")) then neu[f], n, namen = k, n + 1, namen or k:sub(1, 2) == "n:" end
  end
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
  local l = { st }
  for x in (S.st or ""):gmatch("%w+") do if #l < MERKT then l[#l + 1] = x end end
  S.st = table.concat(l, ",")
  w.holen, w.nSens, w.nSort, w.tFehlt = true, nil, nil, nil   -- gleich an der Kennung holen, den Rest sucht das Lua
  return n
end
