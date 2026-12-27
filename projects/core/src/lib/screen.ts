import { contrast } from './colors'
import type { DrawItem } from './draw'
import { FONT, textItem, type FontSet } from './fonts'
import { drawHeader, type HeaderInput } from './header'
import type { Area, FlightPhase, PhaseBar, Project, Screen, Span, Page } from './types'

/** Seitenraster: 24 × 12 Felder unter den Leisten. Darüber liegen weitere Zeilen mit negativer Nummer, zuoberst die der Alarmleiste. */
export const GRID = { columns: 24, rows: 12 } as const
export const SCREEN: Screen = { size: 'normal' }
export function screenOf(project: Pick<Project, 'screen'> | null | undefined): Screen { return project?.screen ?? SCREEN }

export function overlaps(a: Area, b: Area): boolean { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h }

export type BarId = 'alarm' | 'phase'
/** Schmalste Leiste: eine Viertelspalte */
export const BAR_MIN = 6
/** Höchste Flugphasenleiste und grösste Zahl zusätzlicher Zeilen */
export const PHASE_MAX = 6, TOP_MAX = 8
const FULL: Span = { x: 0, w: GRID.columns }
export function barSpan(s: Screen, bar: BarId): Span { return (bar === 'alarm' ? s.alarmSpan : s.phase) ?? FULL }
/** Oberste Zeile: dort steht die Alarmleiste, der Platz daneben ist frei */
export function firstRow(s: Screen): number { return -1 - (s.top ?? 0) }
/** Von den Leisten belegte Felder, auf jeder Seite gleich */
export function barAreas(s: Screen): readonly Area[] { return [{ ...barSpan(s, 'alarm'), y: firstRow(s), h: 1 }, ...(s.phase ? [s.phase] : [])] }

/** Seite, die ganz der Flugliste gehört. Eine schmale Liste aus einem älteren Projekt zählt nicht dazu. */
export function isFlightPage(page: Pick<Page, 'tiles'>): boolean { return page.tiles.length === 1 && page.tiles[0].view === 'list' && page.tiles[0].w === GRID.columns }
/** Der grösste Platz zwischen den Leisten über die ganze Breite: so gross ist die Flugliste */
export function listArea(s: Screen): Area {
  const bars = barAreas(s); let best = { y: 0, h: 0 }, from = firstRow(s)
  for (let y = from; y <= GRID.rows; y++) if (y === GRID.rows || bars.some((b) => overlaps(b, { x: 0, y, w: GRID.columns, h: 1 }))) { if (y - from > best.h) best = { y: from, h: y - from }; from = y + 1 }
  return { x: 0, w: GRID.columns, ...best }
}

