import { alarmWait, hasFlightBattery, ownCurve, percentFrom } from './battery'
import { colLabel, colName, colShort, flightCols } from './flights'
import { workingTimeOf, ecuPack, rxPack, rxSensor, rxSupply, cellLimits, cellScale, cellType, isSailplane, savedAnswer, tankSize, isPlainButton, limitAt, chosenCells, cellSlots, cylinderCount, equipmentValue, equipmentQuestions, footStats, forModels, linkRows, resetOf, partsOf, rangeOf, rowHidden, templateById, tileName, valueDef } from './catalog'
import { colorNumber, colorsOf } from './colors'
import { plain } from './fonts'
import { HEADER_SHORT, headerOf, isBatteryValue } from './header'
import { photoOf, tidyPhotos } from './photo'
import { forProject, phasesOf, phasesSpoken } from './phase-bar'
import { alarmRule, alarmValues, carryAlarms, flightValues, lostAlarm, ownLimits, readProject } from './project'
import { barSpan, screenOf } from './screen'
import { ALIGNS } from './text'
import { zip } from './zip'
import type { Align, AlarmRule, AlarmStep, Project, Tile, ValueDef } from './types'

/*
 * Export auf die Funke. Das Lua selbst ist für alle Projekte gleich (Ordner `luabuild`), dazu kommt je Projekt eine
 * Datendatei mit der Gestaltung. Alles, was der Builder schon weiss, steht fertig ausgerechnet darin.
 */
export const RADIO_FOLDER = 'luabuild'
export const LAYOUT_FORMAT = 1
/** Werte, die das Lua auf der Funke heute liefert; die übrigen zeigen dort «--» */
export const RADIO_VALUES: readonly string[] = ['batteryPct', 'battery2Pct', 'cellVoltage', 'cell2Voltage', 'cellDifference', 'packVoltage', 'pack2Voltage', 'current', 'power', 'energy', 'usedMah', 'usedPct', 'rpm', 'headSpeed', 'escTemp', 'altitude', 'vario', 'speed', 'flightTime', 'flights', 'throttle', 'motorState', 'signalDb', 'signalPct', 'linkQuality', 'rssi24', 'rssi900', 'vfr24', 'vfr900', 'rxVfr', 'bec', 'rxBattery', 'rxBattery2', 'activeReceiver', 'radioVoltage']
/** Dazu mit Segler, DLG, Heli und Verbrenner: gerechnet auf der Funke wie in den bestehenden Luas */
const COMPUTED: readonly string[] = ['cell3Voltage', 'pack3Voltage', 'signal2Db', 'rx1SignalPct', 'rx2SignalPct', 'rxBatteryPct', 'flightPhase', 'governor', 'armed', 'pidProfile', 'rateProfile', 'altitudeMax', 'releaseHeight', 'climbAverage', 'thermalGain', 'thermalTime', 'phaseTime', 'gliderState', 'launchHeight', 'launchBest', 'launches', 'workingTime', 'stopwatch', 'cylinder1', 'cylinder2', 'cylinder3', 'cylinder4', 'cylinder5', 'cylinderMax', 'cylinderDifference', 'fuelUsed', 'fuelPressure', 'timeLeft', 'channelCurrentMax', 'engineState', 'ignition', 'distance', 'trip', 'position', 'course', 'satellites']
/** Werte mit eigener Quelle je Modellart: ohne diese Modellart gibt es sie nicht */
const BY_MODEL: Readonly<Record<string, readonly string[]>> = { gas: ['fuelPct', 'fuelMl', 'fuelFlow', 'ecuBattery', 'engineTime'], glider: ['engineTime'] }
/** Dazu mit Turbine: das Lua liest JetCat, Xicoy, SportECU und den VSpeak-Converter */
const TURBINE_VALUES: readonly string[] = ['turbineRpm', 'shaftRpm', 'egt', 'fuelPct', 'fuelMl', 'fuelFlow', 'pump', 'thrust', 'ecuBattery', 'ecuCurrent', 'engineTime', 'turbineState', 'turbineRuns']
/** Diese Werte lädt das Lua mit der Turbine nur, wenn das Modell eine hat oder ein eindeutiger Turbinenwert dabei ist (turbine.lua, AUCH) */
const SHARED: readonly string[] = ['fuelPct', 'fuelMl', 'fuelFlow', 'ecuBattery', 'engineTime']
/** Werte, bei denen das Lua den Verbrenner dazulädt (kern.lua, WANN) */
const GAS_ONLY: readonly string[] = ['cylinder1', 'cylinder2', 'cylinder3', 'cylinder4', 'cylinder5', 'cylinderMax', 'cylinderDifference', 'fuelUsed', 'fuelPressure', 'timeLeft', 'channelCurrentMax', 'engineState', 'ignition']
/** Werte des Projekts, für die es auf der Funke noch keine Daten gibt */
export function missingOnRadio(project: Project): readonly ValueDef[] {
  const used = usedValues(project), turbine = project.models.includes('jet') || used.some((id) => TURBINE_VALUES.includes(id) && !SHARED.includes(id)), gas = project.models.includes('gas') || used.some((id) => GAS_ONLY.includes(id))
  // Empfängerakku in % rechnet das Lua aus Art und Zellen, danach fragt nur der Segler
  return used.filter((id) => id === 'rxBatteryPct' && !project.models.includes('glider') || !RADIO_VALUES.includes(id) && !COMPUTED.includes(id) && !project.models.some((m) => BY_MODEL[m]?.includes(id)) && !(turbine && TURBINE_VALUES.includes(id)) && !(gas && BY_MODEL['gas'].includes(id))).map((id) => valueDef(id)!)
}

