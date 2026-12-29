// Erzeugt projects/core/src/lib/catalog.data.ts aus den Beschreibungen der heutigen Luas (tools/luas/*.json) und den
// 16 Vorlagen des Konzepts (tools/vorlagen-quelle.json). Aufruf: npm run daten
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const hier = path.dirname(fileURLToPath(import.meta.url))
const L = {}
for (const n of ['electric', 'heli', 'jet', 'glider', 'dlg', 'gas_ecu', 'gas_carb']) L[n] = JSON.parse(fs.readFileSync(path.join(hier, 'luas', n + '.json'), 'utf8'))
const ART = { electric: 'electric', heli: 'heli', jet: 'jet', glider: 'glider', dlg: 'dlg', gas_ecu: 'gas', gas_carb: 'gas' }

// Einheitliche Werte: Id -> { de?, en? (nur wenn der alte Name mehrdeutig ist), s: Beispielwert, r: gehört zur Gruppe Receiver, q: { Lua: alter Name } }
const gas = (k) => ({ gas_ecu: k, gas_carb: k })
const W = {
  batteryPct: { s: 64, q: { electric: 'akku_proz', heli: 'akku_proz', glider: 'antrieb_proz' } },
  battery2Pct: { s: 61, q: { electric: 'akku2_proz' } },
  cellVoltage: { de: 'Zelle', en: 'Cell', s: 3.78, q: { electric: 'zelle', heli: 'zelle', glider: 'akku1_zelle', ...gas('akku1_zelle') } },
  cell2Voltage: { s: 3.8, q: { electric: 'zelle_2', glider: 'akku2_zelle', ...gas('akku2_zelle') } },
  cell3Voltage: { s: 3.82, q: { glider: 'akku3_zelle', ...gas('akku3_zelle') } },
  cellDifference: { s: 0.02, q: { electric: 'zelle_diff', ...gas('akku_diff') } },
  packVoltage: { s: 22.7, q: { electric: 'spannung', heli: 'spannung', glider: 'antrieb_u', ...gas('akku1_v') } },
  pack2Voltage: { s: 22.8, q: { electric: 'spannung_2', ...gas('akku2_v') } },
  pack3Voltage: { s: 7.8, q: { ...gas('akku3_v') } },
  current: { s: 39, q: { electric: 'strom', heli: 'strom', glider: 'strom' } },
  power: { s: 870, q: { electric: 'leistung', heli: 'leistung' } },
  energy: { s: 31.2, q: { electric: 'energie' } },
  usedMah: { s: 1840, q: { electric: 'verbraucht', heli: 'verbraucht', glider: 'verbrauch' } },
  usedPct: { s: 36, q: { electric: 'verbraucht_proz' } },
  rpm: { s: 7850, q: { electric: 'drehzahl', heli: 'drehzahl', ...gas('rpm') } },
  escTemp: { s: 46, q: { electric: 'reglertemp', heli: 'reglertemp' } },
  altitude: { s: 86, q: { electric: 'hoehe', jet: 'hoehe', glider: 'hoehe', dlg: 'altitude', ...gas('hoehe') } },
  vario: { de: 'Vario', en: 'Vario', s: 1.8, q: { electric: 'vario', glider: 'vario', dlg: 'vario', ...gas('vario') } },
  speed: { de: 'Speed', en: 'Speed', s: 142, q: { electric: 'speed', jet: 'speed', glider: 'speed', ...gas('speed') } },
  flightTime: { s: 266, q: { electric: 'flugzeit', heli: 'flugzeit', glider: 'flugzeit', dlg: 'flight_time' } },
  flights: { s: 8, q: { electric: 'fluege', heli: 'fluege' } },
  throttle: { de: 'Gas %', en: 'Throttle %', s: 62, q: { electric: 'gas_proz', heli: 'gas_proz', jet: 'gas_proz', ...gas('gas') } },
  motorState: { s: 1, q: { electric: 'motor', glider: 'motor' } },
  signalDb: { de: 'Empfang (RSSI)', en: 'Signal (RSSI)', s: 78, r: 1, q: { electric: 'rssi', heli: 'rssi', jet: 'empfang' } },
  signal2Db: { de: 'Empfang 2 (RSSI)', en: 'Signal 2 (RSSI)', s: 74, r: 1, q: { jet: 'empfang_2' } },
  signalPct: { de: 'Empfang %', en: 'Signal %', s: 97, r: 1, q: { glider: 'empfang', dlg: 'signal', ...gas('rssi') } },
  linkQuality: { s: 100, r: 1, q: { electric: 'lq' } },
  rssi24: { s: 78, r: 1, q: { electric: 'rssi_24', glider: 'rssi_24' } },
  rssi900: { s: 64, r: 1, q: { electric: 'rssi_900', glider: 'rssi_900' } },
  vfr24: { s: 98, r: 1, q: { electric: 'vfr_24', glider: 'vfr_24' } },
  vfr900: { s: 91, r: 1, q: { electric: 'vfr_900', glider: 'vfr_900' } },
  rxVfr: { s: 99, r: 1, q: { electric: 'rx_vfr', glider: 'rx_vfr' } },
  rx1SignalPct: { s: 96, r: 1, q: gas('rx1_rssi') },
  rx2SignalPct: { s: 94, r: 1, q: gas('rx2_rssi') },
  bec: { s: 8.1, r: 1, q: { electric: 'bec', heli: 'bec' } },
  rxBattery: { de: 'Empfängerakku', en: 'Receiver battery', s: 7.9, r: 1, q: { jet: 'rx_akku', glider: 'empf_u', dlg: 'rx_battery', ...gas('rx_batt') } },
  rxBattery2: { de: 'Empfängerakku 2', en: 'Receiver batt. 2', s: 7.8, r: 1, q: { jet: 'rx_akku_2', electric: 'bec_2' } },
  rxBatteryPct: { s: 82, r: 1, q: { glider: 'empf_proz' } },
  governor: { s: 5, q: { heli: 'governor' } },
  armed: { s: 1, q: { heli: 'scharf' } },
  pidProfile: { s: 2, q: { heli: 'pid_profil' } },
  rateProfile: { s: 1, q: { heli: 'rate_profil' } },
  turbineRpm: { de: 'Turbine Drehzahl', en: 'Turbine RPM', s: 112000, q: { jet: 'drehzahl' } },
  shaftRpm: { s: 5800, q: { jet: 'welle' } },
  egt: { s: 640, q: { jet: 'egt' } },
  fuelPct: { de: 'Kraftstoff %', en: 'Fuel %', s: 72, q: { jet: 'kraftstoff_proz', ...gas('tank_proz') } },
  fuelMl: { de: 'Kraftstoff ml', en: 'Fuel ml', s: 2950, q: { jet: 'kraftstoff_ml', ...gas('tank_ml') } },
  fuelFlow: { de: 'Kraftstofffluss', en: 'Fuel flow', s: 240, q: { jet: 'fluss', ...gas('fluss') } },
  fuelUsed: { de: 'Kraftstoff verbraucht', en: 'Fuel used', s: 1250, q: gas('verbrauch') },
  fuelPressure: { s: 3.1, q: { gas_ecu: 'druck' } },
  timeLeft: { s: 24, q: gas('restzeit') },
  pump: { s: 1.9, q: { jet: 'pumpe' } },
  thrust: { s: 120, q: { jet: 'schub' } },
  ecuBattery: { de: 'ECU-Akku', en: 'ECU battery', s: 7.6, q: { jet: 'ecu_akku', gas_ecu: 'ecu_v' } },
  ecuCurrent: { s: 2.4, q: { jet: 'ecu_strom' } },
  engineTime: { de: 'Motorlaufzeit', en: 'Engine time', s: 312, q: { jet: 'laufzeit', glider: 'motorzeit', ...gas('laufzeit') } },
  turbineState: { de: 'Turbine Status', en: 'Turbine status', s: 3, q: { jet: 'status' } },
  turbineRuns: { s: 14, q: { jet: 'laeufe' } },
  altitudeMax: { s: 242, q: { glider: 'hoehe_max' } },
  releaseHeight: { s: 152, q: { glider: 'ausklinkhoehe' } },
  climbAverage: { s: 0.9, q: { glider: 'vario_mittel' } },
  thermalGain: { s: 64, q: { glider: 'thermik_gewinn' } },
  thermalTime: { s: 95, q: { glider: 'thermik_dauer' } },
  phaseTime: { s: 41, q: { glider: 'phase_zeit' } },
  gliderState: { de: 'Zustand Segler', en: 'Glider state', s: 1, q: { glider: 'zustand' } },
  launchHeight: { s: 58, q: { dlg: 'launch_height' } },
  launchBest: { de: 'Beste Wurfhöhe', en: 'Best launch', s: 63, q: { dlg: 'best' } },
  flightPhase: { s: 1, q: { dlg: 'flight_phase' } },
  workingTime: { s: 412, q: { dlg: 'f3k_working_time' } },
  launches: { s: 5, q: { dlg: 'launches' } },
  cylinder1: { s: 142, q: gas('cht1') }, cylinder2: { s: 138, q: gas('cht2') }, cylinder3: { s: 134, q: gas('cht3') },
  cylinder4: { s: 130, q: gas('cht4') }, cylinder5: { s: 136, q: gas('cht5') },
  cylinderMax: { s: 142, q: gas('cht_max') },
  cylinderDifference: { s: 4, q: gas('cht_diff') },
  channelCurrentMax: { s: 3.2, q: gas('kanalstrom_max') },
  engineState: { de: 'Motor Zustand', en: 'Engine state', s: 2, q: gas('zustand') },
  ignition: { s: 1, q: gas('zuendung') },
}
const wert = (lua, s) => { const w = L[lua].werte.find((x) => x.s === s); if (!w) throw new Error(`${lua}: Wert ${s} fehlt`); return w }
// Vibration ab Werk: Angabe am Grenzwert, sonst die Einstellung des Luas
const vibriert = (l, g) => (g && typeof g.vibration === 'boolean' ? g.vibration : (L[l].einstellungen.find((e) => e.s === 'vibration') || { werk: true }).werk)
const benutzt = new Set()
const values = Object.entries(W).map(([id, d]) => {
  const qs = Object.entries(d.q), [l0, s0] = qs[0], w0 = wert(l0, s0)
  const v = { id, name: d.de ? { de: d.de, en: d.en } : w0.name, unit: w0.einheit || '', decimals: w0.stellen || 0, sample: d.s, models: [...new Set(qs.map(([l]) => ART[l]))], receiver: !!d.r, ranges: {}, limits: {}, legacy: d.q }
  for (const [l, s] of qs) {
    benutzt.add(l + ':' + s)
    const w = wert(l, s), g = (L[l].standard.grenzen || {})['lua:' + s]
    if ((w.einheit || '') !== v.unit) throw new Error(`${id}: Einheit verschieden (${l} ${w.einheit} / ${v.unit})`)
    if (Number.isFinite(w.min) && !v.ranges[ART[l]]) v.ranges[ART[l]] = [id === 'throttle' ? 0 : w.min, w.max]   // Gas % rechnet das Lua immer auf 0 bis 100
    if (w.grenzeRichtung && !v.limits[ART[l]]) v.limits[ART[l]] = { below: w.grenzeRichtung === 'unter', warn: g && !g.aus && g.warnung !== undefined ? g.warnung : null, alarm: g && !g.aus && g.alarm !== undefined ? g.alarm : null, vibration: vibriert(l, g) }
  }
  const zustaende = (w) => w.zustaende && w.zustaende.map((z) => ({ value: z.wert, name: { de: z.de, en: z.en }, color: 'rgb(' + z.farbe.join(',') + ')' }))
  if (w0.zustaende) v.states = zustaende(w0)
  // Weichen Zustände oder Kommastellen einer Modellart ab, stehen sie einzeln da
  for (const [l, s] of qs.slice(1)) {
    const w = wert(l, s), z = zustaende(w), o = {}
    if (!!z !== !!v.states) throw new Error(`${id}: Zustände nur in einem Teil der Luas (${l})`)
    if (z && JSON.stringify(z) !== JSON.stringify(v.states)) o.states = z
    if ((w.stellen || 0) !== v.decimals) o.decimals = w.stellen || 0
    if (Object.keys(o).length && ART[l] !== ART[l0]) v.variants = { ...v.variants, [ART[l]]: { ...(v.variants || {})[ART[l]], ...o } }
  }
  if (w0.zeit || w0.einheit === 's') v.time = true
  return v
})
// Glider warnt bei VFR je Band und auf RX VFR über Einstellungen statt über Grenzen am Wert
const einst = (l, s) => L[l].einstellungen.find((e) => e.s === s).werk
for (const [id, warn, alarm] of [['vfr24', einst('glider', 'vfr_w'), null], ['vfr900', einst('glider', 'vfr_w'), null], ['rxVfr', null, einst('glider', 'vfr_a')]]) {
  const v = values.find((x) => x.id === id); if (!v) throw new Error(id + ' fehlt')
  v.limits.glider = { below: true, warn, alarm, vibration: vibriert('glider') }
}
// Der Empfängerakku in Prozent warnt wie der Antriebsakku: Hinter einem BEC zeigt die Spannung den leeren Akku erst ganz am Schluss
{ const v = values.find((x) => x.id === 'rxBattery'); v.variants = { ...v.variants, dlg: { ...v.variants?.dlg, decimals: 2 } } }   // 1S im Wurfgleiter: 3,55 V
values.find((v) => v.id === 'rxBatteryPct').limits.glider = { below: true, warn: 30, alarm: 20, vibration: vibriert('glider') }
// Die Abtriebswelle dreht viel langsamer als die Turbine: mit deren Bereich blieben Ring und Balken leer
values.find((v) => v.id === 'shaftRpm').ranges.jet = [0, 10000]
// Flugphase: die Namen kommen aus dem Modell. Das Studio zeigt die Phasen des Projekts, ohne eigene Liste diese Beispiele. Jedes Modell kennt Flugphasen.
Object.assign(values.find((v) => v.id === 'flightPhase'), { sample: 2, models: [...new Set(Object.values(ART))], states: [['Start', 'Launch'], ['Thermik', 'Thermal'], ['Speed', 'Speed'], ['Landung', 'Landing']].map(([de, en], i) => ({ value: i + 1, name: { de, en }, color: 'rgb(46,204,113)' })) })
// Neu in Lua Studio: Ethos-Sensor «RX» sagt, welcher Empfänger gerade Telemetrie sendet (0, 1, 2)
// «WARMLAUF» braucht eine Schwelle für kalte Zylinder, die es im Studio nicht gibt
{ const v = values.find((x) => x.id === 'engineState'); v.states = v.states.filter((x) => x.value !== 1) }
values.splice(values.findLastIndex((v) => v.receiver) + 1, 0, { id: 'activeReceiver', name: { de: 'Aktiver Empfänger', en: 'Active receiver' }, unit: '', decimals: 0, sample: 0, models: Object.values(ART).filter((x, i, l) => l.indexOf(x) === i), receiver: true, ranges: {}, limits: {}, legacy: {}, sensor: { appId: 0xf101, subId: 1 }, states: [0, 1, 2].map((n) => ({ value: n, name: { de: `RX ${n + 1}`, en: `RX ${n + 1}` }, color: ['rgb(64,220,110)', 'rgb(92,184,255)', 'rgb(195,155,255)'][n] })) })
// Neu in Lua Studio: Spannung des Senders. Der Bereich gilt für 2 Zellen; auf der Funke kommt er aus system.voltageRange()
values.push({ id: 'radioVoltage', name: { de: 'Senderakku', en: 'Radio battery' }, unit: 'V', decimals: 1, sample: 7.9, models: Object.values(ART).filter((x, i, l) => l.indexOf(x) === i), receiver: true, ranges: { electric: [6.4, 8.4] }, limits: {}, legacy: {}, system: 'MAIN_VOLTAGE' })
// Neu in Lua Studio: zeigt einen Timer von Ethos, im Widget-Menü gewählt. Start, Stopp, Richtung und Ansagen macht Ethos
values.splice(values.findIndex((v) => v.id === 'flightTime') + 1, 0, { id: 'stopwatch', name: { de: 'Stoppuhr', en: 'Stopwatch' }, unit: 's', decimals: 0, sample: 272, models: [...new Set(Object.values(ART))], receiver: false, ranges: {}, limits: {}, legacy: {}, time: true })
// Neu in Lua Studio: GPS, eigene Gruppe. Gerechnet in lua/luabuild/gps.lua
{ const alle = [...new Set(Object.values(ART))], gps = (id, de, en, unit, decimals, sample, bereich, mehr = {}) => ({ id, name: { de, en }, unit, decimals, sample, models: alle, receiver: false, ranges: bereich ? { electric: bereich } : {}, limits: {}, legacy: {}, ...mehr })
  values.push(gps('distance', 'Distanz', 'Distance', 'm', 0, 185, [0, 500]), gps('trip', 'Trip', 'Trip', 'km', 2, 2.35, [0, 10]),
    gps('position', 'Position', 'Position', '', 0, 1, null, { states: [{ value: 1, name: { de: 'N 46.94809°|E 7.44744°', en: 'N 46.94809°|E 7.44744°' }, color: 'rgb(255,255,255)' }] }),
    gps('course', 'Kurs', 'Course', '', 0, 48, null, { compass: true }), gps('satellites', 'Satelliten', 'Satellites', '', 0, 14, [0, 20])) }
