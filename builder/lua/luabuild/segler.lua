-- Lua Studio V2: Segler. Übernommen aus Glider 0.10 (kern.lua): Flug über die Höhe erkennen, Ausklinkhöhe, höchste Höhe, Steigen
-- über 20 s, Thermik, Zeit in der Flugphase. Nur geladen, wenn das Layout einen dieser Werte zeigt oder das Modell ein Segler ist.
local M = {}
local floor, max, min, abs = math.floor, math.max, math.min, math.abs
local START_H, END_H = 10, 5     -- m: ab dieser Höhe beginnt der Flug, darunter und ruhig endet er
local GPS_H = 20                 -- m: dasselbe für die Höhe vom GPS, solange weder Motor noch Fahrt einen Flug zeigen
local DRUEBER_S = 1              -- s: so lange am Stück darüber, ein einzelner falscher Wert ist kein Start
local RUHIG_S = 10               -- s: so lange ruhig am Boden
local SINK_S = 3                 -- s: so lange gesunken, dann war der höchste Punkt die Ausklinkhöhe (Hand, Winde)
local LUECKE_S = 3               -- s: kurzer Aussetzer, alles bleibt stehen
local SICHERN_S, MOTOR_S, FORT_S = 60, 30, 180   -- s: so oft kommt der laufende Flug in die Modelldatei; so lange geht er nach einem Neustart weiter
local SPRUNG_M, SPRUNG_S = 100, 2 -- m, s: mehr auf einmal ist ein Ausreisser der Höhe, bis er so lange bestätigt ist
local PAUSE_S = 5                -- s: läuft der Motor so bald wieder, war es nur eine Gaspause
local OHNE_S = 5                 -- s: so lange fehlt die Höhe, dann gilt das Modell als ohne Höhensensor
local TIEF_M, TIEF_S = 7, 30     -- m, s: so tief unter dem Start (Hang, Düne) muss er länger ruhig sein
local BAND_M, BAND_S = 1.2, 30   -- m, s: so lange so gleich hoch am Boden ist es gelandet, auch wenn das Vario im Wind zuckt
local LIEGT_S, LIEGT_M, LIEGT_H = 60, 2, 50     -- s, m: so lange gleich hoch und ohne Motor ist es gelandet, auch hoch über dem Start (Hang, Drift des Höhenmessers)
local ORT_M = 10                 -- m: so weit wandert das GPS am Boden
local STILL_S, STILL_M, STILL_SINK, STILL_AB = 20, 5, 15, 45   -- Kupplung nur am Boden bewegt: so wird trotzdem der höchste Punkt genommen
local TH_AB, TH_S, TH_AUS, TH_DELLE = 1.0, 3, 10, 2            -- Thermik: ab m/s, so viele s; Ende nach s unter der halben Schwelle; Delle
local TH_NACH = 5                -- s: so lange nach dem Motor ist das Steigen noch Schwung, ausser es fällt vorher unter die halbe Schwelle

function M.neu() return { ring = {}, thT = 0, thU = 0 } end

-- Aufzeichnung per Schalter (werte.lua): Einschalten beginnt Höhen, Thermik und Motorzeit neu, auch in der Luft. Bis zum Ausschalten
-- zählen alle Starts zum selben Flug. motR: Motorzeit seit dem Einschalten.
function M.beginnt(w)
  local t, d = w.sg, w.dauer
  t.f, t.letzt, t.th, t.kand, t.thT, t.thU, t.vor, t.vorM, t.motR, t.hR, t.boden, t.mAus = nil, nil, nil, nil, 0, 0, nil, nil, 0, nil, true, nil
  if d.reH then d.reH, w.dateiOffen = nil, true end
  if (d.ak or 0) > 0 or d.sgU then d.ak, d.sgT, d.sgU, d.sgH, d.sgM, d.sgL, d.sgA, d.sgN, d.sgW, w.dateiOffen = 0, nil, nil, nil, nil, nil, nil, nil, nil, true end
end

