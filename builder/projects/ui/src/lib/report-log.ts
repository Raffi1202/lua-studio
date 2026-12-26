import { stamp } from '@lua-builder/core'

/** Ablauf im Programm für den Fehlerbericht: die letzten Schritte und Fehler, auch vom vorigen Start. Bleibt auf dem PC. */
const KEY = 'lua-builder.log', MAX = 150
let lines: string[] | null = null
function load(): string[] { if (!lines) { try { const l: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); lines = Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : [] } catch { lines = [] } } return lines }
/** Von Adressen bleibt nur der Dateiname, sonst stünde der Ordner des Benutzers im Bericht */
const short = (t: string) => t.replace(/\b(file|app|https?):\S*\//g, '')
export function logLines(): readonly string[] { return load().map(short) }
export function logNote(text: string): void {
  const l = load(); l.push(`${stamp(new Date())}  ${short(text).slice(0, 600)}`); if (l.length > MAX) l.splice(0, l.length - MAX)
  try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { /* ohne Ablage gilt es nur bis zum Schliessen */ }
}
/** Fehler festhalten, mit der Stelle im Programm */
export function logError(e: unknown, where = ''): void { console.error(e); logNote(`${where ? where + ': ' : ''}${e instanceof Error ? `${e.name}: ${e.message} ${(e.stack ?? '').split('\n').slice(1, 4).map((x) => x.trim()).join(' ')}` : String(e)}`) }
