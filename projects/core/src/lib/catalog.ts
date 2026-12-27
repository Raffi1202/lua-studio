import { EQUIPMENT, RECEIVER_EQUIPMENT, TEMPLATES, VALUES, VOICE_EQUIPMENT } from './catalog.data'
import type { EquipmentQuestion, Language, LocalText, ModelType, PageTemplate, Project, RowSide, Stat, TemplateTile, Tile, TilePart, ValueDef, ValueLimits, ViewKind } from './types'

export const MODEL_TYPES: readonly { readonly id: ModelType; readonly name: LocalText }[] = [
  { id: 'electric', name: { de: 'Electric', en: 'Electric' } },
  { id: 'heli', name: { de: 'Heli', en: 'Heli' } },
  { id: 'jet', name: { de: 'Jet', en: 'Jet' } },
  { id: 'glider', name: { de: 'Glider', en: 'Glider' } },
  { id: 'dlg', name: { de: 'DLG', en: 'DLG' } },
  { id: 'gas', name: { de: 'Gas Engine', en: 'Gas Engine' } },
  { id: 'free', name: { de: 'Alles frei', en: 'All free' } },
]

const BY_ID = new Map(VALUES.map((v) => [v.id, v]))
export function valueDef(id: string): ValueDef | undefined { return BY_ID.get(id) }

/** Wert mit den Zuständen und Kommastellen der ersten gewählten Modellart, die ihn kennt */
export function forModels(value: ValueDef, models: readonly ModelType[]): ValueDef {
  const m = models.find((x) => value.models.includes(x)), o = m && value.variants?.[m]
  return o ? { ...value, ...o } : value
}

