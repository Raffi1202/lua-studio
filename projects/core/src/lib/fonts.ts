import { FONTS, FONT_CHARS } from './fonts.data'
import type { DrawItem } from './draw'

/*
 * Ethos kennt sieben feste Schriftgrössen. Die Vorschau rechnet mit deren gemessenen Massen, darum stehen dieselben
 * Texte in derselben Grösse da wie auf der Funke. Dieselben Regeln stehen in lua/luabuild/zeichnen.lua.
 */
export interface FontLevel { readonly h: number; readonly cap: number; readonly base: number; readonly w: readonly number[]; /** Schriftgrösse, die gleich hohe Grossbuchstaben ergibt */ readonly em: number }
export type FontSet = readonly FontLevel[]
const CAP = 0.711
const SETS = new Map(Object.entries(FONTS).map(([k, l]) => [k, l.map((f): FontLevel => ({ ...f, em: f.cap / CAP }))]))
/** Schriften des Entwurfs: X18RS */
export const FONT: FontSet = SETS.get('X18RS')!
export function fontsOf(radio: string): FontSet { return SETS.get(radio) ?? FONT }
const AT = new Map([...FONT_CHARS].map((c, i) => [c, i]))
/** Zeichen, die es in den Schriften von Ethos nicht gibt */
const SWAP: Readonly<Record<string, string>> = { '–': '-', '—': '-', '−': '-', '…': '..', '·': ' ', '’': "'", '‘': "'", '“': '"', '”': '"', '„': '"', '«': '"', '»': '"', 'ê': 'e', 'á': 'a', 'â': 'a', 'í': 'i', 'î': 'i', 'ó': 'o', 'ô': 'o', 'ú': 'u', 'û': 'u', 'ñ': 'n' }
/** Text, wie ihn die Funke zeigen kann */
export function plain(text: string): string { return [...text].map((c) => (AT.has(c) ? c : SWAP[c] ?? (/\s/.test(c) ? ' ' : '?'))).join('') }
/** Das Leerzeichen ist in allen Schriften von Ethos 5 Pixel breit: ab der drittgrössten kommt es doppelt, sonst klebt die Einheit an der Zahl */
const airy = (text: string, level: number) => (level >= 4 ? text.replace(/ /g, '  ') : text)
export function textWidth(F: FontSet, text: string, level: number): number { let n = 0; for (const c of airy(plain(text), level)) n += F[level].w[AT.get(c)!]; return n }
/** Grösste Schrift, die nicht höher als verlangt ist und in die Breite passt; sonst die kleinste */
export function levelFor(F: FontSet, text: string, size: number, width = Infinity): number {
  let i = 0; for (let k = 1; k < F.length; k++) if (F[k].cap <= size * CAP * 1.06 + 0.399) i = k
  while (i > 0 && textWidth(F, text, i) > width + 0.01) i--
  return i
}
/** Wirkliche Schriftgrösse dieses Texts */
export function fit(F: FontSet, text: string, size: number, width?: number): number { return F[levelFor(F, text, size, width)].em }
/** Breite in der Schrift dieser Grösse */
export function wide(F: FontSet, text: string, size: number): number { return textWidth(F, text, levelFor(F, text, size)) }
/** Kürzen, wenn selbst die kleinste Schrift nicht passt: bei Zahlen fällt die Einheit weg, Namen enden mit zwei Punkten */
export function clip(F: FontSet, text: string, level: number, width: number): string {
  let t = plain(text); const fits = (s: string) => textWidth(F, s, level) <= width + 0.01; if (fits(t)) return t
  // Nur «Zahl Einheit»: Ein eigener Titel wie «2 Akku vorne links» wird gekürzt wie jeder Name
  if (/^-?[\d.,:']+ \S+$|^\d+° \S+$/.test(t)) { t = t.replace(/ \S+$/, ''); if (fits(t)) return t }
  // «12,4»: lieber gerundet 12 als «12..», «3,85» zuerst 3,9
  const [, sign, whole, point, tenth, next] = /^(-?)(\d+)([.,])(\d)(\d?)\d*$/.exec(t) ?? []
  if (whole) {
    if (next) { const x = Number(whole) * 10 + Number(tenth) + (Number(next) < 5 ? 0 : 1), s = `${x > 0 ? sign : ''}${Math.floor(x / 10)}${point}${x % 10}`; if (fits(s)) return s }
    const x = Number(whole) + (Number(tenth) < 5 ? 0 : 1); t = `${x > 0 ? sign : ''}${x}`; if (x < 1000 || fits(t)) return t
  }
  // Eine lange Zahl nie abschneiden, «18..» sähe aus wie 18: «1.8k», «112k»
  const [, minus, digits] = /^(-?)(\d{4,})$/.exec(t) ?? []
  if (digits) { const n = Number(digits), k = Math.floor(n / 100 + 0.5), s = `${minus}${Math.floor(k / 10)}.${k % 10}k`; return k < 100 || (k < 1000 && fits(s)) ? s : `${minus}${Math.floor(n / 1000 + 0.5)}k` }
  // Alarmleiste «Name  Zahl Einheit»: nur der Name wird gekürzt, notfalls steht der Wert allein
  const [, what, value] = /^(.*?) {2}(-?\d.*)$/.exec(t) ?? []
  if (value) { const s = `${clip(F, what, level, width - textWidth(F, `  ${value}`, level))}  ${value}`; return fits(s) ? s : clip(F, value, level, width) }
  // «Receiver battery 2» wird «Receiver b.. 2»: die Nummer am Ende unterscheidet zwei gleiche Werte
  const [, name, nr] = /^(.*\D) (\d)$/.exec(t) ?? []
  if (nr) { let s = name.trimEnd(); while (s.length > 1 && textWidth(F, `${s}.. ${nr}`, level) > width) s = s.slice(0, -1).trimEnd(); if (textWidth(F, `${s}.. ${nr}`, level) <= width) return `${s}.. ${nr}` }
  t = t.trimEnd(); while (t.length > 1 && textWidth(F, t + '..', level) > width) t = t.slice(0, -1).trimEnd()
  return t + '..'
}
/** Text mit der Mitte der Grossbuchstaben bei y */
export function textItem(F: FontSet, x: number, y: number, text: string, size: number, fill: string, anchor: 'start' | 'middle' | 'end', max: number): DrawItem {
  const font = levelFor(F, text, size, max), t = clip(F, text, font, max)
  return { t: 'text', x, y: y + F[font].cap / 2, text: airy(t, font), size: F[font].em, fill, anchor, max, font, width: textWidth(F, t, font), ...(t === plain(text) ? {} : { cut: true as const }) }
}
/** Wird es auf dieser Fläche zu eng? Texte sind gekürzt, stehen über den Rand hinaus oder liegen aufeinander. */
export function crowded(items: readonly DrawItem[], w: number, h: number): boolean {
  const box = items.flatMap((i) => { if (i.t !== 'text') return []; const x = i.anchor === 'start' ? i.x : i.anchor === 'end' ? i.x - i.width : i.x - i.width / 2; return [{ x, y: i.y - i.size * 0.711, r: x + i.width, b: i.y, cut: i.cut }] })
  return box.some((a, k) => a.cut || a.x < -1 || a.r > w + 1 || a.y < -1 || a.b > h + 1 || box.slice(k + 1).some((b) => a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1))
}
