import { derivedFrom, forModels, rangeOf, valueDef } from './catalog'
import { levelOf } from './draw'
import { alarmRule, alarmValues } from './project'
import type { AlarmRule, LocalText, Project, ValueDef } from './types'

/** Displays der Sender mit Ethos: Vollbild und, soweit bekannt, das kompakte Fenster */
export interface Display { readonly id: string; readonly radios: string; readonly normal: readonly [number, number]; readonly compact?: readonly [number, number] }
export const DISPLAYS: readonly Display[] = [
  { id: '800x480', radios: 'X18RS, X20', normal: [800, 480], compact: [784, 316] },
  { id: '640x360', radios: 'Twin X14', normal: [640, 360], compact: [630, 258] },
  { id: '480x320', radios: 'X18, Twin X Lite', normal: [480, 320], compact: [472, 210] },
  { id: '480x272', radios: 'X10, X12S', normal: [480, 272] },
]
export const SIM_PHASES: readonly LocalText[] = [{ de: 'Start', en: 'Launch' }, { de: 'Thermik', en: 'Thermal' }, { de: 'Speed', en: 'Speed' }, { de: 'Landung', en: 'Landing' }]

export interface SimAlarm { readonly value: string; readonly level: 'warn' | 'alarm'; /** Auslösende Grenze */ readonly at: number }
/** Beispielwert zur Zeit t (Sekunden). Ohne Auslöser bleibt er auf der guten Seite der Grenzen. */
export function simValue(value: ValueDef, project: Project, t: number, trigger?: SimAlarm | null): number {
  const v = forModels(value, project.models), d = derivedFrom(project, v.id)
  if (d) return simValue(valueDef(d.from)!, project, t, trigger) * d.factor
  if (v.states) return v.states[(v.states.findIndex((s) => s.value === v.sample) + Math.floor(t / 6) + v.states.length) % v.states.length].value
  const [lo, hi] = Object.keys(v.ranges).length ? rangeOf(v, project.models) : [Math.min(0, v.sample), Math.max(1, v.sample * 2)]
  const rule = alarmRule(project, v.id), span = hi - lo, seed = v.id.length * 1.7 + v.id.charCodeAt(0)
  if (trigger?.value === v.id && rule) return beyond(rule, trigger, span, v.decimals) ?? v.sample
  if (v.time) return v.sample + Math.floor(t)
  const wave = 0.6 * Math.sin(t / 3.1 + seed) + 0.4 * Math.sin(t / 1.3 + seed * 2)
  const x = Math.min(Math.max(hi, v.sample), Math.max(Math.min(lo, v.sample), v.sample + wave * Math.min(Math.abs(v.sample) * 0.12, span * 0.12)))
  const set = rule ? limitsIn(rule) : []
  if (!rule || !set.length) return x
  // Liegt schon das Beispiel jenseits einer eigenen Grenze, rückt es knapp auf die gute Seite
  const limit = rule.below ? Math.max(...set) : Math.min(...set)
  if (rule.below ? v.sample < limit : v.sample > limit) return calm(v.sample, rule, lo, hi, 1 + wave)
  return rule.below ? Math.max(limit, x) : Math.min(limit, x)
}
/** Liegt das Beispiel jenseits einer Grenze, rückt es knapp auf die gute Seite */
function calm(x: number, rule: AlarmRule, lo: number, hi: number, far = 1): number {
  const set = limitsIn(rule); if (!set.length) return x
  const limit = rule.below ? Math.max(...set) : Math.min(...set), step = (hi - lo) * 0.02 * far
  // Nie über den Bereich hinaus, ausser die Grenze liegt selbst dort
  return rule.below && x < limit ? Math.min(Math.max(hi, limit), limit + step) : !rule.below && x > limit ? Math.max(Math.min(lo, limit), limit - step) : x
}
/** Beispielwert für den Editor: passend zur Ausrüstung und ohne Alarm */
export function calmSample(project: Pick<Project, 'alarms' | 'models' | 'equipment'> | null | undefined, value: ValueDef): number {
  const d = derivedFrom(project, value.id); if (d) return calmSample(project, valueDef(d.from)!) * d.factor
  const rule = project && !value.states ? alarmRule(project, value.id) : undefined; if (!rule) return value.sample
  const [lo, hi] = Object.keys(value.ranges).length ? rangeOf(value, project!.models) : [0, value.sample * 2]
  return calm(value.sample, rule, lo, hi)
}
const limitsIn = (r: AlarmRule) => [...r.warns, ...(r.alarm ? [r.alarm] : [])].map((s) => s.at)
/** Wert knapp jenseits der Grenze, aber noch vor der nächsten */
function beyond(rule: AlarmRule, { level, at: g }: SimAlarm, span: number, decimals: number): number | null {
  const limits = limitsIn(rule); if (!limits.includes(g)) return null
  const step = Math.max(10 ** -decimals, span * (rule.warns.length > 1 ? 0.002 : 0.02)), next = level === 'warn' ? limits.filter((x) => (rule.below ? x < g : x > g)).map((x) => Math.abs(x - g)) : []
  const d = Math.min(step, ...next.map((x) => x / 2))
  return rule.below ? g - d : g + d
}
/** Was sich auslösen lässt: jede Grenze, hinter der wirklich diese Stufe gilt (nicht Orange hinter Rot) */
export function simAlarms(project: Project): SimAlarm[] {
  return alarmValues(project).flatMap((value) => { const r = alarmRule(project, value)!, v = valueDef(value)!; return [...r.warns.map((s): SimAlarm => ({ value, level: 'warn', at: s.at })), ...(r.alarm ? [{ value, level: 'alarm', at: r.alarm.at } as SimAlarm] : [])].filter((a) => levelOf(simValue(v, project, 0, a), r) === a.level) })
}