type Fitted = Partial<Pick<Project, 'equipment' | 'models'>> | null | undefined
/** Je Akkuart (LiPo, LiHV, LiFe, Li-Ion, NiMH) und Zelle: leer, voll, Fuss und Kopf der Zellensäulen */
const CELL: readonly (readonly [number, number, number, number])[] = [[3.3, 4.2, 3, 4.2], [3.3, 4.35, 3, 4.35], [2.8, 3.6, 2.5, 3.6], [2.8, 4.2, 2.5, 4.2], [1, 1.4, 0.9, 1.45]]
/** Warnung und Alarm unter Last, wo die Grenzen für LiPo nicht passen: LiFe wie in Glider, Li-Ion und NiMH nach der Entladekurve des Luas */
const DRIVE_LIMIT: Readonly<Record<number, readonly [number, number]>> = { 3: [3.1, 2.9], 4: [3.2, 3], 5: [1.1, 1] }
/** Empfängerakku je Zelle, wie der ECU-Akku in Jet, LiFe wie in Glider */
const RX_LIMIT: readonly (readonly [number, number])[] = [[3.7, 3.5], [3.7, 3.5], [3.1, 2.9], [3.4, 3.2], [1.15, 1.1]]
/** Beispiel-Drehzahl je Modellart */
const RPM_SAMPLE: Readonly<Record<string, number>> = { heli: 1650, gas: 5200 }
const cents = (x: number) => Math.round(x * 100) / 100
const ofGlider = (project: Fitted, id: string): string => String(equipmentValue(EQUIPMENT.glider.find((q) => q.id === id)!, project?.equipment?.[id]))
/** Woraus der Empfänger des Seglers läuft: 1 Akku direkt, 2 eigener Akku mit BEC, 3 BEC am Antriebsakku (nur mit Motor) */
export function rxSupply(project: Fitted): 1 | 2 | 3 { const n = Number(ofGlider(project, 'rxSupply')); return n === 2 ? 2 : n === 3 && !isSailplane(project?.equipment ?? {}) ? 3 : 1 }
/** Art und Zellenzahl des Empfängerakkus, bei einem BEC des Akkus davor */
export function rxPack(project: Fitted): readonly [number, number] { const [type, n] = ofGlider(project, rxSupply(project) === 2 ? 'rxBecPack' : 'rxPack').split(':').map(Number); return [type, n] }
/** Zellensensor am Empfängerakku vor dem BEC: 1 beim Segler ohne Motor, sonst der nächste nach den Antriebsakkus; 0 = keiner */
export function rxSensor(project: Fitted): 0 | 1 | 2 | 3 {
  const models = project?.models ?? [], equipment = project?.equipment ?? {}; if (!models.includes('glider') || rxSupply(project) !== 2) return 0
  // Mit einem Antriebsakku (auch Elektro oder Heli neben dem Segler ohne Motor) gehört der erste Sensor diesem
  const ask = equipmentQuestions({ models, equipment }), two = ask.find((q) => q.id === 'batteries'); return isSailplane(equipment) && !ask.some((q) => DRIVE_TYPE.includes(q.id)) ? 1 : two && equipmentValue(two, equipment['batteries']) === '2' ? 3 : 2
}
const DRIVE_TYPE: readonly string[] = ['batteryType', 'gasBatteryType', 'heliBatteryType', 'gliderBatteryType']
/** Gehört der Zellenwert zum Empfängerakku? Der Segler ohne Motor hat nur diesen, ausser eine weitere Modellart bringt einen Antriebsakku mit */
function ofReceiver(project: Fitted, value: string): boolean {
  const nr = Number(/^(?:cell|pack)([23])Voltage$/.exec(value)?.[1] ?? 1); if (nr > 1) return rxSensor(project) === nr
  const p = { models: project?.models ?? [], equipment: project?.equipment ?? {} }
  return p.models.find((m) => BY_ID.get('cellVoltage')!.models.includes(m)) === 'glider' && isSailplane(p.equipment) && !equipmentQuestions(p).some((q) => DRIVE_TYPE.includes(q.id))
}
/** Akkuart hinter einem Zellenwert, 1 bis 5; ohne Frage dazu LiPo */
export function cellType(project: Fitted, value: string): number {
  const p = { models: project?.models ?? [], equipment: project?.equipment ?? {} }, second = value === 'cell2Voltage' || value === 'pack2Voltage'
  if (ofReceiver(project, value)) return rxPack(project)[0]
  const id = (second ? ['battery2Type'] : DRIVE_TYPE).find((x) => equipmentQuestions(p).some((q) => q.id === x)); if (!id) return 1
  const q = equipmentQuestions(p).find((x) => x.id === id)!, n = Number(equipmentValue(q, savedAnswer(p.equipment, id)))
  return id === 'heliBatteryType' && n === 3 ? 4 : n
}
/** Fuss und Kopf der Zellensäulen für die Akkuart des Projekts */
export function cellScale(project: Fitted, value: string): readonly [number, number] { const c = CELL[cellType(project, value) - 1]; return [c[2], c[3]] }
/** Warnung und Alarm der Zellenspannung für eine Akkuart; null = es bleibt bei der Grenze des Werts */
function cellLimit(project: Fitted, id: string, type: number): readonly [number, number] | null {
  const models = project?.models ?? [], glider = id === 'cellVoltage' && models.find((m) => BY_ID.get(id)!.models.includes(m)) === 'glider'
  return ofReceiver(project, id) ? RX_LIMIT[type - 1] : DRIVE_LIMIT[type] ?? (glider ? [3.5, 3.3] : null)
}
/** Warnung und Alarm der Zellenspannung je Akkuart (LiPo, LiHV, LiFe, Li-Ion, NiMH), falls das Widget-Menü eine andere wählt */
export function cellLimits(project: Pick<Project, 'equipment' | 'models'>, id: 'cellVoltage' | 'cell2Voltage' = 'cellVoltage'): readonly (readonly [number, number])[] | null {
  const value = BY_ID.get(id)!, own = project.models.find((m) => value.models.includes(m)) ?? project.models[0], first = limitsOf(value, [own])
  // Der zweite Antriebsakku warnt wie der erste
  const b = id === 'cell2Voltage' && first?.warn == null ? limitsOf(BY_ID.get('cellVoltage')!, [own]) : first
  return b?.warn == null || b.alarm == null ? null : CELL.map((_, i) => cellLimit(project, id, i + 1) ?? [b.warn as number, b.alarm as number])
}
/** Arbeitszeit der F3K-Aufgaben in Sekunden, in der Reihenfolge der Ausrüstungsfrage; 0 = ohne (Aufgabe C) */
const WORKING_TIMES = [420, 600, 600, 420, 0, 600, 600, 900, 600, 600, 600, 600, 600, 600, 600, 900, 600]
/** Arbeitszeit der gewählten F3K-Aufgabe */
export function workingTimeOf(project: Fitted): number { return WORKING_TIMES[Number(equipmentValue(EQUIPMENT.dlg.find((q) => q.id === 'task')!, project?.equipment?.['task'])) - 1] }
/** Wert mit Grenzen, Bereich und Beispiel nach der Ausrüstung: Akkuart, Zellenzahl, Kapazität, Tank, F3K-Aufgabe. Ohne Angabe bleibt er, wie er ist. */
export function withEquipment(value: ValueDef, project: Fitted): ValueDef {
  const models = project?.models?.length ? project.models : null; if (!models) return value
  const id = value.id, every = <T>(x: T): Record<string, T> => Object.fromEntries(models.map((m) => [m, x])), own = models.find((m) => value.models.includes(m)) ?? models[0]
  const limits = (from: ValueDef, l: readonly [number, number] | null) => Object.fromEntries(models.map((m) => { const b = (from.models.includes(m) ? limitsOf(from, [m]) : undefined) ?? limitsOf(from, [own]); return [m, b && l ? { ...b, warn: cents(l[0]), alarm: cents(l[1]) } : b] }).filter(([, b]) => b)) as ValueDef['limits']
  if (id === 'cellVoltage' || id === 'cell2Voltage' || (id === 'cell3Voltage' && ofReceiver(project, id))) {
    const first = BY_ID.get('cellVoltage')!, type = cellType(project, id), [empty, full] = CELL[type - 1], l = cellLimit(project, id, type)
    // Der zweite Antriebsakku warnt wie der erste
    const base = limitsOf(value, [own])?.warn == null ? first : value
    return { ...value, limits: limits(base, l), ...(type === 1 ? {} : { ranges: every([empty, full]), sample: cents(empty + (full - empty) * 0.56) }) }
  }
  if (id === 'battery2Pct') return { ...value, limits: limits(BY_ID.get('batteryPct')!, null) }
  if (id === 'packVoltage' || id === 'pack2Voltage') { const n = chosenCells(project, id), c = CELL[cellType(project, id) - 1]; return n ? { ...value, ranges: every([cents(c[0] * n), cents(c[1] * n)]) } : value }
  if ((id === 'rxBattery' || id === 'rxBattery2') && models.includes('glider')) {
    if (rxSupply(project) !== 1) { // der BEC hält seine Spannung: bricht sie ein, ist er überlastet oder der Akku davor leer
      const u = Number(ofGlider(project, 'rxBecVolt')), second = id === 'rxBattery2' ? ' 2' : ''
      return { ...value, name: { de: 'BEC' + second, en: 'BEC' + second }, sample: u, ranges: every([0, Math.max(10, u)]), limits: limits(value, [Math.round(u * 9.2) / 10, Math.round(u * 8.8) / 10]) }
    }
    const [type, n] = rxPack(project), [empty, full] = CELL[type - 1], [warn, alarm] = RX_LIMIT[type - 1]
    return { ...value, sample: Math.round((empty + (full - empty) * 0.7) * n * 10) / 10, ranges: every([cents(empty * n), cents(full * n)]), limits: limits(value, [warn * n, alarm * n]) }
  }
  if (id === 'usedMah') { const n = answered(project, ['capacity', 'heliCapacity', 'gliderCapacity']); return n ? { ...value, ranges: every([0, n]), sample: Math.round(n * 0.37) } : value }
  // 500 W je Zelle und der Inhalt des Akkus in Wh: Bei 12S stünden Ring und Balken sonst schon bei halber Last oder halbem Akku auf voll
  if (id === 'power' || id === 'energy') {
    const one = chosenCells(project, 'cellVoltage') ?? 0, two = one && models.includes('electric') && String(project?.equipment?.['batteries'] ?? '1') === '2' ? chosenCells(project, 'cell2Voltage') ?? one : 0
    const c = CELL[cellType(project, 'cellVoltage') - 1], hi = rangeOf(value, [own])[1], full = id === 'power' ? 500 * (one + two) : Math.round((answered(project, ['capacity', 'heliCapacity', 'gliderCapacity']) ?? 0) * (one + two) * (c[0] + c[1]) / 2000)
    return full > hi ? { ...value, ranges: every([0, full]) } : value
  }
  if (id === 'fuelMl' || id === 'fuelUsed') { const n = answered(project, TANKS); return n ? { ...value, ranges: every([0, n]), ...(id === 'fuelUsed' ? { sample: Math.round(n * 0.3) } : {}) } : value }
  if (id === 'workingTime' && models.includes('dlg')) { const n = workingTimeOf(project); return n ? { ...value, ranges: every([0, n]) } : value }
  if (id === 'rpm' && models.includes('gas')) return { ...value, sample: RPM_SAMPLE['gas'] }
  if (id === 'rpm' && RPM_SAMPLE[own]) return { ...value, sample: RPM_SAMPLE[own] }
  return withEcu(value, project)
}

