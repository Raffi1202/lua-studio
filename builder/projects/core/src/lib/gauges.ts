import type { DrawItem } from './draw'
import type { Language, Palette } from './types'

/** Gemeinsame Angaben für die gezeichneten Anzeigen (Akku, Zellen, Tank, Zylinder, Empfang) nach dem Muster der bestehenden Luas */
export interface GaugeInput {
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

const fit = (text: string, size: number, width: number) => Math.max(1, Math.min(size, width / Math.max(1, text.length * 0.56)))
const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0): DrawItem => ({ t: 'rect', x, y, w: Math.max(0, w), h: Math.max(0, h), r, fill })
const label = (x: number, y: number, text: string, size: number, fill: string, anchor: 'start' | 'middle' | 'end', max: number): DrawItem => ({ t: 'text', x, y, text, size, fill, anchor, max })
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
  if (!lying) {
    const bw = Math.min(H * 0.5, W * 0.4), s = fit(g.full, Math.min(56, H * 0.36), W - bw - 14), under = fit(g.full, Math.min(40, H * 0.26), W)
    if (under > s && s < 16) {
      // Schmal und hoch: Zahl unter dem Akku
      const bh = H - pole - under - 4, b = Math.min(W * 0.7, Math.max(12, bh * 0.6))
      body(x + (W - b) / 2, y + pole, b, bh); out.push(label(x + W / 2, y + H - under * 0.1, g.full, under, g.ink, 'middle', W)); return out
    }
    body(x, y + pole, bw, H - pole); out.push(label(x + bw + 10 + (W - bw - 10) / 2, y + H / 2 + s * 0.36, g.full, s, g.ink, 'middle', W - bw - 10))
  } else if (H < 56) {
    // Wenig Höhe: Akku links, Zahl rechts daneben
    const bw = W * 0.46, s = fit(g.full, Math.min(56, H * 0.95), W - bw - pole - 10)
    body(x, y, bw, H); out.push(label(w - 12, y + H / 2 + s * 0.36, g.full, s, g.ink, 'end', W - bw - pole - 8))
  } else {
    const bh = Math.min(64, H * 0.5), s = fit(g.full, Math.min(60, (H - bh - 6) / 0.8), W - 8), mid = y + (H - bh - 4) / 2
    body(x, y + H - bh, W - pole, bh); out.push(label(w - 12, mid + s * 0.36, g.full, s, g.ink, 'end', W))
  }
  return out
}

/** Zellen als Säulen mit Einzelwerten, oben der ganze Wert, unten Differenz und tiefste Zelle */
export function drawCells(g: GaugeInput & { readonly stacked?: boolean }, cells: readonly { readonly u: number; readonly part: number; readonly color: string }[]): DrawItem[] {
  const { w, h, C, language } = g, n = cells.length, num = (u: number) => (language === 'de' ? u.toFixed(2).replace('.', ',') : u.toFixed(2))
  const head = g.stacked ? g.top + Math.min(26, h * 0.2) + 4 : Math.max(g.top + 4, Math.min(40, h * 0.24)), foot = h > 96 ? Math.min(20, Math.max(14, h * 0.1)) : 4, big = g.stacked ? fit(g.full, Math.min(26, h * 0.2), w - 24) : fit(g.full, Math.min(34, head * 0.95), g.top ? w * 0.34 : w - 24)
  const out: DrawItem[] = [label(w - 12, head - 4, g.full, big, C.text, 'end', w * 0.6)]
  const us = cells.map((c) => c.u), low = Math.min(...us), max = Math.max(...us)
  if (foot > 4) {
    const s = Math.min(13, foot * 0.8), a = `Δ ${num(max - low)} V`, b = `Min ${num(low)} V`, f = Math.min(fit(a + b, s, w - 40), s)
    out.push(label(14, h - 6, a, f, C.label, 'start', w / 2), label(w - 12, h - 6, b, f, C.label, 'end', w / 2))
  }
  const y0 = head + 4, H = h - foot - y0 - 2, rows = n > 7 && H > 80 ? 2 : 1, per = Math.ceil(n / rows), step = (w - 24) / per, rh = H / rows
  const s = fit('4,44', 15, step - 3), text = s >= 8 && rh > 34 ? s : 0, bw = Math.min(44, step * 0.62), bh = rh - (text ? text + 5 : 4)
  cells.forEach((c, i) => {
    const cx = 12 + step * ((i % per) + 0.5), y = y0 + Math.floor(i / per) * rh
    out.push(rect(cx - bw / 2, y, bw, bh, C.track, 2), rect(cx - bw / 2 + 2, y + 2 + (bh - 4) * (1 - c.part), bw - 4, (bh - 4) * c.part, c.color, 1))
    if (text) out.push(label(cx, y + bh + text, num(c.u), text, C.text, 'middle', step))
  })
  return out
}