export interface Strip { readonly y: number; readonly h: number }
export interface Bar extends Strip { readonly x: number; readonly w: number }
/** Aufteilung des Displays in Pixeln, Masse wie die heutigen Luas (linie.lua): Vollbild 800 × 480, Kompakt 784 × 316 */
export interface ScreenLayout {
  readonly w: number
  readonly h: number
  readonly header: Strip
  readonly alarm: Bar
  readonly phase?: Bar & { readonly text: number }
  /** Verkleinerung gegenüber 800 × 480 bzw. 784 × 316 */
  readonly scale: number
  /** Fläche unter der Zeile der Alarmleiste */
  readonly area: Strip
  readonly first: number
  readonly rows: number
  readonly cell: { readonly w: number; readonly h: number }
  /** Schriften des Senders */
  readonly fonts: FontSet
}
/** `size`: Fenster eines anderen Senders in Pixeln; die Leisten werden wie in den heutigen Luas mitverkleinert */
export function screenLayout(s: Screen, size?: readonly [number, number], fonts: FontSet = FONT): ScreenLayout {
  const compact = s.size === 'compact', w0 = compact ? 784 : 800, h0 = compact ? 316 : 480, [w, h] = size ?? [w0, h0]
  const f = Math.min(w / w0, h / h0), px = (x: number) => Math.floor(x * f), gap = compact ? Math.max(2, px(5 + 0.5 / f)) : Math.max(3, px(6 + 0.5 / f))
  const header = { y: 0, h: px(compact ? 36 : 44) }, y = compact ? header.h + gap : px(50), tall = px(compact ? 20 : 26), first = firstRow(s), rows = GRID.rows - 1 - first
  const across = ({ x, w: n }: Span) => { const left = x ? (x * w) / GRID.columns + gap / 2 : gap, end = x + n; return { x: left, w: (end < GRID.columns ? (end * w) / GRID.columns - gap / 2 : w - gap) - left } }
  // Jede Kachel hat 3 Pixel Rand; oben ist er schon im Abstand der Alarmleiste enthalten
  const top = y + tall + gap - 3, area = { y: top, h: h - top }
  const l = { fonts, w, h, scale: f, header, alarm: { ...across(barSpan(s, 'alarm')), y, h: tall }, area, first, rows, cell: { w: w / GRID.columns, h: area.h / rows } }
  if (!s.phase) return l
  const b = boxOf(l, s.phase); return { ...l, phase: { ...across(s.phase), y: b.y + 3, h: b.h - 6, text: s.phase.text ?? 1 } }
}
/** Rasterfläche in Pixeln des Displays, mit dem Rand der Kachel */
export function boxOf(l: Pick<ScreenLayout, 'alarm' | 'area' | 'first' | 'cell'>, a: Area): Bar {
  const edge = (r: number) => (r <= l.first ? l.alarm.y - 3 : l.area.y + (r - l.first - 1) * l.cell.h), y = edge(a.y)
  return { x: a.x * l.cell.w, w: a.w * l.cell.w, y, h: edge(a.y + a.h) - y }
}
/** Lage in Prozent der Fläche unter der Alarmleiste, dazu die Zeichengrösse einer Kachel in Pixeln */
export function placeOf(l: ScreenLayout, a: Area): { readonly left: number; readonly top: number; readonly width: number; readonly height: number; readonly w: number; readonly h: number } {
  const b = boxOf(l, a); return { left: (b.x / l.w) * 100, width: (b.w / l.w) * 100, top: ((b.y - l.area.y) / l.area.h) * 100, height: (b.h / l.area.h) * 100, w: b.w - 6, h: b.h - 6 }
}
/** Zeile, deren Oberkante dieser Höhe am nächsten liegt */
export function rowAt(l: ScreenLayout, y: number): number { let best = l.first; for (let r = l.first; r < GRID.rows; r++) if (Math.abs(boxOf(l, { x: 0, w: 1, y: r, h: 1 }).y - y) < Math.abs(boxOf(l, { x: 0, w: 1, y: best, h: 1 }).y - y)) best = r; return best }

/** Normale Schriftgrösse der Flugphase und wie viel der Leiste sie höchstens füllt */
export function phaseLetters(l: ScreenLayout): number { return (l.h < l.w * 0.5 ? 18.5 : 27) * l.scale }
export const PHASE_FILL = 0.8

