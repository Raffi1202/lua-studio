-- Lua Studio V2: Alarme. Je Wert zählt nur die schwerste erreichte Grenze. Sie kommt nach 1 s (oder der Verzögerung aus dem Studio) und geht nach 3 s, damit sie
-- an der Grenze nicht flattert. Ein kurzer Aussetzer (bis 3 s) ändert nichts. Der Motorschalter schaltet nie einen Alarm stumm.
local M = {}
local AN_S, AUS_S, LUECKE_S = 1.0, 3.0, 3.0
local ABSTAND_S = 3.0     -- s zwischen zwei Ansagen
local RUHE_S = 60         -- s: so lange Lücke, dann beginnt die Verzögerung von vorn
local GUT_S = 1           -- s: so lange muss ein Wert wieder gut sein, damit eine längere Verzögerung von vorn beginnt
local AUSFALL_S = 2       -- s: kürzere Aussetzer melden sich nicht
local WIEDER_S = 10       -- s: ein Alarm meldet sich so oft wieder; Warnungen einmal
local WECHSEL_S = 3       -- s: mehrere Meldungen wechseln sich in der Alarmleiste ab
local floor, max, min = math.floor, math.max, math.min

-- Sprachdatei je Wert: { Datei, gilt nur bei «unter» (true) oder «über» (false), nil = beide }
local WAV = { batteryPct = { "akku" }, battery2Pct = { "akku2" }, cellVoltage = { "zelle_tief", true }, cell2Voltage = { "zelle2_tief", true }, cell3Voltage = { "zelle3_tief", true },
  cellDifference = { "zellen_ungleich", false }, escTemp = { "regler_heiss", false }, current = { "strom_hoch", false }, usedPct = { "kapazitaet" },
  usedMah = { "verbraucht" }, bec = { "bec_tief", true }, rxBattery = { "rx_akku", true }, rxBatteryPct = { "rx_akku", true }, rxBattery2 = { "bec2_tief", true }, altitude = { "hoehe" },
  egt = { "egt_hoch", false }, fuelPct = { "kraftstoff" }, fuelMl = { "kraftstoff" }, fuelPressure = { "kraftstoffdruck" }, ecuBattery = { "ecu_akku_tief", true },
  engineTime = { "laufzeit" }, flightTime = { "flugzeit" }, signalDb = { "empfang" }, signal2Db = { "empfang" }, signalPct = { "empfang" }, linkQuality = { "empfang" }, rxVfr = { "empfang" },
  rx1SignalPct = { "empfang" }, rx2SignalPct = { "empfang" },
  rssi24 = { "empfang_24" }, vfr24 = { "empfang_24" }, rssi900 = { "empfang_900" }, vfr900 = { "empfang_900" },
  cylinderDifference = { "zyl_ungleich", false }, distance = { "distanz" }, trip = { "trip" }, satellites = { "satelliten" } }
-- Zylinder: eigene Datei je Zylinder für Warnung und Alarm; «Zylinder max» nennt den heissesten
local function wav(w, id, schwer)
  local i = id == "cylinderMax" and w.gs and w.gs.heiss or tonumber(id:match("^cylinder(%d)$"))
  if i then return { "zyl" .. i .. (schwer and "_alarm" or "_heiss"), false } end
  return WAV[id]
