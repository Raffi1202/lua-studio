import { cutText } from './text'
import { hasScale, forModels, rangeOf, valueDef, withEquipment } from './catalog'
import { NO_VALUE, formatValue, levelColor, unitText, type DrawItem } from './draw'
import { FONT, clip, levelFor, textItem, textWidth, type FontSet } from './fonts'
import type { AlarmRule, FlightPhase, HeaderField, Language, LocalText, ModelType, Palette, Project, ValueDef } from './types'

/** Plätze der Kopfleiste: links, Mitte und zwei rechts (der letzte ganz aussen) */
export const HEADER_PLACES = ['left', 'center', 'right1', 'right2'] as const
/** Angaben, die kein Messwert sind */
export const HEADER_EXTRAS: readonly { readonly id: string; readonly name: LocalText }[] = [
  { id: 'name', name: { de: 'Modellname', en: 'Model name' } }, { id: 'clock', name: { de: 'Uhrzeit', en: 'Clock' } }, { id: 'page', name: { de: 'Seite', en: 'Page' } },
]
export const HEADER: readonly (HeaderField | null)[] = [{ source: 'name' }, null, null, { source: 'vfr24' }]
const HEADER_900: readonly (HeaderField | null)[] = [{ source: 'name' }, null, null, { source: 'vfr900' }]
export function headerOf(p: Partial<Pick<Project, 'header' | 'equipment'>> | null | undefined): readonly (HeaderField | null)[] { return p?.header ?? (p?.equipment?.['band'] === '900' ? HEADER_900 : HEADER) }
/** Neues Funkband: Empfang des anderen Bands in der eigenen Kopfleiste zieht mit, wie bei den Vorlagen. Steht das neue Band schon dort, wird daraus die Empfangsstärke. */
export function bandHeader(header: Project['header'], band: string): Project['header'] {
  const other = band === '900' ? '24' : band === '24' ? '900' : null; if (!header || !other) return header
  const to = (s: string) => (/^(vfr|rssi)/.test(s) && s.endsWith(other) ? s.slice(0, -other.length) + band : s)
  return header.map((f) => { if (!f) return f; const source = to(f.source); return source === f.source ? f : { ...f, source: header.some((x) => x?.source === source) ? 'signalDb' : source } })
}
/** Kurze Titel, wenn der Platz knapp wird (wie in den heutigen Luas) */
export const HEADER_SHORT: Readonly<Record<string, string>> = { vfr24: 'VFR', vfr900: 'VFR', rxVfr: 'VFR', rssi24: 'RSSI', rssi900: 'RSSI', signalDb: 'RSSI', linkQuality: 'LQ', rxBattery: 'RX', rxBattery2: 'RX2', radioVoltage: 'TX', batteryPct: 'AKKU', packVoltage: 'AKKU' }
const isExtra = (id: string) => HEADER_EXTRAS.some((e) => e.id === id)
/** Die Position braucht zwei Zeilen und passt nicht in die Kopfleiste */
export function canHead(source: string): boolean { return !!valueDef(source) && source !== 'position' }
/** Ein Balken braucht einen Bereich; Zustände und Zeiten gibt es nur als Text */
export function canBar(source: string): boolean { const v = valueDef(source); return !!v && !v.states && !v.time && hasScale(source) && Object.keys(v.ranges).length > 0 }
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
  if (!o || typeof o !== 'object' || typeof o.source !== 'string' || !(isExtra(o.source) || canHead(o.source))) return null
  return { source: o.source, ...(o.bar === true && canBar(o.source) ? { bar: true } : {}), ...(o.hideTitle === true ? { hideTitle: true } : {}), ...(typeof o.title === 'string' && o.title.trim() ? { title: cutText(o.title, HEADER_TITLE) } : {}) }
}
export function readHeader(data: unknown): readonly (HeaderField | null)[] | undefined { return Array.isArray(data) ? HEADER_PLACES.map((_, i) => clean(data[i])) : undefined }

