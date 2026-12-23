import { forModels, rangeOf, valueDef } from './catalog'
import { formatValue, levelColor, unitText, type DrawItem } from './draw'
import type { AlarmRule, HeaderField, Language, LocalText, ModelType, Palette, Project, ValueDef } from './types'

/** Plätze der Kopfleiste: links, Mitte und zwei rechts (der letzte ganz aussen) */
export const HEADER_PLACES = ['left', 'center', 'right1', 'right2'] as const
/** Angaben, die kein Messwert sind */
export const HEADER_EXTRAS: readonly { readonly id: string; readonly name: LocalText }[] = [
  { id: 'name', name: { de: 'Modellname', en: 'Model name' } }, { id: 'clock', name: { de: 'Uhrzeit', en: 'Clock' } }, { id: 'page', name: { de: 'Seite', en: 'Page' } },
]
export const HEADER: readonly (HeaderField | null)[] = [{ source: 'name' }, null, null, { source: 'vfr24' }]
const HEADER_900: readonly (HeaderField | null)[] = [{ source: 'name' }, null, null, { source: 'vfr900' }]
export function headerOf(p: Partial<Pick<Project, 'header' | 'equipment'>> | null | undefined): readonly (HeaderField | null)[] { return p?.header ?? (p?.equipment?.['band'] === '900' ? HEADER_900 : HEADER) }
/** Kurze Titel, wenn der Platz knapp wird (wie in den heutigen Luas) */
const SHORT: Readonly<Record<string, string>> = { vfr24: 'VFR', vfr900: 'VFR', rxVfr: 'VFR', rssi24: 'RSSI', rssi900: 'RSSI', signalDb: 'RSSI', linkQuality: 'LQ', rxBattery: 'RX', rxBattery2: 'RX2', radioVoltage: 'TX', batteryPct: 'AKKU', packVoltage: 'AKKU' }
const isExtra = (id: string) => HEADER_EXTRAS.some((e) => e.id === id)
/** Ein Balken braucht einen Bereich; Zustände und Zeiten gibt es nur als Text */
export function canBar(source: string): boolean { const v = valueDef(source); return !!v && !v.states && !v.time && Object.keys(v.ranges).length > 0 }
export function setHeader(project: Project, place: number, change: Partial<HeaderField> | null): Project {
  const now = headerOf(project), old = now[place]
  if (change === null) return old ? { ...project, header: now.map((f, i) => (i === place ? null : f)) } : project
  const next = clean({ ...old, ...change })
  return next ? { ...project, header: now.map((f, i) => (i === place ? next : f)) } : project
}
/** Längster eigener Titel in der Kopfleiste */
export const HEADER_TITLE = 16
/** Trägt dieser Platz einen Titel? Modellname und Uhrzeit stehen für sich. */
export function hasHeaderTitle(source: string): boolean { return source !== 'name' && source !== 'clock' }
function clean(f: unknown): HeaderField | null {
  const o = f as Partial<HeaderField> | null
  if (!o || typeof o !== 'object' || typeof o.source !== 'string' || !(isExtra(o.source) || valueDef(o.source))) return null
  return { source: o.source, ...(o.bar === true && canBar(o.source) ? { bar: true } : {}), ...(o.hideTitle === true ? { hideTitle: true } : {}), ...(typeof o.title === 'string' && o.title.trim() ? { title: o.title.slice(0, HEADER_TITLE) } : {}) }
}
export function readHeader(data: unknown): readonly (HeaderField | null)[] | undefined { return Array.isArray(data) ? HEADER_PLACES.map((_, i) => clean(data[i])) : undefined }

export interface HeaderInput {
  readonly w: number; readonly h: number; readonly title: string; readonly language: Language; readonly colors: Palette
  readonly fields: readonly (HeaderField | null)[]; readonly models: readonly ModelType[]; readonly page: number; readonly pages: number
  readonly rule?: (value: string) => AlarmRule | undefined
  /** Nur im Simulator: laufende Werte */
  readonly live?: (value: string) => number | undefined
}
interface Part { readonly label: string; readonly text: string; readonly fill: string; readonly share?: number; readonly cap?: boolean }
const WIDE = 0.58
/** Grossbuchstaben sind breiter, M und W am breitesten */
const letters = (s: string) => [...s].reduce((n, c) => n + (/[WMmw@]/.test(c) ? 1.6 : /[A-ZÄÖÜ]/.test(c) ? 1.2 : 1), 0)
const BATTERY = /battery|cell\d?voltage|pack|radio/i

