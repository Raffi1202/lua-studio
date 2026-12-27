/*
 * Sensoren aus der Modelldatei von Ethos lesen, nur lesend. Der Aufbau ist nicht dokumentiert, er stammt aus dem Vergleich mit dem
 * Modell-JSON des Ethos-Simulators (26.2.1, 27.12.2026). Darum gilt: Passt etwas nicht genau, ist die Datei «nicht lesbar» (null),
 * und das Programm zeigt alles wie ohne Funke. Lieber keine Sensoren als falsche.
 *
 * Kopf (16 Byte): «FRSK», u16, Struktur major, minor, u32 Länge des Rumpfs, u8 Merkmale (Bit 0: Modell), u8 Funke, u16 CRC-16/XMODEM.
 * Rumpf: zwei Byte, dann die Länge des Namens und der Name.
 * Sensor: Art, Modul, Band, Empfänger, Teilwert (0xFF: keiner), Physical ID, AppID (u16), Länge des Namens, Name, Einheit,
 *   Kommastellen, Merkmal, kleinster und grösster Wert (i32), danach je Art Verschiedenes.
 */
import { utf8 } from './export'
import type { RadioModelFile } from './ports'
import { crc16 } from './serial'
import { UNKNOWN_FILE, readUnknown, type UnknownSensor } from './unknown'

export type SensorKind = 'sport' | 'diy' | 'crsf' | 'calculated'
export interface ModelSensor {
  readonly kind: SensorKind
  readonly name: string
  /** Nummer der Einheit, wie sie auch das Lua kennt (UNIT_…) */
  readonly unit: number
  /** Nur bei «sport» und «diy» */
  readonly appId: number; readonly physId: number; readonly band: number
  /** null: der Sensor hat keine Teilwerte */
  readonly subId: number | null
}
export interface ModelContent { readonly name: string; readonly sensors: readonly ModelSensor[] }

const HEAD = 16, KEY = 8
const KINDS: Readonly<Record<number, SensorKind>> = { 0: 'sport', 1: 'calculated', 2: 'diy', 4: 'crsf' }
/** Geprüft sind die Strukturen 2.20 (Ethos 26.1) bis 2.29 (26.2). Eine neuere kann anders aufgebaut sein. */
const MINOR_FROM = 20, MINOR_TO = 29
/** Zwischen zwei Sensoren liegen höchstens so viele Byte (Grenzen, Rücksetzbedingung, Eigenheiten der Art) */
const GAP = 90

/** UTF-8 streng gelesen; null: kein sauberer Text */
function text(d: Uint8Array): string | null {
  try { const t = decodeURIComponent([...d].map((b) => '%' + b.toString(16).padStart(2, '0')).join('')); return /[\u0000-\u001f\u007f\ufffe\uffff]/.test(t) ? null : t } catch { return null }
}
/** Steht hier ein Sensor? Sonst null. `end`: gleich nach dem festen Teil */
function sensorAt(d: Uint8Array, v: DataView, o: number): { readonly sensor: ModelSensor; readonly end: number } | null {
  const kind = KINDS[d[o]]; if (!kind) return null
  const bus = kind === 'sport' || kind === 'diy', n = d[o + KEY]
  if (!n || n > 40 || o + KEY + n + 12 > d.length) return null
  if (bus ? d[o + 1] > 3 || d[o + 2] > 3 || d[o + 3] > 3 || (d[o + 4] > 63 && d[o + 4] !== 0xff) || d[o + 5] > 31 : false) return null
  const appId = bus ? v.getUint16(o + 6, true) : 0; if (bus && !appId) return null
  if (kind === 'crsf' && (d[o + 1] === 0 || d[o + 1] > 3 || d[o + 2] === 0 || d[o + 6] || d[o + 7])) return null
  if (kind === 'calculated' && (d[o + 1] > 30 || d.subarray(o + 2, o + KEY).some((x) => x))) return null
  const name = text(d.subarray(o + KEY + 1, o + KEY + 1 + n)), p = o + KEY + 1 + n; if (name === null || !name.trim()) return null
  if (d[p] > 90 || d[p + 1] > 7 || d[p + 2] > 1) return null
  const low = v.getInt32(p + 3, true), high = v.getInt32(p + 7, true); if (low >= high) return null
  return { sensor: { kind, name, unit: d[p], appId, physId: bus ? d[o + 5] : 0, band: bus ? d[o + 2] : 0, subId: bus && d[o + 4] !== 0xff ? d[o + 4] : null }, end: p + 11 }
}
/** Inhalt einer Modelldatei; null: keine, beschädigt oder ein Aufbau, den diese Fassung nicht kennt */
export function readModelFile(d: Uint8Array): ModelContent | null {
  if (d.length < HEAD + 4 || String.fromCharCode(...d.subarray(0, 4)) !== 'FRSK') return null
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength)
  if (d[6] !== 2 || d[7] < MINOR_FROM || d[7] > MINOR_TO || !(d[12] & 1)) return null
  if (v.getUint32(8, true) !== d.length - HEAD || v.getUint16(14, true) !== crc16(d.subarray(HEAD))) return null
  const n = d[HEAD + 2], name = text(d.subarray(HEAD + 3, HEAD + 3 + n)); if (name === null) return null
  // Die Sensoren stehen am Stück, direkt davor ihre Zahl (u16). Ohne passende Zahl ist es keine Sensorliste, sondern ein zufälliger Treffer.
  const runs: { readonly sensor: ModelSensor; readonly count: number }[][] = []; let last = 0
  for (let o = HEAD + 3 + n; o + KEY < d.length; ) {
    const s = sensorAt(d, v, o); if (!s) { o++; continue }
    if (!runs.length || o - last > GAP) runs.push([])
    runs.at(-1)!.push({ sensor: s.sensor, count: v.getUint16(o - 2, true) })
    o = last = s.end
  }
  let best: readonly ModelSensor[] = []
  for (const r of runs) for (let i = 0; i < r.length; i++) { const c = r[i].count; if (c > best.length && c <= r.length - i) best = r.slice(i, i + c).map((x) => x.sensor) }
  // Eine lange Folge ohne passende Zahl: Aufbau anders als bekannt
  return best.length || runs.every((r) => r.length < 3) ? { name, sensors: best } : null
}