const partsFor = (p: Project, t: Tile) => partsOf(p, t.value, t.view)
function usedValues(p: Project): string[] {
  const ids = [...p.pages.flatMap((s) => s.tiles.flatMap((t) => [t.value, ...partsFor(p, t)])), ...headerOf(p).flatMap((f) => (f ? [f.source] : [])), ...flightValues(p), ...alarmValues(p)]
  return [...new Set(ids)].filter((id) => valueDef(id))
}
type Data = string | number | boolean | null | undefined | readonly Data[] | { readonly [key: string]: Data }
const rgb = (c: string) => ({ rgb: colorNumber(c) }) as unknown as Data
const ruleData = (r: AlarmRule, types: ReturnType<typeof cellLimits>): Data => { const step = (s: AlarmStep): Data => ({ at: limitAt(r.value, s.at), show: s.show || undefined, color: s.color && rgb(s.color), sound: s.sound || undefined, speech: s.speech || undefined, vib: s.vibration || undefined }); return { types: types ? types.map((x) => [...x]) : undefined, below: r.below || undefined, wait: alarmWait(r) === 1 ? undefined : alarmWait(r), prio: r.prio, warns: r.warns.map(step), alarm: r.alarm ? step(r.alarm) : undefined } }

/** Bild, das der Export passend zuschneidet: Fläche der Kachel, ob ganz sichtbar und ob abgedunkelt */
export interface PhotoJob { readonly file: string; readonly photo: string; readonly tile: Tile }
export function photoJobs(project: Project): readonly PhotoJob[] {
  return project.pages.flatMap((s) => s.tiles).filter((t) => photoOf(project, t)).map((tile, i) => ({ file: `${layoutId(project)}-${i + 1}.png`, photo: tile.photo!, tile }))
}
/** Dateiname der Gestaltung: nur aus der Kennung, damit ein umbenanntes Projekt seine Datei auf der Funke überschreibt. Den Namen zeigt das Menü. */
export function layoutId(project: Pick<Project, 'id'>): string {
  let h = 0; for (const c of project.id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return `lb-${h.toString(36).padStart(7, '0')}`
}

const equipmentValueById = (p: Project, id: string) => { const q = equipmentQuestions(p).find((x) => x.id === id); return q && equipmentValue(q, savedAnswer(p.equipment, id)) }
function equipmentValueOf(p: Project, id: string): string | number | undefined { const q = p.models.includes('jet') ? equipmentQuestions(p).find((x) => x.id === id) : undefined; return q && equipmentValue(q, savedAnswer(p.equipment, id)) }

/** «Alles frei» und keine Modellart: Verbrenner, Segler und Wurfgleiter erkennen den Flug auf eigene Art. Welche gilt, sagt dann die eingesetzte Vorlage. */
function freeKind(p: Project): 'gas' | 'glider' | 'dlg' | undefined {
  const m = !p.models.length || p.models.includes('free') ? templateById(p.template ?? '')?.model : undefined
  return m === 'gas' || m === 'glider' || m === 'dlg' ? m : undefined
}
type Fields = { readonly [key: string]: Data }
/** Ausrüstung fürs Lua, so wie sie im Projekt steht */
function equipmentData(p: Project, used: readonly string[]): Fields {
  const ask = equipmentQuestions(p), answer = (id: string) => { const q = ask.find((x) => x.id === id); return q ? Number(equipmentValue(q, savedAnswer(p.equipment, id))) : undefined }
  const spoken = phasesSpoken(p), flight = hasFlightBattery(p)
  // «maker:2» = Hersteller, «vspeak:1» = ECU hinter dem VSpeak-Converter; 0 = automatisch
  const [kind, nr] = String(equipmentValueOf(p, 'turbine') ?? '').split(':'), turbine = nr ? { [kind]: Number(nr) } : undefined
  const has = (m: Project['models'][number]) => p.models.includes(m), supply = has('glider') ? rxSupply(p) : 0, [rxType, rxCells] = supply && supply < 3 ? rxPack(p) : []
  // Akku aus der Frage der eigenen Modellart; Heli zählt Li-Ion als 3, das Lua als 4
  const heliType = answer('heliBatteryType'), packType = answer('batteryType') ?? answer('gasBatteryType') ?? (heliType === 3 ? 4 : heliType) ?? answer('gliderBatteryType'), capacity = answer('capacity') || answer('heliCapacity') || answer('gliderCapacity') || 0
  // Der Segler ohne Motor hat nur seinen Empfängerakku
  const type = packType ?? (has('glider') && isSailplane(p.equipment ?? {}) ? rxType : undefined), cell = cellType(p, 'cellVoltage'), cell2 = cellType(p, 'cell2Voltage')
  // onePack: der Segler ohne Motor hat nur einen Akku, gefragt wird nach dem Empfängerakku. Das Widget-Menü fragt dann nicht auch noch nach der Akkuart.
  // Unter «Alles frei» sind die Fragen der Modellart nicht gestellt: es gelten ihre Vorgaben. Der Empfängerakku bleibt, wie ihn die Funke ohne Angabe behandelt.
  const free = freeKind(p), q: Project = free ? { ...p, models: [free] } : p, more = free ? equipmentQuestions(q) : ask
  const own = (id: string) => { const x = more.find((y) => y.id === id); return x ? Number(equipmentValue(x, savedAnswer(p.equipment, id))) : undefined }
  return { type, onePack: (packType === undefined && type !== undefined) || undefined, cellType: cell !== (type ?? 1) ? cell : undefined, lipo: cell !== 1 && used.includes('cellVoltage') ? [...rangeOf(valueDef('cellVoltage')!, p.models)] : undefined, lipo2: cell2 !== 1 && used.includes('cell2Voltage') ? [...rangeOf(valueDef('cell2Voltage')!, p.models)] : undefined, cells: chosenCells(p, 'cellVoltage') ?? undefined, cells2: chosenCells(p, 'cell2Voltage') ?? undefined, capacity, percent: flight && percentFrom(p) !== 1 ? percentFrom(p) : undefined, curve: flight ? ownCurve(p)?.flatMap((x) => [...x]) : undefined, batteries: answer('batteries'), type2: answer('battery2Type') ?? (rxSensor(p) === 2 ? rxType : undefined), turbine, tank: tankSize(p) || undefined,
      glider: has('glider') || free === 'glider' ? { kind: own('gliderKind'), release: own('gliderKind') === 1 && own('releaseSource') === 3 ? 1 : own('releaseSource'), free: free ? true : undefined } : undefined, rxPack: rxCells ? { type: rxType, cells: rxCells, from: rxSensor(p) || undefined } : undefined,
      dlg: has('dlg') || free === 'dlg' ? { start: own('launchDetection'), land: own('landingDetection'), throwEnd: own('launchEnd'), work: workingTimeOf(q), poker: own('pokerTarget'), phases: spoken || undefined } : undefined,
      device: answer('device') || undefined, deviceGuess: has('heli') && answer('device') && savedAnswer(p.equipment, 'device') === undefined ? true : undefined, electric: has('electric') || undefined, heli: has('heli') || undefined, gas: has('gas') ? { cylinders: cylinderCount(p), carb: equipmentValueById(p, 'engineKind') === 'carb' || undefined } : free === 'gas' ? { cylinders: 5 } : undefined }
}

/** Fragen, die das Widget-Menü auf der Funke auch stellt, und die Werte, die sie dafür braucht. Welche gilt, regeln die Bedingungen der Ausrüstung. */
const PACK_VALUES = ['batteryPct', 'cellVoltage', 'packVoltage', 'cellDifference'], RX_VALUES = ['rxBattery', 'rxBattery2']
const MENU_QUESTIONS: readonly { readonly id: string; readonly shown: (p: Project, used: readonly string[]) => boolean }[] = [
  { id: 'rxPack', shown: (p, used) => [...RX_VALUES, 'rxBatteryPct', ...(isSailplane(p.equipment) ? PACK_VALUES : [])].some((x) => used.includes(x)) },
  { id: 'rxBecPack', shown: (p, used) => ['rxBatteryPct', ...(isSailplane(p.equipment) ? PACK_VALUES : [])].some((x) => used.includes(x)) },
  { id: 'rxBecVolt', shown: (_, used) => RX_VALUES.some((x) => used.includes(x)) },
  { id: 'task', shown: (_, used) => used.includes('workingTime') },
  { id: 'phaseCall', shown: () => true },
]
const same = (a: Data, b: Data) => JSON.stringify(a) === JSON.stringify(b)
/** Was an `b` anders ist als an `a`; fehlt etwas in `b`, steht dort false */
function differs(a: Fields, b: Fields): Fields | undefined {
  const l = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k])).map((k) => [k, b[k] ?? false] as const)
  return l.length ? Object.fromEntries(l) : undefined
}
/** Das Widget-Menü soll auf der Funke nichts nachrechnen: zu jeder Antwort steht hier, was sie an Ausrüstung, Bereichen, Grenzen und Zellensäulen ändert */
function menuData(p: Project, used: readonly string[]): Data {
  const look = (q: Project) => ({ e: equipmentData(q, used), values: Object.fromEntries(used.map((id) => {
    const r = alarmRule(q, id), [lo, hi] = rangeOf(forProject(forModels(valueDef(id)!, q.models), q), q.models), cells = id === 'cellVoltage' || id === 'packVoltage'
    return [id, { lo, hi, at: r ? [...(r.warns.length ? Array.from({ length: alarmRule(p, id)?.warns.length ?? r.warns.length }, (_, i) => r.warns[Math.min(i, r.warns.length - 1)].at) : []), ...(r.alarm ? [r.alarm.at] : [])] : undefined, scale: cells || id === 'cell2Voltage' || id === 'pack2Voltage' ? [...cellScale(q, id)] : undefined, slots: cells ? cellSlots(q, id) : undefined } as Fields]
  })) })
  const ask = equipmentQuestions(p), now = look(p)
  const list = MENU_QUESTIONS.flatMap(({ id, shown }): Data[] => {
    const q = ask.find((x) => x.id === id); if (!q?.options || !shown(p, used)) return []
    const chosen = String(equipmentValue(q, savedAnswer(p.equipment, id)))
    const opts = q.options.map((o) => {
      const v = look(carryAlarms(p, { ...p, equipment: { ...p.equipment, [id]: o.value } })), e: Record<string, Data> = {}
      for (const [k, x] of Object.entries(differs(now.e, v.e) ?? {})) { const a = now.e[k]; e[k] = x && a && typeof x === 'object' && !Array.isArray(x) && typeof a === 'object' && !Array.isArray(a) ? differs(a as Fields, x as Fields) : x }
      const values = Object.entries(v.values).flatMap(([n, x]) => { const d = differs(now.values[n], x); return d ? [[n, d] as const] : [] })
      return { k: o.value, de: plain(o.name.de), en: plain(o.name.en), e: Object.keys(e).length ? e : undefined, v: values.length ? Object.fromEntries(values) : undefined }
    })
    if (!opts.some((o) => o.e || o.v)) return []
    const is = q.options.find((o) => o.value === chosen)!
    return [{ id, de: plain(q.name.de), en: plain(q.name.en), nowDe: plain(is.name.de), nowEn: plain(is.name.en), opts }]
  })
  return list.length ? list : undefined
}