export function drawHeader(i: HeaderInput): DrawItem[] {
  const C = i.colors, big = i.h * 0.45, edge = Math.min(14, i.h * 0.32), gap = i.h * 0.4, room = i.w - 2 * edge, small = Math.min(big, Math.max(9, big * 0.72)), barW = i.h * 1.9
  const parts = i.fields.map((f): Part | null => {
    if (!f) return null
    const e = HEADER_EXTRAS.find((x) => x.id === f.source), name = (n: LocalText) => (f.hideTitle ? '' : f.title?.trim() || n[i.language])
    if (f.source === 'name') return { label: '', text: i.title, fill: C.text }
    if (e) return { label: f.source === 'page' ? name(e.name) : '', text: f.source === 'page' ? `${i.page}/${i.pages}` : '14:32', fill: C.text }
    const d = valueDef(f.source); return d ? valuePart(forModels(d, i.models), f, i, name) : null
  })
  // Reicht der Platz nicht, wird zuerst der Modellname gekürzt, dann alles kleiner
  const width = (p: Part) => (p.label ? letters(p.label) * WIDE * small + gap * 0.3 : 0) + (p.share === undefined ? p.text.length * WIDE * big : barW)
  const total = (l: readonly (Part | null)[]) => l.reduce((n, p) => n + (p ? width(p) + gap : 0), -gap)
  if (total(parts) > room) i.fields.forEach((f, j) => { const p = parts[j], s = f && !f.title && SHORT[f.source]; if (p?.label && s && s.length < p.label.length) parts[j] = { ...p, label: s } })
  const n = i.fields.findIndex((f) => f?.source === 'name'), at = n >= 0 ? parts[n] : null
  if (at && total(parts) > room) { const keep = Math.max(5, Math.floor(at.text.length - (total(parts) - room) / (WIDE * big))); if (keep < at.text.length) parts[n] = { ...at, text: at.text.slice(0, keep - 1).trimEnd() + '…' } }
  const k = Math.min(1, room / Math.max(1, total(parts))), w = parts.map((p) => (p ? width(p) * k : 0)), g = gap * k
  const x: number[] = [edge, 0, 0, i.w - edge - w[3]]
  x[2] = parts[3] ? x[3] - g - w[2] : i.w - edge - w[2]
  const from = parts[0] ? edge + w[0] + g : edge, to = parts[2] ? x[2] - g : parts[3] ? x[3] - g : i.w - edge
  x[1] = Math.min(to - w[1], Math.max(from, i.w / 2 - w[1] / 2))
  return parts.flatMap((p, j) => (p ? drawPart(p, x[j], w[j], big * k, small * k, barW * k, i, j >= 2) : []))
}
function valuePart(v: ValueDef, f: HeaderField, i: HeaderInput, name: (n: LocalText) => string): Part {
  const x = i.live?.(v.id) ?? v.sample, C = i.colors, rule = i.rule?.(v.id), hit = levelColor(x, rule, C)
  const state = v.states?.find((s) => s.value === x), [lo, hi] = rangeOf(v, i.models), share = Math.min(1, Math.max(0, (x - lo) / (hi - lo)))
  // Senderakku: rot unter einem Viertel, wie das Zeichen in den heutigen Luas
  const low = v.system === 'MAIN_VOLTAGE' && share <= 0.25, unit = v.time ? '' : unitText(v, i.language)
  const fill = hit ? hit : low ? C.alarm : f.bar ? C.ok : C.text
  return { label: name(v.name), text: state ? state.name[i.language] : v.states ? '–' : `${formatValue(v, x, i.language)}${unit ? ' ' + unit : ''}`, fill, ...(f.bar ? { share, cap: BATTERY.test(v.id) } : {}) }
}
function drawPart(p: Part, x: number, w: number, size: number, small: number, barW: number, i: HeaderInput, right: boolean): DrawItem[] {
  const y = i.h / 2, out: DrawItem[] = [], C = i.colors, end = x + w
  const text = (at: number, t: string, s: number, fill: string, anchor: 'start' | 'end'): DrawItem => ({ t: 'text', x: at, y: y + s * 0.36, text: t, size: s, fill, anchor, max: w })
  if (p.label) out.push(text(x, p.label, small, C.label, 'start'))
  if (p.share === undefined) { out.push(p.label || right ? text(end, p.text, size, p.fill, 'end') : text(x, p.text, size, p.fill, 'start')); return out }
  const h = i.h * 0.46, b = barW - (p.cap ? 4 : 0), l = end - barW, r = 3
  out.push({ t: 'rect', x: l, y: y - h / 2, w: b, h, r, fill: C.label }, { t: 'rect', x: l + 1.5, y: y - h / 2 + 1.5, w: b - 3, h: h - 3, r: 2, fill: C.track })
  if (p.share > 0) out.push({ t: 'rect', x: l + 1.5, y: y - h / 2 + 1.5, w: (b - 3) * p.share, h: h - 3, r: 2, fill: p.fill })
  if (p.cap) out.push({ t: 'rect', x: l + b, y: y - h / 5, w: 4, h: h / 2.5, r: 1, fill: C.label })
  return out
}
