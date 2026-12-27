-- Lua Studio V2: nach «Sensoren suchen» 20 s lang mithören, was Ethos nicht als Sensor kennt. Das Ergebnis steht in «wahl/fremd_<Modell>.txt»,
-- Lua Studio V2 zeigt es am PC mit Nummer, Wert und möglichem Gerät. Ab 0xF000 kennt Ethos alles, darunter die Nummern in BEKANNT.
local DAUER_S, JE_RAHMEN, HOECHSTENS = 20, 16, 60
local floor = math.floor
-- Je 16 Nummern unter 0x1000, aus denen Ethos beim Suchen Sensoren macht (alle Nummern gemessen mit Ethos 26.2): keine Meldung, auch wenn noch nie gesucht wurde
local BEKANNT = "10 11 20 21 22 30 40 41 50 51 60 70 71 72 73 80 82 83 84 85 86 90 91 A0 B0 B1 B2 B3 B4 B5 B6 B7 B8 B9 BA BB BC BD D0 D1 D2 D3 D4 D5 D6 D7 D8 D9 DA DB DC DD DE DF E2 E5 E6 F0 F1 F2 F3 F4 F5 F6 F7 F8 F9"
local function rufe(q, f)
  if q == nil or type(q[f]) ~= "function" then return nil end
  local ok, v = pcall(q[f], q)
  if ok then return v end
  return nil
end
-- Eine Runde. Rückgabe: nil = läuft noch, sonst Zahl der unbekannten Sensoren; false = nicht möglich
return function(w, now, A)                         -- A: vom Lua angelegte Sensoren, die in der Liste von Ethos noch fehlen
  local t = w.lausch
  if not (sport and sport.getSensor and w.pfad) then return false end
  if t.leser == nil then
    local ok, l = pcall(sport.getSensor, { appIdStart = 0x0100, appIdEnd = 0xEFFF })
    if not ok or not l then return false end
    t.leser, t.bis, t.R, t.n = l, now + DAUER_S, {}, 0
    return nil
  end
  if now < t.bis then
    for _ = 1, JE_RAHMEN do
      local ok, f = pcall(t.leser.popFrame, t.leser)
      if not ok or not f then break end
      local a, p, x = rufe(f, "appId"), rufe(f, "physId"), rufe(f, "value")
      if type(a) == "number" and a > 0 and not (a < 0x1000 and BEKANNT:find(string.format("%02X", floor(a) // 16), 1, true)) and type(x) == "number" and x == x and x > -5e9 and x < 5e9 then
        if x >= 0x80000000 then x = x - 0x100000000 end
        a, p = floor(a), type(p) == "number" and floor(p) % 32 or 31
        local r = t.R[a * 64 + p]
        if r then r.n, r.x = r.n + 1, x elseif t.n < HOECHSTENS then t.n, t.R[a * 64 + p] = t.n + 1, { a = a, p = p, n = 1, x = x } end
      end
    end
    return nil
  end
  local da = {}                                    -- was es als Sensor schon gibt, ist nicht unbekannt
  local ok, l = pcall(system.getSources, CATEGORY_TELEMETRY_SENSOR)
  for _, q in ipairs(ok and type(l) == "table" and l or {}) do local a = rufe(q, "appId") if type(a) == "number" then da[floor(a)] = true end end
  for i in pairs(A) do da[i // 64] = true end
  if w.he then da[0x5122], da[0x5125] = true, true end   -- Scharf und Governor liest heli.lua selbst
  local tu, k = w.tu and w.tu.diag or {}, {}       -- was turbine.lua selbst liest, zeigt das Lua schon an
  for i, r in pairs(t.R) do if r.n >= 3 and not da[r.a] and not (tu[i] and tu[i][5] > 0) then k[#k + 1] = i end end   -- einzelne Rahmen können gestört sein
  table.sort(k)
  local z = { "# 1" }
  for _, i in ipairs(k) do local r = t.R[i] z[#z + 1] = string.format("%d:%d:%d:%d", r.a, r.p, r.n, floor(r.x)) end
  z[#z + 1] = "ende=1\n"
  if os.mkdir then pcall(os.mkdir, "wahl") end
  local okf, f = pcall(io.open, "wahl/fremd_" .. w.pfad:match("^daten/(.+)$"), "w")
  if okf and f then pcall(f.write, f, table.concat(z, "\n")) pcall(f.close, f) end
  return #k
end