export interface BarsNow { readonly alarm?: { readonly text: string; readonly level: 'warn' | 'alarm'; readonly color?: string } | null; readonly phase?: string }
/** `now` nur im Simulator: laufende Meldung und Flugphase statt der Beispieltexte */
export type BarsInput = Omit<HeaderInput, 'w' | 'h'> & { readonly now?: BarsNow; readonly phases?: readonly FlightPhase[]; /** Welche Flugphase der Editor zeigt */ readonly shown?: number }
/** Schwarz oder Weiss, was auf dieser Farbe besser zu lesen ist */
export const inkOn = (back: string) => (contrast(back, '#000000') >= contrast(back, '#ffffff') ? '#000000' : '#ffffff')
/** Kopf-, Alarm- und Flugphasenleiste */
export function drawBars(l: ScreenLayout, i: BarsInput): DrawItem[] {
  const { colors, now } = i, de = i.language === 'de', out: DrawItem[] = []
  const text = (s: Strip, x: number, value: string, size: number, fill: string, max: number): DrawItem => textItem(l.fonts, x, s.y + s.h / 2, value, size, fill, 'middle', max)
  const alert = now?.alarm, fill = alert ? alert.color ?? colors[alert.level] : colors.tile, on = contrast(fill, '#ffffff') > contrast(fill, '#000000') ? '#ffffff' : '#000000'
  const mid = (b: Bar) => b.x + b.w / 2
  // Schrift wie bei der normalen Höhe, auch wenn die Leiste neben der Flugphase höher ist
  const room = (b: Bar) => b.w - 24 * l.scale, letters = Math.min(l.alarm.h, (l.h < l.w * 0.5 ? 20 : 26) * l.scale * 1.25)
  out.push({ t: 'rect', x: 0, y: 0, w: l.w, h: l.header.h, r: 0, fill: colors.tile }, ...drawHeader({ ...i, w: l.w, h: l.header.h, fonts: l.fonts }))
  // Im Flug bleibt die Alarmleiste leer, solange nichts zu melden ist
  if (alert) out.push({ t: 'rect', ...l.alarm, r: 4, fill }, text(l.alarm, mid(l.alarm), alert.text, letters * 0.72, on, room(l.alarm)))
  else if (!now) out.push({ t: 'rect', ...l.alarm, r: 4, fill: colors.tile }, { t: 'rect', ...l.alarm, w: 5, r: 2, fill: colors.alarm }, text(l.alarm, mid(l.alarm), de ? 'Alarmleiste' : 'Alarm bar', letters * 0.62, colors.label, room(l.alarm)))
  if (l.phase) {
    const b = l.phase, name = now?.phase ?? (i.phases?.[i.shown ?? 1] ?? i.phases?.[1] ?? i.phases?.[0])?.name ?? (de ? 'Thermik' : 'Thermal')
    const same = (x: string) => x.trim().toLowerCase(), back = i.phases?.find((x) => same(x.name) === same(name))?.color ?? colors.ok, ink = inkOn(back)
    const size = Math.min(phaseLetters(l) * b.text, b.h * PHASE_FILL)
    out.push({ t: 'rect', x: b.x, y: b.y, w: b.w, h: b.h, r: 8 * l.scale, fill: back }, text(b, mid(b), name, size, ink, room(b)))
  }
  return out
}
/** `tiles`: Kacheln des Projekts. Passen Leiste oder Zeilenzahl nicht zu ihnen, gehen die Kacheln vor. */
export function readScreen(data: unknown, tiles: readonly Area[] = []): Screen | undefined {
  if (!data || typeof data !== 'object') return undefined
  const o = data as Record<string, unknown>, whole = Number.isInteger, size = o['size'] === 'compact' ? 'compact' : 'normal'
  const span = (x: unknown): Span | null => { const s = x as Partial<Span> | undefined; return s && typeof s === 'object' && whole(s.x) && whole(s.w) && s.x! >= 0 && s.w! >= BAR_MIN && s.x! + s.w! <= GRID.columns ? { x: s.x!, w: s.w! } : null }
  const letters = (x: unknown) => (typeof x === 'number' && x >= 0.5 && x <= 4 && x !== 1 ? { text: x } : {}), high = (h: unknown) => whole(h) && (h as number) >= 1 && (h as number) <= PHASE_MAX
  const a = span(o['alarmSpan']), alarmSpan = a && a.w < GRID.columns ? { alarmSpan: a } : {}
  // Bis 23.12.2026 stand die Flugphasenleiste fest unter oder neben der Alarmleiste
  if (o['phaseBar'] === true) { const p = span(o['phaseSpan']) ?? FULL, beside = !!a && (a.x + a.w <= p.x || p.x + p.w <= a.x); return { size, ...alarmSpan, top: beside ? 1 : 2, phase: { ...p, y: -2, h: 2 } } }
  const t = o['top'], need = Math.min(TOP_MAX, Math.max(0, ...tiles.map((x) => -1 - x.y))), top = whole(t) && (t as number) >= need && (t as number) <= TOP_MAX ? (t as number) : need
  const p = o['phase'] as Partial<PhaseBar> | undefined, at = span(p), s: Screen = { size, ...alarmSpan, ...(top ? { top } : {}) }
  const phase = at && whole(p!.y) && high(p!.h) && p!.y! >= firstRow(s) && p!.y! + p!.h! <= GRID.rows ? { ...at, y: p!.y!, h: p!.h!, ...letters(p!.text) } : null
  return phase && ![barAreas(s)[0], ...tiles].some((x) => overlaps(phase, x)) ? { ...s, phase } : s
}