export interface HeaderInput {
  readonly w: number; readonly h: number; readonly title: string; readonly language: Language; readonly colors: Palette
  readonly fields: readonly (HeaderField | null)[]; readonly models: readonly ModelType[]; readonly equipment?: Project['equipment']; readonly page: number; readonly pages: number
  readonly rule?: (value: string) => AlarmRule | undefined
  /** Nur im Simulator: laufende Werte */
  readonly live?: (value: string) => number | null | undefined
  /** Text der ECU statt des Zustandsnamens; über 14 Zeichen bleibt es beim Namen, wie in zeichnen.lua */
  readonly liveText?: (value: string) => string | undefined
  /** Uhrzeit; ohne Angabe ein Beispiel */ readonly clock?: string
  /** Flugphasen des Projekts; ohne Angabe die Beispiele */ readonly phases?: readonly FlightPhase[]
  readonly fonts?: FontSet
}
interface Part { readonly label: string; readonly text: string; readonly fill: string; readonly share?: number; readonly cap?: boolean }
const BATTERY = /battery|cell\d?voltage|pack|radio/i
/** Balken mit Pluspol: nur, wo er die Ladung zeigt, also in % oder von leer bis voll. Eine Spannung ab 0 V (Zellenzahl unbekannt) wäre auch leer noch über halb voll. */
export function isBatteryValue(value: ValueDef, models: readonly ModelType[]): boolean { return BATTERY.test(value.id) && (value.unit === '%' || rangeOf(value, models)[0] > 0) }