/** ECU-Akku je Zelle, wie in Jet: Warnung, Alarm, leer, voll (LiPo, LiFe, Li-Ion, NiMH) */
const ECU_CELL: readonly (readonly [number, number, number, number])[] = [[3.7, 3.5, 3.3, 4.2], [3.1, 3, 2.8, 3.6], [3.4, 3.2, 2.8, 4.2], [1.15, 1.1, 1, 1.4]]
/** ECU-Akku fürs Widget-Menü: die Tabelle je Zelle und die Angabe im Projekt */
export function ecuPack(project: Pick<Project, 'equipment' | 'models'>): { readonly type: number; readonly cells: number; readonly table: typeof ECU_CELL } | null {
  if (!project.models.includes('jet')) return null
  const ask = (id: string) => Number(equipmentValue(EQUIPMENT.jet.find((q) => q.id === id)!, project.equipment[id]))
  return { type: ask('ecuBatteryType'), cells: ask('ecuCells'), table: ECU_CELL }
}
/** Der ECU-Akku der Turbine: Grenzen, Bereich und Beispiel nach Akkuart und Zellenzahl. Andere Werte bleiben, wie sie sind. */
function withEcu(value: ValueDef, project: Fitted): ValueDef {
  if (value.id !== 'ecuBattery' || !project?.models?.includes('jet')) return value
  const ask = (id: string) => Number(equipmentValue(EQUIPMENT.jet.find((q) => q.id === id)!, project.equipment?.[id])), n = ask('ecuCells'), [warn, alarm, empty, full] = ECU_CELL[ask('ecuBatteryType') - 1], volt = (x: number) => Math.round(x * n * 100) / 100
  // Auch gemischt, etwa mit Verbrenner, gilt der Akku der Turbine
  const every = <T>(x: T): Record<string, T> => Object.fromEntries(project.models!.map((m) => [m, x]))
  return { ...value, sample: Math.round((empty + (full - empty) * 0.56) * n * 10) / 10, ranges: every([volt(empty), volt(full)]), limits: every({ ...value.limits['jet'], warn: volt(warn), alarm: volt(alarm) }) }
}

export interface EquipmentGroup { readonly id: string; readonly name: LocalText; readonly questions: readonly EquipmentQuestion[] }
/** Dieselben Fragen nach Modellart gruppiert, zuletzt Empfang und Ansagen */
export function equipmentGroups(project: Pick<Project, 'models' | 'equipment'>): EquipmentGroup[] {
  const shown = equipmentQuestions(project)
  return [...MODEL_TYPES.map((m) => ({ id: m.id as string, name: m.name, list: EQUIPMENT[m.id] })), { id: 'receiver', name: { de: 'Receiver', en: 'Receiver' }, list: RECEIVER_EQUIPMENT }, { id: 'voice', name: { de: 'Ansagen', en: 'Voice' }, list: VOICE_EQUIPMENT }]
    .map((g) => ({ id: g.id, name: g.name, questions: g.list.flatMap((q) => shown.find((x) => x.id === q.id) ?? []) })).filter((g) => g.questions.length)
}
/** Gültige Antwort auf eine Frage: gespeicherter Wert, sonst die Vorgabe. Zahlen bleiben ganz und in den Grenzen. */
export function equipmentValue(q: EquipmentQuestion, saved: unknown): string | number {
  if (q.id === 'receivers' && String(saved) === '3') return '2'   // früher eigene Antwort, wirkte gleich
  if (q.options) return q.options.some((o) => o.value === String(saved)) ? String(saved) : q.initial
  const x = saved === undefined || saved === '' ? NaN : Number(saved)
  return Number.isFinite(x) ? Math.min(q.max ?? Infinity, Math.max(q.min ?? -Infinity, Math.round(x))) : q.initial
}

