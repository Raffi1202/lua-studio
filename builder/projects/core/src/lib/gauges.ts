import type { DrawItem } from './draw'
import { fit, textItem, textWidth, wide, type FontSet } from './fonts'
import type { Align, Language, Palette, TilePart } from './types'

/** Wo die Zahl in ihrem freien Platz von l bis r steht; ohne Angabe wie üblich */
const putIn = (g: GaugeInput, usual: Align, l: number, r: number): readonly [number, 'start' | 'middle' | 'end'] => { const a = g.align ?? usual; return a === 'left' ? [l, 'start'] : a === 'center' ? [(l + r) / 2, 'middle'] : [r, 'end'] }
/** Gemeinsame Angaben für die gezeichneten Anzeigen (Akku, Zellen, Tank, Zylinder, Empfang) nach dem Muster der bestehenden Luas */
export interface GaugeInput {
  readonly align?: Align
  readonly F: FontSet
  readonly w: number
  readonly h: number
  /** Unterkante des Titels, 0 ohne Titel */
  readonly top: number
  readonly part: number
  readonly full: string
  readonly color: string
  /** Dieselbe Farbe, als Schrift auf der Kachel lesbar */
  readonly ink: string
  readonly C: Palette
  readonly language: Language
}
/** Zeile der Empfangsanzeige */
export interface LinkRow { readonly name: string; readonly part: number; readonly text: string; readonly color: string; readonly extra?: string }

const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0): DrawItem => ({ t: 'rect', x, y, w: Math.max(0, w), h: Math.max(0, h), r, fill })
/** Rahmen in Grau, innen leer */
const frame = (x: number, y: number, w: number, h: number, C: Palette, r = 5): DrawItem[] => [rect(x, y, w, h, C.label, r), rect(x + 2, y + 2, w - 4, h - 4, C.track, r - 2)]

/** Akku mit Pluspol: breit liegt er, hoch steht er; Füllung am Stück oder in fünf Segmenten */
export function drawBattery(g: GaugeInput, segments: boolean): DrawItem[] {
  const { w, h, C } = g, x = 14, y = g.top ? g.top + 5 : 6, W = w - 26, H = h - y - 8, lying = W > 1.35 * H, out: DrawItem[] = []
  const pole = Math.max(3, Math.min(7, Math.min(W, H) * 0.09))
  const body = (bx: number, by: number, bw: number, bh: number) => {
    out.push(lying ? rect(bx + bw - 1, by + bh * 0.28, pole + 1, bh * 0.44, C.label, 2) : rect(bx + bw * 0.28, by - pole, bw * 0.44, pole + 1, C.label, 2), ...frame(bx, by, bw, bh, C))
    const p = 4, iw = bw - 2 * p, ih = bh - 2 * p
    if (!segments) { if (g.part > 0) out.push(lying ? rect(bx + p, by + p, iw * g.part, ih, g.color, 2) : rect(bx + p, by + p + ih * (1 - g.part), iw, ih * g.part, g.color, 2)); return }
    const n = 5, gap = 3, on = Math.ceil(g.part * n - 0.01), s = ((lying ? iw : ih) - gap * (n - 1)) / n
    for (let k = 0; k < on; k++) out.push(lying ? rect(bx + p + k * (s + gap), by + p, s, ih, g.color, 2) : rect(bx + p, by + p + ih - (k + 1) * s - k * gap, iw, s, g.color, 2))
  }
  const { F, full, ink } = g
  if (!lying) {
    const bw = Math.min(H * 0.5, W * 0.4), want = Math.min(56, H * 0.36), s = fit(F, full, want, W - bw - 14), under = fit(F, full, Math.min(40, H * 0.26), W)
    if (under > s || textWidth(F, full, 0) > W - bw - 14) {
      // Schmal und hoch: Zahl unter dem Akku
      const bh = Math.max(4, H - pole - under - 2), b = Math.min(W * 0.7, Math.max(12, bh * 0.6))
      body(x + (W - b) / 2, y + pole, b, bh); const [vx, va] = putIn(g, 'center', x, x + W); out.push(textItem(F, vx, y + H - under * 0.4, full, Math.min(40, H * 0.26), ink, va, W)); return out
    }
    const [vx, va] = putIn(g, 'center', x + bw + 10, x + W)
    body(x, y + pole, bw, H - pole); out.push(textItem(F, vx, y + H / 2, full, want, ink, va, W - bw - 14))
  } else if (H < 56) {
    // Wenig Höhe: Akku links, Zahl rechts daneben
    const bw = W * 0.46, [vx, va] = putIn(g, 'right', x + bw + pole + 10, w - 12)
    body(x, y, bw, H); out.push(textItem(F, vx, y + H / 2, full, Math.min(56, H * 0.95), ink, va, W - bw - pole - 10))
  } else {
    const bh = Math.min(64, H * 0.5), [vx, va] = putIn(g, 'right', x, w - 12)
    body(x, y + H - bh, W - pole, bh); out.push(textItem(F, vx, y + (H - bh - 4) / 2, full, Math.min(60, (H - bh - 6) / 0.8), ink, va, W - 8))
  }
  return out
}

