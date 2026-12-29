-- Lua Studio: Alarme. Je Wert zählt nur die schwerste erreichte Grenze. Sie kommt nach 1 s (oder der Verzögerung aus dem Studio) und geht nach 3 s, damit sie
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
-- Ansage und Wörter, an denen sie einen Namen erkennt. Der Platz ist die Nummer der eigenen Wahl (PHASE_VOICES am PC): nur hinten anfügen, 8 heisst «aus».
local PHASEN = {
  { "phase_start", "start", "launch", "takeoff", "take off", r = 1 }, { "phase_zoom", "zoom", r = 1 }, { "phase_speed", "speed", "schnell", r = 1 },
  { "phase_thermik", "therm", r = 1 }, { "phase_strecke", "strecke", "cruise", " reise", "flugreise", "rundreise", "distan", "überland", "ueberland", r = 1 },
  { "phase_landung", "land", r = 1 }, { "phase_normal", "normal" }, {}, { "phase_durchstart", "durchstart", "go around", "goaround", r = 2 },
  { "phase_handstart", "handstart", "hand start", "hand launch", r = 2 }, { "phase_winde", "winden", "winde", "winch" },
  { "phase_gummi", "gummi", "bungee", "flitsche", r = 2 }, { "phase_katapult", "katapult", "catapult", r = 2 },
  { "phase_schlepp", "schlepp", "aerotow", " tow ", "towing" }, { "phase_anflug", "anflug", "approach", r = 2 }, { "phase_rollen", "taxi", "rollen am" },
  { "phase_fahrwerk", "fahrwerk", " gear" }, { "phase_butterfly", "butterfly", "krähe", "kraehe", " crow" },
  { "phase_bremse", "brems", "bremsklapp", "brake", "spoiler", "störklapp", "stoerklapp" }, { "phase_klappen", "klappe", "flap" },
  { "phase_startklappen", "startklapp", "start klapp", "takeoff flap", "take off flap", r = 2 },
  { "phase_landeklappen", "landeklapp", "lande klapp", "landing flap", r = 2 }, { "phase_woelbung", "wölb", "wölbklapp", "woelb", "woelbklapp", "camber" },
  { "phase_reflex", "reflex" }, { "phase_steigen", " steig", "ansteigen", "climb" }, { "phase_sinken", "sinken", "sinkflug", "abstieg", "descen" },
  { "phase_gleiten", "gleit", "glide" }, { "phase_segeln", "segeln", "segelflug", "soar", "float" }, { "phase_kreisen", "kreisen", "kreisflug", "circl" },
  { "phase_thermik_links", "thermik links", "thermal left", r = 2 }, { "phase_thermik_rechts", "thermik rechts", "thermal right", r = 2 },
  { "phase_suche", "suche", "search" }, { "phase_hang", " hang ", "hangflug", "slope" }, { "phase_ping", " ping " },
  { "phase_wind", " wind ", "starkwind", "windy", " windig" }, { "phase_langsam", "langsam", "slow" }, { "phase_sparen", " eco", "sparflug", "sparen" },
  { "phase_wettbewerb", "wettbewerb", "competition", "contest" }, { "phase_motor", "motor", "power", "engine" },
  { "phase_motor_aus", "motor aus ", "motoraus ", "motor off ", "motoroff ", "motor stop", "motor cut", "motor gestoppt", "motor abgestellt", "motor ausgeschaltet", "motor abgeschaltet", "motor kill", "engine kill", "poweroff ", "motorless", "without motor", "ohne motor", "kein motor", "no motor", "no power", "engine off ", "engine stop", "engine cut", "engine out ", "power off ", "power aus ", "gas aus ", "throttle cut", "throttle off ", aus = true },
  { "phase_vollgas", "vollgas", "full throttle" }, { "phase_nachbrenner", "nachbrenner", "afterburner" }, { "phase_rennen", " rennen", " race", "racing" },
  { "phase_rundflug", "rundflug", "platzrunde", "circuit" }, { "phase_sport", " sport" }, { "phase_scale", "scale", "vorbild" },
  { "phase_schulung", "schul", "training", "trainer", "beginner" }, { "phase_trimmflug", "trimm", " trim " }, { "phase_testflug", "testfl", " test" },
  { "phase_kunstflug", "kunstflug", "aerobat", "akro", "acro" }, { "phase_3d", " 3d", " 3 d " }, { "phase_messer", "messer", "knife" },
  { "phase_ruecken", "rückenfl", "rueckenfl", " rücken ", "invert" }, { "phase_torque", "torque", "torquen" }, { "phase_snap", "snap" },
  { "phase_schweben", "schweb", "hover" }, { "phase_autorotation", "autorot", "auto rot" }, { "phase_gas_halten", "gas halten", "throttle hold", " th hold", "< hold >" },
  { "phase_drehzahl1", "drehzahl 1 ", "drehzahl1 ", "idle up 1 ", "idle up1 ", "idleup 1 ", "idleup1 ", "idle 1 ", "idle1 " },
  { "phase_drehzahl2", "drehzahl 2 ", "drehzahl2 ", "idle up 2 ", "idle up2 ", "idleup 2 ", "idleup2 ", "idle 2 ", "idle2 " },
  { "phase_drehzahl3", "drehzahl 3 ", "drehzahl3 ", "idle up 3 ", "idle up3 ", "idleup 3 ", "idleup3 ", "idle 3 ", "idle3 " },
  { "phase_stabil", "stabi", "self level", "auto level", "< level >" }, { "phase_horizont", "horizon" }, { "phase_winkel", "winkel", " angle" },
  { "phase_manuell", "manuel", "manual" }, { "phase_automatik", "automati", " auto " }, { "phase_position", "position", "poshold", "pos hold", "loiter" },
  { "phase_hoehe", "höhe halten", "hoehe halten", "altitude hold", "alt hold", "althold" },
  { "phase_heimkehr", "heimkehr", "rückkehr", "rueckkehr", "return", " rth ", " rtl " }, { "phase_uebergang", "übergang", "uebergang", "transition" },
  { "phase_notfall", "notfall", "emergency" } }
