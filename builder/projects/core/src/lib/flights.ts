import { cutText } from './text'
import { forModels, isPlainButton, sampleOf, valueDef, varies, withEquipment } from './catalog'
import type { FlightCol, FlightRow, FlightStat, Language, LocalText, ModelType, Project, Tile } from './types'

/*
 * Flugliste: je Flug eine Zeile, die Spalten wählt man selbst. Aufgezeichnet wird auf der Funke (lua/luabuild/fluege.lua),
 * hier stehen Beispiele.
 */
export const COLS_MAX = 10, COL_NAME = 14
/** Spalten ohne Messwert */
export const FLIGHT_EXTRAS: readonly { readonly id: string; readonly name: LocalText }[] = [{ id: 'date', name: { de: 'Datum', en: 'Date' } }, { id: 'clock', name: { de: 'Uhrzeit', en: 'Clock' } }]
type Models = Partial<Pick<Project, 'models' | 'equipment'>> | null | undefined
const last = (value: string): FlightCol => ({ value, stat: 'last' }), most = (value: string): FlightCol => ({ value, stat: 'max' }), least = (value: string): FlightCol => ({ value, stat: 'min' })
/** In die Liste kommen die ersten Werte, beim gewählten Flug stehen alle */
export const LIST_COLS = 3
/** Vorgabe je Modellart, wie die Flüge-Seite der bestehenden Luas */
const START: Readonly<Record<ModelType, readonly FlightCol[]>> = {
  electric: [last('flightTime'), last('usedMah'), most('altitude'), last('energy'), most('current'), most('power'), most('escTemp'), most('speed'), least('cellVoltage'), last('batteryPct')],
  heli: [last('flightTime'), last('usedMah'), most('escTemp'), most('rpm'), most('current'), least('cellVoltage'), least('bec'), last('batteryPct')],
  jet: [last('engineTime'), last('fuelPct'), most('egt'), most('turbineRpm'), most('altitude'), most('speed'), least('ecuBattery'), last('fuelMl')],
  gas: [last('engineTime'), last('fuelUsed'), most('cylinderMax'), most('rpm'), most('fuelFlow'), most('altitude'), most('vario'), least('vario'), least('rxBattery')],
  glider: [last('flightTime'), most('altitude'), most('vario'), least('vario'), last('usedMah'), least('rxBattery')],
  dlg: [last('flightTime'), last('launchHeight'), most('altitude'), most('vario'), least('vario'), least('rxBattery')],
  free: [last('flightTime'), last('usedMah'), most('current'), least('cellVoltage')],
}
/** Heli mit Verbrenner: kein Flugakku, dafür Kopfdrehzahl, Temperatur, Kraftstoff und Empfängerakku */
const HELI_GAS: readonly FlightCol[] = [last('flightTime'), last('fuelUsed'), most('headSpeed'), most('cylinderMax'), most('rpm'), most('fuelFlow'), least('rxBattery')]
export function startCols(models: readonly ModelType[]): readonly FlightCol[] { return models.includes('heli') && models.includes('gas') && !models.includes('electric') ? HELI_GAS : START[models[0] ?? 'free'] }
export function flightCols(project: Models, cols?: readonly FlightCol[]): readonly FlightCol[] {
  // Ein Wert heisst in der Liste wie in der Kachel: speist ein BEC den Empfänger, steht «BEC» da
  return (cols?.length ? cols : startCols(project?.models ?? [])).map((c) => { const v = c.shown ? undefined : valueDef(c.value), name = v && withEquipment(v, project).name; return name && name.de !== v!.name.de ? { ...c, shown: name } : c })
}
/** Was sich von diesem Wert je Flug festhalten lässt; Zustände gar nicht, Zeiten nur am Ende */
export function colStats(value: string): readonly FlightStat[] {
  if (FLIGHT_EXTRAS.some((x) => x.id === value)) return ['last']
  const v = valueDef(value); return !v || v.states || v.compass || value === 'flights' ? [] : v.time || !varies(value) ? ['last'] : ['last', 'min', 'max', 'avg']
}
/** Nur gültige Spalten behalten */
export function readCols(data: unknown): readonly FlightCol[] | undefined {
  const out = (Array.isArray(data) ? data : []).flatMap((c: Partial<FlightCol> | null): FlightCol[] => {
    if (!c || typeof c !== 'object' || typeof c.value !== 'string') return []
    const can = colStats(c.value); if (!can.length) return []
    return [{ value: c.value, stat: can.includes(c.stat!) ? c.stat! : can[0], ...(typeof c.name === 'string' && c.name.trim() ? { name: cutText(c.name, COL_NAME) } : {}) }]
  }).slice(0, COLS_MAX)
  return out.length ? out : undefined
}
export function colName(c: FlightCol, language: Language): string { return c.name || c.shown?.[language] || (FLIGHT_EXTRAS.find((x) => x.id === c.value) ?? valueDef(c.value))?.name[language] || c.value }
/** Werte, die mit dem Flug nur wachsen: bei ihnen erübrigt sich «am Ende» */
const GROWS = ['usedMah', 'usedPct', 'energy', 'fuelUsed', 'trip']
/** Beschriftung mit dem, was festgehalten wurde: «Max. Strom», «Akku % am Ende» */
export function colLabel(c: FlightCol, language: Language): string {
  const name = colName(c, language), v = valueDef(c.value); if (c.name || !v) return name
  return c.stat === 'last' ? (v.time || GROWS.includes(c.value) ? name : `${name} ${language === 'de' ? 'am Ende' : 'at end'}`) : / max$/.test(name) && c.stat === 'max' ? name : `${{ min: 'Min.', max: 'Max.', avg: 'Ø' }[c.stat]} ${name}`
}
/** Wird es eng: «mAh», «Max °C», «Dauer» */
export function colShort(c: FlightCol, language: Language, models: readonly ModelType[] = []): string {
  const v = valueDef(c.value); if (c.name || !v) return colName(c, language)
  if (v.time) return language === 'de' ? 'Dauer' : 'Time'
  const u = forModels(v, models).unit, unit = u === 'U/min' ? 'RPM' : u, what = c.stat === 'last' ? '' : { min: 'Min', max: 'Max', avg: 'Ø' }[c.stat]
  return [what, unit].filter(Boolean).join(' ') || colName(c, language)
}
/** Ab dieser Grösse steht neben der Liste der gewählte Flug mit allen Werten und darunter die Knopfreihe */
export function flightsWide(w: number, h: number): boolean { return w >= 380 && h >= 150 }
/** Hat diese Kachel einen Strich am Rand? w und h = Grösse der Kachel in Pixeln */
export function hasMark(t: Pick<Tile, 'view' | 'off'>, w: number, h: number): boolean { return t.view !== 'photo' && !isPlainButton(t) && !(t.view === 'list' && flightsWide(w, h)) }
/** Beispielflüge, der neueste zuerst */
export function sampleFlights(project: Models, cols: readonly FlightCol[], count = 12): readonly FlightRow[] {
  const by = { last: 1, min: 0.88, max: 1.12, avg: 0.97 }, wave = [1, 0.94, 1.05, 0.9, 0.98, 1.03]
  return Array.from({ length: count }, (_, i) => ({ n: count - i, v: cols.map((c) => {
    if (c.value === 'date') return `${String(23 - Math.floor(i / 4)).padStart(2, '0')}.12.`
    if (c.value === 'clock') return `${16 - (i % 4)}:${String((47 * (i + 1)) % 60).padStart(2, '0')}`
    const v = valueDef(c.value); if (!v) return null
    const d = forModels(v, project?.models ?? []), x = sampleOf(project, d) * by[c.stat] * wave[i % wave.length]
    return d.unit === '%' ? Math.min(100, x) : x
  }) }))
}