/** Zellen als Säulen mit Einzelwerten, oben der ganze Wert; freie Plätze bleiben leer */
export function drawCells(g: GaugeInput & { readonly stacked?: boolean; readonly has: (p: TilePart) => boolean }, cells: readonly { readonly u: number; readonly part: number; readonly color: string }[], slots = 0): DrawItem[] {
  const { F, w, h, C, language } = g, n = Math.max(1, cells.length, slots), num = (u: number) => (language === 'de' ? u.toFixed(2).replace('.', ',') : u.toFixed(2))
  // Ohne Gesamtwert bleibt oben nur der Titel
  const total = g.has('total'), size = g.stacked ? Math.min(26, h * 0.2) : Math.min(34, Math.max(g.top + 4, Math.min(40, h * 0.24)) * 0.95), max = g.stacked || !g.top ? w - 24 : w * 0.36, big = fit(F, g.full, size, max)
  const head = !total ? g.top + 2 : g.stacked ? g.top + big * 0.75 + 10 : Math.max(g.top + 4, big * 0.75 + 8)
  const out: DrawItem[] = total ? [textItem(F, w - 12, head - 4 - big * 0.355, g.full, size, C.text, 'end', max)] : []
  const y0 = head + 4, H = Math.max(8, h - y0 - 6), rows = n > 7 && H > 80 && (w - 24) / n < 30 ? 2 : 1, per = Math.ceil(n / rows), step = (w - 24) / per, rh = H / rows
  const s = fit(F, '4,44', 15, step - 2), text = g.has('values') && textWidth(F, '4,44', 0) <= step - 2 && rh > 34 ? s : 0, bw = Math.min(44, step * 0.62), bh = rh - (text ? text + 3 : 4)
  for (let i = 0; i < n; i++) {
    const c = cells[i], cx = 12 + step * ((i % per) + 0.5), y = y0 + Math.floor(i / per) * rh
    out.push(rect(cx - bw / 2, y, bw, bh, C.track, 2)); if (!c) continue
    out.push(rect(cx - bw / 2 + 2, y + 2 + (bh - 4) * (1 - c.part), bw - 4, (bh - 4) * c.part, c.color, 1))
    if (text) out.push(textItem(F, cx, y + bh + 3 + text * 0.4, num(c.u), 15, C.text, 'middle', step - 2))
  }
  return out
}

/** Tanksäule mit einem gestrichelten Strich je Warnung, daneben der Füllstand und die Menge */
export function drawTank(g: GaugeInput, reserves: readonly { readonly part: number; readonly color: string }[], amount?: string): DrawItem[] {
  const { F, w, h, C } = g, y = g.top ? g.top + 6 : 7, H = h - y - 8, tw = Math.min(70, (w - 26) * 0.3, Math.max(30, H * 0.5)), x = 16, out = frame(x, y, tw, H, C), ih = H - 8
  if (g.part > 0) out.push(rect(x + 4, y + 4 + ih * (1 - g.part), tw - 8, ih * g.part, g.color, 2))
  for (const { part, color } of reserves) if (part > 0 && part < 1) for (let k = x - 4; k < x + tw + 4; k += 7) out.push(rect(k, y + 4 + ih * (1 - part), Math.min(4, x + tw + 4 - k), 2, color))
  const lx = x + tw + 12, lw = w - lx - 10, want = Math.min(44, H * 0.4), s = fit(F, g.full, want, lw), want2 = Math.max(10, Math.min(18, s * 0.55)), s2 = amount ? fit(F, amount, want2, lw) : 0, both = !!amount && textWidth(F, amount, 0) <= lw && H > s + s2 + 6, mid = y + H / 2 - (both ? s2 * 0.6 : 0)
  const [vx, va] = putIn(g, 'left', lx, lx + lw)
  out.push(textItem(F, vx, mid, g.full, want, g.ink, va, lw))
  if (both) out.push(textItem(F, vx, mid + s * 0.36 + s2 * 0.9, amount!, want2, C.text, va, lw))
  return out
}