end
-- Vorgabe der Priorität: 1 hoch = Strom, Kraftstoff, Empfang und Höhe, 3 niedrig = Zeiten, Strecken und Zähler, alles andere 2. Wie im Studio (battery.ts)
local RANG = {}
for id in ("batteryPct battery2Pct cellVoltage cell2Voltage cell3Voltage packVoltage pack2Voltage pack3Voltage usedMah usedPct bec rxBattery rxBattery2 rxBatteryPct ecuBattery fuelPct fuelMl fuelUsed fuelPressure timeLeft altitude signalDb signal2Db signalPct linkQuality rssi24 rssi900 vfr24 vfr900 rxVfr rx1SignalPct rx2SignalPct"):gmatch("%w+") do RANG[id] = 1 end
for id in ("flightTime stopwatch engineTime phaseTime thermalTime workingTime distance trip course satellites flights launches turbineRuns altitudeMax releaseHeight launchHeight launchBest thermalGain climbAverage"):gmatch("%w+") do RANG[id] = 3 end
function M.raenge(L) for id, r in pairs(L.rules) do r.prio = r.prio or RANG[id] or 2 end end   -- nach dem Laden des Layouts
local EINHEIT = { V = "UNIT_VOLT", A = "UNIT_AMPERE", W = "UNIT_WATT", mAh = "UNIT_MILLIAMPERE_HOUR", ["%"] = "UNIT_PERCENT", ["°C"] = "UNIT_CELSIUS",
  m = "UNIT_METER", km = "UNIT_KILOMETER", ml = "UNIT_MILLILITER", ["ml/min"] = "UNIT_MILLILITER_PER_MINUTE", ["m/s"] = "UNIT_METER_PER_SECOND", ["km/h"] = "UNIT_KILOMETER_PER_HOUR", dB = "UNIT_DB", dBm = "UNIT_DBM", ["U/min"] = "UNIT_RPM", bar = "UNIT_BAR", min = "UNIT_MINUTE" }

-- erreichte Stufe: 0 = keine, 1 … n = Warnungen, n + 1 = Alarm
local function stufe(r, x)
  local function jenseits(s) if s.aus then return false end if r.below then return x < s.at end return x > s.at end
  if r.alarm and jenseits(r.alarm) then return #r.warns + 1 end
  local W = r.folge or r.warns                     -- folge: nach der Grenze geordnet, wenn sie im Widget-Menü über Kreuz geraten sind
  for i = #W, 1, -1 do if jenseits(W[i]) then return i end end
  return 0
end
local function schritt(r, s) return (r.folge or r.warns)[s] or r.alarm end

-- Eine Regel führen; Rückgabe true, wenn eine höhere Stufe neu gilt
function M.fuehre(m, r, x, now)
  if x == nil then
    m.fehlt = m.fehlt or now
    if now - m.fehlt >= LUECKE_S then                -- die Anzeige geht aus; war die Grenze schon erreicht, meldet sie sich danach nach 1 s wieder
      if m.s > 0 then m.war = m.s end
      m.s, m.ab, m.h = 0, nil, nil
      if now - m.fehlt >= RUHE_S then m.seit, m.gut, m.war = nil, nil, nil end
    end
    return false
  end
  if m.fehlt then                                  -- die Lücke zählt nicht für die Entprellung
    local p = now - m.fehlt
    if m.seit then for i, t in pairs(m.seit) do m.seit[i] = t + p end end
    if m.gut then for i, t in pairs(m.gut) do m.gut[i] = t + p end end
    if m.war and m.seit then for i, t in pairs(m.seit) do if i <= m.war then m.seit[i] = now end end end
    if m.ab then m.ab = m.ab + p end
    m.fehlt, m.t = nil, now
  end
  local dt = now - (m.t or now)
  m.t = now
  local ziel = stufe(r, x)
  m.x = x
  -- seit wann ist jede Stufe erreicht? So kommt auch der Alarm nach seiner Zeit, nicht erst nach jener der Warnung. Bei längerer
  -- Verzögerung zählt gute Zeit zurück statt gleich alles zu löschen: ein guter Messwert hält den Alarm nicht auf, kurze Gasstösse lösen keinen aus
  local S, G, warte = m.seit, m.gut, r.wait or AN_S
  if S == nil then S, G = {}, {} m.seit, m.gut = S, G end
  for i = 1, #r.warns + 1 do
    if i <= ziel then S[i], G[i] = S[i] or now, nil
    elseif S[i] then
      G[i] = G[i] or now
      if warte > AN_S then S[i] = min(now, S[i] + 2 * dt) end
      if now - G[i] >= (warte > AN_S and GUT_S or 0) or S[i] >= now and not (m.war and i <= m.war) then S[i], G[i] = nil, nil if m.war and i <= m.war then m.war = i > 1 and i - 1 or nil end end
    elseif m.war and i <= m.war then m.war = i > 1 and i - 1 or nil end   -- war schon vor der Lücke wieder gut
  end
  if ziel > m.s then
    m.ab, m.h = nil, nil
    for i = ziel, m.s + 1, -1 do                   -- eine ausgeschaltete Warnung dazwischen meldet sich nicht
      if not schritt(r, i).aus and now - S[i] >= (m.war and i <= m.war and min(warte, AN_S) or warte) then
        m.s, m.tAns, m.war = i, nil, nil
        return true
      end
    end
  elseif ziel < m.s then
    m.ab, m.h = m.ab or now, max(m.h or ziel, ziel)
    if now - m.ab >= AUS_S then m.s, m.ab, m.h = m.h, ziel < m.h and now or nil, ziel < m.h and ziel or nil end   -- noch weiter unten: gleich weiter, ohne Ansage
  else m.ab, m.h = nil, nil end
  return false
