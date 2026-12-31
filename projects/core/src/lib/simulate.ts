import { derivedFrom, forModels, limitAt, rangeOf, valueDef, withEquipment } from './catalog'
import { levelOf } from './draw'
import { alarmRule, alarmValues } from './project'
import { ecuNow } from './turbine'
import type { AlarmRule, LocalText, Project, ValueDef } from './types'

/** Displays der Sender mit Ethos: Vollbild und, soweit bekannt, das kompakte Fenster */
export interface Display { readonly id: string; /** Sender, dessen Schriften gelten */ readonly fonts: string; readonly radios: string; readonly normal: readonly [number, number]; readonly compact?: readonly [number, number] }
export const DISPLAYS: readonly Display[] = [
  { id: '800x480', fonts: 'X18RS', radios: 'X18RS', normal: [800, 480], compact: [784, 316] },
  { id: '800x480-x20', fonts: 'X20RS', radios: 'X20', normal: [800, 480], compact: [784, 316] },
  { id: '640x360', fonts: 'X14', radios: 'Twin X14', normal: [640, 360], compact: [630, 258] },
  { id: '480x320', fonts: 'X18', radios: 'X18, Twin X Lite', normal: [480, 320], compact: [472, 210] },
  { id: '480x272', fonts: 'X18', radios: 'X10, X12S', normal: [480, 272] },
]
export const SIM_PHASES: readonly LocalText[] = [{ de: 'Start', en: 'Launch' }, { de: 'Thermik', en: 'Thermal' }, { de: 'Speed', en: 'Speed' }, { de: 'Landung', en: 'Landing' }]