// Neu in Lua Studio: Kopfdrehzahl des Helis neben einem Verbrenner, dort gehört «Drehzahl» dem Motor
values.splice(values.findIndex((v) => v.id === 'rpm') + 1, 0, { id: 'headSpeed', name: { de: 'Kopfdrehzahl', en: 'Head speed' }, unit: 'U/min', decimals: 0, sample: 1650, models: ['heli'], receiver: false, ranges: { heli: [0, 2400] }, limits: {}, legacy: {} })
// Zustand der Turbine: gross geschrieben wie die Statustexte auf der Funke (status.lua)
for (const x of values.find((v) => v.id === 'turbineState').states) for (const l of ['de', 'en']) x.name[l] = x.name[l][0].toUpperCase() + x.name[l].slice(1)
const fehlt = Object.entries(L).flatMap(([l, d]) => d.werte.map((w) => l + ':' + w.s)).filter((x) => !benutzt.has(x))
if (fehlt.length) throw new Error('Nicht zugeordnet: ' + fehlt.join(', '))

// ---------- Ausrüstungsfragen ----------
const wahl = (id, lua, s, o = {}) => {
  const e = L[lua].einstellungen.find((x) => x.s === s); if (!e) throw new Error(`${lua}: Einstellung ${s} fehlt`)
  const q = { id, name: o.name || e.name, legacy: { [lua]: s } }
  if (e.auswahl) return { ...q, kind: 'choice', initial: String(e.werk), options: e.auswahl.map((a) => ({ value: String(a.wert), name: a.name })), ...(o.when ? { when: o.when } : {}) }
  return { ...q, kind: 'number', initial: o.initial ?? e.werk, min: e.min, max: o.max ?? e.max, step: o.step || 1, unit: e.einheit || '', ...(o.when ? { when: o.when } : {}), ...(o.hint ? { hint: o.hint } : {}) }
}
const t = (de, en) => ({ de, en })
// 0 heisst nicht «errechnet»: ohne Zellensensor bleiben Zelle und Akku % leer
const ZELLEN = t('Zellenzahl (0 = vom Zellensensor)', 'Cell count (0 = from cell sensor)')
const opt = (l) => l.map(([value, de, en]) => ({ value, name: t(de, en || de) }))
const HERST = L.jet.einstellungen.find((e) => e.s === 'hersteller').auswahl, VS = L.jet.einstellungen.find((e) => e.s === 'vs_ecu').auswahl
// Turbinen: Hersteller mit eigener Telemetrie, dazu alle, die über den VSpeak-Converter kommen (Wert «vspeak:<Nr.>»)
const turbinen = [
  ...HERST.filter((h) => !/VSpeak|von Hand/.test(h.name.de)).map((h) => ({ value: 'maker:' + h.wert, name: h.name })),
  ...VS.filter((v) => v.wert > 0).map((v) => ({ value: 'vspeak:' + v.wert, name: t(v.name.de + ' (VSpeak-Converter)', v.name.en + ' (VSpeak converter)') })),
  ...HERST.filter((h) => /von Hand/.test(h.name.de)).map((h) => ({ value: 'maker:' + h.wert, name: h.name })),
]
const equipment = {
  electric: [wahl('batteryType', 'electric', 'akkuart'), wahl('cells', 'electric', 'zellenzahl', { name: ZELLEN }), wahl('capacity', 'electric', 'kapaz', { step: 100, max: 100000, initial: 0, hint: t('Bei 0 kommt Akku % aus der Zellenspannung. Für Verbraucht % die Kapazität deines Akkus eintragen.', 'With 0, battery % comes from the cell voltage. For used %, enter the capacity of your battery.') }),
    { id: 'batteries', name: t('Antriebsakkus', 'Flight batteries'), kind: 'choice', initial: '1', options: opt([['1', '1'], ['2', '2']]), legacy: { electric: 'z2modus' } },
    wahl('battery2Type', 'electric', 'akkuart2', { when: ['batteries', '2'] }), wahl('cells2', 'electric', 'zellenzahl2', { when: ['batteries', '2'] })],
  heli: [wahl('heliBatteryType', 'heli', 'akkutyp'), wahl('heliCells', 'heli', 'zellen', { name: ZELLEN }), wahl('heliCapacity', 'heli', 'kapaz', { step: 100, max: 100000, name: t('Kapazität', 'Capacity') })],
  jet: [{ id: 'turbine', name: t('Turbine / ECU', 'Turbine / ECU'), kind: 'choice', initial: 'maker:0', options: turbinen, legacy: { jet: 'hersteller' } },
    wahl('ecuBatteryType', 'jet', 'ecu_art'), wahl('ecuCells', 'jet', 'ecu_zellen'), wahl('jetTank', 'jet', 'tank', { step: 100 })],
  glider: [wahl('gliderKind', 'glider', 'modell'), wahl('releaseSource', 'glider', 'ak_quelle'), { ...wahl('batteryType', 'electric', 'akkuart', { when: ['gliderKind', '2'] }), id: 'gliderBatteryType', legacy: { glider: 'a1Typ' } }, { ...wahl('cells', 'electric', 'zellenzahl', { name: ZELLEN, when: ['gliderKind', '2'] }), id: 'gliderCells', legacy: {} }, wahl('gliderCapacity', 'glider', 'kap', { step: 100, max: 100000, when: ['gliderKind', '2'] }),
    { id: 'rxSupply', name: t('Empfänger läuft über', 'Receiver runs on'), kind: 'choice', initial: '1', options: opt([['1', 'eigenen Akku direkt', 'own battery directly'], ['2', 'eigenen Akku mit BEC', 'own battery with BEC'], ['3', 'BEC am Antriebsakku', 'BEC on the flight battery']]), legacy: {} },
    { id: 'rxPack', name: t('Empfängerakku', 'Receiver battery'), kind: 'choice', when: ['rxSupply', '1'], initial: '1:2', options: opt([['1:2', '2S LiPo'], ['2:2', '2S LiHV'], ['3:2', '2S LiFe'], ['4:2', '2S Li-Ion'], ['1:1', '1S LiPo'], ['5:4', '4 Zellen NiMH', '4 cells NiMH'], ['5:5', '5 Zellen NiMH', '5 cells NiMH']]), legacy: {} },
    { id: 'rxBecPack', name: t('Akku vor dem BEC', 'Battery before the BEC'), kind: 'choice', when: ['rxSupply', '2'], initial: '1:3', options: opt([['1:2', '2S LiPo'], ['1:3', '3S LiPo'], ['1:4', '4S LiPo'], ['2:2', '2S LiHV'], ['2:3', '3S LiHV'], ['3:3', '3S LiFe'], ['3:4', '4S LiFe'], ['4:2', '2S Li-Ion'], ['4:3', '3S Li-Ion'], ['4:4', '4S Li-Ion']]), legacy: {} },
    { id: 'rxBecVolt', name: t('Spannung nach dem BEC', 'Voltage after the BEC'), kind: 'choice', when: ['rxSupply', '2', '3'], initial: '8.4', options: opt([['5', '5,0 V', '5.0 V'], ['5.5', '5,5 V', '5.5 V'], ['6', '6,0 V', '6.0 V'], ['6.6', '6,6 V', '6.6 V'], ['7', '7,0 V', '7.0 V'], ['7.4', '7,4 V', '7.4 V'], ['8', '8,0 V', '8.0 V'], ['8.4', '8,4 V', '8.4 V']]), legacy: {} }],
  dlg: [wahl('launchDetection', 'dlg', 'start_art'), wahl('landingDetection', 'dlg', 'land_art'), wahl('launchEnd', 'dlg', 'wurf_ende'), wahl('task', 'dlg', 'aufgabe'), { ...wahl('pokerTarget', 'dlg', 'poker_ziel', { step: 5, when: ['task', '7', '8'] }), hint: t('Gilt während der Arbeitszeit. Dafür die Kachel «F3K-Arbeitszeit» mit Start-Knopf einsetzen.', 'Applies during the working time. Add the “F3K working time” tile with its start button.') }],
  gas: [{ ...wahl('batteryType', 'electric', 'akkuart'), id: 'gasBatteryType', name: t('Akkuart', 'Battery type'), legacy: {} }, { id: 'engineKind', name: t('Gemischaufbereitung', 'Fuel system'), kind: 'choice', initial: 'ecu', options: opt([['ecu', 'ECU / Einspritzer', 'ECU / injection'], ['carb', 'Vergaser', 'Carburettor']]), legacy: {} },
    wahl('cylinders', 'gas_ecu', 'zyl_anz'), wahl('gasTank', 'gas_ecu', 'tank', { step: 100 })],
  free: [],
}
// Laut Ethos-Handbuch meldet je Band nur der gerade aktive Empfänger. Band, Anzahl und ein zweites Modul sind darum getrennte Fragen.
const receiver = [
  { id: 'band', name: t('Funkband', 'Radio band'), kind: 'choice', initial: '24', options: opt([['24', '2,4 GHz', '2.4 GHz'], ['900', '900 MHz'], ['24+900', '2,4 GHz und 900 MHz', '2.4 GHz and 900 MHz']]), legacy: {} },
  { id: 'receivers', name: t('Anzahl Empfänger', 'Number of receivers'), kind: 'choice', initial: '1', options: opt([['1', '1'], ['2', '2 oder mehr', '2 or more']]), legacy: {} },
  { id: 'externalModule', name: t('Zusätzlich externes Modul mit eigenem Empfänger', 'Additional external module with its own receiver'), kind: 'choice', initial: 'no', options: opt([['no', 'nein', 'no'], ['yes', 'ja', 'yes']]), legacy: {} },
  // Geräte, deren Werte Ethos nicht selbst als Sensor anlegt (geraet.lua). Beim Heli ist Rotorflight die Vorgabe, bei Turbinen fällt die Frage weg (catalog.ts).
  { id: 'device', name: t('Flugregler oder Zusatzsensor', 'Flight controller or add-on sensor'), kind: 'choice', initial: '0', options: opt([['0', 'keiner davon', 'none of these'], ['1', 'Rotorflight'], ['2', 'Betaflight'], ['3', 'openXsensor']]), legacy: {} },
]
// Gilt für jede Modellart
const voice = [{ id: 'phaseCall', name: t('Flugphasen ansagen', 'Announce flight modes'), kind: 'choice', initial: 'yes', options: opt([['yes', 'ja', 'yes'], ['no', 'nein', 'no']]), legacy: { dlg: 'ans_phase' } }]