/** Ausrichtung fürs Lua: 1 links, 2 Mitte, 3 rechts */
const side = (a?: Align) => (a ? ALIGNS.indexOf(a) + 1 : undefined)
export function layoutData(p: Project): Data {
  const s = screenOf(p), C = colorsOf(p), jobs = photoJobs(p), used = usedValues(p)
  const calls = p.models.includes('dlg')
  const value = (id: string): Data => {
    const v = forProject(forModels(valueDef(id)!, p.models), p), [lo, hi] = rangeOf(v, p.models), name = id === 'flightPhase' ? (x: string) => x : plain // Flugphasen vergleicht das Lua mit dem Namen aus Ethos
    return { de: plain(v.name.de), en: plain(v.name.en), u: v.unit || undefined, ue: v.unit === 'U/min' ? 'rpm' : undefined, d: v.decimals || undefined, lo, hi, t: v.time || undefined, neg: v.id === 'stopwatch' || undefined, k: v.compass || undefined, tx: v.system === 'MAIN_VOLTAGE' || undefined, st: v.states?.map((x) => [x.value, name(x.name.de), name(x.name.en), rgb(x.color)]) }
  }
  const tile = (t: Tile): Data => {
    const box = { x: t.x, y: t.y, w: t.w, h: t.h, view: t.view }, job = jobs.findIndex((j) => j.tile === t), img = job < 0 ? undefined : jobs[job].file
    if (t.view === 'photo') return { ...box, img }
    const v = valueDef(t.value)!, name = tileName(forProject(v, p), t.view), parts = partsFor(p, t), gone = (id: string) => t.view === 'link' && rowHidden(t.rows, parts, id), hidden = parts.filter(gone), off = t.off?.length ? Object.fromEntries(t.off.map((x) => [x, true])) : undefined, stats = footStats(t)
    const rows = t.view !== 'link' ? undefined : linkRows(v, parts, 'de').filter((r) => !gone(r.id)).map((r): Data => {
      const own = t.rows?.[r.id], rssi = r.id.replace('vfr', 'rssi'), color = own?.color, name = own?.name ? { name: plain(own.name) } : { de: r.name, en: linkRows(v, parts, 'en').find((x) => x.id === r.id)!.name }
      return { id: r.id, ...name, side: own?.side ?? r.sides[0], rssi: r.id !== 'main' && parts.includes(rssi) && rssi !== r.id ? rssi : undefined, color: color && rgb(color) }
    })
    return { ...box, value: t.value, ...(t.title ? { title: plain(t.title) } : { de: plain(name.de), en: plain(name.en) }), noTitle: t.hideTitle, ta: side(t.titleAlign), va: side(t.valueAlign), noMark: t.hideMark || p.hideMarks || isPlainButton(t) || undefined, stats: stats.length ? stats : undefined, color: t.color && rgb(t.color), off, img,
      parts: parts.length ? parts : undefined, rows, mainGone: gone('main') || undefined, gone: hidden.length ? Object.fromEntries(hidden.map((x) => [x, true])) : undefined, slots: t.view === 'cells' ? cellSlots(p, v.id) : undefined, scale: t.view === 'cells' ? [...cellScale(p, v.id)] : undefined, cylinders: t.view === 'cylinders' ? cylinderCount(p) : undefined,
      reset: t.view === 'button' ? resetOf(t.value) : undefined, cols: t.view === 'list' ? flightCols(p, t.cols).map((c): Data => ({ id: c.value, s: c.stat, de: plain(colName(c, 'de')), en: plain(colName(c, 'en')), lde: plain(colLabel(c, 'de')), len: plain(colLabel(c, 'en')), kde: plain(colShort(c, 'de', p.models)), ken: plain(colShort(c, 'en', p.models)) })) : undefined, back: t.view === 'list' && !p.pages[0].tiles.includes(t) ? true : undefined }
  }
  const own = (id: string) => ownLimits(p, id), ecu = used.includes('ecuBattery') ? ecuPack(p) : null
  const lost = lostAlarm(p), rules = used.flatMap((id) => { const r = alarmRule(p, id); return r ? [[id, ruleData(r, (id === 'cellVoltage' || id === 'cell2Voltage') && !own(id) ? cellLimits(p, id) : null)] as const] : [] })
  return {
    format: LAYOUT_FORMAT, id: layoutId(p), name: plain(p.name) || 'Layout',
    screen: { top: s.top, alarm: { ...barSpan(s, 'alarm') }, phase: s.phase && { x: s.phase.x, y: s.phase.y, w: s.phase.w, h: s.phase.h, text: s.phase.text } },
    colors: Object.fromEntries(Object.entries(C).map(([k, c]) => [k, rgb(c)])),
    header: headerOf(p).map((f): Data => (f ? { s: f.source, bar: f.bar, noTitle: f.hideTitle, title: f.title?.trim() ? plain(f.title.trim()) : undefined, short: HEADER_SHORT[f.source], cap: (f.bar && isBatteryValue(forProject(forModels(valueDef(f.source)!, p.models), p), p.models)) || undefined } : false)),
    phases: phasesOf(p, 'de').flatMap((x, i): Data[] => { const c = x.color ? rgb(x.color) : false, en = phasesOf(p, 'en')[i].name, voice = calls && x.voice ? [x.voice] : []; return [[x.name, c, ...voice], ...(en === x.name ? [] : [[en, c, ...voice]])] }),
    equipment: equipmentData(p, used), menu: menuData(p, used), second: ['cell2Voltage', 'pack2Voltage', 'battery2Pct'].some((x) => used.includes(x)) || undefined, ecu: ecu ? { type: ecu.type, cells: ecu.cells, table: ecu.table.map((x) => [...x]), own: own('ecuBattery') || undefined } : undefined,
    values: Object.fromEntries(used.map((id) => [id, value(id)])), rules: Object.fromEntries(rules), alarms: alarmValues(p).filter((id) => { const r = alarmRule(p, id); return !!r && (r.warns.length > 0 || !!r.alarm) }),
    lost: { sound: lost.sound || undefined, speech: lost.speech || undefined, vib: lost.vibration || undefined },
    pages: p.pages.map((x) => ({ name: plain(x.name), tiles: x.tiles.map(tile) })),
  }
}