/** Name in einer Datei von Ethos 1.x; ihre Sensoren sind anders abgelegt. Ethos schreibt sie neu, sobald man das Modell lädt. */
function oldName(d: Uint8Array): string | null { return d.length > HEAD + 4 && String.fromCharCode(...d.subarray(0, 4)) === 'FRSK' && d[6] === 1 && d[12] & 1 && d[HEAD + 2] <= 40 ? text(d.subarray(HEAD + 3, HEAD + 3 + d[HEAD + 2])) : null }

/** Modell auf der Funke; `sensors` null: Datei nicht lesbar, `old`: seit Ethos 1.x nie mehr geöffnet */
export interface ModelOnRadio { /** Pfad ohne «.bin», wie ihn Ethos dem Lua nennt */ readonly path: string; /** Dateiname, unter dem das Lua seine Einstellungen führt */ readonly key: string; readonly name: string; readonly sensors: readonly ModelSensor[] | null; readonly old: boolean; /** nach «Sensoren suchen» mitgehört, von Ethos nicht erkannt */ readonly unknown: readonly UnknownSensor[] }
/** Wie `dateiZu` in speicher.lua: jedes Byte ausser Buchstaben, Ziffern und «-» wird zu «_» */
export function modelKey(path: string): string { let s = ''; for (const b of utf8(path.replace(/\.bin$/i, ''))) { const c = String.fromCharCode(b); s += /[A-Za-z0-9-]/.test(c) ? c : '_' } return s }
/** Alle Modelle, nach Namen. Liegt dasselbe auf RADIO und der SD-Karte, gilt das zuletzt geänderte; ohne Zeitangabe («Seriell») das zuerst gelesene. */
export function modelsOnRadio(files: readonly RadioModelFile[]): readonly ModelOnRadio[] {
  const by = new Map<string, RadioModelFile>(), notes = new Map<string, readonly UnknownSensor[]>()
  for (const f of files) {
    const note = UNKNOWN_FILE.exec(f.path); if (note) { notes.set(note[1], readUnknown(f.data)); continue }
    const o = by.get(f.path); if (!o || (f.time ?? 0) > (o.time ?? 0)) by.set(f.path, f) }
  return [...by.values()].map((f) => {
    const path = f.path.replace(/\.bin$/i, ''), m = readModelFile(f.data), old = m ? null : oldName(f.data)
    return { path, key: modelKey(path), name: (m?.name ?? old)?.trim() || path.slice(path.lastIndexOf('/') + 1), sensors: m?.sensors ?? null, old: old !== null, unknown: notes.get(modelKey(path)) ?? [] }
  }).sort((a, b) => a.name.localeCompare(b.name) || (a.path < b.path ? -1 : 1))
}