/** Dieselbe Frage bei mehreren Modellarten: das Lua kennt nur einen Akku 1 und einen Tank, gefragt wird darum einmal */
const SAME: readonly (readonly string[])[] = [['batteryType', 'gasBatteryType', 'heliBatteryType', 'gliderBatteryType'], ['cells', 'heliCells', 'gliderCells'], ['capacity', 'heliCapacity', 'gliderCapacity'], ['jetTank', 'gasTank']]
/** Gültige Antwort, nach der sich andere Fragen richten: ohne Motor gibt es manche Antwort nicht, dann gilt die Vorgabe */
const answerOf = (all: readonly EquipmentQuestion[], equipment: Project['equipment'], id: string): string => { const q = all.find((x) => x.id === id), x = equipment[id]; return !q ? String(x) : isSailplane(equipment) && SAIL[id] ? String(equipmentValue(SAIL[id], x)) : String(x ?? q.initial) }
/** Ausrüstungsfragen für die gewählten Modellarten, ohne die gerade nicht zutreffenden */
export function equipmentQuestions(project: Pick<Project, 'models' | 'equipment'>): EquipmentQuestion[] {
  const all = [...project.models.flatMap((m) => EQUIPMENT[m] ?? []), ...RECEIVER_EQUIPMENT, ...VOICE_EQUIPMENT]
  // JetCat sendet im selben Nummernbereich, und beim Wurfgleiter fliegt keines dieser Geräte mit
  const device = !project.models.includes('jet') && project.models.some((m) => m !== 'dlg'), heli = project.models.includes('heli')
  const shown = all.filter((q) => (q.id !== 'device' || device) && (!q.when || q.when.slice(1).includes(answerOf(all, project.equipment, q.when[0]))) && !(q.id === 'gasBatteryType' && project.models.includes('glider')))
  return shown.map((q) => (q.id === 'device' && heli ? { ...q, initial: '1' } : isSailplane(project.equipment) ? SAIL[q.id] ?? q : q)).filter((q) => { const same = SAME.find((g) => g.includes(q.id)); return !same || same.find((id) => shown.some((x) => x.id === id)) === q.id })
}
/** Ohne Motor gibt es kein «Motor aus» als Zeichen für das Ausklinken */
const RELEASE = EQUIPMENT.glider.find((q) => q.id === 'releaseSource')!, SUPPLY = EQUIPMENT.glider.find((q) => q.id === 'rxSupply')!
const SAIL: Readonly<Record<string, EquipmentQuestion>> = Object.fromEntries([RELEASE, SUPPLY].map((q) => [q.id, { ...q, options: q.options!.filter((o) => o.value !== '3') }]))
/** Akkuart: Heli zählt Li-Ion als 3, die übrigen als 4; LiFe und NiMH gibt es beim Heli nicht */
const convert = (from: string, to: string, x: string | number | undefined): string | number | undefined => (from === to || x === undefined ? x : from === 'heliBatteryType' ? (String(x) === '3' ? '4' : x) : to === 'heliBatteryType' ? { 1: '1', 2: '2', 4: '3' }[String(x)] : x)
/** Gespeicherte Antwort; fehlt sie, gilt die auf dieselbe Frage einer anderen Modellart */
export function savedAnswer(equipment: Project['equipment'], id: string): string | number | undefined {
  if (equipment[id] !== undefined) return equipment[id]
  for (const other of SAME.find((g) => g.includes(id)) ?? []) { const x = convert(other, id, equipment[other]); if (x !== undefined) return x }
  return undefined
}
/** Fragen, die eine Vorlage beantwortet hat und nicht der Nutzer */
export function templateAnswers(equipment: Project['equipment']): string[] { return String(equipment['templateAuto'] ?? '').split('+').filter((k) => k) }
/** Antwort eintragen, auch bei derselben Frage der anderen Modellarten: so bleibt sie, wenn die Modellart wechselt */
export function withAnswer(equipment: Project['equipment'], id: string, value: string | number): Project['equipment'] {
  const next: Record<string, string | number> = { ...equipment, [id]: value }
  if (id === 'gliderKind') delete next['gliderKindAuto'] // jetzt selbst gewählt (project.ts)
  // Von der Vorlage gesetzt und jetzt bestätigt: selbst beantwortet, oder eine Frage, die es nur dank dieser Antwort gibt
  const auto = templateAnswers(equipment), asks = Object.values(EQUIPMENT).flat().find((q) => q.id === id)?.when?.[0], left = auto.filter((k) => k !== id && k !== asks)
  if (left.length) next['templateAuto'] = left.join('+'); else delete next['templateAuto']
  if (['rxSupply', 'rxPack', 'rxBecPack'].includes(id)) delete next['gliderCells'] // anderer Akku: die Zahl von der Kachel gilt nicht mehr
  for (const other of SAME.find((g) => g.includes(id)) ?? []) { const x = convert(id, other, value); if (x === undefined) delete next[other]; else next[other] = x }
  return next
}

/** Vorlagen der gewählten Modellarten; bei «Alles frei» alle */
export function templatesFor(models: readonly ModelType[]): PageTemplate[] {
  return models.length === 0 || models.includes('free') ? [...TEMPLATES] : TEMPLATES.filter((t) => models.includes(t.model as ModelType))
}
/** Kacheln einer Vorlage; ohne externes Modul steht statt «Empfang 2» der aktive Empfänger, bei 900 MHz der Wert dieses Bands */
export function templateTiles(template: PageTemplate, equipment: Project['equipment'] = {}): readonly TemplateTile[] {
  const bands = String(equipmentValue(RECEIVER_EQUIPMENT.find((q) => q.id === 'band')!, equipment['band'])).split('+'), still = isSailplane(equipment)
  // Zeigt die Vorlage beide Bänder und es gibt nur eines, steht an der Stelle des anderen die Empfangsstärke
  const otherBand = (t: TemplateTile): TemplateTile => { const value = t.value.endsWith('24') ? t.value.replace('24', '900') : t.value.replace('900', '24'); return { ...t, value: template.tiles.some((x) => x.value === value) ? 'signalDb' : value } }
  // Ein Segler ohne Motor hat keine Motorlaufzeit: dort steht die Flugphase
  return template.tiles.map((t) => (template.model === 'glider' && still && t.value === 'engineTime' && !needsMotor(template) ? { ...t, value: 'flightPhase', view: 'status' } : BATTERY.includes(t.value) && t.view === 'bar' ? { ...t, view: 'battery' } : SECOND_LINK.includes(t.value) && equipment['externalModule'] !== 'yes' ? { ...t, value: 'activeReceiver', view: 'status' } : BAND[t.value] && !bands.includes(BAND[t.value]) ? otherBand(t) : t))
}
/** Segler ohne Motor? */
export function isSailplane(equipment: Project['equipment']): boolean { return String(equipmentValue(EQUIPMENT.glider.find((q) => q.id === 'gliderKind')!, equipment['gliderKind'])) === '1' }
/** Vorlage für einen Segler mit Motor: zeigt mehr als die Laufzeit davon */
export function needsMotor(template: PageTemplate): boolean { return template.model === 'glider' && template.tiles.some((t) => t.value !== 'engineTime' && MOTOR_ONLY.includes(t.value)) }
export function templateById(id: string): PageTemplate | undefined { return TEMPLATES.find((t) => t.id === id) }

