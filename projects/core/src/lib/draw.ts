import { isPlainButton, footStats, forModels, limitAt, linkRows, rangeOf, resetOf, rowHidden, tileName, valueDef } from './catalog'
import { COLORS, readable } from './colors'
import { ALIGNS } from './text'
import { LIST_COLS, colLabel, colShort, colName, flightCols, flightsWide, sampleFlights } from './flights'
import { FONT, fit, textItem, textWidth, wide, type FontSet } from './fonts'
import { drawBattery, drawCells, drawCylinders, drawLink, drawTank, type GaugeInput, type LinkRow } from './gauges'
import type { Align, Area, AlarmRule, AlarmStep, FlightCol, FlightRow, Language, ModelType, Palette, Photo, Stat, Tile, ValueDef, ViewKind, TilePart } from './types'

/** Zeichnung einer Kachel als reine Daten. Die Oberfläche setzt sie in SVG um, ohne HTML-Text einzufügen. */
export type DrawItem =
  | { readonly t: 'rect'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly r: number; readonly fill: string; readonly opacity?: number }
  /** Ringstück; Winkel im Bogenmass, 0 = rechts, im Uhrzeigersinn. `r` ist die Mitte des Strichs. */
  | { readonly t: 'arc'; readonly x: number; readonly y: number; readonly r: number; readonly from: number; readonly to: number; readonly stroke: string; readonly width: number }
  | { readonly t: 'line'; readonly points: readonly (readonly [number, number])[]; readonly stroke: string; readonly width: number }
  | { readonly t: 'image'; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly data: string; readonly whole: boolean; /** Lage des ganzen Bilds bei gewähltem Ausschnitt; gezeigt wird nur, was in x, y, w, h liegt */ readonly box?: Area }
  | { readonly t: 'text'; readonly x: number; readonly y: number; readonly text: string; readonly size: number; readonly fill: string; readonly anchor: 'start' | 'middle' | 'end'; readonly max: number; /** Stufe der Ethos-Schrift, 0 = FONT_XXS */ readonly font: number; /** Breite auf der Funke */ readonly width: number; /** Der Text musste gekürzt werden */ readonly cut?: true }

