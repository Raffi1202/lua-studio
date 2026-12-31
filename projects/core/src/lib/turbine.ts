import { ECU_TEXTS } from './turbine.data'
import type { LocalText, Project } from './types'

/** Je Tabelle: Name, Code für «läuft», danach Auslaufen und Bereit, dann die Schritte des Starts */
const ECUS: readonly { readonly name: string; readonly run: number; readonly off: readonly number[]; readonly start: readonly number[] }[] = [
  { name: 'JetCat', run: 13, off: [1, 0], start: [3, 4, 6, 10, 11] },
  { name: 'Xicoy', run: 7, off: [11, 3], start: [15, 21, 4, 5] },
  { name: 'Kingtech', run: 20, off: [3, 4], start: [10, 9, 11, 12, 13, 14] },
  { name: 'Swiwin', run: 20, off: [1, 10], start: [12, 11, 13] },
  { name: 'PBS', run: 70, off: [-10, 0], start: [10, 40, 30] },
  { name: 'evoJet', run: 70, off: [-10, 0], start: [10, 30, 25, 40, 50, 60] },
  { name: 'Hornet', run: 40, off: [10, 30], start: [31, 32, 33, 35, 36, 38] },
  { name: 'Jakadofsky', run: 70, off: [-10, 0], start: [10, 30, 40, 50, 60] },
]
/** Antwort auf «Turbine / ECU» -> Tabelle. SportECU und «von Hand» senden keinen Statustext. */
const TABLE: Readonly<Record<string, number>> = { 'maker:1': 0, 'maker:2': 1, 'vspeak:1': 2, 'vspeak:2': 3, 'vspeak:3': 4, 'vspeak:4': 5, 'vspeak:5': 6, 'vspeak:6': 7, 'vspeak:7': 0 }
/** Ansagen einer Abschaltung wie in alarm.lua (GRUND) */
const VOICES = ['flammabriss', 'kraftstoff_leer', 'ecu_akku_tief', 'uebertemperatur', 'failsafe'], OTHER = 'stoerung'
type Fitted = Partial<Pick<Project, 'equipment' | 'models'>>
/** Nur ein Jet gibt die ECU aus Schritt 2 an die Funke weiter, sonst erkennt sie die ECU selbst */
const answer = (p: Fitted) => (p.models?.includes('jet') ? String(p.equipment?.['turbine'] ?? 'maker:0') : 'maker:0')
/** Bei «automatisch» steht die ECU erst auf der Funke fest: Xicoy als Beispiel */
const tableOf = (p: Fitted): number | undefined => (answer(p) === 'maker:0' ? 1 : TABLE[answer(p)])
/** Name der ECU, deren Texte nur als Beispiel dienen, solange keine gewählt ist */
export function ecuExample(p: Fitted): string | null { return answer(p) === 'maker:0' ? ECUS[1].name : null }

const TURBINE_VALUES: readonly string[] = ['turbineState', 'turbineRpm', 'turbineRuns', 'shaftRpm', 'pump', 'thrust', 'ecuCurrent']
/** Meldet die Funke eine Abschaltung? Auch ohne die Kachel «Turbine Status». EGT allein zählt nicht, die hat auch ein Benziner. */
export function hasTurbine(p: Fitted, values: readonly string[]): boolean { return !!p.models?.includes('jet') || values.some((v) => TURBINE_VALUES.includes(v)) }

/** Zustand der Turbine wie im Lua: Gruppe 1 aus, 2 Start, 3 läuft, 4 Störung, dazu der Text der ECU */
export interface EcuNow { readonly group: number; readonly text: LocalText | null; /** Abschaltung in der Alarmleiste, bis die Turbine wieder startet; `id` zählt sie */ readonly fault: { readonly id: number; readonly text: LocalText; readonly voice: string } | null }
/** Alle Texte, die «Turbine Status» bei dieser ECU zeigen kann */
export function ecuTexts(project: Fitted): readonly { readonly group: number; readonly text: LocalText }[] { const n = tableOf(project); return n === undefined ? [] : ECU_TEXTS[n].map(([, de, en, group]) => ({ group, text: { de, en } })) }

const STEP = 3
/** Nur für die Simulation. Ein Lauf nach dem andern: läuft, Störung, Auslaufen, Bereit, Start. Jede Runde kommt die nächste Störung, zuerst jene mit eigener Ansage. */
export function ecuNow(project: Fitted, t: number): EcuNow {
  const n = tableOf(project), i = Math.floor(t / STEP)
  // Ohne Statustext zählt auf der Funke die Drehzahl, eine Störung kennt sie dann nicht
  if (n === undefined) return { group: [3, 3, 3, 1, 2][i % 5], text: null, fault: null }
  const { run, off, start } = ECUS[n], faults = ECU_TEXTS[n].filter((x) => x[3] === 4).sort((a, b) => (a[4] ?? 9) - (b[4] ?? 9)), of = (code: number) => ECU_TEXTS[n].find((x) => x[0] === code)!
  const round = [run, run, run, null, ...off, ...start], id = Math.floor(i / round.length), at = i % round.length, fault = faults[id % faults.length]
  const steps = round.map((code) => (code === null ? fault : of(code))), [, de, en, group] = steps[at]
  // Wartet, Test und Kalibrieren (Ansage 0) beginnen noch keinen Lauf
  const again = steps.findIndex((x, k) => k > 3 && x[3] === 2 && x[4] !== 0), stays = at >= 3 && at < (again < 0 ? steps.length : again)
  return { group, text: { de, en }, fault: stays ? { id, text: { de: fault[1], en: fault[2] }, voice: VOICES[(fault[4] ?? 0) - 1] ?? OTHER } : null }
}
