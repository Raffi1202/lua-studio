import type { LocalText, Palette, Project } from './types'

export const COLOR_KEYS = ['background', 'tile', 'value', 'text', 'label', 'track', 'ok', 'warn', 'alarm'] as const satisfies readonly (keyof Palette)[]
/** Farben der heutigen Luas */
export const COLORS: Palette = { background: '#0f151b', tile: '#182029', value: '#ffb238', text: '#ffffff', label: '#b4bcc6', track: '#2b343c', ok: '#8bc218', warn: '#ff9d1c', alarm: '#ee4b4f' }

export interface ColorSet { readonly id: string; readonly name: LocalText; readonly colors: Palette }
export const COLOR_SETS: readonly ColorSet[] = [
  { id: 'standard', name: { de: 'Standard', en: 'Standard' }, colors: COLORS },
  { id: 'blue', name: { de: 'Blau', en: 'Blue' }, colors: { ...COLORS, background: '#0a1222', tile: '#14213a', track: '#26375a', value: '#5cb8ff', label: '#a9bbd6' } },
  { id: 'green', name: { de: 'Grün', en: 'Green' }, colors: { ...COLORS, background: '#09140f', tile: '#13231b', track: '#25402f', value: '#5fe39a', label: '#a9c6b5' } },
  { id: 'purple', name: { de: 'Violett', en: 'Purple' }, colors: { ...COLORS, background: '#120e1d', tile: '#211a33', track: '#3a2f57', value: '#c39bff', label: '#bdb2d4' } },
  { id: 'contrast', name: { de: 'Kontrast', en: 'Contrast' }, colors: { background: '#000000', tile: '#000000', value: '#ffff00', text: '#ffffff', label: '#ffffff', track: '#4a4a4a', ok: '#00e64d', warn: '#ff9500', alarm: '#ff3b30' } },
  { id: 'light', name: { de: 'Hell', en: 'Light' }, colors: { background: '#c9d1da', tile: '#ffffff', value: '#0b4fb3', text: '#111820', label: '#46525f', track: '#d5dce4', ok: '#3b8a0a', warn: '#b85c00', alarm: '#c8141b' } },
]
const rgb = (c: string): number[] => (c[0] === '#' ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) : (c.match(/\d+/g) ?? []).map(Number))
/** 0xRRGGBB */
export function colorNumber(c: string): number { const [r, g, b] = rgb(c); return r * 65536 + g * 256 + b }
const light = (c: number[]) => { const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
/** Kontrast zweier Farben von 1 (gleich) bis 21 (Schwarz auf Weiss) */
export function contrast(a: string, b: string): number { const x = light(rgb(a)), y = light(rgb(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Zustandsfarbe, die auf der Kachel lesbar ist: wenn nötig schrittweise dunkler (helle Kachel) oder heller (dunkle Kachel) */
export function readable(color: string, tile: string): string {
  const from = rgb(color), to = light(rgb(tile)) > 0.18 ? 0 : 255
  for (let k = 0; k <= 10; k++) { const c = `rgb(${from.map((x) => Math.round(x + ((to - x) * k) / 10)).join(',')})`; if (contrast(c, tile) >= 3.5) return c }
  return to ? '#ffffff' : '#000000'
}
/** Schnellwahl für die eigene Farbe einer Kachel */
export const TILE_COLORS: readonly string[] = ['#ffb238', '#5cb8ff', '#5fe39a', '#c39bff', '#ffff00', '#ff4d4d', '#ffffff']
export function colorsOf(project: Pick<Project, 'colors'> | null | undefined): Palette { return project?.colors ?? COLORS }
/** Der passende fertige Satz oder undefined bei eigenen Farben */
export function colorSetOf(colors: Palette): ColorSet | undefined { return COLOR_SETS.find((s) => COLOR_KEYS.every((k) => s.colors[k] === colors[k])) }
export function setColor(project: Project, key: keyof Palette, color: string): Project {
  const c = color.toLowerCase()
  return /^#[0-9a-f]{6}$/.test(c) ? { ...project, colors: { ...colorsOf(project), [key]: c } } : project
}
/** Farben einer Projektdatei; fehlt eine oder ist sie ungültig, gilt die Standardfarbe */
export function readColors(data: unknown): Palette | undefined {
  if (!data || typeof data !== 'object') return undefined
  const o = data as Record<string, unknown>
  return Object.fromEntries(COLOR_KEYS.map((k) => [k, typeof o[k] === 'string' && /^#[0-9a-f]{6}$/.test(o[k]) ? o[k] : COLORS[k]])) as unknown as Palette
}
