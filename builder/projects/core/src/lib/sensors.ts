import { layoutData, layoutId } from './export'
import type { ModelSensor } from './model-file'
import { SENSOR_DATA } from './sensors.data'
import type { LocalText, Project } from './types'

/*
 * Welcher Sensor gehört zu welchem Feld? Dieselbe Rangfolge wie die Suche auf der Funke (suche.lua, bedarf.lua); die Tabellen kommen
 * von dort (sensors.data.ts). Der PC kennt keine Messwerte: Passen mehrere gleich gut, gilt der erste, und `others` nennt die übrigen.
 */
/** Feld einer Sensorzuweisung, wie es im Lua heisst, etwa «strom» */
export type SensorField = string
/** Von Hand gewählt: ein Sensor, «-» für keinen. Fehlt das Feld, sucht das Lua selbst. */
export type SensorChoice = Readonly<Record<SensorField, string>>
export interface SensorMatch { readonly field: SensorField; readonly name: LocalText; /** Sensor, den die Funke nehmen wird; null: keiner passt */ readonly sensor: ModelSensor | null; /** weitere, die gleich gut passen */ readonly others: readonly ModelSensor[]; readonly byHand: boolean; /** ein Wert auf der Seite braucht ihn; sonst rechnet er nur mit, wenn es ihn gibt */ readonly wanted: boolean; /** Ein anderes Feld liefert den Wert schon, dieses wird darum nicht gebraucht */ readonly covered: boolean }

const D = SENSOR_DATA as unknown as {
  readonly RANG: Lists; readonly TRANG: Lists; readonly GRANG: Lists; readonly BEC_AKKU: readonly string[]; readonly HRPM: readonly string[]
  readonly FOLGE: readonly string[]; readonly PFOLGE: readonly string[]; readonly TFOLGE: readonly string[]; readonly GFOLGE: readonly string[]; readonly FELDER: readonly string[]
  readonly TURBINE: readonly Known[]; readonly KENNUNG: readonly Known[]; readonly ZYL: Readonly<Record<string, number>>
  readonly HNAMEN: readonly Named[]; readonly GNAMEN: readonly Named[]; readonly TNAMEN: readonly Named[]
  readonly KONKURRENZ: Readonly<Record<string, true | readonly string[]>>; readonly REGELN: readonly { readonly feld: string; readonly teile: readonly string[]; readonly ohne: readonly string[]; readonly ohneE?: readonly string[]; readonly einheit?: number; readonly gps?: boolean }[]
  readonly BRAUCHT: Words; readonly GBRAUCHT: Words; readonly DAZU: Words; readonly RX: readonly string[]; readonly NAMEN: Readonly<Record<string, readonly [string, string]>>; readonly TURBINENWERTE: readonly string[]
}
type Lists = Readonly<Record<string, readonly string[]>>
type Words = Readonly<Record<string, string>>
type Known = readonly [number, number, number | null, string]
type Named = readonly [string, readonly string[], (readonly string[])?]
const UNIT = { volt: 2, ampere: 4, mah: 5, ah: 6, celsius: 23, fahrenheit: 24, percent: 25, rpm: 41 }, TURBINE_ID = 0x1b
/** Teile des Layouts, nach denen sich die Suche richtet (Aufbau wie in der Layout-Datei) */
interface Setup {
  readonly values: Readonly<Record<string, unknown>>
  readonly equipment: { readonly dlg?: unknown; readonly glider?: { readonly kind?: number; readonly free?: boolean }; readonly gas?: { readonly cylinders?: number; readonly carb?: boolean }; readonly heli?: unknown; readonly electric?: unknown; readonly turbine?: { readonly vspeak?: number; readonly maker?: number }; readonly rxPack?: { readonly from?: number } }
}
const OF_TURBINE = ['egt', 'turbineRpm', 'turbineState', 'shaftRpm', 'pump', 'thrust', 'ecuCurrent', 'turbineRuns']
const OF_GAS = ['cylinder1', 'cylinder2', 'cylinder3', 'cylinder4', 'cylinder5', 'cylinderMax', 'cylinderDifference', 'fuelUsed', 'fuelPressure', 'timeLeft', 'channelCurrentMax', 'engineState', 'ignition']
const OF_HELI = ['governor', 'armed', 'pidProfile', 'rateProfile'], OF_GPS = ['distance', 'trip', 'position', 'course', 'satellites']
function flags(s: Setup) {
  const any = (l: readonly string[]) => l.some((id) => id in s.values), e = s.equipment
  return { turbine: !!e.turbine || (any(OF_TURBINE)), gas: !!e.gas || any(OF_GAS), heli: any(OF_HELI), gps: any(OF_GPS) }
}
const words = (t: string | undefined): readonly string[] => (t ?? '').split(' ').filter(Boolean)