export interface SimAlarm { readonly value: string; readonly level: 'warn' | 'alarm'; /** Auslösende Grenze */ readonly at: number }
/** Beispielwert zur Zeit t (Sekunden). Ohne Auslöser bleibt er auf der guten Seite der Grenzen. */
export function simValue(value: ValueDef, project: Project, t: number, trigger?: SimAlarm | null): number {
  const v = withEquipment(forModels(value, project.models), project), d = derivedFrom(project, v.id)
  if (d) return simValue(valueDef(d.from)!, project, t, trigger) * d.factor
  if (v.id === 'turbineState') return ecuNow(project, t).group
  if (v.states) return v.states[(v.states.findIndex((s) => s.value === v.sample) + Math.floor(t / 6) + v.states.length) % v.states.length].value
  const [lo, hi] = bounds(v, project.models), span = hi - lo, room = quiet(project, v.id), seed = v.id.length * 1.7 + v.id.charCodeAt(0)
  // Der Auslöser kann auch auf einem Wert liegen, der aus diesem folgt (Gesamtspannung aus der Zelle)
  for (const { id, factor } of family(project, v.id)) if (trigger?.value === id) {
    const own = withEquipment(forModels(valueDef(id)!, project.models), project), [a, b] = bounds(own, project.models), y = beyond(alarmRule(project, id), trigger, b - a, own.decimals)
    if (y !== null) return y / factor
  }
  // Aufgabe C hat keine Arbeitszeit: dort zählt die Uhr vorwärts wie auf der Funke
  const way = v.id === 'workingTime' && Number(project.equipment['task']) === 5 ? 0 : ONE_WAY[v.id] ?? 0
  if (HOLD.includes(v.id)) return v.sample
  // Was im Flug nur in eine Richtung läuft, tut es auch hier; nach 90 s beginnt der nächste Flug
  if (way && v.sample >= room.lo && v.sample <= room.hi) { const end = way > 0 ? Math.min(hi, room.hi) : Math.max(lo, room.lo), x = v.sample + (end - v.sample) * ((t % 90) / 90); return way * (end - v.sample) > 0 ? x : v.sample }
  if (v.time) { const y = v.sample + Math.floor(t), end = Math.floor(room.hi); return inside(end > 0 && y > end ? y % (end + 1) : y, room, lo, hi, 1) }
  const wave = 0.6 * Math.sin(t / 3.1 + seed) + 0.4 * Math.sin(t / 1.3 + seed * 2)
  // Liegt schon das Beispiel jenseits einer eigenen Grenze, rückt es knapp auf die gute Seite
  if (v.sample < room.lo || v.sample > room.hi) return inside(v.sample, room, lo, hi, 1 + wave)
  const x = Math.min(Math.max(hi, v.sample), Math.max(Math.min(lo, v.sample), v.sample + wave * Math.min(Math.abs(v.sample) * 0.12, span * 0.12)))
  return Math.min(room.hi, Math.max(room.lo, x))
}
const ONE_WAY: Readonly<Record<string, 1 | -1>> = { usedMah: 1, usedPct: 1, energy: 1, fuelUsed: 1, trip: 1, batteryPct: -1, battery2Pct: -1, rxBatteryPct: -1, fuelPct: -1, timeLeft: -1, workingTime: -1 }
const HOLD: readonly string[] = ['flights', 'launches', 'turbineRuns', 'pidProfile', 'rateProfile', 'altitudeMax', 'releaseHeight', 'launchHeight', 'launchBest']
const bounds = (v: ValueDef, models: Project['models']): readonly number[] => (Object.keys(v.ranges).length ? rangeOf(v, models) : [Math.min(0, v.sample), Math.max(1, v.sample * 2)])
type Rules = Pick<Project, 'alarms' | 'models' | 'equipment'>
/** Der Wert selbst und jene, die aus ihm folgen, mit ihrem Faktor */
function family(project: Rules, id: string): readonly { readonly id: string; readonly factor: number }[] {
  return [{ id, factor: 1 }, ...['packVoltage', 'pack2Voltage', 'fuelMl'].flatMap((x) => { const d = derivedFrom(project, x); return d?.from === id && d.factor > 0 ? [{ id: x, factor: d.factor }] : [] })]
}
interface Room { readonly lo: number; readonly hi: number }
/** Bereich ohne Warnung; ein Hauch Abstand fängt Rundungsfehler beim Umrechnen auf */
function quiet(project: Rules, id: string): Room {
  let lo = -Infinity, hi = Infinity
  // Selbst gesetzte Grenzen gehen den voreingestellten vor
  const own = (f: { readonly id: string }) => Number(project.alarms.some((x) => x.value === f.id))
  for (const f of [...family(project, id)].sort((a, b) => own(b) - own(a))) {
    const rule = alarmRule(project, f.id), set = rule ? limitsIn(rule) : []; if (!set.length) continue
    const g = (rule!.below ? Math.max(...set) : Math.min(...set)) / f.factor, bit = f.factor === 1 ? 0 : Math.abs(g) * 1e-9
    // Widersprechen sich die Grenzen zweier zusammenhängender Werte, gilt die erste: beide lassen sich nicht einhalten
    const a = rule!.below ? Math.max(lo, g + bit) : lo, b = rule!.below ? hi : Math.min(hi, g - bit); if (a > b) continue
    lo = a; hi = b
  }
  return { lo, hi }
}
/** Knapp auf die gute Seite rücken, nie über den Bereich hinaus, ausser die Grenze liegt selbst dort */
function inside(x: number, room: Room, lo: number, hi: number, far: number): number {
  const step = (hi - lo) * 0.02 * far
  return x < room.lo ? Math.min(Math.max(hi, room.lo), room.lo + step, Math.max(room.lo, room.hi)) : x > room.hi ? Math.max(Math.min(lo, room.hi), room.hi - step, Math.min(room.lo, room.hi)) : x
}
/** Beispielwert für den Editor: passend zur Ausrüstung und ohne Alarm */
export function calmSample(project: Rules | null | undefined, value: ValueDef): number {
  const d = derivedFrom(project, value.id); if (d) return calmSample(project, valueDef(d.from)!) * d.factor
  if (!project || value.states) return value.sample
  value = withEquipment(value, project)
  const [lo, hi] = bounds(value, project.models); return inside(value.sample, quiet(project, value.id), lo, hi, 1)
}
const limitsIn = (r: AlarmRule) => [...r.warns, ...(r.alarm ? [r.alarm] : [])].map((s) => limitAt(r.value, s.at))
/** Wert knapp jenseits der Grenze, aber noch vor der nächsten */
function beyond(rule: AlarmRule | undefined, { level, at: g }: SimAlarm, span: number, decimals: number): number | null {
  if (!rule) return null
  const limits = limitsIn(rule), y = limitAt(rule.value, g); if (!limits.includes(y)) return null
  const step = Math.max(10 ** -decimals, span * (rule.warns.length > 1 ? 0.002 : 0.02)), next = level === 'warn' ? limits.filter((x) => (rule.below ? x < y : x > y)).map((x) => Math.abs(x - y)) : []
  const d = Math.min(step, ...next.map((x) => x / 2))
  return rule.below ? g - d : g + d
}
/** Was sich auslösen lässt: jede Grenze, hinter der wirklich diese Stufe gilt (nicht Orange hinter Rot) */
export function simAlarms(project: Project): SimAlarm[] {
  return alarmValues(project).flatMap((value) => { const r = alarmRule(project, value)!, v = valueDef(value)!; return [...r.warns.map((s): SimAlarm => ({ value, level: 'warn', at: s.at })), ...(r.alarm ? [{ value, level: 'alarm', at: r.alarm.at } as SimAlarm] : [])].filter((a) => levelOf(simValue(v, project, 0, a), r) === a.level) })
}