/** Werte, die es nur mit einem zweiten Modul gibt */
const SECOND_LINK: readonly string[] = ['signal2Db', 'rx2SignalPct']
/** Werte, die es nur auf diesem Funkband gibt */
const BAND: Readonly<Record<string, string>> = { rssi24: '24', vfr24: '24', rssi900: '900', vfr900: '900' }
export const SECOND_BATTERY: readonly string[] = ['battery2Pct', 'cell2Voltage', 'pack2Voltage']
/** Weitere Suchwörter */
const WORDS: Readonly<Record<string, string>> = { flights: 'flugliste liste flugbuch flight list log', distance: 'gps abstand entfernung pilot', trip: 'gps flugdistanz strecke', position: 'gps koordinaten coordinates', rxBattery: 'bec', rxBattery2: 'bec', course: 'gps richtung heading', satellites: 'gps' }
/** Alle Werte für die Suche, auch was die Ausrüstung gerade nicht vorsieht */
export function searchValues(text: string): readonly ValueDef[] { const s = text.trim().toLowerCase(); return VALUES.filter((v) => (s.length > 2 && WORDS[v.id]?.includes(s)) || v.name.de.toLowerCase().includes(s) || v.name.en.toLowerCase().includes(s)) }
export interface LibraryGroup { readonly id: string; readonly name: LocalText; readonly values: readonly ValueDef[] }
/** Am Segler mit BEC heisst der Empfängerakku schon «BEC» und hat die Grenzen dazu: derselbe Sensor kommt nicht zweimal in die Bibliothek */
export function becTwice(project: Fitted): boolean { return !!project?.models?.includes('glider') && rxSupply(project) !== 1 }
/** Werte eines Seglers, die es nur mit Motor gibt */
const MOTOR_ONLY: readonly string[] = ['batteryPct', 'packVoltage', 'current', 'usedMah', 'motorState', 'engineTime']
/** Werte eines Verbrenners, die nur ein Steuergerät liefert */
const ECU_ONLY: readonly string[] = ['ecuBattery', 'fuelPressure']
/** Kommt der Wert mit dieser Modellart und Ausrüstung vor? */
export function available(id: string, project: Pick<Project, 'models' | 'equipment'>): boolean {
  return libraryGroups(project.models, project.equipment).some((g) => (g.id === 'receiver' || project.models.includes(g.id as ModelType)) && g.values.some((v) => v.id === id))
}
/** Kachel-Bibliothek: je Modellart eine Gruppe, die eigenen zuerst; Empfangswerte stehen in der Gruppe Receiver */
export function libraryGroups(models: readonly ModelType[], equipment: Project['equipment'] = {}): LibraryGroup[] {
  const answer = (id: string) => String(equipmentValue(RECEIVER_EQUIPMENT.find((q) => q.id === id)!, equipment[id]))
  // «Aktiver Empfänger» braucht mehrere Empfänger, ein eigener zweiter Empfangswert ein zweites Modul
  const offered = (v: ValueDef) => (v.id === 'activeReceiver' || v.id === 'rxBattery2' ? answer('receivers') !== '1' : SECOND_LINK.includes(v.id) ? answer('externalModule') === 'yes' : BAND[v.id] ? answer('band').split('+').includes(BAND[v.id]) : true)
  // Zweiter Antriebsakku und einzelne Zylinder nur, wenn es sie laut Ausrüstung gibt
  const two = String(equipment['batteries'] ?? '1') !== '1', cylinders = cylinderCount({ equipment })
  // Segler ohne Motor: keine Kacheln für Antrieb und Antriebsakku
  const sailplane = isSailplane(equipment), supply = models.includes('glider') ? rxSupply({ models: [...models], equipment }) : 1
  // Vergaser: kein Steuergerät, also weder ECU-Akku noch Kraftstoffdruck
  const carb = String(equipmentValue(EQUIPMENT.gas.find((q) => q.id === 'engineKind')!, equipment['engineKind'])) === 'carb'
  const fitted = (v: ValueDef, m: string) => (v.id === 'headSpeed' ? models.includes('gas') : m === 'heli' && v.id === 'rpm' ? !models.includes('gas') : m === 'gas' && carb && ECU_ONLY.includes(v.id) ? false : m === 'glider' && sailplane && MOTOR_ONLY.includes(v.id) ? v.id === 'packVoltage' && supply === 2 : m === 'electric' && SECOND_BATTERY.includes(v.id) ? two : /^cylinder\d$/.test(v.id) ? Number(v.id.slice(-1)) <= cylinders : true)
  const own = MODEL_TYPES.filter((m) => m.id !== 'free').map((m) => ({ id: m.id as string, name: m.name, values: VALUES.filter((v) => !v.receiver && (v.models.includes(m.id) || v.id === 'flights') && fitted(v, m.id)) }))
  // Läuft der Empfänger am BEC des Antriebsakkus, hat er keinen eigenen Akku
  const receiver = { id: 'receiver', name: { de: 'Receiver', en: 'Receiver' }, values: VALUES.filter((v) => v.receiver && offered(v) && !(v.id === 'rxBatteryPct' && supply === 3) && !(v.id === 'bec' && supply !== 1)).map((v) => (v.id.startsWith('rxBattery') ? withEquipment(v, { models, equipment }) : v)) }
  const first = own.filter((g) => models.includes(g.id as ModelType))
  return [...first, receiver, ...own.filter((g) => !first.includes(g))]
}

