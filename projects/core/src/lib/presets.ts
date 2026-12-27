import { becTwice, resetOf, searchValues } from './catalog'
import { ONLY_TEXT } from './draw'
import { VALUES } from './catalog.data'
import { screenOf } from './screen'
import { START_SIZE, findFree, minSize, startCell, withTile, type AddResult } from './project'
import type { LocalText, Project, Stat, Tile, ValueDef, ViewKind } from './types'

/** Themen, nach denen die Bibliothek geordnet ist */
export const TOPICS = [
  { id: 'battery', name: { de: 'Akku', en: 'Battery' } }, { id: 'drive', name: { de: 'Antrieb', en: 'Drive' } },
  { id: 'fuel', name: { de: 'Kraftstoff', en: 'Fuel' } }, { id: 'heat', name: { de: 'Temperatur', en: 'Temperature' } },
  { id: 'flight', name: { de: 'Flug', en: 'Flight' } }, { id: 'link', name: { de: 'Empfang', en: 'Reception' } },
  { id: 'supply', name: { de: 'Stromversorgung', en: 'Power supply' } }, { id: 'time', name: { de: 'Zeit und Zähler', en: 'Time and counters' } },
  { id: 'state', name: { de: 'Status', en: 'Status' } }, { id: 'gps', name: { de: 'GPS', en: 'GPS' } },
] as const satisfies readonly { readonly id: string; readonly name: LocalText }[]
type Topic = (typeof TOPICS)[number]['id']
export interface Preset { readonly topic: Topic; readonly view: ViewKind; readonly stats: readonly Stat[]; readonly off?: Tile['off']; readonly hideTitle?: boolean }

/** Fertige Kachel je Wert: Akkus, Tank, Zylinder und Empfang gezeichnet wie in den bestehenden Luas, Drehzahl, EGT und Empfang in % als Ring, Messwerte als Zahl mit dem
 *  Extremwert, der zählt (Spannung und Empfang: tiefster, Strom, Temperatur und Höhe: höchster) */
