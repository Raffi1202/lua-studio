import { searchValues } from './catalog'
import { VALUES } from './catalog.data'
import { findFree, minSize, startCell, withTile, type AddResult } from './project'
import type { LocalText, Project, Stat, Tile, ValueDef, ViewKind } from './types'

/** Themen, nach denen die Bibliothek geordnet ist */
export const TOPICS = [
  { id: 'battery', name: { de: 'Akku', en: 'Battery' } }, { id: 'drive', name: { de: 'Antrieb', en: 'Drive' } },
  { id: 'fuel', name: { de: 'Kraftstoff', en: 'Fuel' } }, { id: 'heat', name: { de: 'Temperatur', en: 'Temperature' } },
  { id: 'flight', name: { de: 'Flug', en: 'Flight' } }, { id: 'link', name: { de: 'Empfang', en: 'Reception' } },
  { id: 'supply', name: { de: 'Stromversorgung', en: 'Power supply' } }, { id: 'time', name: { de: 'Zeit und Zähler', en: 'Time and counters' } },
  { id: 'state', name: { de: 'Status', en: 'Status' } },
] as const satisfies readonly { readonly id: string; readonly name: LocalText }[]
type Topic = (typeof TOPICS)[number]['id']
export interface Preset { readonly topic: Topic; readonly view: ViewKind; readonly stats: readonly Stat[] }

/** Fertige Kachel je Wert: Füllstände als Balken, Drehzahl, EGT und Empfang in % als Ring, Messwerte als Zahl mit dem
 *  Extremwert, der zählt (Spannung und Empfang: tiefster, Strom, Temperatur und Höhe: höchster) */
const P: Readonly<Record<string, readonly [Topic, ViewKind, Stat?]>> = {
  batteryPct: ['battery', 'bar'], cellVoltage: ['battery', 'number', 'min'], packVoltage: ['battery', 'number', 'min'], usedMah: ['battery', 'number'], usedPct: ['battery', 'bar'], energy: ['battery', 'number'], cellDifference: ['battery', 'number', 'max'],
  battery2Pct: ['battery', 'bar'], cell2Voltage: ['battery', 'number', 'min'], pack2Voltage: ['battery', 'number', 'min'], cell3Voltage: ['battery', 'number', 'min'], pack3Voltage: ['battery', 'number', 'min'],
  rpm: ['drive', 'ring', 'max'], turbineRpm: ['drive', 'ring', 'max'], shaftRpm: ['drive', 'number', 'max'], current: ['drive', 'number', 'max'], power: ['drive', 'number', 'max'], throttle: ['drive', 'bar'], thrust: ['drive', 'number', 'max'], pump: ['drive', 'number'],
  fuelPct: ['fuel', 'bar'], fuelMl: ['fuel', 'number'], fuelFlow: ['fuel', 'number', 'max'], fuelUsed: ['fuel', 'number'], fuelPressure: ['fuel', 'number', 'min'], timeLeft: ['fuel', 'number'],
  egt: ['heat', 'ring', 'max'], escTemp: ['heat', 'number', 'max'], cylinderMax: ['heat', 'cylinders'], cylinder1: ['heat', 'number', 'max'], cylinder2: ['heat', 'number', 'max'], cylinder3: ['heat', 'number', 'max'], cylinder4: ['heat', 'number', 'max'], cylinder5: ['heat', 'number', 'max'], cylinderDifference: ['heat', 'number', 'max'],
  altitude: ['flight', 'number', 'max'], altitudeMax: ['flight', 'number'], vario: ['flight', 'number', 'max'], climbAverage: ['flight', 'number'], speed: ['flight', 'number', 'max'], launchHeight: ['flight', 'number'], launchBest: ['flight', 'number'], releaseHeight: ['flight', 'number'], thermalGain: ['flight', 'number'],
  linkQuality: ['link', 'ring', 'min'], signalPct: ['link', 'ring', 'min'], vfr24: ['link', 'ring', 'min'], vfr900: ['link', 'ring', 'min'], rxVfr: ['link', 'ring', 'min'], rx1SignalPct: ['link', 'ring', 'min'], rx2SignalPct: ['link', 'ring', 'min'],
  signalDb: ['link', 'number', 'min'], signal2Db: ['link', 'number', 'min'], rssi24: ['link', 'number', 'min'], rssi900: ['link', 'number', 'min'], activeReceiver: ['link', 'status'],
  radioVoltage: ['supply', 'bar'], rxBatteryPct: ['supply', 'bar'], rxBattery: ['supply', 'number', 'min'], rxBattery2: ['supply', 'number', 'min'], bec: ['supply', 'number', 'min'], ecuBattery: ['supply', 'number', 'min'], ecuCurrent: ['supply', 'number', 'max'], channelCurrentMax: ['supply', 'number'],
  flightTime: ['time', 'number'], engineTime: ['time', 'number'], workingTime: ['time', 'number'], thermalTime: ['time', 'number'], phaseTime: ['time', 'number'], flights: ['time', 'number'], launches: ['time', 'number'], turbineRuns: ['time', 'number'],
  motorState: ['state', 'status'], turbineState: ['state', 'status'], engineState: ['state', 'status'], ignition: ['state', 'status'], governor: ['state', 'status'], armed: ['state', 'status'], gliderState: ['state', 'status'], flightPhase: ['state', 'number'], pidProfile: ['state', 'number'], rateProfile: ['state', 'number'],
}
const ORDER = Object.keys(P)
export function presetOf(id: string): Preset { const [topic, view, stat] = P[id] ?? ['state', 'number']; return { topic, view, stats: stat ? [stat] : [] } }
export interface Shelf { readonly id: string; readonly name: LocalText; readonly values: readonly ValueDef[] }
/** Werte nach Thema geordnet, das Wichtigste zuerst; leere Themen fallen weg */
export function shelves(values: readonly ValueDef[]): Shelf[] {
  const sorted = [...values].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
  return TOPICS.map((t) => ({ ...t, values: sorted.filter((v) => presetOf(v.id).topic === t.id) })).filter((s) => s.values.length)
}
/** Suche nach dem Namen des Werts oder des Themas */
export function searchShelves(text: string): Shelf[] {
  const s = text.trim().toLowerCase(), topics = TOPICS.filter((t) => t.name.de.toLowerCase().includes(s) || t.name.en.toLowerCase().includes(s)).map((t) => t.id as string), found = new Set(searchValues(text))
  return shelves(VALUES.filter((v) => found.has(v) || topics.includes(presetOf(v.id).topic)))
}
/** Fertige Kachel einsetzen; wird es eng, in Mindestgrösse, sonst auf eine neue Seite */
export function addPreset(project: Project, pageId: string, value: string): AddResult {
  const { view, stats } = presetOf(value), page = project.pages.find((s) => s.id === pageId) ?? project.pages[0], cell = startCell(project)
  const look: Pick<Tile, 'value' | 'view' | 'stats'> = { value, view, ...(stats.length ? { stats } : {}) }, [mw, mh] = minSize(look, cell)
  const big = view === 'ring' ? [6, 6] : view === 'cylinders' ? [12, 6] : [6, 3], size = { w: Math.max(big[0], mw), h: Math.max(big[1], mh) }
  return withTile(project, page.id, { ...look, ...size }, findFree(page, view, cell, size) ?? findFree(page, view, cell, { w: mw, h: mh }))
}
