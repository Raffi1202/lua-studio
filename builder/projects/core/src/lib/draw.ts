import { footStats, forModels, linkRows, rangeOf, rowHidden, tileName, valueDef } from './catalog'
import { COLORS, readable } from './colors'
import { FONT, fit, textItem, textWidth, wide, type FontSet } from './fonts'
import { drawBattery, drawCells, drawCylinders, drawLink, drawTank, type GaugeInput, type LinkRow } from './gauges'
import type { AlarmRule, AlarmStep, Language, ModelType, Palette, Photo, Stat, Tile, ValueDef, ViewKind, TilePart } from './types'

/** Zeichnung einer Kachel als reine Daten. Die Oberfläche setzt sie in SVG um, ohne HTML-Text einzufügen. */
export type DrawItem =
  | { readonly t: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly r: number; readonly fill: string; readonly opacity?: number }
  /** Ringstück; Winkel im Bogenmass, 0 = rechts, im Uhrzeigersinn. `r` ist die Mitte des Strichs. */
  | { readonly t: 'arc'; readonly x: number; readonly y: number; readonly r: number; readonly from: number; readonly to: number; readonly stroke: string; readonly width: number }
  | { readonly t: 'line'; readonly points: readonly (readonly [number, number])[]; readonly stroke: string; readonly width: number }
  | { readonly t: 'image'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly data: string; readonly whole: boolean }
  | { readonly t: 'text'; readonly x: number; readonly y: number; readonly text: string; readonly size: number; readonly fill: string; readonly anchor: 'start' | 'middle' | 'end'; readonly max: number; /** Stufe der Ethos-Schrift, 0 = FONT_XXS */ readonly font: number; /** Breite auf der Funke */ readonly width: number; /** Der Text musste gekürzt werden */ readonly cut?: true }

