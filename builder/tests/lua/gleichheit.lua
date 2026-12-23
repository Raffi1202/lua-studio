-- Zeichnet dieselben Fälle wie tests/gleichheit.test.mjs mit dem Zeichenteil der Funke und schreibt die Bausteine als JSON
local ordner, daten = arg[1], arg[2]
local SCHRIFT, jetzt = dofile(daten .. "/schrift.lua"), 1
for i, n in ipairs({ "XXS", "XS", "S", "STD", "L", "XL", "XXL" }) do _G["FONT_" .. n] = i end
local satz
lcd = { font = function(i) jetzt = i end, getTextSize = function(t)
  local s, n = satz[jetzt], 0
  for _, c in utf8.codes(t) do n = n + assert(s.w[utf8.char(c)], "Zeichen fehlt: " .. utf8.char(c)) end
  return n, s.h
end }
local Z = dofile(ordner .. "/zeichnen.lua")
local function zahl(x) return string.format("%.3f", x) end
local function str(s) return '"' .. s:gsub('[%c"\\]', function(c) return string.format("\\u%04x", c:byte()) end) .. '"' end
local aus = io.open(daten .. "/lua.jsonl", "w")
for _, fall in ipairs(dofile(daten .. "/faelle.lua")) do
  satz = SCHRIFT[fall.fonts]
  local L, F = dofile(daten .. "/" .. fall.layout), Z.schriften()
  local z = {}
  local P = {}
  local function n(s) z[#z + 1] = s end
  function P.rect(x, y, w, h, r, c) n('["rect",' .. zahl(x) .. "," .. zahl(y) .. "," .. zahl(w) .. "," .. zahl(h) .. "," .. zahl(r) .. "," .. c .. "]") end
  function P.text(x, y, t, i, c, s, b) n('["text",' .. zahl(x) .. "," .. zahl(y) .. "," .. str(t) .. "," .. (i - 1) .. "," .. c .. "," .. s .. "," .. b .. "]") end
  function P.bogen(x, y, r, a, b, c, w) n('["arc",' .. zahl(x) .. "," .. zahl(y) .. "," .. zahl(r) .. "," .. zahl(a) .. "," .. zahl(b) .. "," .. c .. "," .. zahl(w) .. "]") end
  function P.linie(p, c, w) local t = {} for i, x in ipairs(p) do t[i] = zahl(x) end n('["line",[' .. table.concat(t, ",") .. "]," .. c .. "," .. w .. "]") end
  function P.bild() end
  local l = Z.fenster(L.screen, fall.w, fall.h)
  local function D(id) return fall.live[id] end
  if fall.seite == 0 then
    Z.leisten(P, F, L, l, { name = fall.name, uhr = "14:32", seite = 1, seiten = #L.pages, de = fall.de, phase = fall.phase, meldung = fall.meldung,
      x = function(id) return D(id) and D(id).x end, regel = function(id) return L.rules[id] end })
  else
    local t = L.pages[fall.seite].tiles[fall.kachel]
    local x, y, w, h = Z.box(l, t)
    n('["box",' .. zahl(x) .. "," .. zahl(y) .. "," .. zahl(w) .. "," .. zahl(h) .. "]")
    for _, id in ipairs({ t.value, table.unpack(t.parts or {}) }) do fall.live[id] = fall.live[id] or {} fall.live[id].regel = L.rules[id] end
    if fall.liste then local d, f = fall.live[t.value], fall.liste d.fluege, d.oben, d.wahl, d.laeuft = f.fluege, f.oben, f.fluege[f.wahl or 0], f.laeuft and f.fluege[1] or nil end
    Z.kachel(P, F, L, t, w - 6, h - 6, D, fall.de)
  end
  aus:write("[" .. table.concat(z, ",") .. "]\n")
end
aus:close()