/** Felder, die Kacheln und Modell brauchen; `extra`: rechnen nur mit, wenn es sie gibt */
function needs(s: Setup): { readonly wanted: ReadonlyMap<string, readonly (readonly string[])[]>; readonly extra: ReadonlySet<string> } {
  const f = flags(s), e = s.equipment, wanted = new Map<string, (readonly string[])[]>(), extra = new Set<string>()
  const need = (l: readonly string[]) => { for (const x of l) wanted.set(x, [...(wanted.get(x) ?? []), l]) }
  for (const id of Object.keys(s.values)) {
    const rx = id === 'rxBatteryPct' ? e.rxPack : undefined
    need(words(rx?.from ? D.RX[rx.from - 1] : id === 'headSpeed' && !f.gas ? 'rpm' : f.gas && !f.turbine && D.GBRAUCHT[id] ? D.GBRAUCHT[id] : D.BRAUCHT[id])); for (const x of words(D.DAZU[id])) extra.add(x)
  }
  const engine = !!e.glider && (e.glider.kind ?? 1) !== 1
  for (const x of [...(e.dlg || e.glider ? ['hoehe', 'vario'] : []), ...(e.gas ? ['rpm'] : []), ...(f.turbine ? ['tRpm', 'tStatus'] : []), ...(!e.gas && (engine || (!f.turbine && !e.glider && !e.dlg)) ? ['strom'] : [])]) need([x])
  for (const x of wanted.keys()) extra.delete(x)
  return { wanted, extra }
}

/** Kennung wie `kennung` im Lua; ein Sensor ohne AppID (berechnet, ELRS) gilt über seinen Namen */
export function sensorKey(s: ModelSensor): string { return s.appId > 0 ? `${s.appId}:${s.physId}:${s.subId ?? -1}:${s.band}` : `n:${s.name}` }

interface Item { readonly s: ModelSensor; readonly name: string; readonly key: string | null; taken: boolean; engine: boolean; ml: boolean; readonly esc: number | null }
const has = (name: string, parts: readonly string[] | undefined): boolean => !!parts?.some((p) => name.includes(p))
/** `string.lower` im Lua kennt nur ASCII */
const lower = (t: string): string => t.replace(/[A-Z]/g, (c) => c.toLowerCase())
const used = (unit: number): boolean => unit === UNIT.mah || unit === UNIT.ah
function suits(key: string, unit: number): boolean {
  if (key.endsWith('_u') || key.includes('batt')) return unit === UNIT.volt
  if (key.endsWith('_i') || key.includes('strom')) return unit === UNIT.ampere
  if (key.includes('mah')) return used(unit)
  if (key.includes('rpm')) return unit === UNIT.rpm
  return key.includes('temp') && unit === UNIT.celsius
}
function keyOf(s: ModelSensor, table: readonly Known[]): string | null {
  if (!s.appId) return null
  let first: string | null = null
  for (const [from, to, sub, key] of table) if (s.appId >= from && s.appId <= to) { if (s.subId !== null) { if (sub === null || sub === s.subId) return key } else { first ??= key; if (suits(key, s.unit)) return key } }
  return first
}