/** Einheit in der Sprache der Oberfläche */
export function unitText(v: ValueDef, language: Language): string { return language === 'en' && v.unit === 'U/min' ? 'rpm' : v.unit }
export function formatValue(v: ValueDef, x: number | null, language: Language): string {
  if (x === null) return NO_VALUE
  if (v.time) { const s = Math.max(0, Math.round(x)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
  const s = x.toFixed(v.decimals)
  return language === 'de' ? s.replace('.', ',') : s
}
const reached = (x: number, rule: AlarmRule, s: AlarmStep | null) => s !== null && (rule.below ? x < s.at : x > s.at)
export function levelOf(x: number, rule?: AlarmRule): 'ok' | 'warn' | 'alarm' { return !rule ? 'ok' : reached(x, rule, rule.alarm) ? 'alarm' : rule.warns.some((s) => reached(x, rule, s)) ? 'warn' : 'ok' }
/** Farbe der schwersten erreichten Grenze, die umfärben darf; null = alles in Ordnung */
export function levelColor(x: number, rule: AlarmRule | undefined, C: Palette): string | null {
  if (!rule) return null
  if (rule.alarm?.show && reached(x, rule, rule.alarm)) return rule.alarm.color ?? C.alarm
  const s = [...rule.warns].reverse().find((w) => w.show && reached(x, rule, w)); return s ? s.color ?? C.warn : null
}
/** Fehlender Wert auf der Funke */
export const NO_VALUE = '--'

/** Tiefster, höchster und mittlerer Wert; fehlt einer, wurde noch nichts gemessen */
export type Measured = Readonly<Partial<Record<Stat, number>>>
export interface DrawInput { readonly value: ValueDef; readonly view: ViewKind; readonly w: number; readonly h: number; /** null = kein Wert, etwa ohne Sensor */ readonly x: number | null; readonly models: readonly ModelType[]; readonly rule?: AlarmRule; readonly language: Language; readonly cylinders?: number; readonly cells?: number; readonly off?: Tile['off']; /** Plätze der Zellenanzeige, wenn mehr als Zellen */ readonly slots?: number;
  /** Weitere Werte einer Anzeige (siehe partsOf) mit Regel, ohne Angabe der Beispielwert */
  readonly parts?: readonly { readonly id: string; readonly x?: number | null; readonly measured?: Measured; readonly rule?: AlarmRule }[]; readonly rows?: Tile['rows'];
  readonly hideTitle?: boolean; readonly hideMark?: boolean; readonly stats?: readonly Stat[]; readonly colors?: Palette; readonly color?: string
  readonly title?: string; readonly photo?: Photo; readonly whole?: boolean; readonly clear?: boolean
  /** Nur im Simulator: Verlauf für die Kurve und gemessene Min/Max/Ø */
  readonly history?: readonly number[]; readonly measured?: Measured
  /** Gemessene Einzelwerte der Zellen oder Zylinder; fehlt die Angabe, gelten Beispiele */ readonly list?: readonly number[]
  /** Schriften des Senders */ readonly fonts?: FontSet }

const STAT_NAME: Readonly<Record<Stat, string>> = { min: 'Min', max: 'Max', avg: 'Ø' }
/** Beispielwerte der Vorschau; auf der Funke kommen sie aus dem Flug */
const statSample = (v: ValueDef, x: number, s: Stat) => { const y = x * { min: 0.88, max: 1.12, avg: 0.97 }[s]; return v.unit === '%' ? Math.min(100, y) : y }

/** Zeilen der Empfangsanzeige ohne Angabe der Ausrüstung */
const LINK_PARTS = [{ id: 'vfr24' }, { id: 'rssi24' }]
export function drawTile(i: DrawInput): DrawItem[] {
  const F = i.fonts ?? FONT, tiny = F[0].em
  // Fuss mit Min/Max/Ø: die Anzeige selbst bekommt die Höhe darüber
  const stats = footStats(i), has = (p: TilePart) => !i.off?.includes(p), multi = i.view === 'cells' || i.view === 'cylinders', diff = multi && has('diff') && (stats.length > 0 || i.h > 96)
  // In sehr niedrigen Kacheln bliebe neben Titel und Fuss nichts für die Zahl: dann geht die Zahl vor
  const tight = !multi && i.h < (i.hideTitle ? 30 : 38), foot = !tight && (stats.length || diff) ? Math.min(18, Math.max(tiny, i.h * (multi ? 0.1 : 0.15))) : 0
  const C = i.colors ?? COLORS, v = forModels(i.value, i.models), { w, x } = i, h = i.h - foot
  const gone = (id: string) => i.view === 'link' && rowHidden(i.rows, (i.parts ?? LINK_PARTS).map((p) => p.id), id)
  const tint = (y: number | null, r?: AlarmRule) => (y === null ? null : levelColor(y, r, C)), stage = (y: number | null, r?: AlarmRule) => (y === null ? 'ok' : levelOf(y, r))
  const hit = gone('main') ? null : tint(x, i.rule), drawn = !['number', 'ring', 'bar', 'curve', 'status'].includes(i.view), color = x === null ? C.label : hit ?? i.color ?? (drawn ? C.ok : C.value), mark = hit ?? C.ok
  // Anzeigen mit mehreren Werten: der Strich am Rand zeigt den schlimmsten
  const inner = ['cells', 'link'].includes(i.view) ? (i.parts ?? []).filter((p) => p.x !== undefined && !gone(p.id) && tint(p.x, p.rule)).sort((a, b) => Number(stage(b.x!, b.rule) === 'alarm') - Number(stage(a.x!, a.rule) === 'alarm'))[0] : undefined
  const edge = inner && (!hit || stage(x, i.rule) !== 'alarm') ? tint(inner.x!, inner.rule)! : mark
  const state = v.states?.find((s) => s.value === x)
  const [lo, hi] = rangeOf(v, i.models), share = (y: number | null) => (y === null ? 0 : Math.min(1, Math.max(0, (y - lo) / (hi - lo)))), part = share(x)
  const low = h < (i.view === 'bar' ? 64 : 44), name = i.title || tileName(v, i.view)[i.language], label = i.hideTitle ? 0 : fit(F, name, low ? h * 0.25 : Math.min(17, Math.max(11, h * 0.17)))
  const out: DrawItem[] = [{ t: 'rect', x: 0, y: 0, w, h: i.h, r: 6, fill: C.tile }]
  // Hintergrundbild: abgedunkelt mit der Kachelfarbe, damit Zahl und Titel lesbar bleiben
  if (i.photo) out.push({ t: 'image', x: 0, y: 0, w, h: i.h, data: i.photo.data, whole: !!i.whole })
  if (i.photo && !i.clear) out.push({ t: 'rect', x: 0, y: 0, w, h: i.h, r: 6, fill: C.tile, opacity: 0.75 })
  const number = formatValue(v, x, i.language), unit = v.time || x === null ? '' : unitText(v, i.language), full = unit ? `${number} ${unit}` : number
  // Schmale Kachel: lieber die Zahl allein gross als mit Einheit zu klein
  const big = textWidth(F, full, 0) > (w - 34) * (i.view === 'curve' && label ? 0.5 : 1) ? number : full
  const slim = i.view === 'cells' && !!label && textWidth(F, name, 0) > w * 0.62 - 26 // schmal: Wert unter dem Titel
  // Bei der Kurve steht der Wert oben rechts neben dem Titel: der Wert höchstens die Hälfte und nur so viel, dass der Titel lesbar bleibt
  const head = label || 14, valueSize = fit(F, big, head * 1.15, Math.min((w - 34) / 2, Math.max((w - 34) * 0.35, w - 40 - (label ? textWidth(F, name, 0) : 0)))), room0 = i.view === 'curve' ? w - 32 - wide(F, big, valueSize) : i.view === 'cells' && !slim ? w * 0.62 - 26 : w - 24
  const cap = (size: number) => size * 0.711, base = label + (low ? 2 : 6)
  const title = (anchor: 'start' | 'middle'): DrawItem => textItem(F, anchor === 'start' ? 14 : w / 2, base - cap(label) / 2, name, label, C.label, anchor, room0)

  const cylinders = Math.min(5, Math.max(1, i.cylinders ?? 2)), one = Math.max(1, i.cells ?? 6)
  // Einzelne Zellen und Zylinder gibt es erst auf der Funke; hier weichen sie wie bei einem gesunden Antrieb leicht ab
  const each = i.list ?? (x === null || !multi ? [] : i.view === 'cylinders' ? [...Array(cylinders).keys()].map((k) => x - k * 4) : [...Array(one).keys()].map((k) => (v.id.startsWith('cell') ? x : i.parts?.[0]?.x ?? x / one) + (k === 2 % one ? 0 : [0.01, 0.02, 0.01, 0.01, 0.02, 0.01, 0][k % 7])))
  if (foot) {
    const spread = each.length ? Math.max(...each) - Math.min(...each) : 0
    const apart = !diff || !each.length ? [] : [i.view === 'cells' ? `Δ ${spread.toFixed(2).replace('.', i.language === 'de' ? ',' : '.')} V` : `Diff ${Math.round(spread)} °C`]
    const line = [...apart, ...stats.map((s) => `${STAT_NAME[s]} ${formatValue(v, i.measured ? i.measured[s] ?? null : x === null ? null : statSample(v, x, s), i.language)}`)]
    // Was nicht mehr hineinpasst, fällt von hinten weg
    while (line.length > 1 && textWidth(F, line.join('  '), 0) > w - 24) line.pop()
    const size = foot * 0.86, all = line.join('  '); if (all) out.push(textItem(F, w / 2 + 3, i.h - 6 - cap(fit(F, all, size, w - 24)) / 2, all, size, C.label, 'middle', w - 24))
  }
  if (i.view === 'ring') {
    // Aussenkante = r × 1,1; oben frei unter dem Titel, unten endet der Bogen bei r × 0,8
    const r = Math.max(4, Math.min((w / 2 - 10) / 1.1, (h - label - 20) / 1.92)), cy = label + 14 + r * 1.1, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25
    if (!i.hideMark) out.push({ t: 'rect', x: 10, y: 3, w: w - 20, h: 4, r: 2, fill: mark })
    if (label) out.push(title('middle'))
    out.push({ t: 'arc', x: w / 2, y: cy, r, from: a0, to: a1, stroke: C.track, width: r * 0.2 })
    if (part > 0.01) out.push({ t: 'arc', x: w / 2, y: cy, r, from: a0, to: a0 + (a1 - a0) * part, stroke: color, width: r * 0.2 })
    const s = fit(F, number, r * 0.62, r * 1.45)
    out.push(textItem(F, w / 2, cy, number, r * 0.62, x === null ? C.label : C.text, 'middle', r * 1.45))
    // Im kleinen Ring stünde die Einheit in der Zahl: dann bleibt sie weg
    const us = unit ? cap(fit(F, unit, Math.max(10, r * 0.2))) : 0; if (unit && s * (number.includes(',') ? 0.55 : 0.4) < r * 0.72 - us && textWidth(F, unit, 0) <= r) out.push(textItem(F, w / 2, cy + r * 0.72 - us / 2, unit, Math.max(10, r * 0.2), C.label, 'middle', r))
    return out
  }
  if (!i.hideMark) out.push({ t: 'rect', x: 4, y: 5, w: 4, h: Math.max(0, i.h - 10), r: 2, fill: edge })
  const bar = i.view === 'bar', plain = i.view === 'number' || bar, bh = !bar ? 0 : low ? Math.max(4, h * 0.14) : Math.max(10, h * 0.2)
  // Sehr niedrig: Titel und Zahl nebeneinander
  const end = h - 4 - (bar ? bh + 3 : 0), line = plain && low && !!label && end - base - 3 < cap(tiny)
  if (label && !line) out.push(title('start'))
  if (i.view === 'status') {
    const s0 = state?.name[i.language] ?? NO_VALUE
    out.push(textItem(F, w / 2, label ? (h + label + 4) / 2 : h / 2, s0, h * 0.34, state ? readable(state.color, C.tile) : C.label, 'middle', w - 30))
  } else if (i.view === 'curve') {
    const top = head + 16, bottom = Math.max(top + 4, h - 12), n = 40, H = i.history, min = H ? Math.min(...H) : 0, max = H ? Math.max(...H) : 1
    const wave = (k: number) => (H ? (max > min ? (H[Math.round((k / n) * (H.length - 1))] - min) / (max - min) : 0.5) : 0.45 + 0.28 * Math.sin(k / 4.2) + 0.12 * Math.sin(k / 1.7))
    if (H ? H.length > 1 : x !== null) out.push({ t: 'line', points: [...Array(n + 1).keys()].map((k) => [16 + ((w - 30) * k) / n, bottom - (bottom - top) * wave(k)] as const), stroke: color, width: 2 })
    out.push(textItem(F, w - 12, head + 8 - cap(valueSize) / 2, big, head * 1.15, color, 'end', Math.max(wide(F, big, valueSize), 1)))
  } else if (drawn) {
    const g: GaugeInput = { F, w, h, top: label ? base : 0, part, full, color, ink: x === null ? C.label : readable(color, C.tile), C, language: i.language }, own = (y: number, r?: AlarmRule) => levelColor(y, r, C) ?? i.color ?? C.ok
    if (i.view === 'battery' || i.view === 'segments') out.push(...drawBattery(g, i.view === 'segments'))
    else if (i.view === 'tank') {
      const ml = i.parts?.[0], m = ml && valueDef(ml.id), marks = !i.rule?.below ? [] : i.rule.warns.length ? i.rule.warns.map((s) => ({ at: s.at, color: s.color ?? C.warn })) : i.rule.alarm ? [{ at: i.rule.alarm.at, color: i.rule.alarm.color ?? C.alarm }] : []
      const amount = m && (ml!.x === undefined ? m.sample : ml!.x)
      out.push(...drawTank(g, marks.map((m) => ({ part: (m.at - lo) / (hi - lo), color: m.color })), m && has('amount') && typeof amount === 'number' ? `${formatValue(m, amount, i.language)} ${m.unit}` : undefined))
    } else if (i.view === 'cells') {
      const pack = !v.id.startsWith('cell'), [a, b] = [3, 4.2]
      out.push(...drawCells({ ...g, stacked: slim, has }, each.map((y) => ({ u: y, part: Math.min(1, Math.max(0, (y - a) / (b - a))), color: own(y, pack ? i.parts?.[0]?.rule : i.rule) })), i.slots))
    } else if (i.view === 'cylinders') {
      const top = x === null ? null : i.measured ? i.measured.max ?? null : x * 1.06
      out.push(...drawCylinders(g, (each.length ? each : [...Array(cylinders).keys()].map(() => null)).map((y, k) => { const c = y === null ? C.label : own(y, i.rule); return { x: y, part: share(y), max: stats.includes('max') && top !== null ? share(top - k * 4) : null, color: c, ink: readable(c, C.tile) } }), has))
    } else {
      type Part = NonNullable<DrawInput['parts']>[number]
      const known: readonly Part[] = i.parts ?? LINK_PARTS, of = (id: string) => known.find((p) => p.id === id), or = (y: number | null | undefined, d: ValueDef) => (y === undefined ? d.sample : y)
      const rows = linkRows(v, known.map((p) => p.id), i.language).filter((r) => !gone(r.id)).map((r): LinkRow => {
        const own = i.rows?.[r.id], p = of(r.id), d = p ? valueDef(p.id)! : v, y = p ? or(p.x, d) : x, side = own?.side ?? r.sides[0], rssi = of(r.id.replace('vfr', 'rssi')), rd = rssi && valueDef(rssi.id)
        const m = p ? p.measured : i.measured, live = p ? p.x !== undefined : !!i.measured, extra = side === 'rssi' ? (rd ? withUnit('RSSI ', rd, or(rssi.x, rd), i.language) : undefined) : side === 'none' ? undefined : `${STAT_NAME[side]} ${formatValue(d, m ? m[side] ?? null : live || y === null ? null : statSample(d, y, side), i.language)}`
        return { name: own?.name || r.name, part: y === null ? 0 : p ? Math.min(1, Math.max(0, y / 100)) : part, text: withUnit('', d, y, i.language), color: tint(y, p ? p.rule : i.rule) ?? own?.color ?? C.ok, ...(extra ? { extra } : {}) }
      })
      out.push(...drawLink(g, rows))
    }
  } else if (line) {
    const mid = (3 + end) / 2, size = (end - 3) / 0.711, lv = fit(F, big, size, w * 0.55), nw = wide(F, big, lv)
    out.push(textItem(F, 14, mid, name, label, C.label, 'start', w - 34 - nw), textItem(F, w - 12, mid, big, size, color, 'end', w * 0.55))
  } else if (low) {
    const tail = /[,gjpqy]/.test(big) ? 0.2 : 0
    // Wenig Höhe: die Zahl nutzt alles zwischen Titel und Balken
    const top = label ? base + 3 : 3, spare = bar ? 2 : foot ? foot * 0.37 - 3 : 3.5
    // Ein Komma oder g/p reicht unter die Grundlinie: dort darf es weder den Balken noch die Zeile mit Min/Max/Ø berühren
    const want = Math.min(64, (end - top) / 0.74, (end - top + spare) / (0.74 + tail)), s = fit(F, big, want, w - 34)
    out.push(textItem(F, w - 12, Math.max(top + cap(s) / 2, end - Math.max(0, s * tail - spare) - cap(s) / 2), big, want, color, 'end', w - 34))
  } else {
    const top = label ? base + 4 : 3, room = h - top - (bar ? bh + 12 : foot ? Math.max(0, 7 - foot * 0.37) : 4)
    out.push(textItem(F, w - 12, top + room / 2, big, Math.min(room * 0.86, 64), color, 'end', w - 34))
  }
  if (bar) { const y = h - bh - (low ? 3 : 9), r = low ? 2 : 3; out.push({ t: 'rect', x: 14, y, w: w - 26, h: bh, r, fill: C.track }); if (part > 0) out.push({ t: 'rect', x: 14, y, w: (w - 26) * part, h: bh, r, fill: color }) }
  return out
}
/** Wert mit Einheit; ohne Wert nur der Strich */
function withUnit(before: string, d: ValueDef, y: number | null, language: Language): string { return y === null ? before + NO_VALUE : `${before}${formatValue(d, y, language)} ${unitText(d, language)}` }