-- «Auf 0» ohne Schalter: die Motorzeit beginnt neu, am Boden auch höchste Höhe und Thermik des letzten Flugs. Ein laufender Flug bleibt offen
function M.null(w)
  local t, d = w.sg, w.dauer
  local f = t.f
  if t.vor then t.vor = 0 end
  if d.sgM then d.sgM, w.dateiOffen = 0, true end
  if f then f.mot = 0 end
  if f and f.unten then f.hmax = max(0, w.hBoden or 0) elseif f == nil then t.letzt = nil end
  if f == nil or f.unten then t.th, t.kand, t.thT = nil, nil, 0 end
end

-- Ausklinkhöhe; art: 1 Schleppkupplung, 2 Motor aus, 3 höchster Punkt. In der Datei als Höhe + 1, damit sie einen Neustart im Flug
-- übersteht; 0 = kein Flug offen.
local function ausgeklinkt(w, f, h, art, fest, still)
  if h == nil then return end
  local t = w.sg
  t.merk = true
  t.th, t.kand, t.thT, t.thU = nil, nil, 0, 0      -- das Steigen bis hierher war der Start, keine Thermik
  for _, id in ipairs({ "thermalGain", "thermalTime" }) do local d = w.D[id] if d then d.m, d.n, d.summe, d.vorX, d.vorN, d.l, d.rest, d.rest1 = {}, 0, 0 end
    local e = w.fl and w.fl.akt                    -- auch im Eintrag der Flugliste
    if e then for _, s in ipairs({ "min", "max", "avg", "last" }) do e[id .. "." .. s] = nil end end
  end
  f.ak, f.art, f.fest, f.still = h, art, fest, still or nil
  if w.rec ~= false then w.dauer.ak, w.dateiOffen = max(0, floor(h + 0.5)) + 1, true end
end

-- Höhe vom GPS nach einem Neustart in der Luft: die Höhe des Starts aus der Modelldatei, sonst läge der Boden plötzlich beim Modell
function M.startHoehe(w)
  local d, ok, u = w.dauer, pcall(os.time)
  if d.sgN == nil or d.sgU == nil or not ok or type(u) ~= "number" or (floor(u) - d.sgU) % 1000000 > FORT_S then return nil end
  return d.sgN - 1000
end

-- Der laufende Flug kommt in die Modelldatei, damit er einen Neustart in der Luft übersteht
function M.sichern(w, now, zeit)
  local t, d, ok, u = w.sg, w.dauer, pcall(os.time)
  local f = t.f
  if f == nil or w.rec == false or not w.L.equipment.glider then return end
  t.tSich, t.merk = now, nil
  if w.rec then d.reH = max(0, floor(f.hmax)) end
  if ok and type(u) == "number" then
    d.sgT, d.sgU, d.sgH, d.sgM, d.sgN, w.dateiOffen = floor(zeit), floor(u) % 1000000, max(0, floor(f.hmax)), floor(f.mot), w.gpsH and w.hStart and max(0, floor(w.hStart + 1000.5)) or nil, true
    d.sgW = floor((w.wh or 0) * 100)
    if w.tu then d.sgL, d.sgA = floor(w.tu.zeit or 0), not w.tu.dreht and 0 or w.tu.gezaehlt and 2 or 1 end
  end
end

