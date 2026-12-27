-- Lua Studio V2: Zeichenteil. Dieselben Masse und Regeln wie die Vorschau im Builder (projects/core: draw.ts, gauges.ts,
-- header.ts, screen.ts, fonts.ts); tests/gleichheit.test.mjs vergleicht beide Zeile für Zeile. Gerechnet wird im wakeup,
-- das Ergebnis geht an den Stift P, der daraus eine Liste für paint macht. Farben sind Zahlen 0xRRGGBB.
local Z = {}
local floor, max, min, pi = math.floor, math.max, math.min, math.pi
local fmt = string.format

-- ===== Farben =====
local function hell(c)
  local function k(x)
    x = x / 255
    if x <= 0.03928 then return x / 12.92 end
    return ((x + 0.055) / 1.055) ^ 2.4
  end
  return 0.2126 * k(c >> 16) + 0.7152 * k((c >> 8) & 255) + 0.0722 * k(c & 255)
end
local function kontrast(a, b)
  local x, y = hell(a), hell(b)
  return (max(x, y) + 0.05) / (min(x, y) + 0.05)
end
-- Farbe, die auf der Kachel lesbar ist, Schritt für Schritt heller oder dunkler
local LESBAR = {}
local function lesbar(c, grund)
  local l = LESBAR[grund]                          -- je Grund eine Tabelle: beide Farben zusammen passen nicht in eine Zahl von Ethos (32 Bit)
  if l == nil then l = {} LESBAR[grund] = l end
  if l[c] then return l[c] end
  local ziel = hell(grund) > 0.18 and 0 or 255
  local e = ziel > 0 and 0xffffff or 0
  for k = 0, 10 do
    local function m(x) return floor(x + (ziel - x) * k / 10 + 0.5) end
    local f = (m(c >> 16) << 16) | (m((c >> 8) & 255) << 8) | m(c & 255)
    if kontrast(f, grund) >= 3.5 then e = f break end
  end
  l[c] = e
  return e
end
local function schriftAuf(c) return kontrast(c, 0) >= kontrast(c, 0xffffff) and 0 or 0xffffff end
Z.lesbar, Z.schriftAuf = lesbar, schriftAuf

-- ===== Schriften =====
-- Höhe der Grossbuchstaben und Grundlinie je Zeilenhöhe, gemessen auf Ethos 26.2.0; unbekannte Höhen werden geschätzt
local MASSE = {
  { 15, 9, 11, 18, 12, 14, 25, 15, 19, 27, 18, 21, 33, 23, 27, 41, 28, 33, 53, 37, 45 },   -- X18RS
  { 13, 8, 9, 15, 9, 11, 18, 11, 14, 26, 16, 20, 27, 18, 21, 37, 25, 29, 49, 34, 38 },    -- X20
  { 14, 8, 10, 17, 11, 13, 20, 13, 15, 25, 15, 19, 28, 17, 22, 37, 25, 29, 47, 32, 37 },  -- X14
  { 13, 7, 9, 14, 8, 10, 17, 10, 13, 18, 11, 14, 20, 13, 15, 27, 18, 21, 37, 25, 29 },    -- X18
}
local CAP = 0.711
-- F: n Stufen; F.f Schrift, F.cap, F.base, F.em; F.b(text, stufe) Breite in Pixeln
-- Das Leerzeichen ist in allen Schriften von Ethos 5 Pixel breit: ab der drittgrössten kommt es doppelt, sonst klebt die Einheit
-- an der Zahl («7850U/min»)
local function luft(t, i) if i >= 5 then return (t:gsub(" ", "  ")) end return t end
function Z.schriften()
  local kand = { FONT_XXS, FONT_XS, FONT_S, FONT_STD, FONT_L, FONT_XL, FONT_XXL }
  local h = {}
  for i = 1, 7 do
    lcd.font(kand[i])
    local _, y = lcd.getTextSize("0")
    h[i] = y
  end
  local passend
  for _, m in ipairs(MASSE) do
    local gleich = true
    for i = 1, 7 do if m[i * 3 - 2] ~= h[i] then gleich = false end end
    if gleich then passend = m end
  end
  local F = { n = 7, f = kand, cap = {}, base = {}, em = {} }
  for i = 1, 7 do
    F.cap[i] = passend and passend[i * 3 - 1] or floor(h[i] * 0.68 + 0.5)
    F.base[i] = passend and passend[i * 3] or floor(h[i] * 0.81 + 0.5)
    F.em[i] = F.cap[i] / CAP
  end
  function F.b(text, i)
    lcd.font(kand[i])
    local b = lcd.getTextSize(luft(text, i))
    return b
  end
  return F
end
local function stufe(F, text, size, breite)
  local i = 1
  for k = 2, F.n do if F.cap[k] <= size * CAP * 1.06 + 0.399 then i = k end end
  if breite then while i > 1 and F.b(text, i) > breite + 0.01 do i = i - 1 end end
  return i