/** Tanksäule mit einem gestrichelten Strich je Warnung, daneben der Füllstand und die Menge */
export function drawTank(g: GaugeInput, reserves: readonly { readonly part: number; readonly color: string }[], amount?: string): DrawItem[] {
  const { w, h, C } = g, y = g.top ? g.top + 6 : 7, H = h - y - 8, tw = Math.min(70, (w - 26) * 0.3, Math.max(30, H * 0.5)), x = 16, out = frame(x, y, tw, H, C), ih = H - 8
  if (g.part > 0) out.push(rect(x + 4, y + 4 + ih * (1 - g.part), tw - 8, ih * g.part, g.color, 2))
  for (const { part, color } of reserves) if (part > 0 && part < 1) for (let k = x - 4; k < x + tw + 4; k += 7) out.push(rect(k, y + 4 + ih * (1 - part), Math.min(4, x + tw + 4 - k), 2, color))
  const lx = x + tw + 12, lw = w - lx - 10, s = fit(g.full, Math.min(44, H * 0.4), lw), s2 = amount ? fit(amount, Math.max(10, Math.min(18, s * 0.55)), lw) : 0, both = !!amount && s2 >= 9 && H > s + s2 + 10, mid = y + H / 2 - (both ? s2 * 0.6 : 0)
  out.push(label(lx, mid + s * 0.36, g.full, s, g.ink, 'start', lw))
  if (both) out.push(label(lx, mid + s * 0.36 + s2 * 1.25, amount!, s2, C.text, 'start', lw))
  return out
}

/** Zylinder mit Zündkerze, Deckel und Kühlrippen; Füllung in der Farbe der Temperatur, weisse Marke beim Höchstwert */
export function drawCylinders(g: GaugeInput, list: readonly { readonly x: number; readonly part: number; readonly max: number; readonly color: string; readonly ink: string }[], footer: string): DrawItem[] {
  const { w, h, C } = g, n = list.length, y0 = g.top ? g.top + 4 : 5, H = h - y0, step = (w - 16) / n, k = Math.min(1.1, Math.max(0.4, H / 260)), out: DrawItem[] = []
  const foot = H > 150 ? 18 : 0, name = H > 84 ? Math.min(15, Math.max(9, H * 0.075)) : 0, wide = list.map((c) => `${Math.round(c.x)} °C`), short = wide.map((t) => t.replace(' °C', '°')), longest = Math.max(...wide.map((t) => t.length)) * 0.56
  const units = (step - 6) / longest >= Math.min(20, H * 0.13), size = Math.min(28, Math.max(10, H * 0.14), (step - 4) / (units ? longest : 4 * 0.56))
  const plug = 9 * k, lid = 8 * k, by = y0 + name + (name ? 3 : 0) + plug + lid, bh = h - foot - size - 8 - by, bw = Math.min(62 * k * 1.1, step * 0.52), over = Math.min(9 * k, (step - bw) / 2 - 1), fin = Math.max(1, 3 * k)
  list.forEach((c, i) => {
    const cx = 9 + step * (i + 0.5), l = cx - bw / 2
    if (name) out.push(label(cx, y0 + name * 0.8, `Z${i + 1}`, name, C.label, 'middle', step))
    out.push(rect(cx - 4 * k, by - lid - plug, 8 * k, plug + 1, C.label), rect(cx - bw * 0.42, by - lid, bw * 0.84, lid - 1, C.label, 3 * k))
    for (let j = 1; j <= 8; j++) out.push(rect(l - over, by + (bh * j) / 9 - fin / 2, bw + 2 * over, fin, C.label))
    out.push(...frame(l, by, bw, bh, C, 4), rect(l + 3, by + 3 + (bh - 6) * (1 - c.part), bw - 6, (bh - 6) * c.part, c.color, 1), rect(l - 3 * k, by + 3 + (bh - 6) * (1 - c.max) - 1, bw + 6 * k, 2, C.text))
    out.push(label(cx, by + bh + size, (units ? wide : short)[i], size, c.ink, 'middle', step))
  })
  if (foot) out.push(label(w / 2 + 2, h - 6, footer, fit(footer, 13, w - 24), C.label, 'middle', w - 24))
  return out
}

/** Empfang: je Wert und Funkband ein Balken, rechts der Wert, bei genug Breite dazu Min oder RSSI */
export function drawLink(g: GaugeInput, rows: readonly LinkRow[]): DrawItem[] {
  const { w, h, C } = g, y0 = g.top ? g.top + 6 : 6, rh = Math.min(38, (h - y0 - 6) / rows.length), start = y0 + (h - y0 - 6 - rh * rows.length) / 2, out: DrawItem[] = []
  const names = Math.max(...rows.map((r) => Math.max(r.name.length, [...r.name].reduce((n, c) => n + (/[WM@mw]/.test(c) ? 1.6 : /[A-ZÄÖÜ]/.test(c) ? 1.2 : 1), 0)))), values = Math.max(...rows.map((r) => r.text.length)), more = w > 330 ? Math.max(0, ...rows.map((r) => r.extra?.length ?? 0)) : 0
  const s = Math.max(8, Math.min(14, rh * 0.52, (w * 0.3) / (names * 0.52))), v = Math.max(9, Math.min(18, rh * 0.62, (w * 0.26) / (values * 0.52))), e = Math.min(13, s)
  const bx = 14 + names * 0.58 * s + 8, ex = more ? more * 0.54 * e + 14 : 0, end = w - 12 - ex, bw = end - values * 0.56 * v - 8 - bx, bh = Math.max(5, Math.min(14, rh * 0.42))
  rows.forEach((r, i) => {
    const m = start + rh * (i + 0.5)
    out.push(label(14, m + s * 0.36, r.name, s, C.label, 'start', bx - 14), label(end, m + v * 0.36, r.text, v, C.text, 'end', w * 0.3))
    if (bw > 8) out.push(rect(bx, m - bh / 2, bw, bh, C.track, 3), rect(bx + 2, m - bh / 2 + 2, (bw - 4) * r.part, bh - 4, r.color, 2))
    if (more && r.extra) out.push(label(w - 12, m + e * 0.36, r.extra, e, C.label, 'end', ex))
  })
  return out
}