/** Zylinder mit Zündkerze, Deckel und Kühlrippen; Füllung in der Farbe der Temperatur, weisse Marke beim Höchstwert */
export function drawCylinders(g: GaugeInput, list: readonly { readonly x: number | null; readonly part: number; readonly max: number | null; readonly color: string; readonly ink: string }[], has: (p: TilePart) => boolean, letter = 'Z'): DrawItem[] {
  const { F, w, h, C } = g, n = list.length, y0 = g.top ? g.top + 4 : 5, H = h - y0, step = (w - 16) / n, k = Math.min(1.1, Math.max(0.4, H / 260)), out: DrawItem[] = []
  const name = has('names') && H > 84 ? fit(F, 'Z8', Math.min(15, H * 0.075), step) : 0, wides = list.map((c) => (c.x === null ? '--' : `${Math.round(c.x)} °C`)), degree = wides.map((t) => t.replace(' °C', '°')), short = degree.some((t) => textWidth(F, t, 0) > step - 4) ? wides.map((t) => t.replace(' °C', '')) : degree
  // Mit Einheit nur, wenn sie die Zahl nicht kleiner macht; ganz schmal auch ohne Grad, damit sich die Zahlen nicht berühren. Reicht das nicht, fallen sie weg: der Balken bleibt
  const want = Math.min(28, H * 0.14), units = wides.every((t) => wide(F, t, want) <= step - 6), texts = units ? wides : short, fits = units || texts.every((t) => textWidth(F, t, 0) <= step), size = has('values') && fits ? Math.min(...texts.map((t) => fit(F, t, want, step - 4))) : 0
  const plug = 9 * k, lid = 8 * k, by = y0 + name + (name ? 3 : 0) + plug + lid, bh = h - size - 8 - by, bw = Math.min(62 * k * 1.1, step * 0.52), over = Math.min(9 * k, (step - bw) / 2 - 1), fin = Math.max(1, 3 * k)
  list.forEach((c, i) => {
    const cx = 9 + step * (i + 0.5), l = cx - bw / 2
    if (name) out.push(textItem(F, cx, y0 + name * 0.4, `${letter}${i + 1}`, name, C.label, 'middle', step))
    out.push(rect(cx - 4 * k, by - lid - plug, 8 * k, plug + 1, C.label), rect(cx - bw * 0.42, by - lid, bw * 0.84, lid - 1, C.label, 3 * k))
    for (let j = 1; j <= 8; j++) out.push(rect(l - over, by + (bh * j) / 9 - fin / 2, bw + 2 * over, fin, C.label))
    out.push(...frame(l, by, bw, bh, C, 4), rect(l + 3, by + 3 + (bh - 6) * (1 - c.part), bw - 6, (bh - 6) * c.part, c.color, 1))
    if (c.max !== null) out.push(rect(l - 3 * k, by + 3 + (bh - 6) * (1 - c.max) - 1, bw + 6 * k, 2, C.text))
    if (size) out.push(textItem(F, cx, by + bh + 4 + size * 0.4, texts[i], size, c.ink, 'middle', step))
  })
  return out
}

/** Empfang: je Wert und Funkband ein Balken, rechts der Wert, bei genug Breite dazu Min oder RSSI */
export function drawLink(g: GaugeInput, rows: readonly LinkRow[]): DrawItem[] {
  const { F, w, h, C } = g, y0 = g.top ? g.top + 6 : 6, rh = Math.min(38, (h - y0 - 6) / rows.length), start = y0 + (h - y0 - 6 - rh * rows.length) / 2, out: DrawItem[] = []
  // Alle Zeilen in derselben Schrift: die kleinste, die eine von ihnen braucht
  const least = (texts: readonly string[], size: number, max: number) => Math.min(...texts.map((t) => fit(F, t, size, max))), most = (texts: readonly string[], size: number, max: number) => Math.min(max, Math.max(...texts.map((t) => wide(F, t, size))))
  const names = rows.map((r) => r.name), values = rows.map((r) => r.text), extras = w > 330 ? rows.flatMap((r) => (r.extra ? [r.extra] : [])) : []
  const s = least(names, Math.min(14, rh * 0.52), w * 0.3), v = least(values, Math.min(18, rh * 0.62), w * 0.3), e = F[0].em
  const nw = most(names, s, w * 0.3), vw = most(values, v, w * 0.34), ew = extras.length ? most(extras, e, w * 0.3) : 0, bx = 14 + nw + 8, end = w - 12 - (ew ? ew + 12 : 0), bw = end - vw - 8 - bx, bh = Math.max(5, Math.min(14, rh * 0.42))
  rows.forEach((r, i) => {
    const m = start + rh * (i + 0.5)
    out.push(textItem(F, 14, m, r.name, s, C.label, 'start', nw), textItem(F, end, m, r.text, v, C.text, 'end', vw))
    if (bw > 8) { out.push(rect(bx, m - bh / 2, bw, bh, C.track, 3)); if (r.part > 0) out.push(rect(bx + 2, m - bh / 2 + 2, (bw - 4) * r.part, bh - 4, r.color, 2)) }
    if (ew && r.extra) out.push(textItem(F, w - 12, m, r.extra, e, C.label, 'end', ew))
  })
  return out
}
