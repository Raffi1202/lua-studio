import { cellType, equipmentQuestions } from './catalog'
import type { AlarmPrio, AlarmRule, PercentFrom, PercentSetup, Project } from './types'

/*
 * Akku %: woraus er gerechnet wird und welche Zellenspannung wie viel Prozent ist. Die Vorgaben stehen gleich im Lua
 * (werte.lua, KENNLINIE), ein Test vergleicht beide.
 */
export type Curve = readonly (readonly [number, number])[]
/** Je Akkuart in der Reihenfolge der Ausrüstung: LiPo, LiHV, LiFe, Li-Ion, NiMH */
export const CURVES: readonly Curve[] = [
  [[3.3, 0], [3.6, 8], [3.7, 20], [3.75, 35], [3.8, 50], [3.85, 60], [3.9, 70], [4, 82], [4.1, 93], [4.2, 100]],
  [[3.3, 0], [3.6, 8], [3.7, 18], [3.78, 35], [3.85, 50], [3.92, 62], [4, 72], [4.1, 84], [4.25, 95], [4.35, 100]],
  [[2.8, 0], [3, 5], [3.2, 15], [3.25, 30], [3.28, 50], [3.3, 70], [3.33, 90], [3.4, 98], [3.6, 100]],
  [[2.8, 0], [3.2, 8], [3.4, 25], [3.6, 45], [3.7, 55], [3.8, 65], [3.9, 75], [4, 85], [4.1, 94], [4.2, 100]],
  [[1, 0], [1.1, 8], [1.18, 25], [1.22, 50], [1.26, 70], [1.3, 85], [1.35, 95], [1.4, 100]],
]
export const CURVE_MAX = 16
/** Kleinster Abstand zweier Zeilen in Volt */
const STEP = 0.01
const VOLT = { min: 0.5, max: 5 } as const
const cut = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d

/** Wird in der Ausrüstung nach einem Antriebsakku gefragt? */
export function hasFlightBattery(p: Project): boolean { return p.models.includes('heli') || equipmentQuestions(p).some((q) => ['batteryType', 'heliBatteryType', 'gliderBatteryType'].includes(q.id)) }
export function percentFrom(p: Pick<Project, 'percent'>): PercentFrom { return p.percent?.from ?? 1 }
/** Tabelle zur Akkuart des Projekts: die eigene, sonst die Vorgabe. Eine eigene gilt nur für die Akkuart, zu der sie gemacht wurde. */
export function curveOf(p: Project): Curve { return ownCurve(p) ?? CURVES[cellType(p, 'cellVoltage') - 1] ?? CURVES[0] }
export function ownCurve(p: Project): Curve | null { const c = p.percent?.curve; return c && p.percent!.type === cellType(p, 'cellVoltage') ? c : null }
function withPercent(p: Project, x: PercentSetup): Project { const { percent: _, ...rest } = p, now = tidy(x); return now ? { ...rest, percent: now } : rest }
const tidy = (x: PercentSetup): PercentSetup | null => (x.from && x.from !== 1) || x.curve ? { ...(x.from && x.from !== 1 ? { from: x.from } : {}), ...(x.curve ? { type: x.type, curve: x.curve } : {}) } : null
export function setPercentFrom(p: Project, from: PercentFrom): Project { return withPercent(p, { ...p.percent, from }) }
/** Tabelle setzen; null oder gleich wie die Vorgabe: wieder die Vorgabe */
export function setCurve(p: Project, curve: Curve | null): Project {
  const type = cellType(p, 'cellVoltage'), same = !curve || JSON.stringify(curve) === JSON.stringify(CURVES[type - 1]); if (!same && !goodCurve(curve)) return p
  const { curve: _, type: __, ...rest } = p.percent ?? {}; return withPercent(p, same ? rest : { ...rest, type, curve })
}
/** Von leer (0 %) bis voll (100 %): jede Zeile braucht mehr Spannung als die vorige und nicht weniger Prozent */
export function goodCurve(c: Curve): boolean {
  return c.length >= 2 && c.length <= CURVE_MAX && c[0][1] === 0 && c[c.length - 1][1] === 100 && c.every(([u, n], i) => u >= VOLT.min && u <= VOLT.max && n >= 0 && n <= 100 && (!i || (u - c[i - 1][0] > STEP / 2 && n >= c[i - 1][1])))
}
/** Eine Zahl der Tabelle ändern; null, wenn sie nicht zwischen ihre Nachbarn passt */
export function editCurve(c: Curve, i: number, change: { readonly volt?: number; readonly percent?: number }): Curve | null {
  const [u, n] = c[i], next = c.map((x, k): readonly [number, number] => (k === i ? [cut(change.volt ?? u, 2), cut(change.percent ?? n, 0)] : x)); return next[i].every(Number.isFinite) && goodCurve(next) ? next : null
}
/** Zeile in die grösste Lücke einschieben; null, wenn keine mehr geht */
export function addCurveRow(c: Curve): Curve | null {
  if (c.length >= CURVE_MAX) return null
  let at = 0; for (let i = 1; i < c.length - 1; i++) if (c[i + 1][0] - c[i][0] > c[at + 1][0] - c[at][0] + STEP / 2) at = i
  const [a, b] = [c[at], c[at + 1]], next = [...c.slice(0, at + 1), [cut((a[0] + b[0]) / 2, 2), cut((a[1] + b[1]) / 2, 0)] as const, ...c.slice(at + 1)]; return goodCurve(next) ? next : null
}
/** Leer und voll bleiben */
export function dropCurveRow(c: Curve, i: number): Curve { return i > 0 && i < c.length - 1 ? c.filter((_, k) => k !== i) : c }
export function readPercent(data: unknown): PercentSetup | null {
  const o = data as Partial<PercentSetup> | null; if (!o || typeof o !== 'object') return null
  const curve = Array.isArray(o.curve) && o.curve.every((x) => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === 'number' && Number.isFinite(n))) ? o.curve.map(([u, n]): readonly [number, number] => [cut(u, 2), cut(n, 0)]) : null
  return tidy({ ...([2, 3, 4].includes(o.from!) ? { from: o.from } : {}), ...(curve && goodCurve(curve) && Number.isInteger(o.type) && CURVES[o.type! - 1] ? { type: o.type, curve } : {}) })
}