/** Ordnet die Sensoren eines Modells den Feldern eines Layouts zu. `choice` geht vor, wie auf der Funke. */
function assign(l: Setup, sensors: readonly ModelSensor[], choice: SensorChoice): { readonly found: ReadonlyMap<string, ModelSensor>; readonly others: ReadonlyMap<string, readonly ModelSensor[]> } {
  const f = flags(l), e = l.equipment, table = f.turbine ? [...D.KENNUNG, ...D.TURBINE] : D.KENNUNG, by = new Map<string, Item[]>()
  const items = sensors.map((s): Item => {
    let key = keyOf(s, table)
    if (key === 'kraftstoff') key = used(s.unit) ? 'kraftstoff_mah' : 'kraftstoff_proz'
    if ((key === 'rssi' || key === 'vfr') && s.band) key += '_b2'
    const it: Item = { s, name: lower(s.name), key, taken: false, engine: false, ml: false, esc: key?.startsWith('esc_') ? s.physId * 16 + (s.appId % 16) : null }
    if (key) by.set(key, [...(by.get(key) ?? []), it])
    return it
  })
  const all = (key: string): readonly Item[] => by.get(key) ?? [], c = new Map<string, Item>(), others = new Map<string, readonly ModelSensor[]>(), closed = (field: string) => choice[field] === '-'
  for (const [field, k] of Object.entries(choice)) { const it = k !== '-' && items.find((x) => sensorKey(x.s) === k && !x.taken) || items.find((x) => sensorKey(x.s) === k); if (it) { c.set(field, it); it.taken = true; it.engine = /^t[A-Z]/.test(field) } }
  // Zwei Regler nie mischen: der eines gewählten Felds gilt für alle
  const main = ['uGes', 'strom', 'mah', 'rpm', 'temp'].map((x) => c.get(x)?.esc).find((x) => x !== undefined && x !== null) ?? null
  const before = (a: Item, b: Item): boolean => {
    if (a.esc !== b.esc && (a.esc === main || b.esc === main)) return a.esc === main
    const i = a.s.appId % 16, k = b.s.appId % 16; return i !== k ? i < k : a.s.physId < b.s.physId
  }
  const take = (field: string, it: Item, also: readonly Item[] = []) => { c.set(field, it); it.taken = true; if (also.length > 1) others.set(field, also.filter((x) => x !== it).map((x) => x.s)) }
  const best = (l: readonly Item[]): Item | undefined => l.reduce<Item | undefined>((b, x) => (!b || before(x, b) ? x : b), undefined)
  const open = (field: string): boolean => !c.has(field) && !closed(field)

  if (f.turbine) {
    const t = e.turbine ?? {}, maker = (t.vspeak ?? 0) > 0 ? 4 : (t.maker ?? 0) > 0 ? t.maker! : null, near = (key: string, x: Item) => all(key).some((y) => y.s.physId === x.s.physId)
    for (const x of items) if (x.key === 'kraftstoff_proz') {
      const v = (maker === 4 && (x.s.physId === TURBINE_ID || near('temp2', x))) || (near('temp2', x) && near('adc3', x) && !near('akku_u', x))
      if (v && (x.s.unit !== UNIT.percent || maker === null || maker === 3 || maker === 4)) { if (x.s.appId % 16 === 0) { by.set('kraftstoff_ml', [...all('kraftstoff_ml'), x]); x.ml = true } else { x.engine = true; x.taken = true } }
    }
    const may = (x: Item, key: string): boolean => {
      const k = D.KONKURRENZ[key]; if (k === undefined || x.s.physId === TURBINE_ID) return true
      if (k === true || (key === 'akku_u' && (all('jc_ecu').length || all('xc_ecu').length))) return false
      if (key === 'akku_u' && all('akku_u').length > 1 && c.get('tRpm')?.s.physId === x.s.physId) return true
      return !k.some((id) => id in l.values) && !x.taken
    }
    for (const field of D.TFOLGE) for (const only of [true, false]) for (const key of open(field) ? D.TRANG[field] : []) {
      const list = all(key).filter((x) => !x.engine && may(x, key) && !(only && x.s.physId !== TURBINE_ID) && !(key === 'kraftstoff_proz' && x.ml)), b = best(list)
      if (b) { take(field, b, list); b.engine = true; break }
    }
    for (const [field, parts] of D.TNAMEN) if (open(field)) { const x = items.find((y) => !y.key && !y.taken && has(y.name, parts) && !has(y.name, ['flow', 'rx'])); if (x) take(field, x) }
  }
  if (f.gas) {
    const carb = !!e.gas?.carb, ecu = new Set(carb ? [] : [...all('adc3'), ...all('adc4')].map((x) => x.s.physId))
    const list = items.filter((x) => x.key && x.key in D.ZYL && !x.taken && !(x.key === 'temp2' && ecu.has(x.s.physId))).sort((a, b) => D.ZYL[a.key!] - D.ZYL[b.key!] || a.s.physId - b.s.physId || a.s.appId - b.s.appId)
    list.push(...items.filter((x) => !x.key && !x.taken && (x.s.unit === UNIT.celsius || x.s.unit === UNIT.fahrenheit) && has(x.name, ['cht', 'zyl', 'cyl'])))
    let n = 0; for (let i = 1; i <= (e.gas?.cylinders ?? 5); i++) if (!c.has('cht' + i) && list[n]) { if (!closed('cht' + i)) take('cht' + i, list[n]); n++ }
    for (const field of D.GFOLGE) for (const key of open(field) && !(carb && field === 'ecuV') ? D.GRANG[field] : []) { const b = best(all(key).filter((x) => !x.taken)); if (b) { take(field, b); break } }
    if (open('impulse')) { const x = items.find((y) => y.s.appId === 0x5102 && !y.taken); if (x) take('impulse', x) }
  }
  const head = 'headSpeed' in l.values && f.gas
  if (head && open('kopf')) { const x = items.find((y) => !y.taken && has(y.name, D.HNAMEN[0][1])) ?? best(all('rpm').filter((y) => !y.taken)); if (x) take('kopf', x) }
  const heli = f.heli || !!e.heli || 'headSpeed' in l.values
  for (const [field, parts, not] of [...(f.gas ? D.GNAMEN : []), ...(heli ? D.HNAMEN : [])]) if (open(field) && !(head && field === 'rpm')) { const x = items.find((y) => !y.key && !y.taken && has(y.name, parts) && !has(y.name, not)); if (x) take(field, x) }
  // Fragt das Layout nach dem Empfängerakku? Beim Segler nur, wenn er direkt am Empfänger hängt
  const direct = ('rxBattery' in l.values || 'rxBatteryPct' in l.values) && (e.glider && !e.glider.free ? !!e.rxPack && !e.rxPack.from : !('bec' in l.values))
  const same = (a: Item, b: Item | undefined): boolean => !!b && a.s.physId === b.s.physId && a.s.appId === b.s.appId
  for (const field of [...D.FOLGE, ...(f.gps ? D.PFOLGE : [])]) if (open(field)) for (const key of heli && !head && field === 'rpm' ? D.HRPM : field === 'bec' && direct ? D.BEC_AKKU : D.RANG[field]) {
    const list = all(key).filter((x) => !x.taken && !(field === 'zellen2' && (!c.has('zellen') || same(x, c.get('zellen')))) && !(field === 'bec2' && key === 'rx_batt' && c.get('bec')?.s.appId !== x.s.appId)
      && !(field === 'zellen3' && (!c.has('zellen2') || same(x, c.get('zellen')) || same(x, c.get('zellen2')))) && !(field === 'rx2' && !c.has('vfr')) && !(field === 'rssiX' && !c.has('rssi'))), b = best(list)
    if (b) { take(field, b, list); break }
  }
  for (const byName of [true, false]) for (const r of D.REGELN) if (open(r.feld) && (byName || r.einheit !== undefined) && (!r.gps || f.gps)) {
    const x = items.find((y) => !y.key && !y.taken && !has(y.name, r.ohne) && !(r.feld === 'proz' && used(y.s.unit)) && (byName ? has(y.name, r.teile) : y.s.unit === r.einheit && !has(y.name, r.ohneE)))
    if (x) take(r.feld, x)
  }
  return { found: new Map([...c].map(([k, x]) => [k, x.s])), others }
}