end
local function fit(F, text, size, breite) return F.em[stufe(F, text, size, breite)] end
local function wide(F, text, size) return F.b(text, stufe(F, text, size)) end
local function ohneLetztes(t) return t:match("^(.*)[^\128-\191][\128-\191]*$") or "" end
local function ohneRand(t) return (t:gsub("%s+$", "")) end
local function laenge(t) local _, n = t:gsub("[^\128-\191]", "") return n end
local function clip(F, t, i, breite)
  if F.b(t, i) <= breite + 0.01 then return t end
  if t:find("^%-?[%d%.,:']+ %S+$") or t:find("^%d+° %S+$") then           -- nur «Zahl Einheit», ein eigener Titel darf mit einer Ziffer beginnen
    t = t:gsub(" %S+$", "")
    if F.b(t, i) <= breite + 0.01 then return t end
  end
  -- «12,4»: lieber gerundet 12 als «12..», «3,85» zuerst 3,9
  local v, g, p, r, r2 = t:match("^(%-?)(%d+)([%.,])(%d)(%d?)%d*$")
  if g then
    if r2 ~= "" then
      local x = tonumber(g) * 10 + tonumber(r) + (tonumber(r2) < 5 and 0 or 1)
      local s = (x > 0 and v or "") .. (x // 10 | 0) .. p .. (x % 10 | 0)
      if F.b(s, i) <= breite + 0.01 then return s end
    end
    local x = tonumber(g) + (tonumber(r) < 5 and 0 or 1)
    t = (x > 0 and v or "") .. (x | 0)
    if x < 1000 or F.b(t, i) <= breite + 0.01 then return t end
  end
  -- Eine lange Zahl nie abschneiden, «18..» sähe aus wie 18: «1.8k», «112k»
  local m, z = t:match("^(%-?)(%d%d%d%d+)$")
  z = tonumber(z or "")
  if z then
    local k = floor(z / 100 + 0.5)
    local s = m .. (k // 10 | 0) .. "." .. (k % 10 | 0) .. "k"
    return (k < 100 or k < 1000 and F.b(s, i) <= breite + 0.01) and s or m .. (floor(z / 1000 + 0.5) | 0) .. "k"
  end
  -- Alarmleiste «Name  Zahl Einheit»: nur der Name wird gekürzt, notfalls steht der Wert allein
  local was, wert = t:match("^(.-)  (%-?%d.*)$")
  if was then
    local s = clip(F, was, i, breite - F.b("  " .. wert, i)) .. "  " .. wert
    return F.b(s, i) <= breite + 0.01 and s or clip(F, wert, i, breite)
  end
  -- Die Nummer am Ende bleibt: sie unterscheidet zwei gleiche Werte
  local name, nr = t:match("^(.*%D) (%d)$")
  if nr then
    local s = ohneRand(name); nr = ".. " .. nr
    while laenge(s) > 1 and F.b(s .. nr, i) > breite do s = ohneRand(ohneLetztes(s)) end
    if F.b(s .. nr, i) <= breite then return s .. nr end
  end
  t = ohneRand(t)
  while laenge(t) > 1 and F.b(t .. "..", i) > breite do t = ohneRand(ohneLetztes(t)) end
  return t .. ".."
end
-- Text mit der Mitte der Grossbuchstaben bei y; seite: 0 links, 1 Mitte, 2 rechts
local function text(P, F, x, y, t, size, farbe, seite, breite)
  local i = stufe(F, t, size, breite)
  t = clip(F, t, i, breite)
  P.text(x, y + F.cap[i] / 2, luft(t, i), i, farbe, seite, F.b(t, i))
end

-- ===== Aufteilung des Fensters =====
local SPALTEN, ZEILEN = 24, 12
local function kante(l, r)
  if r <= l.first then return l.alarm.y - 3 end
  return l.oben + (r - l.first - 1) * l.zh
end
function Z.box(l, a)
  local y = kante(l, a.y)
  return a.x * l.zb, y, a.w * l.zb, kante(l, a.y + a.h) - y
end
function Z.fenster(s, w, h)
  local kompakt = h < w * 0.5
  local w0, h0 = kompakt and 784 or 800, kompakt and 316 or 480
  local f = min(w / w0, h / h0)
  local function px(x) return floor(x * f) end
  local gap = kompakt and max(2, px(5 + 0.5 / f)) or max(3, px(6 + 0.5 / f))
  local kopf = px(kompakt and 36 or 44)
  local y, hoch = kompakt and kopf + gap or px(50), px(kompakt and 20 or 26)
  local first = -1 - (s.top or 0)
  local zeilen = ZEILEN - 1 - first
  local function quer(x, n)
    local links = x > 0 and x * w / SPALTEN + gap / 2 or gap
    local e = x + n
    return links, (e < SPALTEN and e * w / SPALTEN - gap / 2 or w - gap) - links
  end
  local l = { w = w, h = h, f = f, kompakt = kompakt, kopf = kopf, first = first, oben = y + hoch + gap - 3 }
  l.zb, l.zh = w / SPALTEN, (h - l.oben) / zeilen
  local ax, aw = quer(s.alarm.x, s.alarm.w)
  l.alarm = { x = ax, y = y, w = aw, h = hoch }
  if s.phase then
    local px2, pw = quer(s.phase.x, s.phase.w)
    local _, by, _, bh = Z.box(l, s.phase)
    l.phase = { x = px2, y = by + 3, w = pw, h = bh - 6, text = s.phase.text or 1 }
  end
  return l
end

-- ===== Werte =====
local KEIN = "--"
Z.KEIN = KEIN
local function komma(t, de) if de then return (t:gsub("%.", ",")) end return t end
-- Genau in der Mitte (1312,5) rundet Ethos zur geraden Zahl, der Builder von 0 weg: überall wie im Builder
local function gerundet(x, d)
  local g = 10 ^ d
  if x * 8 % 1 == 0 and (x < 0 and -x or x) * g % 1 == 0.5 then x = x + (x < 0 and -0.01 or 0.01) / g end
  local t = fmt("%." .. d .. "f", x)
  return t:byte() == 45 and not t:find("[1-9]") and t:sub(2) or t   -- nie «-0»
end
local function einheit(v, de) if not de and v.ue then return v.ue end return v.u or "" end
local HIMMEL_DE, HIMMEL_EN = { "N", "NO", "O", "SO", "S", "SW", "W", "NW" }, { "N", "NE", "E", "SE", "S", "SW", "W", "NW" }
local function wert(v, x, de)
  if x == nil then return KEIN end
  if v.t then
    local s = floor(x + 0.5)
    if v.neg and s < 0 then return fmt("-%d:%02d", -s // 60, -s % 60) end   -- Timer von Ethos nach dem Ablauf
    s = max(0, s)
    return fmt("%d:%02d", s // 60, s % 60)
  end
  if v.k then                                      -- Kurs: «45° NO»
    local g = floor(x + 0.5) % 360
    return fmt("%d° %s", g, (de and HIMMEL_DE or HIMMEL_EN)[floor(g / 45 + 0.5) % 8 + 1])
  end
  return komma(gerundet(x - (v.ab or 0), v.d or 0), de)   -- ab: dBm-Sensoren rechnen intern um 140 höher
end
local function mitEinheit(vor, v, x, de)
  if x == nil then return vor .. KEIN end
  return vor .. wert(v, x, de) .. " " .. einheit(v, de)
end
Z.wert, Z.einheit = wert, einheit
local function erreicht(x, r, s)
  if not s or s.aus then return false end
  if r.below then return x < s.at end
  return x > s.at
end
local function lage(x, r)
  if x == nil or not r then return 0 end
  if erreicht(x, r, r.alarm) then return 2 end
  for _, s in ipairs(r.warns) do if erreicht(x, r, s) then return 1 end end
  return 0
end
local function lageFarbe(x, r, C)
  if x == nil or not r then return nil end
  if r.alarm and r.alarm.show and erreicht(x, r, r.alarm) then return r.alarm.color or C.alarm end
  local W = r.folge or r.warns
  for i = #W, 1, -1 do
    local s = W[i]
    if s.show and erreicht(x, r, s) then return s.color or C.warn end
  end
  return nil
end
Z.lage, Z.lageFarbe, Z.erreicht = lage, lageFarbe, erreicht
-- Striche im Tank: die Warnungen, ohne Warnung der Alarm. Ausgeschaltete stehen nicht da
local function tankMarken(r, v, C)
  local l = {}
  if not (r and r.below) then return l end
  for _, s in ipairs(r.warns) do if not s.aus then l[#l + 1] = { teil = (s.at - v.lo) / (v.hi - v.lo), farbe = s.color or C.warn } end end
  if #l == 0 and r.alarm and not r.alarm.aus then l[1] = { teil = (r.alarm.at - v.lo) / (v.hi - v.lo), farbe = r.alarm.color or C.alarm } end
  return l
end
Z.tankMarken = tankMarken
local function begrenzt(x) return min(1, max(0, x)) end
local function anteil(v, x) if x == nil then return 0 end return begrenzt((x - v.lo) / (v.hi - v.lo)) end

-- ===== Kopfleiste =====
-- S: Zustand { name, uhr, seite, seiten, wert(id), regel(id), de }
local function kopfTeil(f, L, S)
  local C, de = L.colors, S.de
  local function titel(a, b) if f.noTitle then return "" end return f.title or (de and a or b) end
  if f.s == "name" then return { l = "", t = S.name, c = C.text } end
  if f.s == "clock" then return { l = "", t = S.uhr, c = C.text } end
  if f.s == "page" then return { l = titel("Seite", "Page"), t = S.seite .. "/" .. S.seiten, c = C.text } end
  local v = L.values[f.s]
  if not v then return nil end
  local d = S.wert(f.s)
  local x, alt = d and d.x, d and d.alt
  local treffer, teil = lageFarbe(x, S.regel(f.s), C), anteil(v, x)
  local c = (x == nil or alt) and C.label or treffer or (v.tx and teil <= 0.25 and C.alarm) or (f.bar and C.ok) or C.text
  local t
  if d and d.text and (not alt or d.grau) and (laenge(d.text) <= 14 or f.s == "flightPhase") and not d.text:find("|", 1, true) then t = d.text   -- dasselbe Wort wie in der Kachel (AUS, Name der Flugphase)
  elseif v.st then
    t = KEIN
    for _, s in ipairs(v.st) do if s[1] == x then t = de and s[2] or s[3] end end
  else
    local e = (v.t or x == nil) and "" or einheit(v, de)
    t = wert(v, x, de) .. (e ~= "" and " " .. e or "")
  end
  return { l = titel(v.de, v.en), kurz = not f.title and f.short or nil, t = t, c = c, teil = f.bar and teil or nil, pol = f.cap }
end
local function kopfMalen(P, F, C, H, p, x, w, lb, ls, bw, rechts)
  local y, e = H / 2, x + w
  if p.l ~= "" then text(P, F, x, y, clip(F, p.l, ls, w), F.em[ls], C.label, 0, max(w, 1)) end
  if not p.teil then
    local r = p.l ~= "" or rechts
    text(P, F, r and e or x, y, clip(F, p.t, lb, w + 0.01), F.em[lb], p.c, r and 2 or 0, max(w + 0.01, 1))
    return
  end
  local h, b, l = H * 0.46, bw - (p.pol and 4 or 0), e - bw
  P.rect(l, y - h / 2, b, h, 3, C.label)
  P.rect(l + 1.5, y - h / 2 + 1.5, b - 3, h - 3, 2, C.track)
  if p.teil > 0 then P.rect(l + 1.5, y - h / 2 + 1.5, (b - 3) * p.teil, h - 3, 2, p.c) end
  if p.pol then P.rect(l + b, y - h / 5, 4, h / 2.5, 1, C.label) end
end
local function kopf(P, F, L, l, S)
  local C, H, W = L.colors, l.kopf, l.w
  -- Aufzeichnung per Schalter läuft: roter Punkt im Rand links
  if S.rec then local d = floor(min(14, H * 0.32) * 0.6) P.rect(2, H / 2 - d / 2, d, d, d / 2, C.alarm) end
  local rand, gap, bw = min(14, H * 0.32), H * 0.4, H * 1.9
  local raum = W - 2 * rand
  local lb = stufe(F, "0", H * 0.45)
  local ls = min(lb, stufe(F, "0", H * 0.45 * 0.72))
  local T, n = {}, nil
  for j = 1, 4 do
    local f = L.header[j]
    if f then
      T[j] = kopfTeil(f, L, S)
      if f.s == "name" and not n then n = j end
    end
  end
  local function breit(p) return (p.l ~= "" and F.b(p.l, ls) + gap * 0.5 or 0) + (p.teil and bw or F.b(p.t, lb)) end
  local function summe()
    local s = -gap
    for j = 1, 4 do if T[j] then s = s + breit(T[j]) + gap end end
    return s
  end
  if summe() > raum then
    for j = 1, 4 do
      local p = T[j]
      if p and p.l ~= "" and p.kurz and laenge(p.kurz) < laenge(p.l) then p.l = p.kurz end
    end
  end
  local ganz = n and T[n].t or ""
  local function kuerzen()
    if not n or summe() <= raum then return end
    local t = ganz
    repeat
      t = ohneLetztes(t)
      T[n].t = ohneRand(t) .. ".."
    until laenge(t) <= 4 or summe() <= raum
  end
  kuerzen()
  while summe() > raum and lb > 1 do
    lb = lb - 1
    ls = min(ls, lb)
    if n then T[n].t = ganz end
    kuerzen()
  end
  for j = 1, 4 do if T[j] and T[j].l ~= "" and summe() > raum then T[j].l = "" end end
  local k = min(1, raum / max(1, summe()))
  bw = bw * k
  local b = {}
  for j = 1, 4 do local p = T[j] b[j] = p and breit(p) * (p.teil and 1 or k) or 0 end
  local g = gap * k
  local x4 = W - rand - b[4]
  local x3 = T[4] and x4 - g - b[3] or W - rand - b[3]
  local von = T[1] and rand + b[1] + g or rand
  local bis = T[3] and x3 - g or T[4] and x4 - g or W - rand
  local x = { rand, min(bis - b[2], max(von, W / 2 - b[2] / 2)), x3, x4 }
  for j = 1, 4 do if T[j] then kopfMalen(P, F, C, H, T[j], x[j], b[j], lb, ls, bw, j >= 3) end end
end

-- Kleinbuchstaben ohne Leerzeichen am Rand, um Namen von Flugphasen zu vergleichen: string.lower kennt nur a bis z, der Builder auch Ä, Ö, Ü, É
function Z.klein(s)
  return (s:lower():match("^%s*(.-)%s*$"):gsub("\195[\128-\158]", function(z) return "\195" .. string.char(z:byte(2) + 32) end))
end

-- Kopf-, Alarm- und Flugphasenleiste. S.meldung = { t, c }, S.phase = Name
function Z.leisten(P, F, L, l, S)
  local C, f = L.colors, l.f
  P.rect(0, 0, l.w, l.kopf, 0, C.tile)
  kopf(P, F, L, l, S)
  local a = l.alarm
  local function drin(b, t, size, c) text(P, F, b.x + b.w / 2, b.y + b.h / 2, t, size, c, 1, b.w - 24 * f) end
  if S.meldung then
    P.rect(a.x, a.y, a.w, a.h, 4, S.meldung.c)
    drin(a, S.meldung.t, min(a.h, (l.h < l.w * 0.5 and 20 or 26) * f * 1.25) * 0.72, schriftAuf(S.meldung.c))
  end
  local b = l.phase
  if b then
    local grund, name = C.ok, S.phase or KEIN
    local gleich = Z.klein(name)
    for _, p in ipairs(L.phases) do if Z.klein(p[1]) == gleich then grund = p[2] or C.ok break end end
    P.rect(b.x, b.y, b.w, b.h, 8 * f, grund)
    drin(b, name, min((l.h < l.w * 0.5 and 18.5 or 27) * f * b.text, b.h * 0.8), schriftAuf(grund))
  end
end

-- ===== Gezeichnete Anzeigen =====
local function kasten(P, x, y, w, h, r, c) P.rect(x, y, max(0, w), max(0, h), r, c) end
local function rahmen(P, x, y, w, h, C, r)
  kasten(P, x, y, w, h, r or 5, C.label)
  kasten(P, x + 2, y + 2, w - 4, h - 4, (r or 5) - 2, C.track)
end

-- Wo die Zahl in ihrem freien Platz von l bis r steht (1 links, 2 Mitte, 3 rechts); ohne Angabe wie üblich
local function platz(g, ueblich, l, r)
  local a = g.va or ueblich
  if a == 1 then return l, 0 elseif a == 2 then return (l + r) / 2, 1 end
  return r, 2
end
local function akku(P, F, g, segmente)
  local w, h, C, voll, ink = g.w, g.h, g.C, g.voll, g.ink
  local x, y = 14, g.top > 0 and g.top + 5 or 6
  local W, H = w - 26, h - y - 8
  local liegt = W > 1.35 * H
  local pol = max(3, min(7, min(W, H) * 0.09))
  local function koerper(bx, by, bw, bh)
    if liegt then kasten(P, bx + bw - 1, by + bh * 0.28, pol + 1, bh * 0.44, 2, C.label)
    else kasten(P, bx + bw * 0.28, by - pol, bw * 0.44, pol + 1, 2, C.label) end
    rahmen(P, bx, by, bw, bh, C)
    local iw, ih = bw - 8, bh - 8
    if not segmente then
      if g.teil > 0 then
        if liegt then kasten(P, bx + 4, by + 4, iw * g.teil, ih, 2, g.farbe)
        else kasten(P, bx + 4, by + 4 + ih * (1 - g.teil), iw, ih * g.teil, 2, g.farbe) end
      end
      return
    end
    local an, s = math.ceil(g.teil * 5 - 0.01), ((liegt and iw or ih) - 12) / 5
    for k = 0, an - 1 do
      if liegt then kasten(P, bx + 4 + k * (s + 3), by + 4, s, ih, 2, g.farbe)
      else kasten(P, bx + 4, by + 4 + ih - (k + 1) * s - k * 3, iw, s, 2, g.farbe) end
    end
  end
  if not liegt then
    local bw = min(H * 0.5, W * 0.4)
    local will = min(56, H * 0.36)
    local s, unten = fit(F, voll, will, W - bw - 14), fit(F, voll, min(40, H * 0.26), W)
    if unten > s or F.b(voll, 1) > W - bw - 14 then
      local bh = max(4, H - pol - unten - 2)
      local b = min(W * 0.7, max(12, bh * 0.6))
      koerper(x + (W - b) / 2, y + pol, b, bh)
      local vx, vs = platz(g, 2, x, x + W)
      text(P, F, vx, y + H - unten * 0.4, voll, min(40, H * 0.26), ink, vs, W)
      return
    end
    koerper(x, y + pol, bw, H - pol)
    local vx, vs = platz(g, 2, x + bw + 10, x + W)
    text(P, F, vx, y + H / 2, voll, will, ink, vs, W - bw - 14)
  elseif H < 56 then
    local bw = W * 0.46
    koerper(x, y, bw, H)
    local vx, vs = platz(g, 3, x + bw + pol + 10, w - 12)
    text(P, F, vx, y + H / 2, voll, min(56, H * 0.95), ink, vs, W - bw - pol - 10)
  else
    local bh = min(64, H * 0.5)
    koerper(x, y + H - bh, W - pol, bh)
    local vx, vs = platz(g, 3, x, w - 12)
    text(P, F, vx, y + (H - bh - 4) / 2, voll, min(60, (H - bh - 6) / 0.8), ink, vs, W - 8)
  end
end

local function zellen(P, F, g, liste, plaetze, gestapelt, aus)
  local w, h, C = g.w, g.h, g.C
  local n = max(1, #liste, plaetze or 0)
  local ganz = not aus.total
  local size = gestapelt and min(26, h * 0.2) or min(34, max(g.top + 4, min(40, h * 0.24)) * 0.95)
  local mx = (gestapelt or g.top == 0) and w - 24 or w * 0.36
  local gross = fit(F, g.voll, size, mx)
  local kopfH = not ganz and g.top + 2 or gestapelt and g.top + gross * 0.75 + 10 or max(g.top + 4, gross * 0.75 + 8)
  if ganz then text(P, F, w - 12, kopfH - 4 - gross * 0.355, g.voll, size, g.text, 2, mx) end
  local y0 = kopfH + 4
  local H = max(8, h - y0 - 6)
  local reihen = n > 7 and H > 80 and (w - 24) / n < 30 and 2 or 1
  local je = math.ceil(n / reihen)
  local schritt, rh = (w - 24) / je, H / reihen
  local tx = (not aus.values and F.b("4,44", 1) <= schritt - 2 and rh > 34) and fit(F, "4,44", 15, schritt - 2) or 0
  local bw, bh = min(44, schritt * 0.62), rh - (tx > 0 and tx + 3 or 4)
  for i = 0, n - 1 do
    local c = liste[i + 1]
    local cx, y = 12 + schritt * (i % je + 0.5), y0 + i // je * rh
    kasten(P, cx - bw / 2, y, bw, bh, 2, C.track)
    if c then
      kasten(P, cx - bw / 2 + 2, y + 2 + (bh - 4) * (1 - c.teil), bw - 4, (bh - 4) * c.teil, 1, c.farbe)
      if tx > 0 then text(P, F, cx, y + bh + 3 + tx * 0.4, komma(gerundet(c.u, 2), g.de), 15, g.text, 1, schritt - 2) end
    end
  end
end

local function tank(P, F, g, marken, menge, mengeAlt)
  local w, h, C = g.w, g.h, g.C
  local x, y = 16, g.top > 0 and g.top + 6 or 7
  local H = h - y - 8
  local tw = min(70, (w - 26) * 0.3, max(30, H * 0.5))
  local ih = H - 8
  rahmen(P, x, y, tw, H, C)
  if g.teil > 0 then kasten(P, x + 4, y + 4 + ih * (1 - g.teil), tw - 8, ih * g.teil, 2, g.farbe) end
  for _, m in ipairs(marken) do
    if m.teil > 0 and m.teil < 1 then
      local k = x - 4
      while k < x + tw + 4 do
        kasten(P, k, y + 4 + ih * (1 - m.teil), min(4, x + tw + 4 - k), 2, 0, m.farbe)
        k = k + 7
      end
    end
  end
  local lx = x + tw + 12
  local lw = w - lx - 10
  local will = min(44, H * 0.4)
  local s = fit(F, g.voll, will, lw)
  local will2 = max(10, min(18, s * 0.55))
  local s2 = menge and fit(F, menge, will2, lw) or 0
  local beide = menge and F.b(menge, 1) <= lw and H > s + s2 + 6
  local mitte = y + H / 2 - (beide and s2 * 0.6 or 0)
  local vx, vs = platz(g, 1, lx, lx + lw)
  text(P, F, vx, mitte, g.voll, will, g.ink, vs, lw)
  if beide then text(P, F, vx, mitte + s * 0.36 + s2 * 0.9, menge, will2, mengeAlt and C.label or g.text, vs, lw) end
end

local function zylinder(P, F, g, liste, aus, de)
  local w, h, C, n = g.w, g.h, g.C, #liste
  local y0 = g.top > 0 and g.top + 4 or 5
  local H = h - y0
  local schritt, k = (w - 16) / n, min(1.1, max(0.4, H / 260))
  local name = (not aus.names and H > 84) and fit(F, "Z8", min(15, H * 0.075), schritt) or 0
  local will, mit, texte = min(28, H * 0.14), true, {}
  for i, c in ipairs(liste) do
    texte[i] = c.x == nil and KEIN or fmt("%d", floor(c.x + 0.5)) .. " °C"
    if wide(F, texte[i], will) > schritt - 6 then mit = false end
  end
  local size = 0
  if not mit then                                  -- schmal: ohne «C», ganz schmal auch ohne Grad, damit sich die Zahlen nicht berühren
    local grad = "°"
    for i = 1, n do if F.b((texte[i]:gsub(" °C", "°")), 1) > schritt - 4 then grad = "" end end
    for i = 1, n do texte[i] = texte[i]:gsub(" °C", grad) end
  end
  local passt = true                               -- Zahlen, die sich auch so noch berühren, fallen weg: der Balken bleibt
  if not mit then for i = 1, n do if F.b(texte[i], 1) > schritt then passt = false end end end
  if not aus.values and passt then
    size = 999
    for i = 1, n do size = min(size, fit(F, texte[i], will, schritt - 4)) end
  end
  local kerze, deckel = 9 * k, 8 * k
  local by = y0 + name + (name > 0 and 3 or 0) + kerze + deckel
  local bh, bw = h - size - 8 - by, min(62 * k * 1.1, schritt * 0.52)
  local ueber, rippe = min(9 * k, (schritt - bw) / 2 - 1), max(1, 3 * k)
  for i, c in ipairs(liste) do
    local cx = 9 + schritt * (i - 0.5)
    local l = cx - bw / 2
    if name > 0 then text(P, F, cx, y0 + name * 0.4, (de and "Z" or "C") .. i, name, C.label, 1, schritt) end
    kasten(P, cx - 4 * k, by - deckel - kerze, 8 * k, kerze + 1, 0, C.label)
    kasten(P, cx - bw * 0.42, by - deckel, bw * 0.84, deckel - 1, 3 * k, C.label)
    for j = 1, 8 do kasten(P, l - ueber, by + bh * j / 9 - rippe / 2, bw + 2 * ueber, rippe, 0, C.label) end
    rahmen(P, l, by, bw, bh, C, 4)
    kasten(P, l + 3, by + 3 + (bh - 6) * (1 - c.teil), bw - 6, (bh - 6) * c.teil, 1, c.farbe)
    if c.max then kasten(P, l - 3 * k, by + 3 + (bh - 6) * (1 - c.max) - 1, bw + 6 * k, 2, 0, C.text) end
    if size > 0 then text(P, F, cx, by + bh + 4 + size * 0.4, texte[i], size, c.ink, 1, schritt) end
  end
end

local function empfang(P, F, g, zeilen)
  local w, h, C, n = g.w, g.h, g.C, #zeilen
  if n == 0 then return end
  local y0 = g.top > 0 and g.top + 6 or 6
  local rh = min(38, (h - y0 - 6) / n)
  local start = y0 + (h - y0 - 6 - rh * n) / 2
  local s, v, e = 999, 999, F.em[1]
  for _, r in ipairs(zeilen) do
    s = min(s, fit(F, r.name, min(14, rh * 0.52), w * 0.3))
    v = min(v, fit(F, r.text, min(18, rh * 0.62), w * 0.3))
  end
  local nw, vw, ew = 0, 0, 0
  for _, r in ipairs(zeilen) do
    nw, vw = max(nw, wide(F, r.name, s)), max(vw, wide(F, r.text, v))
    if w > 330 and r.extra then ew = max(ew, wide(F, r.extra, e)) end
  end
  nw, vw, ew = min(w * 0.3, nw), min(w * 0.34, vw), min(w * 0.3, ew)
  local bx, ende = 14 + nw + 8, w - 12 - (ew > 0 and ew + 12 or 0)
  local bw, bh = ende - vw - 8 - bx, max(5, min(14, rh * 0.42))
  for i, r in ipairs(zeilen) do
    local m = start + rh * (i - 0.5)
    text(P, F, 14, m, r.name, s, C.label, 0, nw)
    text(P, F, ende, m, r.text, v, r.alt and C.label or C.text, 2, vw)
    if bw > 8 then
      kasten(P, bx, m - bh / 2, bw, bh, 3, C.track)
      if r.teil > 0 then kasten(P, bx + 2, m - bh / 2 + 2, (bw - 4) * r.teil, bh - 4, 2, r.farbe) end
    end
    if ew > 0 and r.extra then text(P, F, w - 12, m, r.extra, e, C.label, 2, ew) end
  end
end

-- ===== Kachel =====
local STAT = { min = "Min", max = "Max", avg = "Ø" }
local NICHTS = {}
local EIGEN = { number = true, ring = true, bar = true, column = true, curve = true, status = true, button = true, list = true }
local KNOPF1 = { mah = { "mAh auf 0", "Reset mAh" }, tank = { "Tank voll", "Tank full" }, starts = { "Starts auf 0", "Reset launches" }, time = { "Arbeitszeit", "Working time" }, pilot = { "Startpunkt", "Start point" }, trip = { "Trip Reset", "Reset trip" } }   -- ohne Zahl
local KNOPF = { mah = { "Auf 0", "Reset" }, tank = { "Tank voll", "Tank full" }, starts = { "Auf 0", "Reset" }, time = { "Start / Stopp", "Start / stop" }, pilot = { "Auf 0", "Reset" }, trip = { "Auf 0", "Reset" } }
-- Wird es eng, der längste Text, der ganz auf den Knopf passt
local KNOPFKURZ = { tank = { { "Voll", "Full" }, { "+", "+" } }, time = { { "Start", "Start" }, { "Go", "Go" } } }
local NULLTEXT = { { "0", "0" } }
local function knopfText(F, r, de, breite)
  local i, t = de and 1 or 2, nil
  t = KNOPF[r][i]
  for _, k in ipairs(KNOPFKURZ[r] or NULLTEXT) do if F.b(t, 1) > breite then t = k[i] end end
  return t
end
-- Flugliste: Kopf mit Name und Angabe, darunter je Flug eine Zeile, der neueste zuoberst (d.fluege), ab d.oben + 1
local function gemerkt(F0)                          -- jede Breite nur einmal messen
  local B = { {}, {}, {}, {}, {}, {}, {} }
  return setmetatable({ b = function(x, i)
    local b = B[i][x]
    if b == nil then b = F0.b(x, i) B[i][x] = b end
    return b
  end }, { __index = F0 })
end
-- Empfang in dB oder dBm: so, wie der Flug aufgezeichnet ist (fluege.lua), auch bevor der Sensor sendet
local function flugwert(L, e, id)
  local v, ab = L.values[id], e[id .. ".ab"]
  if v == nil or ab == nil or ab == (v.ab or 0) then return v end
  return { u = ab > 0 and "dBm" or "dB", ab = ab, d = v.d }
end
local function fluege(P, F0, L, t, d, w, h, grund, titelB, de)
  local F = gemerkt(F0)
  local C, rows, von, winzig = L.colors, d.fluege or NICHTS, d.oben or 0, F.em[1]
  local nw = max(26, F.b("888", 1) * 1.5)
  local cols, platzB = {}, max(1, floor((w - 26 - nw) / max(36, F.b("112000", 1) + 9)))   -- zu schmal: hintere Spalten fallen weg
  for i = 1, min(#t.cols, platzB) do cols[i] = t.cols[i] end
  local zellen = {}
  for r = 1, min(18, math.ceil(h / 32), #rows - von) do
    local e, z = rows[von + r], {}
    for k, c in ipairs(cols) do
      local x, v = e[c.id .. "." .. c.s], flugwert(L, e, c.id)
      z[k] = x == nil and KEIN or type(x) == "string" and x or v and wert(v, x, de) or KEIN
    end
    zellen[r] = z
  end
  local cw = (w - 26 - nw) / #cols
  local size = min(20, max(winzig, h * 0.07))
  for _, z in ipairs(zellen) do for _, c in ipairs(z) do size = min(size, fit(F, c, size, cw - 8)) end end
  local klein, oben = max(winzig, size * 0.7), grund > 0 and grund + 4 or 6
  local y1 = oben + klein * 0.6
  local y2 = y1 + klein * 1.2
  local strich = y2 + klein * 0.8
  for k, c in ipairs(cols) do
    local v, x = flugwert(L, rows[von + 1] or NICHTS, c.id), 14 + nw + cw * k
    local a, b = c.s ~= "last" and STAT[c.s] or "", v and not v.t and einheit(v, de) or ""
    local unten = a ~= "" and b ~= "" and a .. " " .. b or a .. b
    text(P, F, x, y1, de and c.de or c.en, klein, C.label, 2, cw - 8)
    if unten ~= "" then text(P, F, x, y2, unten, klein, C.label, 2, cw - 8) end
  end
  P.rect(12, strich, w - 22, 1, 0, C.track)
  local frei = h - strich - 4
  local rh = max(32, size * 1.9)
  if frei < rh and frei >= size * 1.2 then rh = frei end   -- ganz kleine Kachel: eine Zeile
  local platz = max(0, floor(frei / rh))
  local n = min(#zellen, platz)
  if #rows == 0 then text(P, F, w / 2, (strich + h) / 2, de and "Noch kein Flug" or "No flights yet", 16, C.label, 1, w - 24) end
  local teil = fmt("%d-%d / %d", von + 1, von + n, #rows)
  if grund > 0 and n < #rows and titelB + wide(F, teil, klein) + 40 < w then text(P, F, w - 12, grund - 4, teil, klein, C.label, 2, w / 2) end
  for r = 1, n do
    local y = strich + 2 + rh * (r - 0.5)
    text(P, F, 14, y, fmt("%d", rows[von + r].n), size, C.label, 0, nw - 4)
    for k, c in ipairs(zellen[r]) do text(P, F, 14 + nw + cw * k, y, c, size, C.text, 2, cw - 8) end
    if r > 1 then P.rect(12, y - rh / 2, w - 22, 1, 0, C.track) end
  end
  d.lage = { y = strich + 2, rh = rh, n = platz }   -- für Antippen und Rollen
end
-- Flüge wie in den bestehenden Luas: links der gewählte Flug (d.wahl), rechts die Liste, unten die Knopfreihe.
-- Gleich gerechnet in projects/core/src/lib/draw.ts (drawFlightPage)
local function flugseite(P, F0, L, t, d, w, h, de)
  local F, C, rows, von, lauf = gemerkt(F0), L.colors, d.fluege or NICHTS, d.oben or 0, d.laeuft
  local kh = min(40, max(32, h * 0.105))
  local ph, pw = h - kh - 6, (w - 6) / 2
  local xl, s = pw + 6, min(1, ph / 346)
  P.rect(0, 0, pw, ph, 6, C.tile) P.rect(xl, 0, pw, ph, 6, C.tile)
  local sel = rows[1]
  for i = 1, #rows do if rows[i] == d.wahl then sel = rows[i] end end
  local gr, klein, ty, yk, yl = max(11, 17 * s), max(9, 12 * s), max(11, 18 * s), max(25, 42 * s), max(33, 51 * s)
  -- Passt die Beschriftung auch klein nicht, die kurze nehmen
  local function name(c, breite, lang)
    lang = lang or (de and c.lde or c.len)
    if F.b(lang, 1) <= breite then return lang end
    local nur = c.s == "last" and (de and c.de or c.en)
    if nur and F.b(nur, 1) <= breite then return nur end
    local kurz = de and c.kde or c.ken
    if F.b(kurz, 1) <= breite then return kurz end
    return (kurz:gsub("^Min ", ""):gsub("^Max ", ""):gsub("^Ø ", ""))
  end
  local function lang(c, breite) return F.b(de and c.lde or c.len, 1) <= breite or c.s == "last" and F.b(de and c.de or c.en, 1) <= breite end
  local function zelle(e, c, ohne)
    local x, v = e[c.id .. "." .. c.s], flugwert(L, e, c.id)
    if x == nil or type(x) == "string" then return x end
    if not v then return nil end
    return wert(v, x, de) .. ((v.t or ohne) and "" or " " .. einheit(v, de))
  end
  if sel then
    text(P, F, 12, ty, fmt("%s %d%s", de and "FLUG" or "FLIGHT", sel.n, sel == lauf and (de and " - LÄUFT" or " - RUNNING") or ""), gr, C.text, 0, pw - 24)
    local alle = {}
    for _, c in ipairs(t.cols) do
      local z = zelle(sel, c)
      if z then alle[#alle + 1] = { c, z } end
    end
    local zeilen, oben, sb = min(5, max(4, (#alle + 1) // 2)), max(28, 36 * s), pw / 2 - 18
    local zh = (ph - oben - 6) / zeilen
    for k, a in ipairs(alle) do
      local cx, cy = 12 + ((k - 1) % 2) * (pw / 2), oben + ((k - 1) // 2) * zh
      if zh < 34 then
        local z, c, vs, rest = a[2], a[1]
        local lang, kurz = de and c.lde or c.len, de and c.kde or c.ken
        local function raum()
          vs = fit(F, z, min(13, zh * 0.7), sb * 0.62)
          rest = sb - min(sb * 0.62, wide(F, z, vs)) - 5
        end
        raum()
        local n = F.b(lang, 1) <= rest and lang or c.s == "last" and F.b(de and c.de or c.en, 1) <= rest and (de and c.de or c.en)
        if not n then                                -- kurz: «Max km/h», die Einheit steht dann nicht noch beim Wert
          z = zelle(sel, c, true) or z
          raum()
          n = F.b(kurz, 1) <= rest and kurz or (kurz:gsub("^Min ", ""):gsub("^Max ", ""):gsub("^Ø ", ""))
        end
        text(P, F, cx, cy + zh / 2, n, klein, C.label, 0, rest)
        text(P, F, cx + sb, cy + zh / 2, z, vs, C.text, 2, sb * 0.62)
      else
        text(P, F, cx, cy + zh * 0.2, name(a[1], sb), klein, C.label, 0, sb)
        text(P, F, cx, cy + zh * 0.62, lang(a[1], sb) and a[2] or zelle(sel, a[1], true) or a[2], min(22, zh * 0.42), C.text, 0, sb)
      end
    end
  else text(P, F, pw / 2, ph / 2, de and "Noch kein Flug" or "No flights yet", 16, C.label, 1, pw - 24) end
  if not t.noTitle then text(P, F, xl + 12, ty, t.title or (de and "FLÜGE" or "FLIGHTS"), gr, C.text, 0, pw * 0.55) end
  local ys = yl + 4
  local platz = ph - 4 - ys
  local n = min(6, max(1, floor(platz / max(32, 44 * s))))
  local rh, da = platz / n, min(n, #rows - von)
  text(P, F, xl + pw - 12, ty, n < #rows and fmt("%d-%d / %d", von + 1, von + da, #rows) or #rows .. (de and " gesamt" or " total"), klein, C.label, 2, pw * 0.3)
  local m = min(3, #t.cols)
  local cw = ((pw - 28) * 0.74) / m - 5
  local function rechts(k) return xl + 14 + (pw - 28) * (0.26 + 0.74 * k / m) end
  text(P, F, xl + 14, yk, de and "Nr" or "No", klein, C.label, 0, pw * 0.2)
  -- Einheit nur, wenn sie in der ganzen Spalte Platz hat; sonst steht sie im Kopf. Alle Zeilen gleich gross
  local size, ohne = min(17, rh * 0.5), {}
  for k = 1, m do
    for r = 1, da do if wide(F, zelle(rows[von + r], t.cols[k]) or KEIN, size) > cw then ohne[k] = true end end
  end
  for r = 1, da do for k = 1, m do size = min(size, fit(F, zelle(rows[von + r], t.cols[k], ohne[k]) or KEIN, size, cw)) end end
  for k = 1, m do
    local c = t.cols[k]
    text(P, F, rechts(k), yk, ohne[k] and (de and c.kde or c.ken) or name(c, cw, c.s == "last" and (de and c.de or c.en) or nil), klein, C.label, 2, cw)
  end
  P.rect(xl + 10, yl, pw - 20, 1, 0, C.track)
  for r = 1, da do
    local e, y = rows[von + r], ys + rh * (r - 1)
    local my = y + rh / 2
    if e == lauf then
      P.rect(xl + 6, y + 1, pw - 12, rh - 2, 6, C.value)
      P.rect(xl + 8, y + 3, pw - 16, rh - 6, 4, e == sel and C.track or C.tile)
    elseif e == sel then P.rect(xl + 6, y + 1, pw - 12, rh - 2, 6, C.track) end
    text(P, F, xl + 14, my, fmt("%d%s", e.n, e == lauf and (de and " läuft" or " live") or ""), size, C.text, 0, (pw - 28) * 0.24)
    for k = 1, m do text(P, F, rechts(k), my, zelle(e, t.cols[k], ohne[k]) or KEIN, size, C.text, 2, cw) end
  end
  local K, rand, tinte = {}, sel and C.warn or C.track, sel and C.text or C.label
  if t.back then K[1] = { "zurueck", de and "< ZURÜCK" or "< BACK", C.label, C.text } end
  K[#K + 1] = { "flug", de and (sel and fmt("FLUG %d LÖSCHEN", sel.n) or "FLUG LÖSCHEN") or (sel and fmt("DELETE FLIGHT %d", sel.n) or "DELETE FLIGHT"), rand, tinte }
  K[#K + 1] = { "liste", de and "LISTE LÖSCHEN" or "CLEAR LIST", rand, tinte }
  local kb, ky, knoepfe = (w - 6 * (#K - 1)) / #K, h - kh, {}
  for i, k in ipairs(K) do
    local x = (kb + 6) * (i - 1)
    P.rect(x, ky, kb, kh, 8, k[3])
    P.rect(x + 2, ky + 2, kb - 4, kh - 4, 6, C.background)
    text(P, F, x + kb / 2, ky + kh / 2, k[2], min(15, kh * 0.45), k[4], 1, kb - 16)
    if sel or k[1] == "zurueck" then knoepfe[#knoepfe + 1] = { art = k[1], x = x, y = ky, w = kb, h = kh } end
  end
  d.lage = { y = ys, rh = rh, n = n, x = xl, w = pw, knoepfe = knoepfe, sel = sel }
end
-- t: Kachel der Gestaltung; D(id) liefert { x, m = { min, max, avg }, regel, liste, verlauf } oder NICHTS; alt: letzter Wert, das Modell ist aus
function Z.kachel(P, F, L, t, w, hh, D, de)
  if t.view == "list" and w >= 380 and hh >= 150 then return flugseite(P, F, L, t, D(t.value) or NICHTS, w, hh, de) end
  local C, v, d = L.colors, L.values[t.value], D(t.value) or NICHTS
  local x, art, aus, m = d.x, t.view, t.off or NICHTS, d.m or NICHTS
  local winzig, stats = F.em[1], t.stats or NICHTS
  local mehr = art == "cells" or art == "cylinders"
  local diff = mehr and not aus.diff and (#stats > 0 or hh > 96)
  local eng = not mehr and hh < (t.noTitle and 30 or 38)
  local fuss = (not eng and (#stats > 0 or diff)) and min(18, max(winzig, hh * (mehr and 0.1 or 0.15))) or 0
  -- Zwei Zeilen, wenn eine zu schmal ist. Entschieden wird am Messbereich, damit nichts springt, wenn sich die Werte ändern
  local reihe, zwei = fuss, false
  if fuss > 0 and not mehr and #stats > 1 and hh - 2 * fuss >= (art == "ring" and 64 or art == "column" and 84 or 40) then   -- Ring und Säule brauchen Höhe, sonst liegt die Zahl auf dem Bogen
    local z = {}
    for i, s in ipairs(stats) do
      local a, b = STAT[s] .. " " .. wert(v, v.lo, de), STAT[s] .. " " .. wert(v, v.hi, de)
      z[i] = F.b(a, 1) > F.b(b, 1) and a or b
    end
    if F.b(table.concat(z, "  "), 1) > w - 24 then zwei, fuss = true, 2 * fuss end
  end
  local h = hh - fuss
  local blass = x == nil or d.alt == true
  local treffer = (not t.mainGone and not blass and lageFarbe(x, d.regel, C)) or nil
  local gezeichnet = not EIGEN[art]
  local farbe = blass and C.label or treffer or t.color or (gezeichnet and C.ok or C.value)
  -- Anzeigen mit mehreren Werten: der Strich am Rand zeigt den schlimmsten
  local rand, innen, innenLage = treffer or C.ok, nil, 0
  if art == "cells" or art == "link" then
    for _, id in ipairs(t.parts or NICHTS) do
      local p = D(id) or NICHTS
      if not p.alt and not (t.gone and t.gone[id]) then
        local f, s = lageFarbe(p.x, p.regel, C), lage(p.x, p.regel)
        if f and (not innen or (s == 2 and innenLage ~= 2)) then innen, innenLage = f, s end
      end
    end
  end
  if innen and (not treffer or lage(x, d.regel) ~= 2) then rand = innen end
  local teil = anteil(v, x)
  -- Senkrechter Balken: rechts neben der Zahl, in schmalen Kacheln in der Mitte mit der Zahl darunter
  local saeule = art == "column"
  local turm = saeule and (w < 130 or w < h * 0.9)
  local cb = not saeule and 0 or turm and min(60, max(12, w * 0.45)) or min(44, max(14, w * 0.16), max(8, (h - 16) * 0.6))   -- nie breiter als hoch
  local seite = saeule and not turm and cb + 10 or 0
  local niedrig = not saeule and h < (art == "bar" and 64 or 44)
  local name = t.title or (de and t.de or t.en)
  local titel = t.noTitle and 0 or fit(F, name, niedrig and h * 0.25 or min(17, max(11, h * 0.17)))
  P.rect(0, 0, w, hh, 6, C.tile)
  if t.img then P.bild(0, 0, w, hh, t.img) end
  local zahl, einh = wert(v, x, de), (v.t or x == nil) and "" or einheit(v, de)
  local voll = einh ~= "" and zahl .. " " .. einh or zahl
  if x == nil and d.wart then voll, zahl = d.wart[1], d.wart[2] end   -- GPS sucht noch
  local gross = F.b(voll, 1) > (turm and w - 22 or (w - 34 - seite) * ((art == "curve" and titel > 0) and 0.5 or 1)) and zahl or voll
  local schmal = art == "cells" and titel > 0 and F.b(name, 1) > w * 0.62 - 26
  local kopfH = titel > 0 and titel or 14
  local wertS = art == "curve" and fit(F, gross, kopfH * 1.15, min((w - 34) / 2, max((w - 34) * 0.35, w - 40 - (titel > 0 and F.b(name, 1) or 0)))) or 0
  -- Flacher Knopf rechts neben der Zahl: in schmalen Kacheln gibt er so viel Platz ab, dass die Zahl ganz daneben passt
  local knopfB = art == "button" and max(18, min(w * 0.42, 110, w - 34 - max(F.b(gross, 1), F.b((wert(v, v.hi, de)), 1)))) or 0
  local raum0 = art == "curve" and w - 32 - wide(F, gross, wertS) or (art == "cells" and not schmal) and w * 0.62 - 26 or (art == "button" and h < 78 and not aus.value) and w - 34 - knopfB or w - 24 - seite
  local grund = titel + (niedrig and 2 or 6)
  -- Ausrichtung 1 links, 2 Mitte, 3 rechts: Stelle und Seite. Steht der Wert auf der Höhe des Titels, bleibt der Titel links
  local function ort(a) if a == 1 then return 14, 0 elseif a == 2 then return (w - seite) / 2, 1 end return w - 12 - seite, 2 end
  local daneben = art == "curve" or art == "cells" or art == "list" or art == "button" and h < 78 and not aus.value
  local function titelMalen(mitte)
    local tx, ts = ort(not daneben and t.ta or mitte and 2 or 1)
    text(P, F, tx, grund - titel * CAP / 2, name, titel, C.label, ts, raum0)
  end

  -- Einzelwerte der Zellen und Zylinder
  local liste = mehr and d.liste or NICHTS
  if fuss > 0 then
    local zeile = {}
    local a, b
    local zahlen = 0                               -- ein Unterschied braucht zwei Messwerte
    for _, y in ipairs(diff and liste or NICHTS) do if y then a, b, zahlen = min(a or y, y), max(b or y, y), zahlen + 1 end end
    if zahlen > 1 then
      zeile[1] = art == "cells" and "Δ " .. komma(gerundet(b - a, 2), de) .. " V" or fmt("Diff %d °C", floor(b - a + 0.5))
    end
    for _, s in ipairs(stats) do zeile[#zeile + 1] = STAT[s] .. " " .. wert(v, m[s], de) end
    local platz = w - 14                           -- von 10 bis w - 4: sonst fällt «Max» weg, sobald das Min ein Minus bekommt
    local function schreib(von, bis, hoch)
      while bis >= von and F.b(table.concat(zeile, "  ", von, bis), 1) > platz do bis = bis - 1 end
      local alles = table.concat(zeile, "  ", von, bis)
      if alles ~= "" then
        local size = reihe * 0.86
        text(P, F, w / 2 + 3, hh - 6 - hoch - fit(F, alles, size, platz) * CAP / 2, alles, size, C.label, 1, platz)
      end
    end
    local halb = zwei and math.ceil(#zeile / 2) or 0
    if zwei then schreib(1, halb, reihe) end
    schreib(halb + 1, #zeile, 0)
  end

  if art == "ring" then
    local r = max(4, min((w / 2 - 10) / 1.1, (h - titel - 20) / 1.92))
    local cy, a0, a1 = titel + 14 + r * 1.1, pi * 0.75, pi * 2.25
    if not t.noMark then P.rect(10, 3, w - 20, 4, 2, rand) end
    if titel > 0 then titelMalen(true) end
    -- Mini-Ring, in den auch die kleinste Schrift nicht passt: nur die Zahl. Entschieden am Messbereich, damit nichts springt
    if max(F.b(zahl, 1), F.b((wert(v, v.lo, de)), 1), F.b((wert(v, v.hi, de)), 1)) > r * 1.7 then
      text(P, F, w / 2, (titel + 10 + h) / 2, gross, min(28, (h - titel - 14) * 0.6), x == nil and C.label or farbe, 1, w - 20)
      return
    end
    P.bogen(w / 2, cy, r, a0, a1, C.track, r * 0.2)
    if teil > 0.01 then P.bogen(w / 2, cy, r, a0, a0 + (a1 - a0) * teil, farbe, r * 0.2) end
    -- Passt die kleinste Schrift nicht in die übliche Breite, darf sie bis nahe an den Bogen: nie abgeschnitten
    local platz = F.b(zahl, 1) > r * 1.45 and r * 1.7 or r * 1.45
    local s = fit(F, zahl, r * 0.62, platz)
    text(P, F, w / 2, cy, zahl, r * 0.62, blass and C.label or C.text, 1, platz)
    if einh ~= "" then
      local us = fit(F, einh, max(10, r * 0.2)) * CAP
      if s * (zahl:find(",", 1, true) and 0.55 or 0.4) < r * 0.72 - us - 1.5 and F.b(einh, 1) <= r then
        text(P, F, w / 2, cy + r * 0.72 - us / 2, einh, max(10, r * 0.2), C.label, 1, r)
      end
    end
    return
  end
  if not t.noMark then P.rect(4, 5, 4, max(0, hh - 10), 2, rand) end
  local balken = art == "bar"
  local bh = not balken and 0 or niedrig and max(4, h * 0.14) or max(10, h * 0.2)
  local ende = h - 4 - (balken and bh + 3 or 0)
  local neben = (art == "number" or balken) and niedrig and titel > 0 and ende - grund - 3 < winzig * CAP
  if titel > 0 and not neben then titelMalen(turm) end

  if art == "list" then return fluege(P, F, L, t, d, w, h, titel > 0 and grund or 0, titel > 0 and wide(F, name, titel) or 0, de) end
  if art == "button" and aus.value then            -- nur der Knopf: er füllt die Kachel
    local y = titel > 0 and grund + 5 or 7
    local bho = h - y - 7
    P.rect(8, y, w - 16, bho, 6, C.track)
    text(P, F, w / 2, y + bho / 2, KNOPF1[t.reset][de and 1 or 2], min(30, bho * 0.5), C.text, 1, w - 22)
    return
  end
  if art == "button" then
    local hoch = h >= 78
    local bb = hoch and w - 26 or knopfB
    local bho = hoch and max(20, min(40, h * 0.3)) or h - 14
    local bx, by, oben = w - 12 - bb, hoch and h - bho - 8 or 7, titel > 0 and grund + 4 or 3
    local raum = (hoch and by or h) - oben - 4
    local vx, vs = ort(not hoch and 1 or t.va)
    text(P, F, vx, oben + raum / 2, gross, min(raum * 0.86, 64), farbe, vs, hoch and w - 34 or bx - 22)
    P.rect(bx, by, bb, bho, 6, C.track)
    text(P, F, bx + bb / 2, by + bho / 2, knopfText(F, t.reset, de, bb - (hoch and 12 or 6)), min(24, bho * 0.6), C.text, 1, bb - (hoch and 12 or 6))
    return
  end
  if art == "status" then
    local vx, vs = ort(t.va or 2)
    local st
    for _, s in ipairs(v.st or NICHTS) do if s[1] == x then st = s end end
    local mitte, s0 = titel > 0 and (h + titel + 4) / 2 or h / 2, d and d.text or st and (de and st[2] or st[3]) or KEIN
    local f0 = d and d.grau and C.label or st and lesbar(st[4], C.tile) or d and d.farbe and lesbar(d.farbe, C.tile) or C.label
    local z1, z2 = nil, nil
    if t.value == "position" then z1, z2 = s0:match("^(.-)|(.*)$") end
    if z1 then                                     -- Breite und Länge untereinander, in niedrigen Kacheln nebeneinander
      local frei = h - 8 - (titel > 0 and titel + 6 or 0)
      if frei < 2.1 * winzig then text(P, F, vx, mitte, z1 .. "  " .. z2, frei, f0, vs, w - 30)
      else
        local will = min(h * 0.34, frei / 2.1)
        local s = min(fit(F, z1, will, w - 30), fit(F, z2, will, w - 30))
        text(P, F, vx, mitte - s * 0.52, z1, s, f0, vs, w - 30) text(P, F, vx, mitte + s * 0.52, z2, s, f0, vs, w - 30)
      end
    else text(P, F, vx, mitte, s0, h * 0.34, f0, vs, w - 30) end
  elseif art == "curve" then
    local H = d.verlauf or NICHTS
    -- Niedrige Kachel: knappere Ränder, damit die Kurve erkennbar bleibt. zahlU = Unterkante der Zahl
    local eng = h - kopfH - 28 < 12
    local zahlU = eng and titel == 0 and 3 + wertS * CAP or kopfH + 8
    if #H > 1 then
      local oben = zahlU + (eng and 4 or 8)
      local unten = max(oben + 4, h - (eng and 5 or 12))
      local lo, hi = H[1], H[1]
      for i = 2, #H do lo, hi = min(lo, H[i]), max(hi, H[i]) end
      local pkt = {}
      for k = 0, 40 do
        local y = hi > lo and (H[floor(k / 40 * (#H - 1) + 0.5) + 1] - lo) / (hi - lo) or 0.5
        pkt[k * 2 + 1], pkt[k * 2 + 2] = 16 + (w - 30) * k / 40, unten - (unten - oben) * y
      end
      P.linie(pkt, farbe, 2)
    end
    text(P, F, w - 12, zahlU - wertS * CAP / 2, gross, kopfH * 1.15, farbe, 2, max(wide(F, gross, wertS), 1))
  elseif gezeichnet then
    local g = { w = w, h = h, top = titel > 0 and grund or 0, teil = teil, voll = voll, farbe = farbe, ink = blass and C.label or lesbar(farbe, C.tile), C = C, de = de, va = t.va, text = d.alt and C.label or C.text }
    local function eigen(y, r) return d.alt and C.label or lageFarbe(y, r, C) or t.color or C.ok end
    if art == "battery" or art == "segments" then akku(P, F, g, art == "segments")
    elseif art == "tank" then
      local ml = t.parts and t.parts[1]
      local dm = ml and D(ml) or NICHTS
      local mx = dm.x
      tank(P, F, g, tankMarken(d.regel, v, C), (mx and not aus.amount) and wert(L.values[ml], mx, de) .. " " .. L.values[ml].u or nil, dm.alt)
    elseif art == "cells" then
      local r, Q, s = d.regel, {}, t.scale or NICHTS
      local fuss1, kopf1 = s[1] or 3, s[2] or 4.2   -- je Akkuart
      if t.parts then r = (D(t.parts[1]) or NICHTS).regel end
      for i, y in ipairs(liste) do Q[i] = { u = y, teil = begrenzt((y - fuss1) / (kopf1 - fuss1)), farbe = eigen(y, r) } end
      zellen(P, F, g, Q, t.slots, schmal, aus)
    elseif art == "cylinders" then
      local Q, zeigMax = {}, false
      for _, s in ipairs(stats) do if s == "max" then zeigMax = true end end
      for i = 1, #liste > 0 and #liste or t.cylinders or 2 do
        local y = liste[i] or nil                  -- false: dieser Zylinder meldet nichts
        local top = m.hoch and m.hoch[i] or not m.hoch and m.max and m.max - (i - 1) * 4
        local c = y == nil and C.label or eigen(y, d.regel)
        Q[i] = { x = y, teil = anteil(v, y), max = (zeigMax and top and x ~= nil) and anteil(v, top) or nil, farbe = c, ink = lesbar(c, C.tile) }
      end
      zylinder(P, F, g, Q, aus, de)
    else
      local Q = {}
      for i, r in ipairs(t.rows or NICHTS) do
        local q, rv = r.id == "main" and d or D(r.id) or NICHTS, r.id == "main" and v or L.values[r.id]
        local y, extra = q.x, nil
        if r.side == "rssi" then
          if r.rssi then extra = mitEinheit("RSSI ", L.values[r.rssi], (D(r.rssi) or NICHTS).x, de) end
        elseif r.side ~= "none" then extra = STAT[r.side] .. " " .. wert(rv, (q.m or NICHTS)[r.side], de) end
        Q[i] = { name = r.name or (de and r.de or r.en), teil = y == nil and 0 or r.id == "main" and teil or begrenzt(y / 100),
          text = mitEinheit("", rv, y, de), farbe = q.alt and C.label or lageFarbe(y, q.regel, C) or r.color or C.ok, extra = extra, alt = q.alt }
      end
      empfang(P, F, g, Q)
    end
  elseif neben then
    local mitte, size = (3 + ende) / 2, (ende - 3) / CAP
    local nw = wide(F, gross, fit(F, gross, size, w * 0.55))
    text(P, F, 14, mitte, name, titel, C.label, 0, w - 34 - nw)
    text(P, F, w - 12, mitte, gross, size, farbe, 2, w * 0.55)
  elseif turm then
    local will = min(36, max(winzig, h * 0.16))
    local s = fit(F, gross, will, w - 22) * CAP
    local oben = titel > 0 and grund + 6 or 10
    local hoch = max(4, h - 16 - s - oben)
    text(P, F, w / 2, h - 8 - s / 2, gross, will, farbe, 1, w - 22)
    cb = min(cb, max(3, hoch * 0.6))
    P.rect(w / 2 - cb / 2, oben, cb, hoch, 3, C.track)
    if teil > 0 then P.rect(w / 2 - cb / 2, oben + hoch * (1 - teil), cb, hoch * teil, 3, farbe) end
  elseif niedrig then
    local tief = gross:find("[,gjpqy]") and 0.2 or 0
    local oben, spiel = titel > 0 and grund + 3 or 3, balken and 2 or fuss > 0 and reihe * 0.37 - 3 or 3.5
    local will = min(64, (ende - oben) / 0.74, (ende - oben + spiel) / (0.74 + tief))
    local s = fit(F, gross, will, w - 34)
    local vx, vs = ort(t.va)
    text(P, F, vx, max(oben + s * CAP / 2, ende - max(0, s * tief - spiel) - s * CAP / 2), gross, will, farbe, vs, w - 34)
  else
    local oben = titel > 0 and grund + 4 or 3
    local raum = h - oben - (balken and bh + 12 or fuss > 0 and max(0, 7 - reihe * 0.37) or 4)
    local vx, vs = ort(t.va)
    text(P, F, vx, oben + raum / 2, gross, min(raum * 0.86, 64), farbe, vs, w - 34 - seite)
  end
  if seite > 0 then
    local hoch = max(4, h - 16)
    P.rect(w - 12 - cb, 8, cb, hoch, 3, C.track)
    if teil > 0 then P.rect(w - 12 - cb, 8 + hoch * (1 - teil), cb, hoch * teil, 3, farbe) end
  end
  if balken then
    local y, r = h - bh - (niedrig and 3 or 9), niedrig and 2 or 3
    P.rect(14, y, w - 26, bh, r, C.track)
    if teil > 0 then P.rect(14, y, (w - 26) * teil, bh, r, farbe) end
  end
end

return Z