/** Werte, die als Akku gezeichnet werden können */
const BATTERY: readonly string[] = ['batteryPct', 'battery2Pct', 'rxBatteryPct', 'radioVoltage']
const LINK: readonly string[] = ['linkQuality', 'signalPct']
/** Werte mit Zellen-Anzeige und die Frage nach der Zellenzahl */
const CELLS: Readonly<Record<string, readonly string[]>> = { packVoltage: ['cells', 'heliCells', 'gliderCells'], cellVoltage: ['cells', 'heliCells', 'gliderCells'], pack2Voltage: ['cells2'], cell2Voltage: ['cells2'] }
/** Welche dieser Fragen gelten: die für die Modellart gestellten. Wird keine gestellt (die Kachel gehört zu einer anderen Modellart), gelten alle, damit die Einstellung an der Kachel trotzdem wirkt */
function valid(p: Pick<Project, 'equipment' | 'models'>, ids: readonly string[]): readonly string[] {
  if (!p.models.length || p.models.includes('free')) return ids
  const asked = equipmentQuestions(p), own = ids.filter((id) => asked.some((q) => q.id === id))
  return own.length ? own : ids
}
/** Antwort auf eine geltende Frage; Antworten früherer Modellarten zählen nicht, solange eine passende gestellt wird */
function answered(project: Partial<Pick<Project, 'equipment' | 'models'>> | null | undefined, ids: readonly string[]): number | null {
  const p = { models: project?.models ?? [], equipment: project?.equipment ?? {} }
  const ask = equipmentQuestions(p)
  // Eine Zahl von einer anderen Modellart kann grösser sein, als diese Frage erlaubt: Bereich, Alarm und Funke rechnen mit demselben Wert
  for (const id of valid(p, ids)) { const s = savedAnswer(p.equipment, id), q = ask.find((x) => x.id === id), n = Number(q && !q.options && s !== undefined && s !== '' ? equipmentValue(q, s) : s); if (n > 0) return n }
  return null
}
/** Mehr Zellen misst ein FrSky-Sensor (FLVS ADV, MLVSS) nicht */
export const SENSOR_CELLS = 8, CELLS_MAX = 14
/** Gewählte Zellenzahl; null = automatisch, die Funke liest sie vom Sensor */
export function chosenCells(project: Partial<Pick<Project, 'equipment' | 'models'>> | null | undefined, value: string): number | null { const n = sailPack(project, value) ? sailCells(project) : answered(project, CELLS[value] ?? []); return n === null ? null : Math.min(CELLS_MAX, Math.max(1, Math.round(n))) }
/** Der Segler ohne Motor hat keinen Antriebsakku: Akku- und Zellenspannung gehören zum Empfängerakku */
function sailPack(project: Fitted, value: string): boolean { return (value === 'packVoltage' || value === 'cellVoltage') && project?.models?.length === 1 && project.models[0] === 'glider' && isSailplane(project.equipment ?? {}) }
/** Zellen dieses Akkus: an der Kachel gewählt, sonst die des Akkus vor dem BEC. Eine alte Zahl vom Antriebsakku zählt nur, wenn sie zum Empfängerakku passt. */
function sailCells(project: Fitted): number | null {
  const own = project?.equipment?.['gliderCells'], n = rxPack(project)[1]
  return Number(own) > 0 ? Number(own) : rxSupply(project) === 2 || (own === undefined && answered(project, CELLS['cellVoltage']) === n) ? n : null
}
/** Zellenzahl für Beispielwerte; bei «automatisch» sechs */
export function cellCount(project: Partial<Pick<Project, 'equipment' | 'models'>> | null | undefined, value: string): number { return chosenCells(project, value) ?? 6 }
/** Plätze der Zellenanzeige: bei «automatisch» so viele, wie der Sensor höchstens meldet */
export function cellSlots(project: Partial<Pick<Project, 'equipment' | 'models'>> | null | undefined, value: string): number { return chosenCells(project, value) ?? SENSOR_CELLS }
/** Zellenzahl des Akkus setzen, dieselbe Angabe wie in der Ausrüstung; null = automatisch */
export function setCells(project: Project, value: string, n: number | null): Project {
  return CELLS[value] ? answer(project, sailPack(project, value) ? ['gliderCells'] : CELLS[value], n === null ? 0 : Math.min(CELLS_MAX, Math.max(1, Math.round(n)))) : project
}
/** Antwort bei jeder geltenden Frage eintragen */
function answer(project: Project, ids: readonly string[], value: string | number): Project {
  let equipment = project.equipment
  for (const id of valid(project, ids)) equipment = withAnswer(equipment, id, value)
  return { ...project, equipment }
}
export const CYLINDERS_MAX = 5, TANK_MAX = 50000
export function setCylinders(project: Project, n: number): Project { return answer(project, ['cylinders'], String(Math.min(CYLINDERS_MAX, Math.max(1, Math.round(n) || 1)))) }
const TANKS = ['jetTank', 'gasTank']
/** Tankgrösse in ml; 0 = nicht angegeben */
export function tankSize(project: Project | null | undefined): number { return Math.min(TANK_MAX, answered(project, TANKS) ?? 0) }
export function setTank(project: Project, ml: number): Project { return answer(project, TANKS, Math.min(TANK_MAX, Math.max(0, Math.round(ml) || 0))) }
/** Reiner Knopf ohne Zahl: keine andere Darstellung, kein Strich am Rand */
export function isPlainButton(t: { readonly view: ViewKind; readonly off?: readonly TilePart[] }): boolean { return t.view === 'button' && !!t.off?.includes('value') }
/** Teile einer gezeichneten Anzeige, die sich einzeln weglassen lassen */
export function tileParts(project: Pick<Project, 'equipment' | 'models'> | null | undefined, value: string, view: ViewKind): readonly TilePart[] {
  return view === 'cells' ? ['total', 'values', 'diff'] : view === 'cylinders' ? ['names', 'values', 'diff'] : view === 'tank' && partsOf(project, value, view).length ? ['amount'] : view === 'button' ? ['value'] : []
}
/** Werte, die sich aus einem anderen ergeben, damit zusammengehörende Zahlen zusammenpassen */
export function derivedFrom(project: Partial<Pick<Project, 'equipment' | 'models'>> | null | undefined, value: string): { readonly from: string; readonly factor: number } | null {
  if (value === 'packVoltage' || value === 'pack2Voltage') return { from: value === 'packVoltage' ? 'cellVoltage' : 'cell2Voltage', factor: cellCount(project, value) }
  // Ohne Angabe zur Tankgrösse passt der Inhalt zum Beispielwert
  if (value === 'fuelMl') return { from: 'fuelPct', factor: (answered(project, TANKS) ?? 4100) / 100 }
  return null
}
/** Beispielwert der Vorschau, passend zur Ausrüstung */
export function sampleOf(project: Partial<Pick<Project, 'equipment' | 'models'>> | null | undefined, value: ValueDef): number { const d = derivedFrom(project, value.id); return d ? withEquipment(BY_ID.get(d.from)!, project).sample * d.factor : withEquipment(value, project).sample }
/** Weitere Werte, die eine Anzeige neben ihrem eigenen braucht */
export function partsOf(project: Pick<Project, 'equipment' | 'models'> | null | undefined, value: string, view: ViewKind): readonly string[] {
  if (view === 'tank') return !project?.models.length || project.models.some((m) => m === 'free' || BY_ID.get('fuelMl')!.models.includes(m)) ? ['fuelMl'] : []
  if (view === 'cells') return value === 'packVoltage' ? ['cellVoltage'] : value === 'pack2Voltage' ? ['cell2Voltage'] : []
  if (view !== 'link') return []
  const answer = (id: string) => String(equipmentValue(RECEIVER_EQUIPMENT.find((q) => q.id === id)!, project?.equipment[id]))
  return [...answer('band').split('+').flatMap((b) => [`vfr${b}`, `rssi${b}`]), ...(answer('externalModule') === 'yes' ? ['rx2SignalPct'] : [])]
}
/** Zeilen der Empfangsanzeige mit vorgegebenem Namen und dem, was rechts klein stehen kann (das erste ist die Vorgabe) */
export function linkRows(value: ValueDef, parts: readonly string[], language: Language): readonly { readonly id: string; readonly name: string; readonly sides: readonly RowSide[] }[] {
  const names: Readonly<Record<string, string>> = { vfr24: language === 'de' ? '2,4 GHz' : '2.4 GHz', vfr900: '900 MHz', rx2SignalPct: 'RX2' }
  return [{ id: 'main', name: value.id === 'linkQuality' ? 'LQ' : 'RX', sides: ['min', 'max', 'avg', 'none'] }, ...parts.filter((p) => !p.startsWith('rssi')).map((id) => ({ id, name: names[id] ?? id, sides: (parts.includes(id.replace('vfr', 'rssi')) && id.startsWith('vfr') ? ['rssi', 'min', 'max', 'avg', 'none'] : ['none', 'min', 'max', 'avg']) as RowSide[] }))]
}
/** Ist diese Zeile ausgeblendet? Bliebe keine übrig (etwa nach einem Wechsel des Funkbands), sind alle zu sehen */
export function rowHidden(rows: Tile['rows'], parts: readonly string[], id: string): boolean { return !!rows?.[id]?.hide && ['main', ...parts.filter((p) => !p.startsWith('rssi'))].some((x) => !rows[x]?.hide) }
/** Min/Max/Ø einer Kachel, soweit ihre Darstellung sie zeigt. Gespeichert bleiben sie auch sonst, für den Wechsel zurück. */
export function footStats(t: Pick<Tile, 'stats'> & { readonly view: ViewKind }): readonly Stat[] { return ['status', 'link', 'photo', 'button', 'list'].includes(t.view) ? [] : t.stats ?? [] }
/** Name einer Kachel: Anzeigen mit mehreren Werten heissen nach dem Ganzen */
export function tileName(value: ValueDef, view: ViewKind): LocalText { return view === 'link' ? { de: 'Empfang', en: 'Reception' } : view === 'cylinders' ? { de: 'Zylinder', en: 'Cylinders' } : value.id === 'cylinderDifference' ? { de: 'Zylinder-Diff.', en: 'Cylinder diff.' } : value.name }

