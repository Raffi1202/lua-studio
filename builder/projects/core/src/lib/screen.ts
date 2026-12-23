import { contrast } from './colors'
import type { DrawItem } from './draw'
import { drawHeader, type HeaderInput } from './header'
import type { Project, Screen, Span } from './types'

/** Seitenraster: 24 × 12 Felder auf der Fläche unter den Leisten. Eine Viertelspalte ist 6 Felder breit. */
export const GRID = { columns: 24, rows: 12 } as const
export const SCREEN: Screen = { size: 'normal', alarmBar: true, phaseBar: false }
export function screenOf(project: Pick<Project, 'screen'> | null | undefined): Screen { return project?.screen ?? SCREEN }

export type BarId = 'alarm' | 'phase'
/** Schmalste Leiste: eine Viertelspalte */
export const BAR_MIN = 6
const FULL: Span = { x: 0, w: GRID.columns }
export function barSpan(s: Screen, bar: BarId): Span { return s[bar === 'alarm' ? 'alarmSpan' : 'phaseSpan'] ?? FULL }
/** Breite und Lage einer Leiste, auf das Raster und die Mindestbreite begrenzt */
export function setBarSpan(project: Project, bar: BarId, span: Span): Project {
  const w = Math.min(GRID.columns, Math.max(BAR_MIN, Math.round(span.w))), x = Math.min(GRID.columns - w, Math.max(0, Math.round(span.x))), old = screenOf(project), was = barSpan(old, bar)
  if (was.x === x && was.w === w) return project
  const { [bar === 'alarm' ? 'alarmSpan' : 'phaseSpan']: _, ...rest } = old
  return { ...project, screen: w === GRID.columns ? rest : { ...rest, [bar === 'alarm' ? 'alarmSpan' : 'phaseSpan']: { x, w } } }
}

export interface Strip { readonly y: number; readonly h: number }
export interface Bar extends Strip { readonly x: number; readonly w: number }
/** Aufteilung des Displays in Pixeln, Masse wie die heutigen Luas (linie.lua): Vollbild 800 × 480, Kompakt 784 × 316 */
export interface ScreenLayout {
  readonly w: number
  readonly h: number
  readonly header: Strip
  /** Fehlt die Leiste, steht ein Alarm kurz in der Kopfleiste */
  readonly alarm?: Bar
  readonly phase?: Bar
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
  const across = ({ x, w: n }: Span) => { const left = x ? (x * w) / GRID.columns + gap / 2 : gap, end = x + n; return { x: left, w: (end < GRID.columns ? (end * w) / GRID.columns - gap / 2 : w - gap) - left } }
  const strip = (on: boolean, height: number, span: Span): Bar | undefined => { if (!on) return undefined; const r = { ...across(span), y, h: height }; y += height + gap; return r }
  // Stehen beide nebeneinander, teilen sie sich eine Zeile in der Höhe der Flugphasenleiste
  const a = barSpan(s, 'alarm'), p = barSpan(s, 'phase'), beside = s.alarmBar && s.phaseBar && (a.x + a.w <= p.x || p.x + p.w <= a.x), tall = px(compact ? 33 : 48)
  const alarm = strip(s.alarmBar, beside ? tall : px(compact ? 20 : 26), a); if (beside) y = alarm!.y
  const phase = strip(s.phaseBar, tall, p)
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
  const fitted = (t: string, size: number, room: number) => Math.min(size, room / Math.max(1, t.length * 0.56)), wide = l.w - 24, mid = (b: Bar) => b.x + b.w / 2
  // Schrift wie bei der normalen Höhe, auch wenn die Leiste neben der Flugphase höher ist
  const room = (b: Bar) => b.w - 24 * l.scale, letters = Math.min(l.alarm?.h ?? 0, (l.h < l.w * 0.5 ? 20 : 26) * l.scale * 1.25)
  if (alert && !l.alarm) out.push({ t: 'rect', x: 0, y: 0, w: l.w, h: l.header.h, r: 0, fill }, text(l.header, l.w / 2, alert.text, fitted(alert.text, big, wide), on, 'middle', wide))
  else out.push({ t: 'rect', x: 0, y: 0, w: l.w, h: l.header.h, r: 0, fill: colors.tile }, ...drawHeader({ ...i, w: l.w, h: l.header.h }))
  if (l.alarm && alert) out.push({ t: 'rect', ...l.alarm, r: 4, fill }, text(l.alarm, mid(l.alarm), alert.text, fitted(alert.text, Math.max(9, letters * 0.72), room(l.alarm)), on, 'middle', room(l.alarm)))
  else if (l.alarm && now) { /* im Flug leer, solange nichts zu melden ist */ }
  else if (l.alarm) out.push({ t: 'rect', ...l.alarm, r: 4, fill: colors.tile }, { t: 'rect', ...l.alarm, w: 5, r: 2, fill: colors.alarm }, text(l.alarm, mid(l.alarm), de ? 'Alarmleiste' : 'Alarm bar', letters * 0.62, colors.label, 'middle'))
  if (l.phase) {
    const b = l.phase, name = now?.phase ?? (de ? 'Thermik' : 'Thermal'), pad = (l.h < l.w * 0.5 ? 11 : 14) * l.scale, small = Math.max(9, b.h * 0.28), size = b.h * 0.56
    // Reicht die Breite nicht für beides, fällt das Wort «PHASE» weg
    const both = name.length * 0.56 * size <= b.w - 2 * (2 * pad + 5 * 0.62 * small)
    out.push({ t: 'rect', ...b, r: 8 * l.scale, fill: colors.ok }, ...(both ? [text(b, b.x + pad, 'PHASE', small, ink, 'start')] : []), text(b, mid(b), name, fitted(name, size, room(b)), ink, 'middle', room(b)))
  }
  return out
}
export function readScreen(data: unknown): Screen | undefined {
  if (!data || typeof data !== 'object') return undefined
  const o = data as Record<string, unknown>
  return { size: o['size'] === 'compact' ? 'compact' : 'normal', alarmBar: o['alarmBar'] !== false, phaseBar: o['phaseBar'] === true, ...readSpan('alarmSpan', o), ...readSpan('phaseSpan', o) }
}
function readSpan(key: 'alarmSpan' | 'phaseSpan', o: Record<string, unknown>): Partial<Screen> {
  const s = o[key] as Partial<Span> | undefined, whole = Number.isInteger
  return s && typeof s === 'object' && whole(s.x) && whole(s.w) && s.x! >= 0 && s.w! >= BAR_MIN && s.w! < GRID.columns && s.x! + s.w! <= GRID.columns ? { [key]: { x: s.x!, w: s.w! } } : {}
}
