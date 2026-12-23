-- Lua Builder: Einstellungen im Widget-Menü von Ethos. Was der Builder festlegt (Seiten, Farben, Grenzen), steht nicht hier.
local SENS = {
  uGes = { "Gesamtspannung", "Pack voltage" }, zellen = { "Zellen (Zellensensor)", "Cells (cell sensor)" }, strom = { "Strom", "Current" },
  mah = { "Verbraucht (mAh)", "Used (mAh)" }, proz = { "Akku % (Regler)", "Battery % (ESC)" }, rpm = { "Drehzahl", "RPM" },
  temp = { "Reglertemperatur", "ESC temperature" }, bec = { "BEC / Empfängerakku", "BEC / receiver battery" }, hoehe = { "Höhe", "Altitude" },
  vario = { "Vario", "Vario" }, speed = { "Geschwindigkeit", "Speed" }, rssi = { "RSSI 2.4", "RSSI 2.4" }, lq = { "LQ", "LQ" },
  rssi2 = { "RSSI 900", "RSSI 900" }, vfr = { "VFR 2.4", "VFR 2.4" }, vfr2 = { "VFR 900", "VFR 900" }, rxvfr = { "RX VFR", "RX VFR" },
  zellen2 = { "Zellen 2", "Cells 2" }, bec2 = { "Empfängerakku 2", "Receiver battery 2" }, rxNr = { "Aktiver Empfänger", "Active receiver" },
}
-- a: { fertig, suchen, auf0, layout(id), hand(feld) }, liste: { { id, Name }, … }
return function(w, F, liste, a)
  local c, de = w.cfg, w.de
  local function t(d, e) return de and d or e end
  local function frage(titel, text, ja, tat)
    if not form.openDialog then return tat() end
    pcall(form.openDialog, { title = titel, message = text, buttons = {   -- Ethos zeigt den letzten Knopf links und wählt ihn vor
      { label = ja, action = function() pcall(tat) return true end }, { label = t("Abbrechen", "Cancel"), action = function() return true end } } })
  end
  form.addStaticText(form.addLine("Lua Builder"), nil, "Version " .. tostring(w.version))
  local wahl, jetzt = { { #liste > 1 and t("bitte wählen", "please choose") or t("automatisch", "automatic"), 0 } }, 0
  for i, l in ipairs(liste) do
    wahl[i + 1] = { l[2], i }
    if l[1] == w.layout then jetzt = i end
  end
  if jetzt == 0 and w.layout ~= "" then
    wahl[#wahl + 1] = { w.layout .. " (" .. t("fehlt", "missing") .. ")", #liste + 1 }
    jetzt = #liste + 1
  end
  form.addChoiceField(form.addLine("Layout"), nil, wahl, function() return jetzt end, function(v)
    jetzt = v
    a.layout(liste[v] and liste[v][1] or "")
  end)
  form.addButton(form.addLine(t("Sensoren suchen", "Find sensors")), nil, { text = t("Suchen", "Search"), press = a.suchen })
  form.addButton(form.addLine(t("Verbrauch, Flugzeit, Min/Max", "Used, flight time, min/max")), nil, { text = t("Auf 0", "To 0"), press = function()
    frage(t("Auf 0 setzen?", "Set to 0?"), t("Verbrauch, Flugzeit und Min/Max beginnen neu.", "Used capacity, flight time and min/max start over."), t("Auf 0", "To 0"), a.auf0)
  end })

  local p = form.addExpansionPanel(t("Sensoren", "Sensors"))
  pcall(p.open, p, false)
  for _, k in ipairs(F.SENS) do
    local s = SENS[k]
    form.addSourceField(form.addLine(de and s[1] or s[2], p), nil, function() return c[k] end, function(v)
      c[k] = F.istTelemetrie(v) and v or nil       -- nur Telemetrie; eine andere Quelle leert die Zeile
      a.hand(k)
      a.fertig()
    end)
    local h = w.suchHinweis and w.suchHinweis[k]
    if h then form.addStaticText(form.addLine("", p), nil, string.format(t("%s Sensoren passen, gewählt: %s", "%s sensors match, chosen: %s"), tostring(h[1]), tostring(h[2]))) end
  end

  p = form.addExpansionPanel(t("Akku und Motor dieses Modells", "Battery and motor of this model"))
  pcall(p.open, p, false)
  local wie = t("wie im Builder", "as in Builder")
  form.addChoiceField(form.addLine(t("Akkuart", "Battery type"), p), nil, { { wie, 0 }, { "LiPo", 1 }, { "LiHV", 2 }, { "LiFe", 3 }, { "Li-Ion", 4 }, { "NiMH", 5 } },
    function() return c.akkuart or 0 end, function(v) c.akkuart = v a.fertig() end)
  local function nummer(name, feld, lo, hi, stufe, einheit, vorgabe)
    local f = form.addNumberField(form.addLine(name, p), nil, lo, hi, function() return c[feld] or vorgabe end, function(v) c[feld] = v a.fertig() end)
    if f then
      if stufe then pcall(f.step, f, stufe) end
      if einheit then pcall(f.suffix, f, einheit) end
      pcall(f.default, f, vorgabe)
    end
  end
  nummer(t("Zellenzahl (0 = wie im Builder)", "Cell count (0 = as in Builder)"), "zellenzahl", 0, 14, nil, " S", 0)
  nummer(t("Kapazität (0 = wie im Builder)", "Capacity (0 = as in Builder)"), "kapaz", 0, 50000, 100, " mAh", 0)
  nummer(t("Drehzahl teilen durch", "Divide RPM by"), "teiler", 1, 30, nil, nil, 1)
  form.addSourceField(form.addLine(t("Motor aus bei", "Motor off at"), p), nil, function() return c.swMotor end, function(v) c.swMotor = F.istQuelle(v) and v or nil a.fertig() end)
  form.addSourceField(form.addLine(t("Gaskanal", "Throttle channel"), p), nil, function() return c.gas end, function(v) c.gas = F.istQuelle(v) and v or nil a.fertig() end)
  form.addBooleanField(form.addLine(t("Gas umkehren", "Reverse throttle"), p), nil, function() return c.gasInv == true end, function(v) c.gasInv = v a.fertig() end)
end