/** Darstellungen, die zu einem Wert passen; die erste ist der Vorschlag */
export function viewsFor(value: ValueDef): ViewKind[] { return [...measuredViews(value), ...(resetOf(value.id) ? ['button' as const] : value.id === 'flights' ? ['list' as const] : [])] }
/** Was der Knopf dieser Kachel auf der Funke tut: verbrauchte mAh, Tank oder Starts zurücksetzen, die F3K-Arbeitszeit starten, den Startpunkt setzen, den Trip Reset */
export function resetOf(value: string): ResetKind | null { return value === 'usedMah' || value === 'usedPct' ? 'mah' : value === 'fuelPct' || value === 'fuelMl' ? 'tank' : value === 'launches' || value === 'launchBest' ? 'starts' : value === 'workingTime' ? 'time' : value === 'distance' ? 'pilot' : value === 'trip' ? 'trip' : null }
export type ResetKind = 'mah' | 'tank' | 'starts' | 'time' | 'pilot' | 'trip'
/** Zähler und Nummern: nur die Zahl. Füllstand, Verlauf, Min/Max und Alarm sagen dort nichts aus */
const COUNTS = ['flights', 'launches', 'turbineRuns', 'pidProfile', 'rateProfile', 'course']
/** Festgehaltene Höhen: ein Wert je Start oder Flug, kein Verlauf */
const HELD = ['altitudeMax', 'releaseHeight', 'launchHeight', 'launchBest']
/** Läuft im Flug nur in eine Richtung: Min und Max wären bloss Anfang und jetzt, der Verlauf eine Gerade */
const ONE_WAY = ['usedMah', 'usedPct', 'energy', 'fuelUsed', 'fuelPct', 'fuelMl', 'timeLeft', 'trip']
/** Zeiten ohne Ziel, auf das ein Ring oder Balken zulaufen könnte */
const OPEN_TIMES = ['thermalTime', 'phaseTime', 'stopwatch']
/** Schwankt der Wert? Nur dann sind Kurve und Min/Max/Ø sinnvoll */
export function varies(value: string): boolean { return ![...COUNTS, ...HELD, ...ONE_WAY].includes(value) }
/** Lässt sich der Wert als Füllstand zeigen (Ring, Balken)? */
export function hasScale(value: string): boolean { return ![...COUNTS, ...OPEN_TIMES].includes(value) }
export function measuredViews(value: ValueDef): ViewKind[] { return allViews(value).filter((x) => (x !== 'curve' || varies(value.id)) && (!['ring', 'bar', 'column'].includes(x) || hasScale(value.id))) }
function allViews(value: ValueDef): ViewKind[] {
  if (value.states) return ['status']
  if (value.id === 'cylinderMax') return ['cylinders', 'ring', 'number', 'bar', 'column', 'curve']
  if (BATTERY.includes(value.id)) return ['battery', 'segments', 'bar', 'column', 'ring', 'number', 'curve']
  if (value.id === 'fuelPct') return ['tank', 'bar', 'column', 'ring', 'number', 'curve']
  if (LINK.includes(value.id)) return ['link', 'ring', 'bar', 'column', 'number', 'curve']
  if (CELLS[value.id]) return ['number', 'cells', 'ring', 'bar', 'column', 'curve']
  if (value.time || Object.keys(value.ranges).length === 0) return ['number', 'ring', 'bar', 'column']
  if (value.unit === '%') return ['ring', 'bar', 'column', 'number', 'curve']
  return ['number', 'ring', 'bar', 'column', 'curve']
}