export function drawHeader(i: HeaderInput): DrawItem[] {
  const C = i.colors, big = i.h * 0.45, edge = Math.min(14, i.h * 0.32), gap = i.h * 0.4, room = i.w - 2 * edge, F = i.fonts ?? FONT, barW = i.h * 1.9
  const parts = i.fields.map((f): Part | null => {
    if (!f) return null
    const e = HEADER_EXTRAS.find((x) => x.id === f.source), name = (n: LocalText) => (f.hideTitle ? '' : f.title?.trim() || n[i.language])
    if (f.source === 'name') return { label: '', text: i.title, fill: C.text }
    if (e) return { label: f.source === 'page' ? name(e.name) : '', text: f.source === 'page' ? `${i.page}/${i.pages}` : i.clock ?? '14:32', fill: C.text }
    const d = valueDef(f.source); return d ? valuePart(ownPhases(withEquipment(forModels(d, i.models), i), i), f, i, name) : null
  })
  // Reicht der Platz nicht: kurze Titel, dann der Modellname gekürzt, dann kleinere Schrift, dann ohne Titel, zuletzt alles schmaler
  let lb = levelFor(F, '0', big), ls = Math.min(lb, levelFor(F, '0', big * 0.72)), bw = barW
  const width = (p: Part) => (p.label ? textWidth(F, p.label, ls) + gap * 0.5 : 0) + (p.share === undefined ? textWidth(F, p.text, lb) : bw)
  const total = () => parts.reduce((n, p) => n + (p ? width(p) + gap : 0), -gap)
  if (total() > room) i.fields.forEach((f, j) => { const p = parts[j], s = f && !f.title && HEADER_SHORT[f.source]; if (p?.label && s && s.length < p.label.length) parts[j] = { ...p, label: s } })
  const n = i.fields.findIndex((f) => f?.source === 'name'), whole = n >= 0 ? parts[n]!.text : ''
  const cut = () => { if (n < 0 || total() <= room) return; let t = whole; const p = parts[n]!; do { t = t.slice(0, -1); parts[n] = { ...p, text: t.trimEnd() + '..' } } while (t.length > 4 && total() > room) }
  cut()
  while (total() > room && lb > 0) { lb--; ls = Math.min(ls, lb); if (n >= 0) parts[n] = { ...parts[n]!, text: whole }; cut() }
  for (let j = 0; j < parts.length && total() > room; j++) if (parts[j]?.label) parts[j] = { ...parts[j]!, label: '' }
  const k = Math.min(1, room / Math.max(1, total())); bw *= k
  const w = parts.map((p) => (p ? width(p) * (p.share === undefined ? k : 1) : 0)), g = gap * k
  const x: number[] = [edge, 0, 0, i.w - edge - w[3]]
  x[2] = parts[3] ? x[3] - g - w[2] : i.w - edge - w[2]
  const from = parts[0] ? edge + w[0] + g : edge, to = parts[2] ? x[2] - g : parts[3] ? x[3] - g : i.w - edge
  x[1] = Math.min(to - w[1], Math.max(from, i.w / 2 - w[1] / 2))
  return parts.flatMap((p, j) => (p ? drawPart(p, x[j], w[j], F, lb, ls, bw, i, j >= 2) : []))
}
/** Dieselben Namen wie in der Flugphasenleiste und auf der Funke */
function ownPhases(v: ValueDef, { phases, colors }: HeaderInput): ValueDef {
  return v.id === 'flightPhase' && phases?.length ? { ...v, sample: Math.min(v.sample, phases.length), states: phases.map((p, i) => ({ value: i + 1, name: { de: p.name, en: p.name }, color: p.color ?? colors.ok })) } : v
}
function valuePart(v: ValueDef, f: HeaderField, i: HeaderInput, name: (n: LocalText) => string): Part {
  const now = i.live?.(v.id), x = now === undefined ? v.sample : now, C = i.colors, rule = i.rule?.(v.id), hit = x === null ? null : levelColor(x, rule, C)
  const own = i.liveText?.(v.id), state = v.states?.find((s) => s.value === x), [lo, hi] = rangeOf(v, i.models), share = x === null ? 0 : Math.min(1, Math.max(0, (x - lo) / (hi - lo)))
  // Senderakku: rot unter einem Viertel, wie das Zeichen in den heutigen Luas
  const low = x !== null && v.system === 'MAIN_VOLTAGE' && share <= 0.25, unit = v.time || x === null ? '' : unitText(v, i.language)
  const fill = x === null ? C.label : hit ? hit : low ? C.alarm : f.bar ? C.ok : C.text
  return { label: name(v.name), text: own && own.length <= 14 ? own : state ? state.name[i.language] : v.states ? NO_VALUE : `${formatValue(v, x, i.language)}${unit ? ' ' + unit : ''}`, fill, ...(f.bar ? { share, cap: isBatteryValue(v, i.models) } : {}) }
}
function drawPart(p: Part, x: number, w: number, F: FontSet, lb: number, ls: number, barW: number, i: HeaderInput, right: boolean): DrawItem[] {
  const y = i.h / 2, out: DrawItem[] = [], C = i.colors, end = x + w, put = (at: number, t: string, level: number, fill: string, anchor: 'start' | 'end', max: number) => out.push(textItem(F, at, y, clip(F, t, level, max), F[level].em, fill, anchor, Math.max(max, 1)))
  if (p.label) put(x, p.label, ls, C.label, 'start', w)
  if (p.share === undefined) { put(p.label || right ? end : x, p.text, lb, p.fill, p.label || right ? 'end' : 'start', w + 0.01); return out }
  const h = i.h * 0.46, b = barW - (p.cap ? 4 : 0), l = end - barW, r = 3
  out.push({ t: 'rect', x: l, y: y - h / 2, w: b, h, r, fill: C.label }, { t: 'rect', x: l + 1.5, y: y - h / 2 + 1.5, w: b - 3, h: h - 3, r: 2, fill: C.track })
  if (p.share > 0) out.push({ t: 'rect', x: l + 1.5, y: y - h / 2 + 1.5, w: (b - 3) * p.share, h: h - 3, r: 2, fill: p.fill })
  if (p.cap) out.push({ t: 'rect', x: l + b, y: y - h / 5, w: 4, h: h / 2.5, r: 1, fill: C.label })
  return out
}
