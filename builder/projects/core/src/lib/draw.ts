import { footStats, forModels, linkRows, rangeOf, rowHidden, tileName, valueDef } from './catalog'
import { COLORS, readable } from './colors'
import { drawBattery, drawCells, drawCylinders, drawLink, drawTank, type LinkRow } from './gauges'
import type { AlarmRule, AlarmStep, Language, ModelType, Palette, Photo, Stat, Tile, ValueDef, ViewKind, TilePart } from './types'

/** Zeichnung einer Kachel als reine Daten. Die Oberfläche setzt sie in SVG um, ohne HTML-Text einzufügen. */
export type DrawItem =
  | { readonly t: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly r: number; readonly fill: string; readonly opacity?: number }
  | { readonly t: 'path'; readonly d: string; readonly stroke: string; readonly width: number }
  | { readonly t: 'image'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly data: string; readonly whole: boolean }
  | { readonly t: 'text'; readonly x: number; readonly y: number; readonly text: string; readonly size: number; readonly fill: string; readonly anchor: 'start' | 'middle' | 'end'; readonly max: number }

/** Einheit in der Sprache der Oberfläche */
export function unitText(v: ValueDef, language: Language): string { return language === 'en' && v.unit === 'U/min' ? 'rpm' : v.unit }
export function formatValue(v: ValueDef, x: number, language: Language): string {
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
const arc = (cx: number, cy: number, r: number, from: number, to: number) => {
  const p = (a: number) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`
  return `M ${p(from)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 ${to - from > Math.PI ? 1 : 0} 1 ${p(to)}`
}
/** Schriftgrösse, mit der ein Text in die Breite passt (mittlere Zeichenbreite 0,56) */
const fit = (text: string, size: number, width: number) => Math.min(size, width / Math.max(1, text.length * 0.56))

export interface DrawInput { readonly value: ValueDef; readonly view: ViewKind; readonly w: number; readonly h: number; readonly x: number; readonly models: readonly ModelType[]; readonly rule?: AlarmRule; readonly language: Language; readonly cylinders?: number; readonly cells?: number; readonly off?: Tile['off']; /** Plätze der Zellenanzeige, wenn mehr als Zellen */ readonly slots?: number;
  /** Weitere Werte einer Anzeige (siehe partsOf) mit Regel, ohne Angabe der Beispielwert */
  readonly parts?: readonly { readonly id: string; readonly x?: number; readonly measured?: Readonly<Record<Stat, number>>; readonly rule?: AlarmRule }[]; readonly rows?: Tile['rows'];
  readonly hideTitle?: boolean; readonly hideMark?: boolean; readonly stats?: readonly Stat[]; readonly colors?: Palette; readonly color?: string
  readonly title?: string; readonly photo?: Photo; readonly whole?: boolean; readonly clear?: boolean
  /** Nur im Simulator: Verlauf für die Kurve und gemessene Min/Max/Ø */
  readonly history?: readonly number[]; readonly measured?: Readonly<Record<Stat, number>> }

const STAT_NAME: Readonly<Record<Stat, string>> = { min: 'Min', max: 'Max', avg: 'Ø' }
/** Beispielwerte der Vorschau; auf der Funke kommen sie aus dem Flug */
const statSample = (v: ValueDef, x: number, s: Stat) => { const y = x * { min: 0.88, max: 1.12, avg: 0.97 }[s]; return v.unit === '%' ? Math.min(100, y) : y }

/** Zeilen der Empfangsanzeige ohne Angabe der Ausrüstung */
const LINK_PARTS = [{ id: 'vfr24' }, { id: 'rssi24' }]
export function drawTile(i: DrawInput): DrawItem[] {
  // Fuss mit Min/Max/Ø: die Anzeige selbst bekommt die Höhe darüber
  const stats = footStats(i), has = (p: TilePart) => !i.off?.includes(p), multi = i.view === 'cells' || i.view === 'cylinders', diff = multi && has('diff') && (stats.length > 0 || i.h > 96)
  // In sehr niedrigen Kacheln bliebe neben Titel und Fuss nichts für die Zahl: dann geht die Zahl vor
  const tight = !multi && i.h < (i.hideTitle ? 30 : 38), foot = !tight && (stats.length || diff) ? Math.min(18, Math.max(13, i.h * (multi ? 0.1 : 0.15))) : 0
  const C = i.colors ?? COLORS, v = forModels(i.value, i.models), { w, x } = i, h = i.h - foot
  const gone = (id: string) => i.view === 'link' && rowHidden(i.rows, (i.parts ?? LINK_PARTS).map((p) => p.id), id)
  const hit = gone('main') ? null : levelColor(x, i.rule, C), drawn = !['number', 'ring', 'bar', 'curve', 'status'].includes(i.view), color = hit ?? i.color ?? (drawn ? C.ok : C.value), mark = hit ?? C.ok
  // Anzeigen mit mehreren Werten: der Strich am Rand zeigt den schlimmsten
  const inner = ['cells', 'link'].includes(i.view) ? (i.parts ?? []).filter((p) => p.x !== undefined && !gone(p.id) && levelColor(p.x, p.rule, C)).sort((a, b) => Number(levelOf(b.x!, b.rule) === 'alarm') - Number(levelOf(a.x!, a.rule) === 'alarm'))[0] : undefined
  const edge = inner && (!hit || levelOf(x, i.rule) !== 'alarm') ? levelColor(inner.x!, inner.rule, C)! : mark
  const state = v.states?.find((s) => s.value === x)
  const [lo, hi] = rangeOf(v, i.models), part = Math.min(1, Math.max(0, (x - lo) / (hi - lo)))
  const low = h < (i.view === 'bar' ? 64 : 44), name = i.title || tileName(v, i.view)[i.language], label = i.hideTitle ? 0 : low ? Math.max(8, h * 0.25) : Math.min(17, Math.max(11, h * 0.17))
  const out: DrawItem[] = [{ t: 'rect', x: 0, y: 0, w, h: i.h, r: 6, fill: C.tile }]
  // Hintergrundbild: abgedunkelt mit der Kachelfarbe, damit Zahl und Titel lesbar bleiben
  if (i.photo) out.push({ t: 'image', x: 0, y: 0, w, h: i.h, data: i.photo.data, whole: !!i.whole })
  if (i.photo && !i.clear) out.push({ t: 'rect', x: 0, y: 0, w, h: i.h, r: 6, fill: C.tile, opacity: 0.75 })
  const number = formatValue(v, x, i.language), unit = v.time ? '' : unitText(v, i.language), full = unit ? `${number} ${unit}` : number
  // Schmale Kachel: lieber die Zahl allein gross als mit Einheit unleserlich klein
  const big = full.length * 0.56 * 9 > w - 34 ? number : full
  const slim = i.view === 'cells' && !!label && fit(name, label, w * 0.62 - 26) < 10 // schmal: Wert unter dem Titel
  // Bei der Kurve steht der Wert oben rechts neben dem Titel: der Wert höchstens die Hälfte und nur so viel, dass der Titel lesbar bleibt
  const head = label || 14, valueSize = fit(full, head * 1.15, Math.min((w - 34) / 2, Math.max((w - 34) * 0.35, w - 34 - (label ? name.length * 0.56 * 9 : 0)))), room0 = i.view === 'curve' ? w - 34 - full.length * 0.56 * valueSize : i.view === 'cells' && !slim ? w * 0.62 - 26 : w - 24
  const title = (anchor: 'start' | 'middle'): DrawItem => ({ t: 'text', x: anchor === 'start' ? 14 : w / 2, y: label + (low ? 2 : 6), text: name, size: fit(name, label, room0), fill: C.label, anchor, max: room0 })

  const cylinders = Math.min(5, Math.max(1, i.cylinders ?? 2)), one = Math.max(1, i.cells ?? 6), spread = [...Array(one).keys()].map((k) => (k === 2 % one ? 0 : [0.01, 0.02, 0.01, 0.01, 0.02, 0.01, 0][k % 7]))
  if (foot) {
    const apart = !diff ? [] : [i.view === 'cells' ? `Δ ${Math.max(...spread).toFixed(2).replace('.', i.language === 'de' ? ',' : '.')} V` : `Diff ${(cylinders - 1) * 4} °C`]
    const line = [...apart, ...stats.map((s) => `${STAT_NAME[s]} ${formatValue(v, i.measured?.[s] ?? statSample(v, x, s), i.language)}`)].join(' · ')
    out.push({ t: 'text', x: w / 2 + 3, y: i.h - 6, text: line, size: fit(line, foot * 0.86, w - 24), fill: C.label, anchor: 'middle', max: w - 24 })
  }
  if (i.view === 'ring') {
    // Aussenkante = r × 1,1; oben frei unter dem Titel, unten endet der Bogen bei r × 0,8
    const r = Math.min((w / 2 - 10) / 1.1, (h - label - 20) / 1.92), cy = label + 14 + r * 1.1, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25
    if (!i.hideMark) out.push({ t: 'rect', x: 10, y: 3, w: w - 20, h: 4, r: 2, fill: mark })
    if (label) out.push(title('middle'))
    out.push({ t: 'path', d: arc(w / 2, cy, r, a0, a1), stroke: C.track, width: r * 0.2 })
    if (part > 0.01) out.push({ t: 'path', d: arc(w / 2, cy, r, a0, a0 + (a1 - a0) * part), stroke: color, width: r * 0.2 })
    const s = fit(number, r * 0.62, r * 1.45)
    out.push({ t: 'text', x: w / 2, y: cy + s * 0.35, text: number, size: s, fill: C.text, anchor: 'middle', max: r * 1.5 })
    // Im kleinen Ring stünde die Einheit in der Zahl: dann bleibt sie weg
    const us = Math.max(10, r * 0.2); if (unit && s * (number.includes(',') ? 0.55 : 0.35) < r * 0.72 - us * 0.74) out.push({ t: 'text', x: w / 2, y: cy + r * 0.72, text: unit, size: us, fill: C.label, anchor: 'middle', max: r })
    return out
  }
  if (!i.hideMark) out.push({ t: 'rect', x: 4, y: 5, w: 4, h: Math.max(0, i.h - 10), r: 2, fill: edge })
  if (label) out.push(title('start'))
  if (i.view === 'status') {
    const s0 = state?.name[i.language] ?? '–', s = fit(s0, h * 0.34, w - 30)
    out.push({ t: 'text', x: w / 2, y: (h + label) / 2 + s * 0.42, text: s0, size: s, fill: state ? readable(state.color, C.tile) : C.text, anchor: 'middle', max: w - 24 })
  } else if (i.view === 'curve') {
    const top = head + 16, bottom = h - 12, n = 40
    const H = i.history, min = H ? Math.min(...H) : 0, max = H ? Math.max(...H) : 1
    const wave = (k: number) => (H ? (max > min ? (H[Math.round((k / n) * (H.length - 1))] - min) / (max - min) : 0.5) : 0.45 + 0.28 * Math.sin(k / 4.2) + 0.12 * Math.sin(k / 1.7))
    const d = [...Array(n + 1).keys()].map((k) => `${k ? 'L' : 'M'} ${(16 + ((w - 30) * k) / n).toFixed(1)} ${(bottom - (bottom - top) * wave(k)).toFixed(1)}`).join(' ')
    out.push({ t: 'path', d, stroke: color, width: 2.5 }, { t: 'text', x: w - 12, y: head + 8, text: full, size: valueSize, fill: color, anchor: 'end', max: w / 2 })
  } else if (drawn) {
    const g = { w, h, top: label ? label + (low ? 2 : 6) : 0, part, full, color, ink: readable(color, C.tile), C, language: i.language }, state = (y: number, r?: AlarmRule) => levelColor(y, r, C) ?? i.color ?? C.ok
    if (i.view === 'battery' || i.view === 'segments') out.push(...drawBattery(g, i.view === 'segments'))
    else if (i.view === 'tank') {
      const ml = i.parts?.[0], m = ml && valueDef(ml.id), marks = !i.rule?.below ? [] : i.rule.warns.length ? i.rule.warns.map((s) => ({ at: s.at, color: s.color ?? C.warn })) : i.rule.alarm ? [{ at: i.rule.alarm.at, color: i.rule.alarm.color ?? C.alarm }] : []
      out.push(...drawTank(g, marks.map((m) => ({ part: (m.at - lo) / (hi - lo), color: m.color })), m && has('amount') ? `${formatValue(m, ml!.x ?? m.sample, i.language)} ${m.unit}` : undefined))
    } else if (i.view === 'cells') {
      // Einzelne Zellen gibt es erst auf der Funke; hier weichen sie wie bei einem gesunden Akku leicht ab
      const pack = !v.id.startsWith('cell'), u = pack ? i.parts?.[0]?.x ?? x / one : x, [a, b] = [3, 4.2]
      out.push(...drawCells({ ...g, stacked: slim, has }, spread.map((s) => u + s).map((y) => ({ u: y, part: Math.min(1, Math.max(0, (y - a) / (b - a))), color: state(y, pack ? i.parts?.[0]?.rule : i.rule) })), i.slots))
    } else if (i.view === 'cylinders') {
      const top = i.measured?.max ?? x * 1.06, share = (y: number) => Math.min(1, Math.max(0, (y - lo) / (hi - lo)))
      out.push(...drawCylinders(g, [...Array(cylinders).keys()].map((k) => { const y = x - k * 4, c = state(y, i.rule); return { x: y, part: share(y), max: stats.includes('max') ? share(top - k * 4) : null, color: c, ink: readable(c, C.tile) } }), has))
    } else {
      type Part = NonNullable<DrawInput['parts']>[number]
      const known: readonly Part[] = i.parts ?? LINK_PARTS, of = (id: string) => known.find((p) => p.id === id)
      const rows = linkRows(v, known.map((p) => p.id), i.language).filter((r) => !gone(r.id)).map((r): LinkRow => {
        const own = i.rows?.[r.id], p = of(r.id), d = p ? valueDef(p.id)! : v, y = p ? p.x ?? d.sample : x, side = own?.side ?? r.sides[0], rssi = of(r.id.replace('vfr', 'rssi')), rd = rssi && valueDef(rssi.id)
        const m = p ? p.measured : i.measured, extra = side === 'rssi' ? (rd ? `RSSI ${formatValue(rd, rssi.x ?? rd.sample, i.language)} ${rd.unit}` : undefined) : side === 'none' ? undefined : `${STAT_NAME[side]} ${formatValue(d, m?.[side] ?? statSample(d, y, side), i.language)}`
        return { name: own?.name || r.name, part: p ? Math.min(1, Math.max(0, y / 100)) : part, text: `${formatValue(d, y, i.language)} ${d.unit}`, color: levelColor(y, p ? p.rule : i.rule, C) ?? own?.color ?? C.ok, ...(extra ? { extra } : {}) }
      })
      out.push(...drawLink(g, rows))
    }
  } else if (low) {
    const tail = /[,gjpqy]/.test(big) ? 0.2 : 0
    // Wenig Höhe: die Zahl nutzt alles zwischen Titel und Balken (Ziffern sind rund 0,74 der Schriftgrösse hoch)
    const bar = i.view === 'bar', bh = bar ? Math.max(4, h * 0.14) : 0, base = h - 4 - (bar ? bh + 3 : 0), top = label ? label + 5 : 3, spare = bar ? 2 : foot ? foot * 0.37 - 3 : 3.5
    // Ein Komma oder g/p reicht unter die Grundlinie: dort darf es weder den Balken noch die Zeile mit Min/Max/Ø berühren
    const s = fit(big, Math.min(64, (base - top) / 0.74, (base - top + spare) / (0.74 + tail)), w - 34)
    out.push({ t: 'text', x: w - 12, y: base - Math.max(0, s * tail - spare), text: big, size: s, fill: color, anchor: 'end', max: w - 28 })
    if (bar) out.push({ t: 'rect', x: 14, y: h - bh - 3, w: w - 26, h: bh, r: 2, fill: C.track }, { t: 'rect', x: 14, y: h - bh - 3, w: (w - 26) * part, h: bh, r: 2, fill: color })
  } else {
    const bar = i.view === 'bar', bh = bar ? Math.max(10, h * 0.2) : 0, top = label ? label + 10 : 3, room = h - top - (bar ? bh + 12 : foot ? Math.max(0, 7 - foot * 0.37) : 4)
    const s = fit(big, Math.min(room * 0.86, 64), w - 34)
    out.push({ t: 'text', x: w - 12, y: top + room / 2 + s * 0.36, text: big, size: s, fill: color, anchor: 'end', max: w - 28 })
    if (bar) out.push({ t: 'rect', x: 14, y: h - bh - 9, w: w - 26, h: bh, r: 3, fill: C.track }, { t: 'rect', x: 14, y: h - bh - 9, w: (w - 26) * part, h: bh, r: 3, fill: color })
  }
  return out
}
