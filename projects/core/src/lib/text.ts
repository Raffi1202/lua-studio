import type { Align } from './types'
/** Text auf höchstens n Zeichen kürzen, ohne ein Emoji in der Mitte zu trennen */
export function cutText(text: string, n: number): string { const t = text.slice(0, n); return text.length > n && /[\ud800-\udbff]$/.test(t) ? t.slice(0, -1) : t }
/** Reihenfolge der Ausrichtungen, im Lua 1 bis 3 */
export const ALIGNS: readonly Align[] = ['left', 'center', 'right']