end

local function ton(schwer) if system.playTone then pcall(system.playTone, schwer and 2200 or 1200, schwer and 180 or 120, schwer and 60 or 0) end end
local DA = {}              -- Ansage -> true oder Zeit des letzten Versuchs: Klemmt die Karte, wird nach 30 s nochmals nachgesehen
local function sage(w, name)
  if not (name and system.playFile) then return false end
  local p = "audio/" .. (w.de and "de" or "en") .. "/" .. name .. ".wav"
  local da, jetzt = DA[p], os.clock()
  if da == nil or da ~= true and jetzt - da >= 30 then
    local ok, f = pcall(io.open, p, "r")
    da = ok and f ~= nil or jetzt
    DA[p] = da
    if da == true then pcall(f.close, f) end
  end
  if da == true then pcall(system.playFile, p) end
  return da == true
end
local function zahlSagen(v, x)
  if not system.playNumber or x == nil then return end
  if v.t then
    local s = max(0, floor(x + 0.5))
    if s >= 60 then pcall(system.playNumber, s // 60, UNIT_MINUTE or 0, 0) end
    pcall(system.playNumber, s % 60, UNIT_SECOND or 0, 0)
    return
  end
  local f = 10 ^ (v.d or 0)
  x = x - (v.ab or 0)
  pcall(system.playNumber, floor(x * f + 0.5) / f, _ENV[EINHEIT[v.u] or ""] or 0, v.d or 0)
end

local GESAGT = {}                                  -- mehrere Widgets desselben Modells: nur eines spricht
local function einmal(w, was, frei)                -- frei: so viele s bleibt es für die anderen gesagt
  local k, t = tostring(w.pfad) .. was, os.clock()
  if GESAGT[k] and t >= GESAGT[k] and t - GESAGT[k] < (frei or 1) then return false end
  GESAGT[k] = t
  return true
end
-- Dasselbe für die Werte: Was ein anderes Widget eben gemeldet hat, meldet dieses nicht noch einmal. Seine eigenen Wiederholungen bremst es nicht.
local VON = setmetatable({}, { __mode = "v" })
local function meine(w, was, frei)
  local k, t = tostring(w.pfad) .. was, os.clock()
  local g = GESAGT[k]
  if g and t >= g and t - g < (frei or WIEDER_S - 1) and VON[k] ~= w and VON[k] ~= nil then return false end
  GESAGT[k], VON[k] = t, w
  return true
end

-- Werte, die nach dem Flug, dem Lauf oder dem Bart stehen bleiben: Der Alarm wiederholt sich, solange sie sich bewegen, danach noch zweimal
local BLEIBT = { flightTime = true, engineTime = true, thermalTime = true, thermalGain = true, phaseTime = true, altitudeMax = true, releaseHeight = true, launchHeight = true, launchBest = true, trip = true }

local function melde(w, m, now)
  local r, v = w.L.rules[m.id], w.L.values[m.id]
  local st, x = m.s, m.x
  if m.vorbei then st, x = m.sNeu, m.xNeu end      -- schon wieder gut: angesagt wird, was beim Auslösen galt
  local s, schwer = schritt(r, st), st > #r.warns
  if BLEIBT[m.id] then m.oft = not m.neu and x == m.xAns and (m.oft or 1) + 1 or 1 m.xAns = x end
  m.tAns, m.neu = now, false
  local heiss = m.id == "cylinderMax" and w.gs and w.gs.heiss   -- «Zylinder max» ist einer der Zylinder: zeigt ein anderes Widget diesen einzeln, bleibt es eine Meldung
  -- Warnungen kommen nur einmal: gesperrt ist darum nur dieselbe Grenze eines anderen Widgets, nicht dieselbe Nummer
  local was = "a" .. (heiss and "cylinder" .. heiss or m.id) .. (schwer and "a" or (r.below and "u" or "o") .. string.format("%.2f", s.at))
  local ton_, sagt, vib = s.sound and meine(w, was .. "t"), s.speech and meine(w, was .. "s"), s.vib and meine(w, was .. "v")
  if not (ton_ or sagt or vib) then return false end
  local a = wav(w, m.id, schwer)
  local datei = a and (a[2] == nil or a[2] == (r.below == true)) and a[1] or nil
  if ton_ then ton(schwer) end
  if sagt then
    if not sage(w, datei) and not s.sound then ton(schwer) end   -- ohne Sprachdatei: Ton und Zahl
    zahlSagen(v, x)
  end
  if vib and system.playHaptic then pcall(system.playHaptic, schwer and "- . -" or ".") end
  return true
end

-- Abschaltung der Turbine mit Fehlercode: kommt immer, auch ohne die Kachel «Turbine Status»
local GRUND = { "flammabriss", "kraftstoff_leer", "ecu_akku_tief", "uebertemperatur", "failsafe", "stoerung" }
local function abschaltung(w, now)
  local t, da, a, nr = w.tu, {}, nil, nil
  if not (t and t.absch) then return nil end
  for n = 1, t.n do                                -- je Turbine eine: die Folgemeldung der zweiten verdrängt die Ursache nicht
    local x = t.absch[n]
    if x then
      da[#da + 1] = x
      if (x.neu or now - x.t >= WIEDER_S and x.n < 3) and (a == nil or (x.n or 0) < (a.n or 0)) then a, nr = x, n end
    end
  end
  if #da == 0 then return nil end
  if a and now - (t.tAbsch or -100) >= ABSTAND_S then
    a.neu, a.t, a.n, w.tAnsage, t.tAbsch = nil, now, (a.n or 0) + 1, now, now
    if meine(w, "absch" .. nr) then
      ton(true)
      sage(w, GRUND[a.ansage] or "stoerung")
    end
    if system.playHaptic and meine(w, "abschV" .. nr) then pcall(system.playHaptic, "- . -") end
  end
  a = da[floor(now / WECHSEL_S / 2) % #da + 1]
  return { t = "Turbine  " .. tostring(a.text or (w.de and "Fehler" or "fault")), c = w.L.colors.alarm }
end

-- Telemetrie im Flug weg oder die ECU verstummt im Lauf: rote Leiste, bis wieder Daten da sind, und höchstens drei Ansagen.
-- Layouts von früher kennen die Angabe «lost» nicht, dort bleibt es still.
local function ausfall(w, now)
  local e, t, art = w.L.lost, w.tu, nil
  if e == nil then return nil end
  if w.tele == false and w.teleDa then
    w.tAus = w.tAus or now
    if w.unterwegs and now - w.tAus >= AUSFALL_S then art = "telemetrie_weg" end
  else
    w.tAus = nil
    if t and t.dreht and now - (t.tDaten or now) >= AUSFALL_S then art = "ecu_weg"
    elseif (w.gs and w.gs.tot or t and t.kraftWeg) and (w.D.fuelPct or w.D.fuelMl or w.D.fuelUsed or w.D.timeLeft) then art = "kraftstoff_weg"
    elseif w.tAkkuWeg and now - w.tAkkuWeg >= 5 then art = "akkudaten_weg"
    elseif w.gs and w.gs.ohne and (w.D.cylinderMax or w.D.cylinderDifference or w.D["cylinder" .. w.gs.ohne]) then art = "zyl_weg" end
  end
  local a = w.ausfall
  if art == nil then                               -- Wackelkontakt: erst nach 10 s am Stück mit Daten beginnt das Zählen neu
    if a then a.da = a.da or now if now - a.da >= WIEDER_S then w.ausfall = nil end end
    return nil
  end
  if a == nil then a = {} w.ausfall = a end
  a.da = nil
  local z = a[art]                                 -- gezählt wird je Meldung: beim Jet wechseln sich Telemetrie und ECU ab
  if z == nil then z = { n = 0, t = -100 } a[art] = z end
  if z.n < 3 and now - z.t >= WIEDER_S and now - (w.tAnsage or -100) >= ABSTAND_S and (e.sound or e.speech or e.vib) then
    z.n, z.t, w.tAnsage = z.n + 1, now, now
    -- je Meldeart einzeln: ein zweites Widget, das nur vibriert, nimmt dem ersten die Ansage nicht weg
    if e.sound and einmal(w, art .. "t", WIEDER_S - 1) then ton(true) end
    if e.speech and einmal(w, art, WIEDER_S - 1) and not sage(w, art) and not e.sound then ton(true) end
    if e.vib and system.playHaptic and einmal(w, art .. "v", WIEDER_S - 1) then pcall(system.playHaptic, "- . -") end
  end
  if art == "zyl_weg" then return { t = (w.de and "Kein Fühler Zyl. " or "No sensor cyl. ") .. w.gs.ohne, c = w.L.colors.alarm } end
  return { t = art == "akkudaten_weg" and (w.de and "Akkudaten fehlen" or "No battery data") or art == "kraftstoff_weg" and (w.de and "Kraftstoffsensor fehlt" or "No fuel sensor") or art == "ecu_weg" and (w.de and "Keine ECU-Daten" or "No ECU data") .. (t.stumm and " T" .. t.stumm or "") or w.de and "Keine Telemetrie" or "No telemetry", c = w.L.colors.alarm }
end

-- Wechsel der Flugphase, bei jeder Modellart, und Zielzeit des Wurfgleiters (aus DLG). Sie bremsen keinen Alarm.
local PHASEN = { { "phase_start", "start", "launch" }, { "phase_zoom", "zoom" }, { "phase_speed", "speed", "schnell" }, { "phase_thermik", "therm" },
  { "phase_strecke", "strecke", "cruise", "reise" }, { "phase_landung", "land" }, { "phase_normal", "normal" } }
local function phaseSagen(w, name)
  local klein, wahl, wav = w.klein(name), 0, nil
  for _, p in ipairs(w.L.phases) do if w.klein(p[1]) == klein then wahl = p[3] or 0 break end end
  if wahl == 8 or not meine(w, "p" .. klein, 1) then return end   -- nur 1 s: kurz verlassen und zurück sagt sie wieder an
  if PHASEN[wahl] then wav = PHASEN[wahl][1] end
  for _, p in ipairs(wav and {} or PHASEN) do
    for i = 2, #p do if klein:find(p[i], 1, true) then wav = p[1] break end end
    if wav then break end
  end
  if wav then sage(w, wav) return end
  local ok, n = pcall(w.qPhase.value, w.qPhase)    -- Name ohne feste Ansage: «Flugphase» und ihre Nummer wie in Ethos (FP0, FP1 …), FP0 heisst «Normal»
  n = ok and type(n) == "number" and floor(n + 0.5) or nil
  if n == 0 then sage(w, "phase_normal")
  elseif n and sage(w, "flugphase") and system.playNumber then pcall(system.playNumber, n, 0, 0) end
end
-- Angesagt wird, wenn es nicht abgewählt ist. In Layouts des Wurfgleiters vor 0.5.6 steht die Wahl in dlg.phases.
function M.phasen(w)
  local e = w.L.equipment
  if e.phases ~= nil then return e.phases end
  return e.dlg ~= nil and e.dlg.phases == true
end
function M.ansagen(w)
  local t = w.dl
  if t and t.sage then
    if einmal(w, "ziel") and sage(w, "zielzeit") and system.playNumber then pcall(system.playNumber, t.sage, UNIT_SECOND or 0, 0) end
    t.sage = nil
  end
  if not M.phasen(w) then w.phaseAlt = nil
  elseif w.phase then
    if w.phaseAlt and w.phaseAlt ~= w.phase then phaseSagen(w, w.phase) end
    w.phaseAlt = w.phase
  end
end

-- alle Regeln prüfen, höchstens eine Ansage, Text für die Alarmleiste in w.meldung = { t, c }
function M.alle(w, now, zeichnen)
  local L, C = w.L, w.L.colors
  local hoechst, vorn, rest, wahl = 0, {}, {}, nil   -- vorn: was für den Flug zählt
  -- Auch nach einer Abschaltung: Ohne Telemetrie zeigt die Leiste den Ausfall, er ist neuer
  local aus = ausfall(w, now)
  -- Mit zwei Turbinen kann eine stumm sein und die andere abstellen: dann wechseln sich beide Meldungen ab
  local sturz = (aus == nil or w.tele ~= false) and abschaltung(w, now) or nil
  local ab = aus and sturz and floor(now / WECHSEL_S / 2) % 2 == 1 and sturz or aus or sturz
  for _, id in ipairs(L.alarms) do
    local d, r = w.D[id], L.rules[id]
    local m = w.meld[id]
    if m == nil then m = { id = id, s = 0 } w.meld[id] = m end
    local x = d.alarm
    if x == nil then x = d.x elseif x == false then x = nil end
    if m.neuA ~= w.neuA then                       -- neuer Akku: die Verzögerung beginnt von vorn, und was nicht mehr gilt, verschwindet sofort
      m.neuA, m.seit, m.gut, m.war, m.xNeu = w.neuA, nil, nil, nil, nil
      if m.s > 0 and (x == nil or stufe(r, x) < m.s) then m.s, m.ab, m.h = 0, nil, nil end
    end
    if M.fuehre(m, r, x, now) then m.neu, m.tNeu, m.sNeu, m.xNeu = true, now, m.s, x end
    -- Eine neue Meldung, die auf eine andere Ansage warten musste, kommt auch dann noch, wenn der Wert inzwischen wieder gut ist
    m.vorbei = m.neu and (m.ab ~= nil or m.s < m.sNeu) and m.xNeu ~= nil and now - m.tNeu < WIEDER_S and stufe(r, m.xNeu) >= m.sNeu
    if m.s > 0 then
      local schwer = m.s > #r.warns
      local stand = schwer and 100 or 1            -- die Nummer einer Warnung sagt nur, die wievielte es ist
      if stand > hoechst then hoechst, rest = stand, {} end
      if r.prio == 1 then                        -- eine wichtige Warnung bleibt auch neben einem unwichtigeren Alarm sichtbar
        if #vorn == 0 or stand > vorn.stand then vorn = { stand = stand } end
        if stand == vorn.stand then vorn[#vorn + 1] = m end
      elseif stand == hoechst then rest[#rest + 1] = m end
    elseif not m.vorbei or m.fehlt and now - m.fehlt >= LUECKE_S then m.neu = false end
    local schwer = (m.vorbei and m.sNeu or m.s) > #r.warns
    if m.fehlt == nil and (m.vorbei or m.s > 0 and m.ab == nil and (m.neu or (schwer and now - (m.tAns or -100) >= WIEDER_S and not (m.x == m.xAns and (m.oft or 0) >= 3)))) then
      -- Reihenfolge der Ansagen: ein Alarm, der schon 10 s wartet, neuer Alarm, dann eine Warnung, die schon lange wartet, dann neue Warnungen für den Flug, dann Wiederholungen.
      -- Innerhalb davon das Wichtigste zuerst. Weniger Wichtiges wiederholt sich neben vielen Alarmen seltener, nach 30 s aber vor den übrigen Wiederholungen.
      local wert = r.prio or 2
      local r2 = schwer and 100 or 1
      if m.neu and schwer then r2 = now - (m.tNeu or now) >= WIEDER_S and 400 or 300 elseif m.neu and now - (m.tNeu or now) >= WIEDER_S then r2 = 200
      elseif m.neu and wert == 1 then r2 = 150
      elseif not m.neu and now - (m.tAns or now) >= 3 * WIEDER_S then r2 = 140 end
      r2 = r2 + 3 * (3 - wert)
      if wahl == nil or r2 > wahl.rang or (r2 == wahl.rang and (m.tAns or -1) < (wahl.tAns or -1)) then
        m.rang = r2
        wahl = m
      end
    end
  end
  if wahl and now - (w.tAnsage or -100) >= ABSTAND_S and melde(w, wahl, now) then w.tAnsage = now end
  if ab and (hoechst < 100 or floor(now / WECHSEL_S) % 2 == 0) then w.meldung = ab return end
  -- Zellenzahl oder Akkuart falsch: dreimal ansagen, danach nur noch in der Leiste
  local e, tZahl = L.lost, w.tZahl or w.tZahl2     -- tZahl2: Akkuart von Akku 2
  local art = w.tZahl == nil or w.zText == 2
  if tZahl == nil or w.tele == false then w.zAns = nil
  elseif e and wahl == nil and now - tZahl >= 3 and (w.zAns == nil or w.zAns[1] < 3 and now - w.zAns[2] >= WIEDER_S) and now - (w.tAnsage or -100) >= ABSTAND_S and (e.sound or e.speech or e.vib) then
    w.zAns, w.tAnsage = { (w.zAns and w.zAns[1] or 0) + 1, now }, now
    local was = art and "akkuart" or "zellenzahl"
    if e.sound and einmal(w, was .. "t", WIEDER_S - 1) then ton(true) end
    if e.speech and einmal(w, was, WIEDER_S - 1) and not sage(w, was) and not e.sound then ton(true) end
    if e.vib and system.playHaptic and einmal(w, was .. "v", WIEDER_S - 1) then pcall(system.playHaptic, "- . -") end
  end
  local zahl = hoechst < 100 and tZahl and w.tele ~= false and now - tZahl >= 3   -- mehr Volt, als so viele volle Zellen haben
  if zahl and floor(now / WECHSEL_S) % (hoechst > 0 and 2 or 1) == 0 then
    w.meldung = { t = art and (w.tZahl == nil and (w.de and "Akkuart Akku 2 prüfen" or "Check battery 2 type") or w.de and "Akkuart prüfen" or "Check battery type") or w.de and "Zellenzahl prüfen" or "Check cell count", c = C.alarm } return
  end
  if #vorn == 0 and #rest == 0 then w.meldung = nil return end
  -- Belegt eine Zusatzmeldung jedes zweite Fenster, zählen nur die übrigen, sonst käme bei gerader Anzahl jede zweite Meldung nie dran
  -- Je Umlauf steht eine Meldung mit hoher Priorität drei Fenster lang da, eine normale zwei, eine niedrige eines
  local n, summe, m = floor(now / WECHSEL_S / ((ab or zahl) and 2 or 1)), 3 * #vorn, nil
  for _, x in ipairs(rest) do vorn[#vorn + 1] = x summe = summe + 4 - (L.rules[x.id].prio or 2) end
  n = n % summe
  for runde = 3, 1, -1 do                          -- erste Runde alle, zweite ohne die niedrigen, dritte nur die hohen
    for _, x in ipairs(vorn) do if (L.rules[x.id].prio or 2) <= runde then
      if n == 0 then m = x break end
      n = n - 1
    end end
    if m then break end
  end
  local r, v = L.rules[m.id], L.values[m.id]
  local e = v.t and "" or zeichnen.einheit(v, w.de)
  local s = schritt(r, m.s)
  w.meldung = { t = (w.de and v.de or v.en) .. "  " .. zeichnen.wert(v, m.x, w.de) .. (e ~= "" and " " .. e or ""), c = s.color or (m.s > #r.warns and C.alarm or C.warn) }
end

return M
