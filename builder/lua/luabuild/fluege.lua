-- Lua Builder: Flüge aufzeichnen. Nur geladen, wenn das Layout eine Flugliste hat. Ein Flug zählt ab 30 s (werte.lua) und
-- reicht bis zum nächsten Akku, zum nächsten Start der Turbine oder bis «Auf 0»: dieselbe Spanne wie Flugzeit und Min/Max.
-- Datei daten/<Modell>-fluege.txt: je Flug eine Zeile «n=12;date.last=23.12.;clock.last=14:35;usedMah.last=1840».
-- Mehrere Widgets desselben Modells teilen sich eine Liste (B); aufgezeichnet wird nur von einem (B.herr).
local M = {}
local HOECHST = 50       -- so viele Flüge bleiben
local SICHERN_S = 60     -- s: laufenden Flug ab und zu sichern
local VOLL = {}          -- Pfad -> Liste, schwach: verschwindet mit dem letzten Widget
setmetatable(VOLL, { __mode = "v" })

local function lies(pfad)
  local ok, f = pcall(io.open, pfad, "r")
  if not (ok and f) then return nil end
  local t = {}
  for i = 1, 64 do
    local ok2, s = pcall(f.read, f, 512)
    if not ok2 or type(s) ~= "string" or s == "" then break end
    t[i] = s
  end
  pcall(f.close, f)
  return table.concat(t)
end
function M.oeffne(w)
  local pfad = w.pfad:gsub("%.txt$", "") .. "-fluege.txt"
  local B = VOLL[pfad]
  if B == nil then
    B = { pfad = pfad, liste = {}, rev = 0, felder = {}, herr = setmetatable({}, { __mode = "v" }) }   -- liste: ältester zuerst
    for z in (lies(pfad) or lies(pfad .. ".neu") or ""):gmatch("[^\r\n]+") do
      local e = {}
      for k, v in z:gmatch("([%w%.]+)=([^;]*)") do
        if k == "date.last" or k == "clock.last" then e[k] = v else e[k] = tonumber(v) end
      end
      if e.n and #B.liste < HOECHST then B.liste[#B.liste + 1] = e end
    end
    VOLL[pfad] = B
  end
  for _, s in ipairs(w.L.pages) do for _, t in ipairs(s.tiles) do for _, c in ipairs(t.cols or {}) do
    if c.id ~= "date" and c.id ~= "clock" then B.felder[c.id .. "." .. c.s] = { c.id, c.s } end
  end end end
  w.fl = B
end

local function datum(f)
  local ok, t = pcall(os.date, f)
  return ok and type(t) == "string" and t:gsub("[;=]", "") or "--"
end
-- Werte des laufenden Flugs nachführen; Rückgabe true, wenn sich etwas geändert hat
local function fuellen(w, e)
  local neu = false
  for k, f in pairs(w.fl.felder) do
    local d = w.D[f[1]]
    if d then
      local x
      if f[2] == "last" then x = d.l else x = d.m[f[2]] end
      if x and f[1] == "usedMah" and f[2] == "last" then x = x + (w.mahVor or 0) end   -- vor «Auf 0» im selben Flug
      if x ~= nil and x ~= e[k] then e[k], neu = x, true end
    end
  end
  return neu
end
-- nach jeder Leserunde
function M.lauf(w, now)
  local B = w.fl
  if B.herr[1] == nil then B.herr[1] = w end
  if B.herr[1] ~= w then return end
  if not w.gezaehlt then
    if B.akt then B.akt, B.offen, B.rev = nil, true, B.rev + 1 end
    B.sperre = nil
    return
  end
  if B.sperre then return end                      -- der laufende Flug wurde gelöscht: bis zum nächsten nichts aufzeichnen
  local e = B.akt
  if e == nil then
    e = { n = w.dauer.fluege or #B.liste + 1, ["date.last"] = datum("%d.%m."), ["clock.last"] = datum("%H:%M") }
    B.akt, B.ruht, B.liste[#B.liste + 1] = e, false, e
    while #B.liste > HOECHST do table.remove(B.liste, 1) end
    fuellen(w, e)
    B.offen, B.t, B.tS, B.rev = true, now, now, B.rev + 1
    return
  end
  if now - B.t < 1 then return end
  B.t = now
  if fuellen(w, e) then B.rev, B.neu = B.rev + 1, true end
  -- sichern, sobald der Motor aus ist oder die Telemetrie weg, sonst jede Minute
  local ruht = not w.anVor or not w.tele
  if B.neu and ((ruht and not B.ruht) or now - B.tS >= (ruht and 5 or SICHERN_S)) then B.offen, B.neu, B.tS = true, nil, now end
  if B.ruht ~= ruht then B.ruht, B.rev = ruht, B.rev + 1 end
end
function M.sichern(B, F)
  local z = {}
  for i, e in ipairs(B.liste) do
    local t = { "n=" .. string.format("%d", e.n) }
    for k, v in pairs(e) do
      if type(v) == "number" then v = string.format("%.3f", v):gsub("0+$", ""):gsub("%.$", "") end
      if k ~= "n" then t[#t + 1] = k .. "=" .. v end
    end
    z[i] = table.concat(t, ";")
  end
  B.offen, B.neu = nil, nil
  return F.datei(table.concat(z, "\n") .. "\n", B.pfad)
end
-- Einen Flug löschen: spätere Nummern rücken nach, der Zähler geht um eins zurück
function M.loeschen(w, e)
  local B = w.fl
  for i, x in ipairs(B.liste) do
    if x == e then
      table.remove(B.liste, i)
      for k = i, #B.liste do B.liste[k].n = B.liste[k].n - 1 end
      if B.akt == e then B.akt, B.sperre = nil, true end
      w.dauer.fluege = math.max(0, (w.dauer.fluege or 0) - 1)
      w.dateiOffen, B.offen, B.rev = true, true, B.rev + 1
      return true
    end
  end
  return false
end
-- Ganze Liste löschen: der Zähler beginnt wieder bei 0
function M.leeren(w)
  local B = w.fl
  B.liste = {}
  if B.akt then B.akt, B.sperre = nil, true end
  w.dauer.fluege = 0
  w.dateiOffen, B.offen, B.rev = true, true, B.rev + 1
end
return M