/** Heli mit Verbrenner: «Drehzahl» ist jene des Motors, der Kopf hat einen eigenen Wert */
const rpmModels = (id: string, models: readonly ModelType[]) => (id === 'rpm' && models.includes('gas') ? (['gas'] as const) : models)
export function rangeOf(value: ValueDef, models: readonly ModelType[]): readonly [number, number] {
  const key = rpmModels(value.id, models).find((m) => value.ranges[m]) ?? Object.keys(value.ranges)[0]
  // Der Motor eines Verbrenner-Helis dreht im Flug über 10000 U/min
  const r = value.id === 'rpm' && models.includes('gas') && models.includes('heli') ? [0, 20000] : key ? value.ranges[key] : undefined
  return r && r.length === 2 && r[1] > r[0] ? [r[0], r[1]] : [0, 100]
}
/** dBm-Empfänger (ELRS, Crossfire) melden negative Zahlen, das Lua rechnet sie um so viel höher (werte.lua, DBM) */
const DBM = 140
/** Grenze so, wie das Lua sie vergleicht: -95 dBm ist dasselbe wie 45 dB */
export function limitAt(value: string, at: number): number { return at < 0 && valueDef(value)?.unit === 'dB' ? at + DBM : at }
export function limitsOf(value: ValueDef, models: readonly ModelType[]): ValueLimits | undefined {
  if (COUNTS.includes(value.id) || HELD.includes(value.id)) return undefined
  const own = models.find((m) => value.limits[m])
  if (own) return value.limits[own]
  const any = Object.values(value.limits)[0], m = models.find((x) => value.models.includes(x))
  // Jeder Zahlenwert kann warnen, auch wenn die heutigen Luas dafür keine Grenze haben
  if (!any) return value.states || !Object.keys(value.ranges).length ? undefined : { below: SINKS.test(value.id), warn: null, alarm: null, vibration: VIBRATION[m ?? models[0]] ?? false }
  // Kennt die gewählte Modellart den Wert, hat aber heute keine Grenze dafür: Alarm möglich, ab Werk aus
  return m ? { below: any.below, warn: null, alarm: null, vibration: VIBRATION[m] ?? any.vibration } : any
}
/** Werte, bei denen das Absinken die Gefahr ist (Vorgabe, umstellbar) */
const SINKS = /voltage|battery|^rssi|signal|^fuelMl$|^satellites$/i
const VIBRATION: Readonly<Record<string, boolean>> = Object.fromEntries(VALUES.flatMap((v) => Object.entries(v.limits).map(([m, l]) => [m, l.vibration])))
/** Anzahl Säulen der Zylinderanzeige */
export function cylinderCount(project: Pick<Project, 'equipment'> | null | undefined): number {
  const q = EQUIPMENT.gas.find((x) => x.id === 'cylinders')
  return q ? Number(equipmentValue(q, project?.equipment['cylinders'])) : 2
}