const P: Readonly<Record<string, readonly [Topic, ViewKind, Stat?]>> = {
  batteryPct: ['battery', 'battery'], cellVoltage: ['battery', 'number', 'min'], packVoltage: ['battery', 'number', 'min'], usedMah: ['battery', 'number'], usedPct: ['battery', 'bar'], energy: ['battery', 'number'], cellDifference: ['battery', 'number', 'max'],
  battery2Pct: ['battery', 'battery'], cell2Voltage: ['battery', 'number', 'min'], pack2Voltage: ['battery', 'number', 'min'], cell3Voltage: ['battery', 'number', 'min'], pack3Voltage: ['battery', 'number', 'min'],
  rpm: ['drive', 'ring', 'max'], headSpeed: ['drive', 'ring', 'max'], turbineRpm: ['drive', 'ring', 'max'], shaftRpm: ['drive', 'number', 'max'], current: ['drive', 'number', 'max'], power: ['drive', 'number', 'max'], throttle: ['drive', 'bar'], thrust: ['drive', 'number', 'max'], pump: ['drive', 'number'],
  fuelPct: ['fuel', 'tank'], fuelMl: ['fuel', 'number'], fuelFlow: ['fuel', 'number', 'max'], fuelUsed: ['fuel', 'number'], fuelPressure: ['fuel', 'number', 'min'], timeLeft: ['fuel', 'number'],
  egt: ['heat', 'ring', 'max'], escTemp: ['heat', 'number', 'max'], cylinderMax: ['heat', 'cylinders', 'max'], cylinder1: ['heat', 'number', 'max'], cylinder2: ['heat', 'number', 'max'], cylinder3: ['heat', 'number', 'max'], cylinder4: ['heat', 'number', 'max'], cylinder5: ['heat', 'number', 'max'], cylinderDifference: ['heat', 'number', 'max'],
  altitude: ['flight', 'number', 'max'], releaseHeight: ['flight', 'number'], launchHeight: ['flight', 'number'], launchBest: ['flight', 'number'], altitudeMax: ['flight', 'number'], vario: ['flight', 'number', 'max'], climbAverage: ['flight', 'number'], thermalGain: ['flight', 'number'], speed: ['flight', 'number', 'max'],
  linkQuality: ['link', 'link'], signalPct: ['link', 'ring', 'min'], vfr24: ['link', 'ring', 'min'], vfr900: ['link', 'ring', 'min'], rxVfr: ['link', 'ring', 'min'], rx1SignalPct: ['link', 'ring', 'min'], rx2SignalPct: ['link', 'ring', 'min'],
  signalDb: ['link', 'number', 'min'], signal2Db: ['link', 'number', 'min'], rssi24: ['link', 'number', 'min'], rssi900: ['link', 'number', 'min'], activeReceiver: ['link', 'status'],
  radioVoltage: ['supply', 'battery'], rxBatteryPct: ['supply', 'battery'], rxBattery: ['supply', 'number', 'min'], rxBattery2: ['supply', 'number', 'min'], bec: ['supply', 'number', 'min'], ecuBattery: ['supply', 'number', 'min'], ecuCurrent: ['supply', 'number', 'max'], channelCurrentMax: ['supply', 'number'],
  flightTime: ['time', 'number'], stopwatch: ['time', 'number'], engineTime: ['time', 'number'], workingTime: ['time', 'number'], thermalTime: ['time', 'number'], phaseTime: ['time', 'number'], flights: ['time', 'number'], launches: ['time', 'number'], turbineRuns: ['time', 'number'],
  motorState: ['state', 'status'], turbineState: ['state', 'status'], engineState: ['state', 'status'], ignition: ['state', 'status'], governor: ['state', 'status'], armed: ['state', 'status'], gliderState: ['state', 'status'], flightPhase: ['state', 'status'], pidProfile: ['state', 'number'], rateProfile: ['state', 'number'],
  distance: ['gps', 'number', 'max'], trip: ['gps', 'number'], position: ['gps', 'status'], course: ['gps', 'number'], satellites: ['gps', 'number'],
}
const ORDER = Object.keys(P)
export function presetOf(id: string): Preset { const [topic, view, stat] = P[id] ?? ['state', 'number']; return { topic, view, stats: stat ? [stat] : [] } }
/** Weitere fertige Kacheln desselben Werts */
const MORE: Readonly<Record<string, readonly (readonly [ViewKind, Stat?])[]>> = {
  batteryPct: [['segments'], ['ring']], packVoltage: [['cells', 'min']], pack2Voltage: [['cells', 'min']], fuelPct: [['ring']], cylinderMax: [['ring', 'max']], linkQuality: [['ring', 'min']], signalPct: [['link']], usedMah: [['button']], fuelMl: [['button']], flights: [['list']],
  altitude: [['curve']], vario: [['curve']], climbAverage: [['curve']], rpm: [['number', 'max']], headSpeed: [['number', 'max']], current: [['curve', 'max']], speed: [['ring', 'max']], egt: [['number', 'max']], turbineRpm: [['number', 'max']],
  timeLeft: [['ring']], launches: [['button']], workingTime: [['ring'], ['button']], rxBatteryPct: [['segments']], rxBattery: [['curve', 'min']],
  distance: [['column', 'max'], ['button']], trip: [['button']],
}
/** Alle fertigen Kacheln eines Werts, der Vorschlag zuerst */
export function presetsOf(id: string): Preset[] { const p = presetOf(id); return [p, ...(MORE[id] ?? []).map(([view, stat]): Preset => ({ topic: p.topic, view, stats: stat ? [stat] : [] }))] }
/** Knöpfe als eigene Kachel, ohne Zahl und Titel: Verbrauch auf 0, Tank voll, Starts auf 0, F3K-Arbeitszeit, Startpunkt, Trip Reset */
const BUTTONS = ['usedMah', 'fuelPct', 'launches', 'workingTime', 'distance', 'trip']
export const BUTTON_TOPIC: LocalText = { de: 'Knöpfe', en: 'Buttons' }
export function buttonPresets(values: readonly ValueDef[]): readonly { readonly value: string; readonly preset: Preset; readonly name: LocalText }[] {
  return BUTTONS.filter((id) => values.some((v) => v.id === id)).map((value) => ({ value, name: ONLY_TEXT[resetOf(value)!], preset: { topic: presetOf(value).topic, view: 'button', stats: [], off: ['value'], hideTitle: true } }))
}
/** Suche nach Knöpfen: über ihre Beschriftung, das Wort «Knopf» oder den Wert dahinter */
export function searchButtons(text: string): ReturnType<typeof buttonPresets> {
  const s = text.trim().toLowerCase(), found = searchValues(text), hit = (t: LocalText) => t.de.toLowerCase().includes(s) || t.en.toLowerCase().includes(s)
  return buttonPresets(VALUES).filter((b) => found.some((v) => v.id === b.value) || hit(b.name) || hit(BUTTON_TOPIC) || 'knopf zurücksetzen reset button'.includes(s))
}
const rank = (topic: Topic) => ['flight', 'time'].indexOf(topic) + 1 || 9
export interface Shelf { readonly id: string; readonly name: LocalText; readonly values: readonly ValueDef[] }
/** Bei diesen Modellarten zählt der Flug mehr als der Akku: Flug und Zeit stehen zuoberst */
const FLIGHT_FIRST: readonly string[] = ['glider', 'dlg']
/** Werte nach Thema geordnet, das Wichtigste zuerst; leere Themen fallen weg */
export function shelves(values: readonly ValueDef[], group?: string): Shelf[] {
  const topics = FLIGHT_FIRST.includes(group ?? '') ? [...TOPICS].sort((a, b) => rank(a.id) - rank(b.id)) : TOPICS
  const sorted = [...values].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
  return topics.map((t) => ({ ...t, values: sorted.filter((v) => presetOf(v.id).topic === t.id) })).filter((s) => s.values.length)
}
/** Suche nach dem Namen des Werts oder des Themas */
export function searchShelves(text: string, project?: Pick<Project, 'models' | 'equipment'> | null): Shelf[] {
  const s = text.trim().toLowerCase(), topics = TOPICS.filter((t) => t.name.de.toLowerCase().includes(s) || t.name.en.toLowerCase().includes(s)).map((t) => t.id as string), found = new Set(searchValues(text))
  return shelves(VALUES.filter((v) => !(v.id === 'bec' && becTwice(project))).filter((v) => found.has(v) || topics.includes(presetOf(v.id).topic)))
}
/** Fertige Kachel einsetzen; wird es eng, in Mindestgrösse, sonst auf eine neue Seite. Die Flugliste bekommt immer eine ganze Seite. */
export function addPreset(project: Project, pageId: string, value: string, preset: Preset = presetOf(value)): AddResult {
  const { view, stats, off, hideTitle } = preset, page = project.pages.find((s) => s.id === pageId) ?? project.pages[0], cell = startCell(project)
  const look: Pick<Tile, 'value' | 'view' | 'stats' | 'off' | 'hideTitle'> = { value, view, ...(stats.length ? { stats } : {}), ...(off ? { off } : {}), ...(hideTitle ? { hideTitle } : {}) }, [mw, mh] = minSize(look, cell)
  const big = START_SIZE[view], size = { w: Math.max(big[0], mw), h: Math.max(big[1], mh) }
  return withTile(project, page.id, { ...look, ...size }, findFree(page, view, cell, size, screenOf(project)) ?? (view === 'list' ? null : findFree(page, view, cell, { w: mw, h: mh }, screenOf(project))))
}