local function thermik(t, vs, h, laeuft, now, dt)
  local th = t.th
  local an = th ~= nil and th.an
  if laeuft then t.thM = TH_NACH
  elseif t.thM then
    t.thM = t.thM - dt
    if t.thM <= 0 or vs and vs < TH_AB * 0.5 then t.thM = nil end
  end
  if vs and not laeuft and not t.thM and vs >= TH_AB then
    if t.kand == nil and not an then t.kand = { h, now } end
    t.thT, t.thU = t.thT + dt, 0
  else
    t.thU = t.thU + dt
    if laeuft or vs == nil or vs < 0 or t.thU >= TH_DELLE then t.thT, t.kand = 0, nil end
  end
  if not an and t.kand and t.thT >= TH_S then
    th = { an = true, h0 = t.kand[1] or h, t0 = t.kand[2], sink = 0 }
    t.th, t.kand = th, nil
  end
  if th and th.an then
    if h and th.h0 == nil then th.h0, th.t0 = h, now end
    if h then                                      -- der Gewinn ist der höchste Stand, nie negativ
      local g = h - th.h0
      if th.gew == nil then th.gew, th.dauer = max(0, g), g > 0 and now - th.t0 or 0
      elseif g > th.gew then th.gew, th.dauer = g, now - th.t0 end
    end
    if vs and vs >= TH_AB then th.sink = 0 elseif vs == nil or vs < TH_AB * 0.5 then th.sink = th.sink + dt end
    if laeuft or th.sink >= TH_AUS then th.an = false end
  end
end