export function utf8(s: string): Uint8Array {
  const out: number[] = []
  for (const c of s) {
    const n = c.codePointAt(0)!, u = n >= 0xd800 && n < 0xe000 ? 63 : n
    if (u < 0x80) out.push(u); else if (u < 0x800) out.push(0xc0 | (u >> 6), 0x80 | (u & 63)); else if (u < 0x10000) out.push(0xe0 | (u >> 12), 0x80 | ((u >> 6) & 63), 0x80 | (u & 63)); else out.push(0xf0 | (u >> 18), 0x80 | ((u >> 12) & 63), 0x80 | ((u >> 6) & 63), 0x80 | (u & 63))
  }
  return Uint8Array.from(out)
}
/** Text für Lua: nur druckbare Zeichen bleiben, alles andere wird als Zahl geschrieben. So kann kein Name den Code verändern. */
function text(s: string): string { return '"' + [...utf8(s)].map((b) => (b >= 32 && b < 127 && b !== 34 && b !== 92 ? String.fromCharCode(b) : `\\${String(b).padStart(3, '0')}`)).join('') + '"' }
function lua(x: Data, inner: string): string {
  if (x === true || x === false) return String(x)
  if (typeof x === 'number') return Number.isFinite(x) ? String(x) : '0'
  if (typeof x === 'string') return text(x)
  if (x === null || x === undefined) return 'nil'
  if (Array.isArray(x)) return `{${x.map((y) => lua(y as Data, '')).join(',')}}`
  const o = x as { readonly [key: string]: Data }
  if (typeof o['rgb'] === 'number') return '0x' + o['rgb'].toString(16).padStart(6, '0')
  return `{${Object.entries(o).filter(([, y]) => y !== undefined && y !== null).map(([k, y]) => `${inner}${/^[a-z][a-zA-Z0-9]*$/.test(k) && !WORDS.has(k) ? k : `[${text(k)}]`}=${lua(y, '')}`).join(',')}}`
}
const WORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while'])
export function layoutLua(project: Project): string {
  const name = plain(project.name).replace(/[^\x20-\x7eÄÖÜäöüßéèàç]/g, '?')
  return `-- Lua Builder: ${name || 'Layout'}\nreturn ${lua(layoutData(project), '\n')}\n`
}
/** Das Projekt selbst, damit es sich von der Funke wieder öffnen lässt: ohne Zwischenstände und ohne Bilder, die keine Kachel zeigt. Gleiche Projekte geben denselben Text. Nur ASCII. */
export function projectFile(project: Project): string {
  const { saves: _, synced: __, ...p } = project, clean = readProject(tidyPhotos(p))?.project ?? p
  return JSON.stringify(clean).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
}
/** Eine Datei auf der Funke; `path` ab dem Ordner «scripts» */
export interface RadioFile { readonly path: string; readonly data: Uint8Array }
/** Alles, was auf die Funke kommt: das Lua, die Gestaltung mit ihren Bildern und das Projekt zum Weiterbearbeiten */
export function radioFiles(runtime: readonly RadioFile[], project: Project, photos: readonly RadioFile[]): readonly RadioFile[] {
  const at = (path: string, data: Uint8Array) => ({ path: `${RADIO_FOLDER}/${path}`, data })
  return [...runtime.map((f) => at(f.path, f.data)), at(`layouts/${layoutId(project)}.lua`, utf8(layoutLua(project))), at(`layouts/${layoutId(project)}.json`, utf8(projectFile(project))), ...photos.map((f) => at(`layouts/${f.path}`, f.data))]
}
/** Paket für die FrSky Suite («Lua-Bibliothek», lokale ZIP). Die Suite legt nur Dateien ab und löscht keine: Gestaltungen anderer Projekte bleiben auf der Funke. */
export function suitePackage(files: readonly RadioFile[], project: Project): Uint8Array {
  const main = files.find((f) => f.path === `${RADIO_FOLDER}/main.lua`), version = main && /local VERSION = "([\d.]+)"/.exec(String.fromCharCode(...main.data))?.[1]
  const folders = [...new Set(files.map((f) => f.path.split('/')).filter((x) => x.length > 2).map((x) => x[1]))].sort()
  const manifest = { manifestVersion: 1, name: 'Lua Studio V2', key: 'local.luabuild', version: version ?? '1.0.0', introduction: `Your own telemetry pages, made with Lua Studio V2. Layout: ${plain(project.name) || 'Layout'}`, folder: RADIO_FOLDER, files: [`${RADIO_FOLDER}/*`, ...folders.map((x) => `${RADIO_FOLDER}/${x}/**`)] }
  return zip([{ path: 'ethos_lua_manifest.json', data: utf8(JSON.stringify(manifest, null, 2)) }, ...files])
}
/** Name für eine Datei, ohne Umlaute und Sonderzeichen */
export function layoutName(text: string): string {
  const name = text.replace(/[äöüÄÖÜß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' })[c]!).replace(/[^A-Za-z0-9 _-]+/g, ' ').replace(/ +/g, ' ').trim()
  return name || 'Layout'
}
export function packageName(project: Pick<Project, 'name'>): string { return `Lua Studio V2 - ${layoutName(project.name)}.zip` }