-- Weitere Wörter mit eigenem Rang
local WEITERE = {
  { "phase_speed", " fast " }, { "phase_winde", "windenstart", "winden start", "winde start", "winch launch", "winch start", r = 2 },
  { "phase_schlepp", "schleppstart", "schlepp start", "aerotow launch", "aerotow start", r = 2 }, { "phase_fahrwerk", "landing gear", r = 2 },
  { "phase_langsam", "slow speed", "low speed", r = 2 }, { "phase_bremse", "speed brake", "speedbrake", r = 2 } }
-- Steht eines davon im Namen, gelten nur «Motor aus» und die Wörter mit Rang. Ist das beste davon selbst verneint, kommt die Nummer und nicht
-- das nächstbeste Wort: «Landing Gear off» ist keine Landung, «No flaps landing» schon. Nie das Gegenteil ansagen.
local NEIN = { " aus ", " off ", " ohne ", " kein", " no ", " not ", " nicht ", "without", "less ", "unstab", "instab", "eingefahren", "eingeklappt", "ausgeschaltet", "abgeschaltet", "deaktiviert", "disabled" }
-- Es zählt der Rang r, dann das längste Wort: «Landung Wind» bleibt eine Landung, «Landeklappen» sind keine. Im Rang 1 stehen die Wörter
-- von früher, dort gilt wie damals das erste. Leerzeichen im Wort: nur am Wortrand, < >: nur der ganze Name.
local DAVOR = { ohne = 1, kein = 1, keine = 1, keinen = 1, no = 1, nicht = 1, without = 1 }   -- ohne «not»: «Not-Landung»
local DANACH = { aus = 1, off = 1, nicht = 1, ausgeschaltet = 1, abgeschaltet = 1, deaktiviert = 1, disabled = 1 }
local FUELL = { modus = 1, mode = 1, phase = 1 }
local function verneint(s, von, bis)
  local wort, rest = s:sub(bis + 1):match("^%S*%s+(%S+)(.*)")
  if FUELL[wort] then wort = rest:match("%S+") end
  return DANACH[wort or ""] or DAVOR[s:sub(1, s:find("%S", von) - 1):match("(%S+)%s+%S*$") or ""]
end
local function ansageZu(klein)
  local s, wav, best, nein, zu = "< " .. klein:gsub("%p", " ") .. " >", nil, 0, false, nil
  for _, x in ipairs(NEIN) do nein = nein or s:find(x, 1, true) ~= nil end
  for _, liste in ipairs({ PHASEN, WEITERE }) do
    for _, p in ipairs(liste) do
      local r = p.r or 0
      if r > 0 or p.aus or not nein then
        for i = 2, #p do
          local n = r == 1 and 100 or r * 100 + #p[i]
          local von, bis = nil, nil if n > best then von, bis = s:find(p[i], 1, true) end
          if von then wav, best, zu = p[1], n, nein and not p.aus and verneint(s, von, bis) end
        end
      end
    end
  end
  if zu then return nil end
  return wav
end
local function phaseSagen(w, name)
  local klein, wahl, wav = w.klein(name), 0, nil
  for _, p in ipairs(w.L.phases) do if w.klein(p[1]) == klein then wahl = p[3] or 0 break end end
  if wahl == 8 or not meine(w, "p" .. klein, 1) then return end   -- nur 1 s: kurz verlassen und zurück sagt sie wieder an
  if wahl > 0 and PHASEN[wahl] then wav = PHASEN[wahl][1] else wav = ansageZu(klein) end
  if wav and sage(w, wav) then return end          -- fehlt die Datei auf der Karte, bleibt die Nummer
  local ok, n = pcall(w.qPhase.value, w.qPhase)    -- Name ohne feste Ansage: «Flugphase» und ihre Nummer wie in Ethos (FP0, FP1 …), FP0 heisst «Normal»
  n = ok and type(n) == "number" and floor(n + 0.5) or nil
  if n == 0 then sage(w, "phase_normal")
  elseif n and sage(w, "flugphase") and system.playNumber then pcall(system.playNumber, n, 0, 0) end
end
-- Der Regler startete im Flug neu und zählt wieder ab 0
function M.genullt(w)
  local e = w.L.lost
  if e == nil or not einmal(w, "genullt", 5) then return end
  if e.sound then ton(false) end
  if e.speech and not sage(w, "verbrauch_null") and not e.sound then ton(false) end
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