/** Längste Verzögerung in Sekunden */
export const WAIT_MAX = 60
/** Bei Vollgas bricht die Spannung kurz ein: solche Werte melden sich erst, wenn sie so lange schlecht bleiben */
const SAGS: readonly string[] = ['batteryPct', 'battery2Pct', 'cellVoltage', 'cell2Voltage', 'cell3Voltage', 'packVoltage', 'pack2Voltage', 'pack3Voltage']
/** Vorgabe der Verzögerung in Sekunden */
export function waitPreset(value: string): number { return SAGS.includes(value) ? 10 : 1 }
export function alarmWait(rule: Pick<AlarmRule, 'value' | 'wait'>): number { return rule.wait ?? waitPreset(rule.value) }
/** Vorgabe der Priorität, wie RANG in alarm.lua: hoch ist, was für den Flug zählt, niedrig sind Zeiten, Strecken und Zähler */
const PRIO: readonly (readonly string[])[] = [
  [...SAGS, 'usedMah', 'usedPct', 'bec', 'rxBattery', 'rxBattery2', 'rxBatteryPct', 'ecuBattery', 'fuelPct', 'fuelMl', 'fuelUsed', 'fuelPressure', 'timeLeft', 'altitude', 'signalDb', 'signal2Db', 'signalPct', 'linkQuality', 'rssi24', 'rssi900', 'vfr24', 'vfr900', 'rxVfr', 'rx1SignalPct', 'rx2SignalPct'],
  ['flightTime', 'stopwatch', 'engineTime', 'phaseTime', 'thermalTime', 'workingTime', 'distance', 'trip', 'course', 'satellites', 'flights', 'launches', 'turbineRuns', 'altitudeMax', 'releaseHeight', 'launchHeight', 'launchBest', 'thermalGain', 'climbAverage'],
]
export function prioPreset(value: string): AlarmPrio { return PRIO[0].includes(value) ? 1 : PRIO[1].includes(value) ? 3 : 2 }
export function alarmPrio(rule: Pick<AlarmRule, 'value' | 'prio'>): AlarmPrio { return rule.prio ?? prioPreset(rule.value) }
/** Priorität an einer Regel; wie die Vorgabe heisst: keine Angabe */
export function withPrio(rule: AlarmRule, prio: unknown): AlarmRule {
  const { prio: _, ...rest } = rule
  return (prio === 1 || prio === 2 || prio === 3) && prio !== prioPreset(rule.value) ? { ...rest, prio } : rest
}
/** Verzögerung an einer Regel; wie die Vorgabe heisst: keine Angabe */
export function withWait(rule: AlarmRule, seconds: unknown): AlarmRule {
  const { wait: _, ...rest } = rule, n = typeof seconds === 'number' && Number.isFinite(seconds) ? Math.min(WAIT_MAX, Math.max(0, Math.round(seconds))) : null
  return n === null || n === waitPreset(rule.value) ? rest : { ...rest, wait: n }
}
