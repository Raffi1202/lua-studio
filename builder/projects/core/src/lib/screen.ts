import { contrast } from './colors'
import type { DrawItem } from './draw'
import { drawHeader, type HeaderInput } from './header'
import type { Project, Screen } from './types'

/** Seitenraster: 24 × 12 Felder auf der Fläche unter den Leisten. Eine Viertelspalte ist 6 Felder breit. */
export const GRID = { columns: 24, rows: 12 } as const
export const SCREEN: Screen = { size: 'normal', alarmBar: true, phaseBar: false }
export function screenOf(project: Pick<Project, 'screen'> | null | undefined): Screen { return project?.screen ?? SCREEN }

export interface Strip { readonly y: number; readonly h: number }
/** Aufteilung des Displays in Pixeln, Masse wie die heutigen Luas (linie.lua): Vollbild 800 × 480, Kompakt 784 × 316 */
export interface ScreenLayout {
  readonly w: number
  readonly h: number
  readonly header: Strip
  /** Fehlt die Leiste, steht ein Alarm kurz in der Kopfleiste */
  readonly alarm?: Strip
  readonly phase?: Strip
  /** Verkleinerung gegenüber 800 × 480 bzw. 784 × 316 und Rand der Leisten */
  readonly scale: number
  readonly edge: number
  /** Fläche für die Kacheln */
  readonly area: Strip
  readonly cell: { readonly w: number; readonly h: number }
}
/** `size`: Fenster eines anderen Senders in Pixeln; die Leisten werden wie in den heutigen Luas mitverkleinert */
export function screenLayout(s: Screen, size?: readonly [number, number]): ScreenLayout {
  const compact = s.size === 'compact', w0 = compact ? 784 : 800, h0 = compact ? 316 : 480, [w, h] = size ?? [w0, h0]
  const f = Math.min(w / w0, h / h0), px = (x: number) => Math.floor(x * f), gap = compact ? Math.max(2, px(5 + 0.5 / f)) : Math.max(3, px(6 + 0.5 / f))
  const header = { y: 0, h: px(compact ? 36 : 44) }
  let y = compact ? header.h + gap : px(50)
  const strip = (on: boolean, height: number): Strip | undefined => { if (!on) return undefined; const r = { y, h: height }; y += height + gap; return r }
  const alarm = strip(s.alarmBar, px(compact ? 20 : 26)), phase = strip(s.phaseBar, px(compact ? 33 : 48))
  // Jede Kachel hat 3 Pixel Rand; oben ist er schon im Abstand der Leisten enthalten
  const area = { y: y - 3, h: h - y + 3 }
  return { w, h, scale: f, edge: gap, header, ...(alarm ? { alarm } : {}), ...(phase ? { phase } : {}), area, cell: { w: w / GRID.columns, h: area.h / GRID.rows } }
}

export interface BarsNow { readonly alarm?: { readonly text: string; readonly level: 'warn' | 'alarm' } | null; readonly phase?: string }
/** `now` nur im Simulator: laufende Meldung und Flugphase statt der Beispieltexte */
export type BarsInput = Omit<HeaderInput, 'w' | 'h'> & { readonly now?: BarsNow }
/** Kopf-, Alarm- und Flugphasenleiste */
export function drawBars(l: ScreenLayout, i: BarsInput): DrawItem[] {
  const { colors, now } = i, de = i.language === 'de', out: DrawItem[] = []
  const text = (s: Strip, x: number, value: string, size: number, fill: string, anchor: 'start' | 'middle' | 'end', max = l.w * 0.6): DrawItem => ({ t: 'text', x, y: s.y + s.h / 2 + size * 0.36, text: value, size, fill, anchor, max })
  const big = l.header.h * 0.45, black = contrast(colors.ok, '#000000') >= contrast(colors.ok, '#ffffff'), ink = black ? '#000000' : '#ffffff'
  const alert = now?.alarm, fill = alert ? colors[alert.level] : colors.tile, on = contrast(fill, '#ffffff') > contrast(fill, '#000000') ? '#ffffff' : '#000000'
  const room = l.w - 24, fitted = (t: string, size: number) => Math.min(size, room / Math.max(1, t.length * 0.56))
  if (alert && !l.alarm) out.push({ t: 'rect', x: 0, y: 0, w: l.w, h: l.header.h, r: 0, fill }, text(l.header, l.w / 2, alert.text, fitted(alert.text, big), on, 'middle', room))
  else out.push({ t: 'rect', x: 0, y: 0, w: l.w, h: l.header.h, r: 0, fill: colors.tile }, ...drawHeader({ ...i, w: l.w, h: l.header.h }))
  if (l.alarm && alert) out.push({ t: 'rect', x: l.edge, y: l.alarm.y, w: l.w - 2 * l.edge, h: l.alarm.h, r: 4, fill }, text(l.alarm, l.w / 2, alert.text, fitted(alert.text, Math.max(9, l.alarm.h * 0.72)), on, 'middle', room))
  else if (l.alarm && now) { /* im Flug leer, solange nichts zu melden ist */ }
  else if (l.alarm) out.push({ t: 'rect', x: l.edge, y: l.alarm.y, w: l.w - 2 * l.edge, h: l.alarm.h, r: 4, fill: colors.tile }, { t: 'rect', x: l.edge, y: l.alarm.y, w: 5, h: l.alarm.h, r: 2, fill: colors.alarm }, text(l.alarm, l.w / 2, de ? 'Alarmleiste' : 'Alarm bar', l.alarm.h * 0.62, colors.label, 'middle'))
  if (l.phase) out.push({ t: 'rect', x: l.edge, y: l.phase.y, w: l.w - 2 * l.edge, h: l.phase.h, r: 8 * l.scale, fill: colors.ok }, text(l.phase, l.edge + (l.h < l.w * 0.5 ? 11 : 14) * l.scale, 'PHASE', Math.max(9, l.phase.h * 0.28), ink, 'start'), text(l.phase, l.w / 2, now?.phase ?? (de ? 'Thermik' : 'Thermal'), l.phase.h * 0.56, ink, 'middle'))
  return out
}
export function readScreen(data: unknown): Screen | undefined {
  if (!data || typeof data !== 'object') return undefined
  const o = data as Record<string, unknown>
  return { size: o['size'] === 'compact' ? 'compact' : 'normal', alarmBar: o['alarmBar'] !== false, phaseBar: o['phaseBar'] === true }
}
