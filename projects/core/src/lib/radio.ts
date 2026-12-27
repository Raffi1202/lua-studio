import { RADIO_FOLDER, layoutId, projectFile, type RadioFile } from './export'
import { compareVersions } from './lua-changes'
import { readProject } from './project'
import type { RadioPort } from './ports'
import type { Project } from './types'

/*
 * Layouts auf der angeschlossenen Funke: ansehen, laden, löschen. Angefasst wird nur der Ordner `luabuild`, darin nie
 * `daten` (Sensoren und Flüge der Modelle) und nie ein anderes Layout.
 */
const LAYOUTS = `${RADIO_FOLDER}/layouts`, CHOICES = `${RADIO_FOLDER}/wahl`
/** Obergrenze der Projektdatei auf der Funke: etwas mehr, als ein Projekt mit allen Bildern braucht */
const MAX_PROJECT = 6_000_000
export interface RadioLayout { readonly id: string; readonly name: string; /** ändert sich, wenn die Dateien andere sind */ readonly mark: string; /** liegt das Projekt zum Bearbeiten dabei? */ readonly editable: boolean; /** liegt überhaupt eine Projektdatei dabei? */ readonly file: boolean }

const ascii = (d: Uint8Array): string => { let s = ''; for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192)); return s }
/** Eine beschädigte Datei gilt als leer: so wird sie beim Laden neu geschrieben */
const readOrEmpty = (port: RadioPort, radio: string, path: string): Promise<Uint8Array> => port.read(radio, path).catch((e: unknown) => { if (e instanceof Error && (e.message === 'gone' || e.message === 'denied')) throw e; return new Uint8Array() })
/** Name aus der ersten Zeile, wie ihn auch das Menü auf der Funke zeigt */
function nameOf(d: Uint8Array, id: string): string {
  const line = /^-- Lua Builder: ([^\r\n]+)/.exec(ascii(d.subarray(0, 400)))?.[1]; if (!line) return id
  try { return decodeURIComponent([...line].map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')) } catch { return id }
}
export async function radioLayouts(port: RadioPort, radio: string): Promise<readonly RadioLayout[]> {
  const files = new Map((await port.list(radio, LAYOUTS)).map((f) => [f.name, f.size])), out: RadioLayout[] = []
  for (const name of files.keys()) {
    const id = /^(lb-[0-9a-z]{7})\.lua$/.exec(name)?.[1]; if (!id) continue
    // Eine Datei, die sich nicht lesen lässt, sperrt nicht die ganze Liste: sie bleibt löschbar
    const data = await port.read(radio, `${LAYOUTS}/${name}`).catch((e: unknown) => { if (e instanceof Error && e.message === 'gone') throw e; return new Uint8Array() }), project = files.get(`${id}.json`); let sum = 0; for (const b of data) sum = (sum * 31 + b) >>> 0
    out.push({ id, name: nameOf(data, id), mark: `${sum} ${project ?? 0}`, editable: project !== undefined && project <= MAX_PROJECT, file: project !== undefined })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}
/** Steht im Gelesenen etwas, das diese Fassung nicht übernommen hat? Was hier neu dazukommt, zählt nicht. */
function lost(raw: unknown, read: unknown): boolean {
  if (typeof raw !== 'object' || raw === null) return raw !== read
  if (typeof read !== 'object' || read === null || (Array.isArray(raw) && raw.length !== (read as unknown[]).length)) return true
  return Object.entries(raw).some(([k, v]) => !Object.hasOwn(read, k) || lost(v, (read as Record<string, unknown>)[k]))
}
/** Projekt eines Layouts und wie viele Teile diese Fassung nicht kennt; null, wenn keines dabeiliegt oder es nicht zu diesem Layout gehört. Der Inhalt gilt als fremd und wird ganz geprüft. */
export async function radioProject(port: RadioPort, radio: string, layout: Pick<RadioLayout, 'id' | 'editable'>): Promise<{ readonly project: Project; readonly dropped: number } | null> {
  if (!layout.editable) return null
  const data = await readOrEmpty(port, radio, `${LAYOUTS}/${layout.id}.json`)
  try { const raw: unknown = JSON.parse(ascii(data)), r = readProject(raw); if (!r || layoutId(r.project) !== layout.id) return null; const { saves: _, synced: __, ...project } = r.project; return { project, dropped: r.dropped || (lost(raw, JSON.parse(projectFile(project))) ? 1 : 0) } } catch { return null }
}
/** Derselbe Stand? Ältere Fassungen zählen nicht. */
export function sameProject(a: Project, b: Project): boolean { return projectFile(a) === projectFile(b) }

/** Kennzahl eines Stands, um ihn später wiederzuerkennen */
export function projectMark(p: Project): string { let a = 7, b = 11; const t = projectFile(p); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a, 31) + c | 0; b = Math.imul(b ^ c, 0x01000193) } return `${(a >>> 0).toString(36)}z${(b >>> 0).toString(36)}z${t.length.toString(36)}` }
/**
 * Stand auf der Funke, den dieser PC noch nie gesehen hat und den das Laden überschreiben würde; sonst null.
 * «unread»: es liegt einer da, diese Fassung kann ihn aber nicht oder nicht ganz lesen und darum auch nicht aufheben.
 */
export async function unknownOnRadio(port: RadioPort, radio: string, project: Project): Promise<Project | 'unread' | null> {
  const id = layoutId(project), file = (await port.list(radio, LAYOUTS)).find((f) => f.name === `${id}.json`); if (!file) return null
  const found = await radioProject(port, radio, { id, editable: file.size <= MAX_PROJECT }); if (!found || found.dropped) return 'unread'
  const other = found.project
  return sameProject(other, project) || project.synced?.split('.').includes(projectMark(other)) ? null : other
}

const LEFT = /^[A-Za-z0-9_-]+\.(lua|json|png|wav|txt)\.neu$/i, FOLDERS = [RADIO_FOLDER, LAYOUTS, CHOICES, `${RADIO_FOLDER}/audio`, `${RADIO_FOLDER}/audio/de`, `${RADIO_FOLDER}/audio/en`]
/** Zu welchem Layout ein Rest gehört; leer: zum Lua, das alle Layouts gemeinsam haben */
const leftOf = (path: string): string => /\/(?:layouts|wahl)\/(lb-[0-9a-z]{7})[._-]/.exec(path)?.[1] ?? ''
/** Layouts, deren Laden unterbrochen wurde: alte und neue Teile können gemischt sein. Leerer Eintrag: das gemeinsame Lua. */
export async function interruptedOnRadio(port: RadioPort, radio: string): Promise<readonly string[]> {
  const out = new Set<string>(); for (const f of FOLDERS) for (const e of await port.list(radio, f)) if (LEFT.test(e.name)) out.add(leftOf(`${f}/${e.name}`))
  return [...out]
}

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i])
/** Vergleicht das Lua auf der Funke mit dem dieses Programms, für den Fehlerbericht */
export async function compareRuntime(port: RadioPort, radio: string, runtime: readonly RadioFile[]): Promise<{ readonly same: number; readonly other: readonly string[]; readonly missing: readonly string[] }> {
  const there = new Map<string, number>(), other: string[] = [], missing: string[] = []; let same = 0
  for (const f of FOLDERS) for (const e of await port.list(radio, f)) there.set(`${f}/${e.name}`, e.size)
  for (const f of runtime) {
    const path = `${RADIO_FOLDER}/${f.path}`, size = there.get(path)
    if (size === undefined) missing.push(f.path); else if (size !== f.data.length || (path.endsWith('.lua') && !equal(await readOrEmpty(port, radio, path), f.data))) other.push(f.path); else same++
  }
  return { same, other, missing }
}
const versionOf = (d: Uint8Array): string => /local VERSION = "(\d+(?:\.\d+)*)"/.exec(ascii(d))?.[1] ?? '0'
export interface RadioLua { readonly state: 'same' | 'old' | 'newer'; /** Fassung auf der Funke; «0»: nicht erkennbar */ readonly version: string; /** Fassung dieses Programms */ readonly mine: string }
/** Ist das Lua auf der Funke noch dieses? null: es liegt keines dort. Bei gleicher Nummer und anderem Inhalt gilt das der Funke als älter. */
export async function luaOnRadio(port: RadioPort, radio: string, runtime: readonly RadioFile[]): Promise<RadioLua | null> {
  const there = await port.list(radio, RADIO_FOLDER), main = runtime.find((f) => f.path === 'main.lua')
  if (!main || !there.some((f) => /\.luac?$/.test(f.name))) return null
  const mine = versionOf(main.data), version = there.some((f) => f.name === 'main.lua') ? versionOf(await readOrEmpty(port, radio, `${RADIO_FOLDER}/main.lua`)) : '0', d = compareVersions(version, mine)
  if (d) return { state: d > 0 ? 'newer' : 'old', version, mine }
  const { other, missing } = await compareRuntime(port, radio, runtime); return { state: other.length || missing.length ? 'old' : 'same', version, mine }
}
/** Wie weit es ist, von 0 bis 1. `writing`: ab jetzt wird auf der Funke geschrieben, vorher nur verglichen. */
export type RadioProgress = (part: number, writing: boolean) => void
/** Nur das Lua mit seinen Ansagen ersetzen. Layouts, Bilder, Projekte und der Ordner `daten` bleiben, wie sie sind. */
export async function updateLua(port: RadioPort, radio: string, runtime: readonly RadioFile[], progress?: RadioProgress): Promise<void> {
  const files = runtime.map((f) => ({ path: `${RADIO_FOLDER}/${f.path}`, data: f.data })), there = await put(port, radio, files, `${RADIO_FOLDER}/main.lua`, progress)
  const left = [...there.keys()].filter((x) => LEFT.test(x.slice(x.lastIndexOf('/') + 1)) && !leftOf(x)); if (left.length) await port.remove(radio, left)
}
/** Schreibt, was auf der Funke anders ist, `last` zuletzt. Rückgabe: was vorher in den Ordnern lag. */
async function put(port: RadioPort, radio: string, files: readonly RadioFile[], last: string, progress?: RadioProgress): Promise<ReadonlyMap<string, number>> {
  const folder = (path: string) => path.slice(0, path.lastIndexOf('/')), there = new Map<string, number>()
  for (const f of new Set(files.map((x) => folder(x.path)))) for (const e of await port.list(radio, f)) there.set(`${f}/${e.name}`, e.size)
  // Der Vergleich bekommt so viel vom Balken, wie er Arbeit macht: Was neu ist, wird geprüft, geschrieben und nachgelesen und zählt dreifach
  const bytes = (l: readonly RadioFile[]) => l.reduce((n, f) => n + f.data.length, 0), same = files.filter((f) => there.get(f.path) === f.data.length), toRead = bytes(same), share = toRead ? Math.min(0.95, toRead / (toRead + 3 * (bytes(files) - toRead))) : 0
  const equals = new Set<RadioFile>(); let read = 0
  for (const f of same) { if (equal(await readOrEmpty(port, radio, f.path), f.data)) equals.add(f); read += f.data.length; progress?.(toRead ? (share * read) / toRead : 0, false) }
  const changed = files.filter((f) => !equals.has(f))
  changed.sort((a, b) => Number(a.path === last) - Number(b.path === last))
  // Von Ethos vorübersetzte Fassungen gehören zum alten Lua
  const old = changed.map((f) => f.path.replace(/\.lua$/, '.luac')).filter((x) => x.endsWith('.luac') && there.has(x))
  if (changed.length) progress?.(share, true); else progress?.(1, false) // ab hier wird geschrieben, oder es ist schon alles da
  if (old.length) await port.remove(radio, old)
  if (changed.length) await port.write(radio, changed, (n) => progress?.(n >= 1 ? 1 : share + (1 - share) * n, true))
  return there
}
/** Ein Projekt laden: nur was sich geändert hat, das Layout selbst zuletzt. `files` kommt aus radioFiles(). */
export async function installOnRadio(port: RadioPort, radio: string, project: Pick<Project, 'id'>, files: readonly RadioFile[], progress?: RadioProgress): Promise<void> {
  const id = layoutId(project), there = await put(port, radio, files, `${LAYOUTS}/${id}.lua`, progress)
  const now = new Set(files.map((f) => f.path)), left = [...there.keys()].filter((x) => x.startsWith(`${LAYOUTS}/${id}-`) && x.endsWith('.png') && !now.has(x))
  // Reste eines früheren Abbruchs sind erledigt, ausser ein anderes Layout ist selbst noch gemischt
  for (const path of there.keys()) if (LEFT.test(path.slice(path.lastIndexOf('/') + 1))) { const o = leftOf(path); if (!o || o === id || !there.has(`${LAYOUTS}/${o}.lua`)) left.push(path) }
  left.push(...orphans([...there.keys()].filter((x) => x.startsWith(`${LAYOUTS}/`)).map((x) => x.slice(LAYOUTS.length + 1)), id).map((n) => `${LAYOUTS}/${n}`))
  if (left.length) await port.remove(radio, [...new Set(left)])
}
/** Bilder, Projekt und Vorübersetztes von Layouts, die es nicht mehr gibt: ein Löschen wurde unterbrochen */
function orphans(names: readonly string[], except: string): string[] {
  const cut = new Set(names.filter((n) => LEFT.test(n)).map((n) => n.slice(0, 10)))
  return names.filter((n) => { const id = /^(lb-[0-9a-z]{7})(\.(luac|json)|-\d{1,3}\.png)$/.exec(n)?.[1]; return !!id && id !== except && !names.includes(`${id}.lua`) && !cut.has(id) })
}
/** Layout mit Bildern und Projekt löschen */
export async function removeFromRadio(port: RadioPort, radio: string, id: string): Promise<void> {
  const all = (await port.list(radio, LAYOUTS)).map((f) => f.name), mine = [...all.filter((n) => n.startsWith(id) && /^(\.luac|(\.(lua|json)|-\d{1,3}\.png)(\.neu)?)$/.test(n.slice(id.length))), ...orphans(all, id)]
  // Das Layout zuerst: bricht es danach ab, bleibt nichts Halbes in der Liste
  mine.sort((a, b) => Number(b === `${id}.lua`) - Number(a === `${id}.lua`))
  const choices = (await port.list(radio, CHOICES)).map((f) => f.name).filter((n) => n.startsWith(`${id}_`) && /\.txt(\.neu)?$/.test(n))
  if (mine.length || choices.length) await port.remove(radio, [...mine.map((n) => `${LAYOUTS}/${n}`), ...choices.map((n) => `${CHOICES}/${n}`)])
}