/** Felder eines Projekts mit den Sensoren des gewählten Modells, in der Reihenfolge des Menüs auf der Funke */
export function matchSensors(project: Project, sensors: readonly ModelSensor[], choice: SensorChoice = {}): readonly SensorMatch[] {
  const l = layoutData(project) as unknown as Setup, { wanted, extra } = needs(l), { found, others } = assign(l, sensors, choice), n = l.equipment.gas?.cylinders ?? 5
  const by = (field: string): boolean => (choice[field] ?? '-') !== '-'
  return D.FELDER.filter((x) => (wanted.has(x) || extra.has(x) || by(x)) && !(/^cht\d$/.test(x) && Number(x[3]) > n)).map((field) => {
    const groups = wanted.get(field) ?? []
    return { field, name: { de: D.NAMEN[field][0], en: D.NAMEN[field][1] }, sensor: found.get(field) ?? null, others: others.get(field) ?? [], byHand: choice[field] !== undefined, wanted: groups.length > 0, covered: !found.has(field) && groups.length > 0 && groups.every((g) => g.some((x) => found.has(x))) }
  })
}
/** Alle Felder, die eine Wahl haben dürfen */
export const SENSOR_FIELDS: readonly string[] = D.FELDER

/** Werte, für die dieses Modell keinen Sensor hat: Kacheln davon blieben auf der Funke bei «--» */
export function valuesWithoutSensor(project: Project, ids: readonly string[], sensors: readonly ModelSensor[], choice: SensorChoice = {}): ReadonlySet<string> {
  const l = layoutData(project) as unknown as Setup, out = new Set<string>()
  // Für jeden Wert wird so gesucht, als läge er schon auf der Seite: nur dann zählen etwa die Felder der Turbine
  for (const id of ids) {
    const one: Setup = { values: { ...l.values, [id]: {} }, equipment: l.equipment }, f = flags(one), rx = id === 'rxBatteryPct' ? l.equipment.rxPack : undefined
    const list = words(rx?.from ? D.RX[rx.from - 1] : id === 'headSpeed' && !f.gas ? 'rpm' : f.gas && !f.turbine && D.GBRAUCHT[id] ? D.GBRAUCHT[id] : D.BRAUCHT[id]); if (!list.length) continue
    const { found } = assign(one, sensors, choice), got = (x: string) => found.has(x)
    // Leistung und Energie brauchen beides, Strecke und Position die GPS-Position
    if (id === 'power' || id === 'energy' ? !(got('strom') && (got('uGes') || got('zellen'))) : ['distance', 'position'].includes(id) ? !got('gps') : id === 'trip' ? !(got('trip') || got('gps')) : id === 'cylinderDifference' ? !(got('cht1') && got('cht2')) : !list.some(got)) out.add(id)
  }
  return out
}

/** Datei «wahl/<Layout>_<Modell>.txt» für die Funke; null, wenn nichts gewählt ist. Der Stempel sorgt dafür, dass sie dort nur einmal gilt. */
export function choiceFile(project: Pick<Project, 'id'>, key: string, choice: SensorChoice, stamp: string): { readonly path: string; readonly text: string } | null {
  const rows = Object.entries(choice).filter(([k, v]) => SENSOR_FIELDS.includes(k) && /^(-|auto|n:[^\r\n]+|\d+:\d+:-?\d+:-?\d+)$/.test(v)); if (!rows.length || !/^[A-Za-z0-9_-]{1,120}$/.test(key) || !/^[0-9A-Za-z]{1,24}$/.test(stamp)) return null
  return { path: `luabuild/wahl/${layoutId(project)}_${key}.txt`, text: `# 1\nstempel=${stamp}\n${rows.map(([k, v]) => `${k}=${v}\n`).join('')}ende=1\n` }
}