/** Einheit in der Sprache der Oberfläche */
export function unitText(v: ValueDef, language: Language): string { return language === 'en' && v.unit === 'U/min' ? 'rpm' : v.unit }
const COMPASS = { de: ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] } as const
export function formatValue(v: ValueDef, x: number | null, language: Language): string {
  if (x === null) return NO_VALUE
  if (v.time) { const y = v.id === 'stopwatch' ? Math.round(x) : Math.max(0, Math.round(x)), s = Math.abs(y); return `${y < 0 ? '-' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
  if (v.compass) { const g = ((Math.round(x) % 360) + 360) % 360; return `${g}° ${COMPASS[language][Math.round(g / 45) % 8]}` }
  const f = x.toFixed(v.decimals), s = /^-[0.]+$/.test(f) ? f.slice(1) : f // nie «-0»
  return language === 'de' ? s.replace('.', ',') : s
}
const reached = (x: number, rule: AlarmRule, s: AlarmStep | null) => { if (!s) return false; const y = limitAt(rule.value, x), g = limitAt(rule.value, s.at); return rule.below ? y < g : y > g }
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
export interface DrawInput { readonly value: ValueDef; readonly view: ViewKind; readonly w: number; readonly h: number; /** null = kein Wert, etwa ohne Sensor */ readonly x: number | null; readonly models: readonly ModelType[]; readonly rule?: AlarmRule; readonly language: Language; readonly cylinders?: number; readonly cells?: number; readonly off?: Tile['off']; /** Fuss und Kopf der Zellensäulen in Volt */ readonly scale?: readonly [number, number]; /** Plätze der Zellenanzeige, wenn mehr als Zellen */ readonly slots?: number;
  /** Weitere Werte einer Anzeige (siehe partsOf) mit Regel, ohne Angabe der Beispielwert */
  readonly parts?: readonly { readonly id: string; readonly x?: number | null; readonly measured?: Measured; readonly rule?: AlarmRule }[]; readonly rows?: Tile['rows'];
  readonly hideTitle?: boolean; readonly hideMark?: boolean; readonly titleAlign?: Align; readonly valueAlign?: Align; readonly stats?: readonly Stat[]; readonly colors?: Palette; readonly color?: string
  readonly title?: string; readonly photo?: Photo; readonly whole?: boolean; readonly clear?: boolean
  /** Nur im Simulator: Verlauf für die Kurve und gemessene Min/Max/Ø */
  readonly history?: readonly number[]; readonly measured?: Measured; /** Text der ECU statt des Zustandsnamens */ readonly text?: string
  /** Gemessene Einzelwerte der Zellen oder Zylinder; fehlt die Angabe, gelten Beispiele */ readonly list?: readonly number[]
  /** Spalten der Flugliste und ihre Flüge, ohne Angabe Beispiele */ readonly cols?: readonly FlightCol[]; readonly flights?: readonly FlightRow[]; /** Stand der Flugliste: erste Zeile, gewählter und laufender Flug (Nummer), Knopf «Zurück» */ readonly shown?: { readonly from?: number; readonly pick?: number; readonly running?: number }; readonly back?: boolean
  /** Schriften des Senders */ readonly fonts?: FontSet }

/** Gewählte Min/Max/Ø, die in dieser Kachel keinen Platz haben */
export function missingStats(i: DrawInput): readonly Stat[] { const all = drawTile(i).map((x) => (x.t === 'text' ? x.text : '')); return footStats(i).filter((s) => !all.some((x) => x.includes(`${STAT_NAME[s]} `))) }
/** Ausrichtungen für Titel oder Wert dieser Kachel, null = hier lässt sich nichts verschieben (Zahl im Ring, Titel neben der Zahl) */
export function alignOf(i: DrawInput, what: 'titleAlign' | 'valueAlign'): Align | null {
  const look = (a?: Align) => JSON.stringify(drawTile({ ...i, [what]: a })), [left, center, right] = ALIGNS.map(look), now = look(i[what])
  return left === right ? null : now === left ? 'left' : now === center ? 'center' : 'right'
}
const STAT_NAME: Readonly<Record<Stat, string>> = { min: 'Min', max: 'Max', avg: 'Ø' }
/** Beispielwerte der Vorschau; auf der Funke kommen sie aus dem Flug */
const statSample = (v: ValueDef, x: number, s: Stat) => { const y = x * { min: 0.88, max: 1.12, avg: 0.97 }[s]; return v.unit === '%' ? Math.min(100, y) : y }

/** Zeilen der Empfangsanzeige ohne Angabe der Ausrüstung */
const LINK_PARTS = [{ id: 'vfr24' }, { id: 'rssi24' }]
export function drawTile(i: DrawInput): DrawItem[] {
  const F = i.fonts ?? FONT, tiny = F[0].em
  if (i.view === 'list' && flightsWide(i.w, i.h)) return drawFlightPage(F, i.colors ?? COLORS, i, i.w, i.h)
  // Fuss mit Min/Max/Ø: die Anzeige selbst bekommt die Höhe darüber
  const stats = footStats(i), has = (p: TilePart) => !i.off?.includes(p), multi = i.view === 'cells' || i.view === 'cylinders', diff = multi && has('diff') && (stats.length > 0 || i.h > 96)
  // In sehr niedrigen Kacheln bliebe neben Titel und Fuss nichts für die Zahl: dann geht die Zahl vor
  const tight = !multi && i.h < (i.hideTitle ? 30 : 38), row = !tight && (stats.length || diff) ? Math.min(18, Math.max(tiny, i.h * (multi ? 0.1 : 0.15))) : 0
  const C = i.colors ?? COLORS, v = forModels(i.value, i.models), { w, x } = i
  // Zwei Zeilen, wenn eine zu schmal ist. Entschieden wird am Messbereich, damit nichts springt, wenn sich die Werte ändern
  const [low0, high0] = rangeOf(v, i.models), widest = stats.map((s) => { const t = (y: number) => `${STAT_NAME[s]} ${formatValue(v, y, i.language)}`; return textWidth(F, t(low0), 0) > textWidth(F, t(high0), 0) ? t(low0) : t(high0) }).join('  ')
  const two = row > 0 && !multi && stats.length > 1 && i.h - 2 * row >= (i.view === 'ring' ? 64 : i.view === 'column' ? 84 : 40) && textWidth(F, widest, 0) > w - 24, foot = two ? 2 * row : row, h = i.h - foot
  const gone = (id: string) => i.view === 'link' && rowHidden(i.rows, (i.parts ?? LINK_PARTS).map((p) => p.id), id)
  const tint = (y: number | null, r?: AlarmRule) => (y === null ? null : levelColor(y, r, C)), stage = (y: number | null, r?: AlarmRule) => (y === null ? 'ok' : levelOf(y, r))
  const hit = gone('main') ? null : tint(x, i.rule), drawn = !['number', 'ring', 'bar', 'column', 'curve', 'status', 'button', 'list'].includes(i.view), color = x === null ? C.label : hit ?? i.color ?? (drawn ? C.ok : C.value), mark = hit ?? C.ok
  // Anzeigen mit mehreren Werten: der Strich am Rand zeigt den schlimmsten
  const inner = ['cells', 'link'].includes(i.view) ? (i.parts ?? []).filter((p) => p.x !== undefined && !gone(p.id) && tint(p.x, p.rule)).sort((a, b) => Number(stage(b.x!, b.rule) === 'alarm') - Number(stage(a.x!, a.rule) === 'alarm'))[0] : undefined
  const edge = inner && (!hit || stage(x, i.rule) !== 'alarm') ? tint(inner.x!, inner.rule)! : mark
  const state = v.states?.find((s) => s.value === x)
  const [lo, hi] = rangeOf(v, i.models), share = (y: number | null) => (y === null ? 0 : Math.min(1, Math.max(0, (y - lo) / (hi - lo)))), part = share(x)
  // Senkrechter Balken: rechts neben der Zahl, in schmalen Kacheln in der Mitte mit der Zahl darunter
  const col = i.view === 'column', tower = col && (w < 130 || w < h * 0.9), cb = !col ? 0 : tower ? Math.min(60, Math.max(12, w * 0.45)) : Math.min(44, Math.max(14, w * 0.16), Math.max(8, (h - 16) * 0.6)), side = col && !tower ? cb + 10 : 0
  const low = !col && h < (i.view === 'bar' ? 64 : 44), name = i.title || tileName(v, i.view)[i.language], label = i.hideTitle ? 0 : fit(F, name, low ? h * 0.25 : Math.min(17, Math.max(11, h * 0.17)))
  const out: DrawItem[] = [{ t: 'rect', x: 0, y: 0, w, h: i.h, r: 6, fill: C.tile }]
  // Hintergrundbild: abgedunkelt mit der Kachelfarbe, damit Zahl und Titel lesbar bleiben
  if (i.photo) out.push({ t: 'image', x: 0, y: 0, w, h: i.h, data: i.photo.data, whole: !!i.whole })
  if (i.photo && !i.clear) out.push({ t: 'rect', x: 0, y: 0, w, h: i.h, r: 6, fill: C.tile, opacity: 0.75 })
  const number = formatValue(v, x, i.language), unit = v.time || x === null ? '' : unitText(v, i.language), full = unit ? `${number} ${unit}` : number
  // Schmale Kachel: lieber die Zahl allein gross als mit Einheit zu klein
  const big = textWidth(F, full, 0) > (tower ? w - 22 : (w - 34 - side) * (i.view === 'curve' && label ? 0.5 : 1)) ? number : full
  const slim = i.view === 'cells' && !!label && textWidth(F, name, 0) > w * 0.62 - 26 // schmal: Wert unter dem Titel
  // Bei der Kurve steht der Wert oben rechts neben dem Titel: der Wert höchstens die Hälfte und nur so viel, dass der Titel lesbar bleibt
  // Flacher Knopf rechts neben der Zahl: in schmalen Kacheln gibt er so viel Platz ab, dass die Zahl ganz daneben passt
  const pushW = i.view === 'button' ? Math.max(18, Math.min(w * 0.42, 110, w - 34 - Math.max(textWidth(F, big, 0), textWidth(F, formatValue(v, rangeOf(v, i.models)[1], i.language), 0)))) : 0
  const head = label || 14, valueSize = fit(F, big, head * 1.15, Math.min((w - 34) / 2, Math.max((w - 34) * 0.35, w - 40 - (label ? textWidth(F, name, 0) : 0)))), room0 = i.view === 'curve' ? w - 32 - wide(F, big, valueSize) : i.view === 'cells' && !slim ? w * 0.62 - 26 : i.view === 'button' && h < 78 && has('value') ? w - 34 - pushW : w - 24 - side
  const cap = (size: number) => size * 0.711, base = label + (low ? 2 : 6)
  // Links ab 14, rechts bis 12 vor dem Rand oder der Säule
  const put = (a: Align): readonly [number, 'start' | 'middle' | 'end'] => (a === 'left' ? [14, 'start'] : a === 'center' ? [(w - side) / 2, 'middle'] : [w - 12 - side, 'end'])
  // Steht der Wert auf der Höhe des Titels, bleibt der Titel links
  const beside = i.view === 'curve' || i.view === 'cells' || i.view === 'list' || (i.view === 'button' && h < 78 && has('value'))
  const title = (usual: Align): DrawItem => { const [tx, anchor] = put(beside ? usual : i.titleAlign ?? usual); return textItem(F, tx, base - cap(label) / 2, name, label, C.label, anchor, room0) }

  const cylinders = Math.min(5, Math.max(1, i.cylinders ?? 2)), one = Math.max(1, i.cells ?? 6)
  // Einzelne Zellen und Zylinder gibt es erst auf der Funke; hier weichen sie wie bei einem gesunden Antrieb leicht ab
  const each = i.list ?? (x === null || !multi ? [] : i.view === 'cylinders' ? [...Array(cylinders).keys()].map((k) => x - k * 4) : [...Array(one).keys()].map((k) => (v.id.startsWith('cell') ? x : i.parts?.[0]?.x ?? x / one) + (k === 2 % one ? 0 : [0.01, 0.02, 0.01, 0.01, 0.02, 0.01, 0][k % 7])))
  if (foot) {
    const spread = each.length ? Math.max(...each) - Math.min(...each) : 0
    const apart = !diff || each.length < 2 ? [] : [i.view === 'cells' ? `Δ ${spread.toFixed(2).replace('.', i.language === 'de' ? ',' : '.')} V` : `Diff ${Math.round(spread)} °C`]
    const line = [...apart, ...stats.map((s) => `${STAT_NAME[s]} ${formatValue(v, i.measured ? i.measured[s] ?? null : x === null ? null : statSample(v, x, s), i.language)}`)]
    // Was nicht mehr hineinpasst, fällt von hinten weg
    const room = w - 14 // von 10 bis w - 4: sonst fällt «Max» weg, sobald das Min ein Minus bekommt
    const write = (part: string[], up: number) => {
      while (part.length && textWidth(F, part.join('  '), 0) > room) part.pop()
      const size = row * 0.86, all = part.join('  '); if (all) out.push(textItem(F, w / 2 + 3, i.h - 6 - up - cap(fit(F, all, size, room)) / 2, all, size, C.label, 'middle', room))
    }
    const half = two ? Math.ceil(line.length / 2) : 0; if (two) write(line.slice(0, half), row); write(line.slice(half), 0)
  }
  if (i.view === 'ring') {
    // Aussenkante = r × 1,1; oben frei unter dem Titel, unten endet der Bogen bei r × 0,8
    const r = Math.max(4, Math.min((w / 2 - 10) / 1.1, (h - label - 20) / 1.92)), cy = label + 14 + r * 1.1, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25
    if (!i.hideMark) out.push({ t: 'rect', x: 10, y: 3, w: w - 20, h: 4, r: 2, fill: mark })
    if (label) out.push(title('center'))
    // Mini-Ring, in den auch die kleinste Schrift nicht passt: nur die Zahl. Entschieden am Messbereich, damit nichts springt
    if (Math.max(...[number, formatValue(v, low0, i.language), formatValue(v, high0, i.language)].map((t) => textWidth(F, t, 0))) > r * 1.7) { out.push(textItem(F, w / 2, (label + 10 + h) / 2, big, Math.min(28, (h - label - 14) * 0.6), color, 'middle', w - 20)); return out }
    out.push({ t: 'arc', x: w / 2, y: cy, r, from: a0, to: a1, stroke: C.track, width: r * 0.2 })
    if (part > 0.01) out.push({ t: 'arc', x: w / 2, y: cy, r, from: a0, to: a0 + (a1 - a0) * part, stroke: color, width: r * 0.2 })
    // Passt die kleinste Schrift nicht in die übliche Breite, darf sie bis nahe an den Bogen: nie abgeschnitten
    const room = textWidth(F, number, 0) > r * 1.45 ? r * 1.7 : r * 1.45, s = fit(F, number, r * 0.62, room)
    out.push(textItem(F, w / 2, cy, number, r * 0.62, x === null ? C.label : C.text, 'middle', room))
    // Im kleinen Ring stünde die Einheit in der Zahl: dann bleibt sie weg
    const us = unit ? cap(fit(F, unit, Math.max(10, r * 0.2))) : 0; if (unit && s * (number.includes(',') ? 0.55 : 0.4) < r * 0.72 - us - 1.5 && textWidth(F, unit, 0) <= r) out.push(textItem(F, w / 2, cy + r * 0.72 - us / 2, unit, Math.max(10, r * 0.2), C.label, 'middle', r))
    return out
  }
  if (!i.hideMark && !isPlainButton(i)) out.push({ t: 'rect', x: 4, y: 5, w: 4, h: Math.max(0, i.h - 10), r: 2, fill: edge })
  const bar = i.view === 'bar', plain = i.view === 'number' || bar, bh = !bar ? 0 : low ? Math.max(4, h * 0.14) : Math.max(10, h * 0.2)
  // Sehr niedrig: Titel und Zahl nebeneinander
  const end = h - 4 - (bar ? bh + 3 : 0), line = plain && low && !!label && end - base - 3 < cap(tiny)
  if (label && !line) out.push(title(tower ? 'center' : 'left'))
  if (i.view === 'list') { out.push(...drawFlights(F, C, i, w, h, label ? base : 0, label ? wide(F, name, label) : 0)); return out }
  if (i.view === 'button') {
    // Knopf unter der Zahl, in niedrigen Kacheln rechts daneben. Antippen lässt sich die ganze Kachel.
    // Nur der Knopf, ohne Zahl: er füllt die Kachel
    if (!has('value')) {
      const y = label ? base + 5 : 7, bh = h - y - 7
      out.push({ t: 'rect', x: 8, y, w: w - 16, h: bh, r: 6, fill: C.track }, textItem(F, w / 2, y + bh / 2, ONLY_TEXT[resetOf(v.id) ?? 'mah'][i.language], Math.min(30, bh * 0.5), C.text, 'middle', w - 22))
      return out
    }
    const tall = h >= 78, bw = tall ? w - 26 : pushW, bh = tall ? Math.max(20, Math.min(40, h * 0.3)) : h - 14, bx = w - 12 - bw, by = tall ? h - bh - 8 : 7
    const what = resetOf(v.id) ?? 'mah', act = [RESET_TEXT[what][i.language], ...RESET_SHORT[what === 'tank' || what === 'time' ? what : 'zero'].map((t) => t[i.language])].reduce((t, k) => (textWidth(F, t, 0) > bw - (tall ? 12 : 6) ? k : t)), top = label ? base + 4 : 3, room = (tall ? by : h) - top - 4
    const [vx, va] = put(tall ? i.valueAlign ?? 'right' : 'left')
    out.push(textItem(F, vx, top + room / 2, big, Math.min(room * 0.86, 64), color, va, tall ? w - 34 : bx - 22))
    out.push({ t: 'rect', x: bx, y: by, w: bw, h: bh, r: 6, fill: C.track }, textItem(F, bx + bw / 2, by + bh / 2, act, Math.min(24, bh * 0.6), C.text, 'middle', bw - (tall ? 12 : 6)))
    return out
  }
  if (i.view === 'status') {
    const [vx, va] = put(i.valueAlign ?? 'center')
    const s0 = i.text ?? state?.name[i.language] ?? NO_VALUE
    const mid = label ? (h + label + 4) / 2 : h / 2, ink = state ? readable(state.color, C.tile) : C.label, two = v.id === 'position' && state ? s0.split('|') : null
    // Position: Breite und Länge untereinander, in niedrigen Kacheln nebeneinander
    if (two) {
      const free = h - 8 - (label ? label + 6 : 0)
      if (free < 2.1 * tiny) out.push(textItem(F, vx, mid, two.join('  '), free, ink, va, w - 30))
      else { const want = Math.min(h * 0.34, free / 2.1), s = Math.min(...two.map((t) => fit(F, t, want, w - 30))); two.forEach((t, k) => out.push(textItem(F, vx, mid + s * (k ? 0.52 : -0.52), t, s, ink, va, w - 30))) }
    } else out.push(textItem(F, vx, mid, s0, h * 0.34, ink, va, w - 30))
  } else if (i.view === 'curve') {
    // Niedrige Kachel: knappere Ränder, damit die Kurve erkennbar bleibt. under = Unterkante der Zahl
    const tightCurve = h - head - 28 < 12, under = tightCurve && !label ? 3 + cap(valueSize) : head + 8
    const top = under + (tightCurve ? 4 : 8), bottom = Math.max(top + 4, h - (tightCurve ? 5 : 12)), n = 40, H = i.history, min = H ? Math.min(...H) : 0, max = H ? Math.max(...H) : 1
    const wave = (k: number) => (H ? (max > min ? (H[Math.round((k / n) * (H.length - 1))] - min) / (max - min) : 0.5) : 0.45 + 0.28 * Math.sin(k / 4.2) + 0.12 * Math.sin(k / 1.7))
    if (H ? H.length > 1 : x !== null) out.push({ t: 'line', points: [...Array(n + 1).keys()].map((k) => [16 + ((w - 30) * k) / n, bottom - (bottom - top) * wave(k)] as const), stroke: color, width: 2 })
    out.push(textItem(F, w - 12, under - cap(valueSize) / 2, big, head * 1.15, color, 'end', Math.max(wide(F, big, valueSize), 1)))
  } else if (drawn) {
    const g: GaugeInput = { F, w, h, top: label ? base : 0, part, full, color, ink: x === null ? C.label : readable(color, C.tile), C, language: i.language, align: i.valueAlign }, own = (y: number, r?: AlarmRule) => levelColor(y, r, C) ?? i.color ?? C.ok
    if (i.view === 'battery' || i.view === 'segments') out.push(...drawBattery(g, i.view === 'segments'))
    else if (i.view === 'tank') {
      const ml = i.parts?.[0], m = ml && valueDef(ml.id), marks = !i.rule?.below ? [] : i.rule.warns.length ? i.rule.warns.map((s) => ({ at: s.at, color: s.color ?? C.warn })) : i.rule.alarm ? [{ at: i.rule.alarm.at, color: i.rule.alarm.color ?? C.alarm }] : []
      const amount = m && (ml!.x === undefined ? m.sample : ml!.x)
      out.push(...drawTank(g, marks.map((m) => ({ part: (m.at - lo) / (hi - lo), color: m.color })), m && has('amount') && typeof amount === 'number' ? `${formatValue(m, amount, i.language)} ${m.unit}` : undefined))
    } else if (i.view === 'cells') {
      const pack = !v.id.startsWith('cell'), [a, b] = i.scale ?? [3, 4.2]
      out.push(...drawCells({ ...g, stacked: slim, has }, each.map((y) => ({ u: y, part: Math.min(1, Math.max(0, (y - a) / (b - a))), color: own(y, pack ? i.parts?.[0]?.rule : i.rule) })), i.slots))
    } else if (i.view === 'cylinders') {
      const top = x === null ? null : i.measured ? i.measured.max ?? null : x * 1.06
      out.push(...drawCylinders(g, (each.length ? each : [...Array(cylinders).keys()].map(() => null)).map((y, k) => { const c = y === null ? C.label : own(y, i.rule); return { x: y, part: share(y), max: stats.includes('max') && top !== null ? share(top - k * 4) : null, color: c, ink: readable(c, C.tile) } }), has, i.language === 'de' ? 'Z' : 'C'))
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
  } else if (tower) {
    const want = Math.min(36, Math.max(tiny, h * 0.16)), s = cap(fit(F, big, want, w - 22)), top = label ? base + 6 : 10, tall = Math.max(4, h - 16 - s - top), cb1 = Math.min(cb, Math.max(3, tall * 0.6)) // nie breiter als hoch
    out.push(textItem(F, w / 2, h - 8 - s / 2, big, want, color, 'middle', w - 22), { t: 'rect', x: w / 2 - cb1 / 2, y: top, w: cb1, h: tall, r: 3, fill: C.track })
    if (part > 0) out.push({ t: 'rect', x: w / 2 - cb1 / 2, y: top + tall * (1 - part), w: cb1, h: tall * part, r: 3, fill: color })
  } else if (low) {
    const tail = /[,gjpqy]/.test(big) ? 0.2 : 0
    // Wenig Höhe: die Zahl nutzt alles zwischen Titel und Balken
    const top = label ? base + 3 : 3, spare = bar ? 2 : foot ? row * 0.37 - 3 : 3.5
    // Ein Komma oder g/p reicht unter die Grundlinie: dort darf es weder den Balken noch die Zeile mit Min/Max/Ø berühren
    const want = Math.min(64, (end - top) / 0.74, (end - top + spare) / (0.74 + tail)), s = fit(F, big, want, w - 34)
    const [vx, va] = put(i.valueAlign ?? 'right')
    out.push(textItem(F, vx, Math.max(top + cap(s) / 2, end - Math.max(0, s * tail - spare) - cap(s) / 2), big, want, color, va, w - 34))
  } else {
    const top = label ? base + 4 : 3, room = h - top - (bar ? bh + 12 : foot ? Math.max(0, 7 - row * 0.37) : 4)
    const [vx, va] = put(i.valueAlign ?? 'right')
    out.push(textItem(F, vx, top + room / 2, big, Math.min(room * 0.86, 64), color, va, w - 34 - side))
  }
  if (side) { const tall = Math.max(4, h - 16); out.push({ t: 'rect', x: w - 12 - cb, y: 8, w: cb, h: tall, r: 3, fill: C.track }); if (part > 0) out.push({ t: 'rect', x: w - 12 - cb, y: 8 + tall * (1 - part), w: cb, h: tall * part, r: 3, fill: color }) }
  if (bar) { const y = h - bh - (low ? 3 : 9), r = low ? 2 : 3; out.push({ t: 'rect', x: 14, y, w: w - 26, h: bh, r, fill: C.track }); if (part > 0) out.push({ t: 'rect', x: 14, y, w: (w - 26) * part, h: bh, r, fill: color }) }
  return out
}
/** Wert mit Einheit; ohne Wert nur der Strich */
function withUnit(before: string, d: ValueDef, y: number | null, language: Language): string { return y === null ? before + NO_VALUE : `${before}${formatValue(d, y, language)} ${unitText(d, language)}` }
/** Beschriftung des Knopfs, wenn die Kachel keine Zahl zeigt: dann sagt er selbst, was er zurücksetzt */
export const ONLY_TEXT = { mah: { de: 'mAh auf 0', en: 'Reset mAh' }, tank: { de: 'Tank voll', en: 'Tank full' }, starts: { de: 'Starts auf 0', en: 'Reset launches' }, time: { de: 'Arbeitszeit', en: 'Working time' }, pilot: { de: 'Startpunkt', en: 'Start point' }, trip: { de: 'Trip Reset', en: 'Reset trip' } } as const
/** Wird es auf dem Knopf eng, der längste Text, der ganz darauf passt */
const RESET_SHORT = { zero: [{ de: '0', en: '0' }], tank: [{ de: 'Voll', en: 'Full' }, { de: '+', en: '+' }], time: [{ de: 'Start', en: 'Start' }, { de: 'Go', en: 'Go' }] } as const
/** Beschriftung des Knopfs */
export const RESET_TEXT = { mah: { de: 'Auf 0', en: 'Reset' }, tank: { de: 'Tank voll', en: 'Tank full' }, starts: { de: 'Auf 0', en: 'Reset' }, time: { de: 'Start / Stopp', en: 'Start / stop' }, pilot: { de: 'Auf 0', en: 'Reset' }, trip: { de: 'Auf 0', en: 'Reset' } } as const
/** Flüge wie in den bestehenden Luas: links der gewählte Flug, rechts die Liste, unten die Knopfreihe. Gleich gerechnet in lua/luabuild/zeichnen.lua */
function drawFlightPage(F: FontSet, C: Palette, i: DrawInput, w: number, h: number): DrawItem[] {
  const de = i.language === 'de', out: DrawItem[] = [], cols = flightCols({ models: i.models }, i.cols), rows = i.flights ?? sampleFlights({ models: i.models }, cols), from = i.shown?.from ?? 0, running = i.shown?.running
  const rect = (x: number, y: number, b: number, hh: number, r: number, fill: string) => out.push({ t: 'rect', x, y, w: b, h: hh, r, fill }), text = (...a: Parameters<typeof textItem> extends [unknown, ...infer R] ? R : never) => out.push(textItem(F, ...a))
  const gap = 6, kh = Math.min(40, Math.max(32, h * 0.105)), ph = h - kh - gap, pw = (w - gap) / 2, xl = pw + gap, s = Math.min(1, ph / 346)
  rect(0, 0, pw, ph, 6, C.tile); rect(xl, 0, pw, ph, 6, C.tile)
  const sel = rows.find((r) => r.n === i.shown?.pick) ?? rows[0], big = Math.max(11, 17 * s), small = Math.max(9, 12 * s), ty = Math.max(11, 18 * s), yk = Math.max(25, 42 * s), yl = Math.max(33, 51 * s)
  const cell = (c: FlightCol, x: number | string | null | undefined, unit = true) => { if (x === null || x === undefined) return null; if (typeof x === 'string') return x; const v = valueDef(c.value); if (!v) return null; const d = forModels(v, i.models); return formatValue(d, x, i.language) + (d.time || !unit ? '' : ' ' + unitText(d, i.language)) }
  // Passt die Beschriftung auch klein nicht, die kurze nehmen
  const label = (c: FlightCol, max: number, long = colLabel(c, i.language)) => [long, ...(c.stat === 'last' ? [colName(c, i.language)] : []), colShort(c, i.language, i.models)].find((t) => textWidth(F, t, 0) <= max) ?? colShort(c, i.language, i.models).replace(/^(Min|Max|Ø) /, '')
  if (sel) {
    text(12, ty, `${de ? 'FLUG' : 'FLIGHT'} ${sel.n}${sel.n === running ? (de ? ' - LÄUFT' : ' - RUNNING') : ''}`, big, C.text, 'start', pw - 24)
    // Ohne Sensor entfällt der Wert, der Rest rückt nach
    const all = cols.flatMap((c, k) => { const t = cell(c, sel.v[k]); return t === null ? [] : [[c, t] as const] }), lines = Math.min(5, Math.max(4, Math.ceil(all.length / 2))), top = Math.max(28, 36 * s), zh = (ph - top - 6) / lines, sb = pw / 2 - 18
    all.forEach(([c, t], k) => {
      const cx = 12 + (k % 2) * (pw / 2), cy = top + Math.floor(k / 2) * zh
      if (zh < 34) {
        let vs = 0, rest = 0, u = t; const space = () => { vs = fit(F, u, Math.min(13, zh * 0.7), sb * 0.62); rest = sb - Math.min(sb * 0.62, wide(F, u, vs)) - 5 }
        space(); let name = [colLabel(c, i.language), ...(c.stat === 'last' ? [colName(c, i.language)] : [])].find((n) => textWidth(F, n, 0) <= rest)
        // Kurz: «Max km/h», die Einheit steht dann nicht noch beim Wert
        if (!name) { u = cell(c, sel.v[cols.indexOf(c)], false) ?? t; space(); const short = colShort(c, i.language, i.models); name = textWidth(F, short, 0) <= rest ? short : short.replace(/^(Min|Max|Ø) /, '') }
        text(cx, cy + zh / 2, name, small, C.label, 'start', rest); text(cx + sb, cy + zh / 2, u, vs, C.text, 'end', sb * 0.62)
      }
      else { const long = [colLabel(c, i.language), ...(c.stat === 'last' ? [colName(c, i.language)] : [])].some((n) => textWidth(F, n, 0) <= sb); text(cx, cy + zh * 0.2, label(c, sb), small, C.label, 'start', sb); text(cx, cy + zh * 0.62, long ? t : cell(c, sel.v[cols.indexOf(c)], false) ?? t, Math.min(22, zh * 0.42), C.text, 'start', sb) }
    })
  } else text(pw / 2, ph / 2, de ? 'Noch kein Flug' : 'No flights yet', 16, C.label, 'middle', pw - 24)
  if (!i.hideTitle) text(xl + 12, ty, i.title || (de ? 'FLÜGE' : 'FLIGHTS'), big, C.text, 'start', pw * 0.55)
  const ys = yl + 4, room = ph - 4 - ys, n = Math.min(6, Math.max(1, Math.floor(room / Math.max(32, 44 * s)))), rh = room / n, some = Math.min(n, rows.length - from)
  text(xl + pw - 12, ty, n < rows.length ? `${from + 1}-${from + some} / ${rows.length}` : `${rows.length} ${de ? 'gesamt' : 'total'}`, small, C.label, 'end', pw * 0.3)
  const list = cols.slice(0, LIST_COLS), right = (k: number) => xl + 14 + (pw - 28) * (0.26 + (0.74 * (k + 1)) / list.length), cw = ((pw - 28) * 0.74) / list.length - 5
  text(xl + 14, yk, de ? 'Nr' : 'No', small, C.label, 'start', pw * 0.2); 
  // Einheit nur, wenn sie in der ganzen Spalte Platz hat; sonst steht sie im Kopf. Alle Zeilen gleich gross
  let size = Math.min(17, rh * 0.5); const seen = rows.slice(from, from + some), units = list.map((c, k) => seen.every((e) => wide(F, cell(c, e.v[k]) ?? NO_VALUE, size) <= cw))
  for (const e of seen) list.forEach((c, k) => { size = Math.min(size, fit(F, cell(c, e.v[k], units[k]) ?? NO_VALUE, size, cw)) })
  list.forEach((c, k) => text(right(k), yk, units[k] ? label(c, cw, c.stat === 'last' ? colName(c, i.language) : undefined) : colShort(c, i.language, i.models), small, C.label, 'end', cw))
  rect(xl + 10, yl, pw - 20, 1, 0, C.track)
  for (let r = 0; r < some; r++) {
    const e = rows[from + r], y = ys + rh * r, m = y + rh / 2
    if (e.n === running) { rect(xl + 6, y + 1, pw - 12, rh - 2, 6, C.value); rect(xl + 8, y + 3, pw - 16, rh - 6, 4, e === sel ? C.track : C.tile) } else if (e === sel) rect(xl + 6, y + 1, pw - 12, rh - 2, 6, C.track)
    text(xl + 14, m, `${e.n}${e.n === running ? (de ? ' läuft' : ' live') : ''}`, size, C.text, 'start', (pw - 28) * 0.24)
    list.forEach((c, k) => text(right(k), m, cell(c, e.v[k], units[k]) ?? NO_VALUE, size, C.text, 'end', cw))
  }
  const has = rows.length > 0, keys: (readonly [string, string, string])[] = [...(i.back === false ? [] : [[de ? '< ZURÜCK' : '< BACK', C.label, C.text] as const]), [de ? `FLUG ${sel ? sel.n + ' ' : ''}LÖSCHEN` : `DELETE FLIGHT${sel ? ' ' + sel.n : ''}`, has ? C.warn : C.track, has ? C.text : C.label], [de ? 'LISTE LÖSCHEN' : 'CLEAR LIST', has ? C.warn : C.track, has ? C.text : C.label]]
  const kb = (w - gap * (keys.length - 1)) / keys.length, ky = h - kh
  keys.forEach(([t, edge, ink], k) => { const x = (kb + gap) * k; rect(x, ky, kb, kh, 8, edge); rect(x + 2, ky + 2, kb - 4, kh - 4, 6, C.background); text(x + kb / 2, ky + kh / 2, t, Math.min(15, kh * 0.45), ink, 'middle', kb - 16) })
  return out
}
/** Flugliste: Kopf mit Name und Angabe, darunter je Flug eine Zeile, der neueste zuoberst. Zeilen bleiben so hoch, dass man sie antippen kann. */
function drawFlights(F: FontSet, C: Palette, i: DrawInput, w: number, h: number, base: number, titleWidth: number): DrawItem[] {
  const out: DrawItem[] = [], all = flightCols({ models: i.models }, i.cols), rows = i.flights ?? sampleFlights({ models: i.models }, all), tiny = F[0].em
  // Zu schmal für alle Spalten: die hinteren fallen weg
  const nw = Math.max(26, textWidth(F, '888', 0) * 1.5), cols = all.slice(0, Math.max(1, Math.floor((w - 26 - nw) / Math.max(36, textWidth(F, '112000', 0) + 9))))
  const def = (c: FlightCol) => { const v = valueDef(c.value); return v && forModels(v, i.models) }
  const from = i.shown?.from ?? 0, cells = rows.slice(from, from + Math.min(18, Math.ceil(h / 32))).map((r) => cols.map((c, k) => { const x = r.v[k], d = def(c); return x === null || x === undefined ? NO_VALUE : typeof x === 'string' ? x : d ? formatValue(d, x, i.language) : NO_VALUE }))
  const cw = (w - 26 - nw) / cols.length
  let size = Math.min(20, Math.max(tiny, h * 0.07)); for (const r of cells) for (const c of r) size = Math.min(size, fit(F, c, size, cw - 8))
  const small = Math.max(tiny, size * 0.7), top = base ? base + 4 : 6, y1 = top + small * 0.6, y2 = y1 + small * 1.2, line = y2 + small * 0.8
  cols.forEach((c, k) => {
    const d = def(c), x = 14 + nw + cw * (k + 1), sub = [c.stat === 'last' ? '' : STAT_NAME[c.stat], d && !d.time ? unitText(d, i.language) : ''].filter(Boolean).join(' ')
    out.push(textItem(F, x, y1, colName(c, i.language), small, C.label, 'end', cw - 8)); if (sub) out.push(textItem(F, x, y2, sub, small, C.label, 'end', cw - 8))
  })
  out.push({ t: 'rect', x: 12, y: line, w: w - 22, h: 1, r: 0, fill: C.track })
  const free = h - line - 4, full = Math.max(32, size * 1.9), rh = free < full && free >= size * 1.2 ? free : full, n = Math.min(cells.length, Math.max(0, Math.floor(free / rh)))
  if (!rows.length) out.push(textItem(F, w / 2, (line + h) / 2, i.language === 'de' ? 'Noch kein Flug' : 'No flights yet', 16, C.label, 'middle', w - 24))
  // Nicht alle auf einmal: rechts oben, welche zu sehen sind
  const part = `${from + 1}-${from + n} / ${rows.length}`; if (base && n < rows.length && titleWidth + wide(F, part, small) + 40 < w) out.push(textItem(F, w - 12, base - 4, part, small, C.label, 'end', w / 2))
  for (let r = 0; r < n; r++) {
    const y = line + 2 + rh * (r + 0.5)
    out.push(textItem(F, 14, y, String(rows[from + r].n), size, C.label, 'start', nw - 4)); cells[r].forEach((c, k) => out.push(textItem(F, 14 + nw + cw * (k + 1), y, c, size, C.text, 'end', cw - 8)))
    if (r) out.push({ t: 'rect', x: 12, y: y - rh / 2, w: w - 22, h: 1, r: 0, fill: C.track })
  }
  return out
}