-- h = Höhe über dem Start, vs = Steigen, motor = läuft er (nil = keiner), kupplung = ausgeklinkt (nil = kein Schalter), zeit = Flugzeit
-- bisher. Rückgabe: fliegt es, und bei der Landung die Flugzeit bis zum Aufsetzen.
function M.lesen(w, now, dt, h, vs, motor, kupplung, zeit, setze)
  local t, e = w.sg, w.L.equipment.glider or {}
  local quelle, laeuft, ende = e.release or 1, motor == true, nil
  if quelle == 2 and kupplung == nil then quelle = 1 end   -- Schleppkupplung, aber kein Schalter gewählt: automatisch
  local echt = min(dt, 1800)                       -- stand das Lua still, läuft die Motorzeit trotzdem
  dt = min(dt, 1)
  if h and w.tele then
    if t.hGut and abs(h - t.hGut) > SPRUNG_M and now - t.tGut < LUECKE_S and now - (t.tSprung or now) < SPRUNG_S then
      t.tSprung, h = t.tSprung or now, t.hGut
    else t.hGut, t.tGut, t.tSprung = h, now, nil end
  end
  if h and not t.bGelesen then t.null, t.bGelesen = t.null or (w.dauer.sgB or 0) > 0 and w.dauer.sgB or nil, true end   -- Funke am Boden neu gestartet
  if t.null and h then t.null = max(0, min(t.null, h)) if t.null == 0 then t.null, w.dauer.sgB, w.dateiOffen = nil, nil, true end end   -- hinuntergetragen: der Boden geht mit, höchstens bis zum Start
  local null = t.null or 0                         -- Boden der letzten Landung über dem Start
  if h and h < null + START_H then t.boden = true end     -- vom Boden an dabei, nicht erst im Flug eingeschaltet
  local kommt = w.tele and h ~= nil
  if kommt then t.tDa = now end
  local luecke = not kommt and t.tDa ~= nil and now - t.tDa < LUECKE_S
  if kupplung ~= nil then
    if t.kAlt ~= nil and t.kAlt ~= kupplung then t.bewegt = true end
    t.kAlt = kupplung
  end
  local f = t.f
  local fort = nil
  -- Lief der Motor vor und gleich nach einer Empfangslücke, zählt die Lücke zur Motorzeit, wie bei der Flugzeit (werte.lua)
  local mz = t.mVor and echt or dt
  if not w.tele then t.mAus = t.mAus or t.mVor and t.tM or nil
  else
    if t.mAus and laeuft then mz = max(mz, now - t.mAus) end
    if laeuft or now - (w.tTeleDa or -9) >= 3 then t.mAus = nil end
    t.tM = laeuft and now or nil
  end
  if w.rec and laeuft and w.tele then t.motR = (t.motR or 0) + mz end
  -- Mit Höhe beginnt er beim Abheben: ein Probelauf am Boden löscht den letzten Flug nicht, der Motorlauf davor zählt aber mit
  if f == nil and laeuft and w.tele then
    if t.vor == nil then t.vor, t.vorM, t.gsVor = 0, {}, w.gs and w.gs.flug or 0 end   -- vorM: Min/Max seit dem Anlassen, gsVor: Kraftstoff bis dahin
    t.vor = t.vor + (t.mVor and echt or 0)
  elseif f == nil and not luecke then t.vor, t.vorM = nil, nil end
  t.ohneH = w.tele and h == nil and (t.ohneH or 0) + dt or 0
  local ohne = w.cfg.hoehe == nil and h == nil or t.ohneH > OHNE_S
  -- Die Höhe vom GPS schwankt am Boden um viele Meter: ohne Motor und Fahrt ist erst GPS_H ein Start
  local start = w.gpsH and t.boden and not laeuft and not w.saust and GPS_H or START_H
  -- der Weg von START_H bis dorthin gehört zum Flug
  -- Hinaufgetragen und dort gewartet zählt nicht: nur seit die Höhe zunimmt, mindestens 1 m in 10 s
  if f == nil and w.tele and start == GPS_H and h and h > null + START_H then
    t.steigt = (t.steigt or 0) + echt
    if t.steigH == nil or h > t.steigH + 1 then
      if t.steigH and now - t.steigT > 10 then t.steigt = 0 end
      t.steigH, t.steigT = h, now
    end
  elseif not luecke then t.steigt, t.steigH = nil, nil end
  -- diese Zeit gehört auch zum Flug; mit Motor oder nach einem Neustart in der Luft beginnt er sofort
  if f == nil and w.tele and h and h > null + start then t.ueber = t.ueber and t.ueber + dt or 0 elseif not luecke then t.ueber = nil end
  local steigt = max(t.steigt or 0, t.ueber or 0)
  if f == nil and w.tele and (h and h > null + start and (laeuft or w.rec or not t.boden or t.ueber >= DRUEBER_S) or laeuft and ohne) then   -- ohne Höhe beginnt der laufende Motor den Flug
    f = { hmax = h or 0, peak = h or 0, t = 0, unterT = 0, sinkS = 0, sinkT = 0, ruhig = 0, mot = t.vor or 0, ph = {}, art = 0 }
    local d, ok, u = w.dauer, pcall(os.time)
    if h and h > null + START_H and not t.boden then      -- Funke im Flug neu gestartet
      f.mitten = true
      local seit = d.sgU and ok and type(u) == "number" and (floor(u) - d.sgU) % 1000000
      if seit and seit <= FORT_S then f.hmax, f.mot, fort = max(h, d.sgH or 0), d.sgM or 0, (d.sgT or 0) + seit end
      if (w.dauer.ak or 0) > 0 then f.ak, f.art, f.fest = w.dauer.ak - 1, 1, true end
    elseif (w.dauer.ak or 0) > 0 then w.dauer.ak, w.dateiOffen = 0, true end
    local l = w.rec and t.letzt                    -- weiterer Start in derselben Aufzeichnung: höchste Höhe und Phasen laufen weiter
    if l then f.hmax, f.ph = max(f.hmax, l.hmax), l.ph end
    if w.rec and t.hR then f.hmax = max(f.hmax, t.hR) end
    t.f, t.letzt, t.th, t.kand, t.thT, t.tSich = f, f, nil, nil, 0, now - (laeuft and MOTOR_S or SICHERN_S) + ((fort or steigt > 5) and 1 or 10)   -- weitergeführt: gleich sichern, die Uhrzeit gilt für den nächsten Neustart
    t.kVor, t.mVor = kupplung, motor
    t.neu = not f.mitten                           -- nach einem Neustart im Flug beginnt nichts neu
    if steigt > 0 and not laeuft then t.vor = max(t.vor or 0, steigt) end
    t.steigt, t.steigH, t.ueber = nil, nil, nil
    f.vor, f.vorM, f.sprit = t.vor, t.vorM, t.vor and w.gs and max(0, w.gs.flug - (t.gsVor or w.gs.flug)) or 0
    t.vor, t.vorM = nil, nil
  end
  if f and w.tele then
    f.t = f.t + dt
    if laeuft then f.mot, f.lief = f.mot + mz, true end
    if t.mVor and motor == false then t.merk = true end
    if w.phase then f.ph[w.phase] = (f.ph[w.phase] or 0) + dt end
    f.phase = w.phase
    if not luecke and h then
      if h > f.hmax then f.hmax = h end
      if kupplung and t.kVor == false and quelle <= 2 and f.art ~= 1 then ausgeklinkt(w, f, h, 1, true) end
      -- t.hAn: letzte Höhe mit laufendem Motor. Stellte er in einer Lücke ab, gilt die grössere der beiden Höhen davor und danach
      if laeuft and f.pause and now - f.pause < PAUSE_S then f.fest = false end   -- nur eine Gaspause: das nächste Abstellen zählt
      if laeuft then f.pause = nil end
      if (t.mVor or t.hAn) and motor == false and (quelle == 1 or quelle == 3) and not f.fest then ausgeklinkt(w, f, t.mVor and h or max(h, t.hAn), 2, not w.motU) f.pause = now end
      local hoch = not f.mitten and f.hmax > null + START_H and ((quelle == 4 and not f.fest) or (quelle == 1 and not f.lief and (f.art == 0 or f.still)))
      if hoch then
        if h > f.peak then f.peak, f.unterT, f.sinkS, f.peakT = h, 0, 0, f.t else f.unterT = f.unterT + dt end
        local sinkt = (vs ~= nil and vs < -0.3) or (vs == nil and h < f.peak - 1)
        if sinkt then f.sinkS = f.sinkS + dt end
        f.sinkT = sinkt and f.sinkT + dt or 0
        if f.sinkT >= SINK_S and not (f.still and f.ak == f.peak) then
          -- noch eingeklinkt und die Kupplung wird benutzt: Sinken im Schlepp, nur merken
          ausgeklinkt(w, f, f.peak, 3, quelle == 4, quelle == 1 and kupplung == false and t.bewegt)
        elseif f.still and f.unterT >= STILL_S and h <= f.peak - STILL_M and f.sinkS >= STILL_SINK and (f.peakT or 1e9) <= STILL_AB then
          ausgeklinkt(w, f, f.peak, 3, false)
        end
      end
      thermik(t, vs, h, laeuft, now, dt)
      local still = (vs == nil or abs(vs) < 0.5) and not laeuft
      if w.saust and f.ruhig > 4 then f.ruhig = 0 end   -- GPS hinkt bis 3 s nach: länger ruhig, aber mit Fahrt über Grund, ist keine Landung
      if h < null + END_H and still then
        if f.ruhig > 0 and not w.gpsH and max(h, f.rHi or h) - min(h, f.rLo or h) > LIEGT_M then f.ruhig = 0 end   -- weiche Bögen am Hang
        if f.ruhig == 0 then f.zeitB, f.rHi, f.rLo = zeit, h, h end
        f.ruhig, f.rHi, f.rLo = f.ruhig + dt, max(h, f.rHi or h), min(h, f.rLo or h)
      else f.ruhig = 0 end
      if h >= null + END_H or laeuft or w.saust or w.gpsH or f.bT == nil or max(h, f.bHi) - min(h, f.bLo) > BAND_M then f.bT, f.bHi, f.bLo, f.bZ = 0, h, h, zeit
      else f.bT, f.bHi, f.bLo = f.bT + dt, max(h, f.bHi), min(h, f.bLo) end
      if f.bT >= BAND_S then f.ruhig, f.zeitB = TIEF_S, f.bZ end
      f.unten = h < null + END_H and not laeuft
      -- höher gelandet
      if not still or w.saust and (f.lT or 0) > 4 or f.lT == nil or max(h, f.lHi) - min(h, f.lLo) > LIEGT_M then f.lT, f.lHi, f.lLo, f.lZ, f.auf0 = 0, h, h, zeit, nil
      else f.lT, f.lHi, f.lLo = f.lT + dt, max(h, f.lHi), min(h, f.lLo) end
      if f.auf0 and f.lT >= (h > null + 15 and 20 or 6) then f.lT = LIEGT_S end   -- im Liegen «Auf 0» gedrückt: nicht die ganze Minute abwarten
      if f.lT >= LIEGT_S and h >= null + END_H and h <= null + END_H + LIEGT_H then f.ruhig, f.zeitB, f.unten, t.null = TIEF_S, f.lZ, true, h w.dauer.sgB = max(0, floor(h)) end
    end
    -- Höhensensor im Flug ausgefallen: eine Minute lang am selben Ort heisst gelandet
    local p = h == nil and w.tele and (t.ohneH or 0) > OHNE_S and not laeuft and w.gp and w.gp.jetzt
    if p then
      if f.ort == nil or w.GPS.abstand(f.ort, p) > ORT_M then f.ort, f.ortT, f.ortZ = { p[1], p[2] }, now, zeit
      elseif now - f.ortT >= LIEGT_S then f.ruhig, f.zeitB = TIEF_S, f.ortZ end
    else f.ort = nil end
    if f.ruhig >= (h and h < null - TIEF_M and not f.auf0 and TIEF_S or RUHIG_S) and (h or p) and not luecke then
      ende = f.zeitB
      if f.lueV and ende <= f.lueN + 3 then ende = min(ende, f.lueV) end   -- nach einer langen Empfangslücke stand er schon da: der Fussweg ist keine Flugzeit
      t.f, t.bewegt = nil, nil
      if w.rec then w.dauer.reH = max(0, floor(f.hmax)) end
      w.dauer.ak, w.dateiOffen = 0, true
      w.dauer.sgT, w.dauer.sgU, w.dauer.sgH, w.dauer.sgM, w.dauer.sgL, w.dauer.sgA, w.dauer.sgN, w.dauer.sgW = nil, nil, nil, nil, nil, nil, nil, nil
      if t.th then t.th.an = false end
    end
  end
  if f and h == nil and w.cfg.hoehe == nil then f.unten = not laeuft end   -- ohne Höhensensor: steht der Motor, kann er gelandet sein
  -- sonst alle 60 s, bei laufendem Motor alle 30 s, dazu beim Ausklinken und wenn der Motor abstellt
  if t.f and w.tele and not f.unten and (t.merk or now - (t.tSich or now) >= (laeuft and MOTOR_S or SICHERN_S)) then M.sichern(w, now, zeit) end
  if not luecke then t.kVor, t.mVor = kupplung, motor end
  if kommt then t.hAn = laeuft and h or nil end
  if now - (t.tRing or -10) >= 1 then
    t.tRing = now - (t.tRing or -10) < 1.5 and t.tRing + 1 or now   -- 20 Werte sind 20 s
    local r, s, n = t.ring, 0, 0
    r[#r + 1] = w.tele and vs or false
    if #r > 20 then table.remove(r, 1) end
    for _, x in ipairs(r) do if x then s, n = s + x, n + 1 end end
    t.mittel = n > 0 and s / n or nil
  end
  local l = t.letzt                                -- nach der Landung bleiben die Werte bis zum nächsten Flug stehen
  local hoch = l and l.hmax or w.rec and t.hR or 0  -- 0: in diesem Flug kam nie eine Höhe
  setze("altitudeMax", hoch > 0 and hoch or nil) setze("releaseHeight", l and l.ak) setze("climbAverage", w.tele and t.mittel or nil)
  -- Winde, Gummi oder Schlepp: bis zum Ausklinken ist das Steigen der Start, keine Thermik
  local th = t.th
  if t.f and not t.f.mitten and t.f.art == 0 and (quelle == 4 or quelle == 1 and not t.f.lief or quelle == 2 and kupplung == false) then th = nil end
  setze("thermalGain", th and th.gew) setze("thermalTime", th and th.dauer)
  setze("phaseTime", l and l.phase and l.ph[l.phase] or nil)
  local neu = t.neu
  t.neu = nil
  return t.f ~= nil, ende, neu and l or nil, w.rec ~= nil and (t.motR or 0) or w.rec == nil and l and l.mot or nil, fort
end

return M