// ---------- Vorlagen ----------
const V = JSON.parse(fs.readFileSync(path.join(hier, 'vorlagen-quelle.json'), 'utf8'))
const NAMEN = { 'electric sport': ['Sport und Scale', 'Sport and scale'], 'electric aerobatic': ['Kunstflug und 3D', 'Aerobatics and 3D'], 'electric speed': ['Speed und Hotliner', 'Speed and hotliner'], 'electric fpv': ['FPV und Weitstrecke', 'FPV and long range'], 'electric twin': ['Zwei Antriebsakkus', 'Two flight batteries'], 'heli allround': ['3D und Scale', '3D and scale'], 'heli contest': ['Wettbewerb', 'Contest'], 'jet sport': ['Sport', 'Sport'], 'jet large': ['Grossjet, zwei Empfänger', 'Large jet, two receivers'], 'jet turboprop': ['Turboprop, Turbinen-Heli', 'Turboprop, turbine heli'], 'glider thermal': ['Thermik, Hang, Schlepp', 'Thermal, slope, tow'], 'glider contest': ['Wettbewerb', 'Contest'], 'glider electric': ['E-Segler, FES', 'Electric glider, FES'], 'dlg training': ['Wurftraining', 'Launch training'], 'gas single': ['Ein- und Zweizylinder', 'One and two cylinders'], 'gas multi': ['Mehrzylinder', 'Multi cylinder'] }
const LUAS = { electric: ['electric'], heli: ['heli'], jet: ['jet'], glider: ['glider'], dlg: ['dlg'], gas: ['gas_ecu'] }
const templates = Object.entries(V).map(([k, l]) => {
  const art = k.split(' ')[0], lua = LUAS[art][0], zeilen = [...new Set(l.map((p) => p[2]))].sort((a, b) => a - b)
  const y = (v) => { const i = zeilen.indexOf(v); return i === 0 ? 0 : i === 1 ? 6 : 9 }
  const tiles = l.map(([titel, x, yy, b, h, d]) => {
    const alt = titel === 'ZYLINDER' ? 'cht_max' : (L[lua].werte.find((w) => w.name.de === titel) || {}).s
    const v = values.find((x) => x.legacy[lua] === alt); if (!v) throw new Error(`Vorlage ${k}: «${titel}» unbekannt`)
    const view = titel === 'ZYLINDER' ? 'cylinders' : v.states ? 'status' : d === 'ring' ? 'ring' : d === 'curve' ? 'curve' : d === 'r5' ? 'bar' : 'number'
    const oben = y(yy)
    return { value: v.id, view, x: Math.round((x - 6) / 198.5) * 6, y: oben, w: Math.round(b / 196) * 6, h: h > 300 ? 12 : h > 120 ? 6 : 3 }
  })
  return { id: k.replace(' ', '-'), model: art, name: t(...NAMEN[k]), tiles }
})
const aus = `// Automatisch erzeugt mit «npm run daten» (tools/katalog-erzeugen.mjs). Nicht von Hand ändern.\nimport type { EquipmentQuestion, ModelType, PageTemplate, ValueDef } from './types'\n\n` +
  `export const VALUES: readonly ValueDef[] = ${JSON.stringify(values, null, 1)}\n\nexport const EQUIPMENT: Readonly<Record<ModelType, readonly EquipmentQuestion[]>> = ${JSON.stringify(equipment, null, 1)}\n\n` +
  `export const RECEIVER_EQUIPMENT: readonly EquipmentQuestion[] = ${JSON.stringify(receiver, null, 1)}\n\nexport const VOICE_EQUIPMENT: readonly EquipmentQuestion[] = ${JSON.stringify(voice, null, 1)}\n\nexport const TEMPLATES: readonly PageTemplate[] = ${JSON.stringify(templates, null, 1)}\n`
fs.writeFileSync(process.argv[2] ?? path.join(hier, '../projects/core/src/lib/catalog.data.ts'), aus)   // anderes Ziel: für den Test
console.log(values.length, 'Werte', templates.length, 'Vorlagen', turbinen.length, 'Turbinen')
