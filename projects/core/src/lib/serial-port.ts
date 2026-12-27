import { RADIO_FOLDER, type RadioFile } from './export'
import type { RadioDiagnosis, RadioEntry, RadioFault, RadioInfo, RadioModel, RadioModelFile, RadioPort } from './ports'
import type { SerialRadio } from './serial'

/*
 * Funke im USB-Modus «Seriell» als Anschluss zum Lesen, Laden und Löschen. Angefasst wird wie am Laufwerk (electron/funke.cjs) nur
 * der Ordner `luabuild`, darin nie `daten`. Ethos kennt hier kein Umbenennen: Die Dateien werden direkt überschrieben. Vorher kommt
 * eine kleine Datei «….neu» dazu und verschwindet erst, wenn alles geschrieben und nachgelesen ist. Bricht es ab, bleibt sie liegen.
 */
const PART = '[A-Za-z0-9_-]{1,60}', CHOICE = 'luabuild/wahl/lb-[0-9a-z]{7}_[A-Za-z0-9_-]{1,120}\\.txt'
const OWN = `(luabuild/(?!daten/)(${PART}/){0,3}${PART}\\.(lua|json|png|wav)|${CHOICE})`
const FOLDER = new RegExp(`^luabuild(/(?!daten(/|$))${PART}){0,3}$`, 'i'), FILE = new RegExp(`^${OWN}$`, 'i'), LEFT = new RegExp(`^${OWN}\\.neu$`, 'i')
const GONE = new RegExp(`^(luabuild/(${PART}\\.luac|layouts/lb-[0-9a-z]{7}(\\.(lua|luac|json)|-\\d{1,3}\\.png))|${CHOICE})$`)
const MAX = { files: 1000, one: 8e6, all: 40e6 }
const fail = (f: RadioFault): Error => new Error(f)
const checked = (x: string, ...to: RegExp[]): string => { if (!to.some((r) => r.test(x))) throw fail('other'); return x }
const parent = (path: string): string => path.slice(0, path.lastIndexOf('/'))
const base = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
const same = (a: Uint8Array | null, b: Uint8Array): boolean => !!a && a.length === b.length && a.every((x, i) => x === b[i])
const text = (d: Uint8Array): string => { let s = ''; for (let i = 0; i < d.length; i += 4096) s += [...d.subarray(i, i + 4096)].map((b) => '%' + b.toString(16).padStart(2, '0')).join(''); try { return decodeURIComponent(s) } catch { return [...d].map((b) => String.fromCharCode(b)).join('') } }
/** Merkdatei: je Layout eine und eine für das gemeinsame Lua */
const markerOf = (path: string): string => { const id = /^luabuild\/(?:layouts|wahl)\/(lb-[0-9a-z]{7})[._-]/i.exec(path)?.[1]; return id ? `${RADIO_FOLDER}/layouts/${id}.lua.neu` : `${RADIO_FOLDER}/main.lua.neu` }

export class SerialPort implements RadioPort {
  /** Was auf der Funke liegt, solange diese Verbindung steht. Diese Dateien ändert nur Lua Studio V2. */
  private readonly seen = new Map<string, Uint8Array>()
  private constructor(private readonly radio: SerialRadio, readonly id: string, private readonly at: string, private readonly onCard: boolean, private readonly settings: string, private readonly problem?: 'noCard') {}
  /** Nach dem Verbinden: Kennung lesen und nachsehen, wo Ethos seine Skripte sucht */
  static async on(radio: SerialRadio): Promise<SerialPort> {
    if (!radio.writable) throw new Error('old')
    const local = await radio.local(), id = (await radio.read(`${local}/radio.cpuid`)) ?? (await radio.read('SD:/sdcard.cpuid')), hex = id && id.length && id.length <= 64 ? [...id].map((b) => b.toString(16).padStart(2, '0')).join('') : `seriell-${radio.board}`
    // Wie am Laufwerk: ab Fassung 2.19 der Einstellungsdatei steht der Speicherort in ihrem letzten Byte
    const e = await radio.read(`${local}/radio.bin`), card = !!(await radio.folder('SD:/')), known = !!e && e.length > 8
    const onCard = known ? (e[5] > 0 || e[6] > 2 || (e[6] === 2 && e[7] >= 19)) && (e[e.length - 1] & 32) !== 0 : card && (!!(await radio.folder(`SD:/scripts/${RADIO_FOLDER}`)) || !(await radio.folder(`${local}/scripts/${RADIO_FOLDER}`)))
    return new SerialPort(radio, hex, `${onCard ? 'SD:' : local}/scripts`, onCard, known ? [...e.subarray(5, 8)].join('.') : '', onCard && !card ? 'noCard' : undefined)
  }
  get closed(): boolean { return this.radio.closed }
  close(): void { this.radio.close() }
  private full(path: string): string { return `${this.at}/${path}` }
  /** Jeder Fehler der Verbindung heisst hier: Funke weg */
  private async via<T>(radio: string, f: () => Promise<T>): Promise<T> {
    if (radio !== this.id || this.closed || this.problem) throw fail('gone')
    try { return await f() } catch (e) { if (e instanceof Error && ['silent', 'refused', 'gone'].includes(e.message)) { this.close(); throw fail('gone') } throw e }
  }
  /** Ist der Speicher mit den Skripten noch da? */
  private async there(): Promise<boolean> { return !!(await this.radio.folder(`${this.at.slice(0, -'/scripts'.length)}/`)) }
  /** Leer, wenn es den Ordner nicht gibt; ist er da und lässt sich nicht lesen, ist das ein Fehler */
  private async folder(path: string): Promise<readonly RadioEntry[]> {
    const l = await this.radio.folder(this.full(path)); if (l) return l.filter((x) => !x.folder)
    for (let up = path; up; ) { const own = base(up); up = up.includes('/') ? parent(up) : ''; const all = await this.radio.folder(up ? this.full(up) : this.at); if (all) { if (all.some((x) => x.folder && x.name.toLowerCase() === own.toLowerCase())) throw fail('other'); return [] } }
    if (!(await this.there())) throw fail('other')
    return []
  }
  async find(): Promise<readonly RadioInfo[]> { return this.closed ? [] : [{ id: this.id, name: this.radio.board, ...(this.problem ? { problem: this.problem } : {}) }] }
  list(radio: string, folder: string): Promise<readonly RadioEntry[]> { return this.via(radio, async () => this.folder(checked(folder, FOLDER))) }
  read(radio: string, path: string): Promise<Uint8Array> {
    return this.via(radio, async () => {
      const known = this.seen.get(checked(path, FILE)); if (known) return known
      const d = await this.radio.read(this.full(path)); if (!d || d.length > MAX.one) throw fail('other')
      if (!path.endsWith('.txt')) this.seen.set(path, d)
      return d
    })
  }
  /** Ordner samt denen darüber anlegen */
  private async makeFolder(path: string): Promise<void> {
    const parts = path.split('/'); let at = this.at
    if (!(await this.radio.folder(at)) && !(await this.radio.makeFolder(at))) throw fail('denied')
    for (const p of parts) { at += `/${p}`; if (!(await this.radio.folder(at)) && !(await this.radio.makeFolder(at))) throw fail('denied') }
  }
  write(radio: string, files: readonly RadioFile[], progress?: (part: number) => void): Promise<void> {
    return this.via(radio, async () => {
      if (files.length > MAX.files) throw fail('other')
      let all = 0; for (const f of files) { checked(f.path, FILE); if (f.data.length > MAX.one) throw fail('other'); all += f.data.length } if (all > MAX.all) throw fail('other')
      const markers = [...new Set(files.map((f) => markerOf(f.path)))], made: string[] = []; let done = 0, work = 2 * all, begun = false, full = false
      const step = (n: number): void => { done += n; progress?.(work ? Math.min(1, done / work) : 1) }
      try {
        for (const o of new Set([...files.map((f) => parent(f.path)), ...markers.map(parent)])) await this.makeFolder(o)
        // Wird etwas ersetzt, zuerst mit der Merkdatei prüfen, ob der Zuwachs Platz hat: danach gibt es kein Zurück
        const sizes = new Map<string, number>(); for (const o of new Set(files.map((f) => parent(f.path)))) for (const e of await this.folder(o)) sizes.set(`${o}/${e.name}`, e.size)
        const more = files.reduce((n, f) => n + (sizes.has(f.path) ? Math.max(0, f.data.length - sizes.get(f.path)!) : f.data.length + 4096), 0), probe = more > 0 && files.some((f) => sizes.has(f.path)) ? markers[0] : null
        if (probe) work += more // Platztest, Schreiben und Nachlesen zählen alle
        for (const m of markers) { if ((await this.folder(parent(m))).some((x) => x.name === base(m))) continue; made.push(m); if (!(await this.radio.write(this.full(m), Uint8Array.of(10)))) throw fail('denied') }
        if (probe) { if (!(await this.radio.write(this.full(probe), new Uint8Array(more).fill(10), step))) { await this.radio.write(this.full(probe), Uint8Array.of(10)); throw fail((await this.there()) ? 'full' : 'other') } if (!(await this.radio.write(this.full(probe), Uint8Array.of(10)))) throw fail('denied') }
        for (const f of files) {
          begun = true; this.seen.delete(f.path)
          if (!(await this.radio.write(this.full(f.path), f.data, step))) { full = await this.there(); throw fail('full') }
          if (!same(await this.radio.read(this.full(f.path)), f.data)) throw fail('verify')
          step(f.data.length)
          if (!f.path.endsWith('.txt')) this.seen.set(f.path, f.data)
        }
        for (const m of markers) if (!(await this.radio.remove(this.full(m)))) throw fail('other')
      } catch (e) {
        // Ab der ersten Datei sind alte und neue Teile gemischt: Die Merkdateien bleiben liegen
        if (begun) { if (this.closed || (e instanceof Error && ['silent', 'refused', 'gone'].includes(e.message))) this.close(); throw fail(full ? 'full' : 'cut') }
        for (const m of made) await this.radio.remove(this.full(m)).catch(() => false)
        throw e
      }
    })
  }
  remove(radio: string, paths: readonly string[]): Promise<void> {
    return this.via(radio, async () => {
      if (paths.length > MAX.files) throw fail('other'); paths.forEach((p) => checked(p, GONE, LEFT))
      for (const p of paths) { this.seen.delete(p); if (!(await this.radio.remove(this.full(p))) && (await this.folder(parent(p))).some((x) => x.name === base(p))) throw fail('other') }
    })
  }
  /** Einstellungen des Luas je Modell («daten/<Modell>.txt»), nur lesend und nie die Flüge */
  private async notes(not: RegExp, left = false): Promise<readonly RadioEntry[]> { const all = await this.folder(`${RADIO_FOLDER}/daten`); return all.filter((x) => (x.name.endsWith('.txt') || (left && /\.txt\.(neu|sof)$/.test(x.name) && !all.some((y) => y.name === x.name.slice(0, -4)))) && !not.test(x.name)).sort((a, b) => (a.name < b.name ? -1 : 1)) }
  diagnose(radio: string): Promise<RadioDiagnosis> {
    return this.via(radio, async () => {
      const BIG = 20_000, notes = await this.notes(/-fluege\.txt(\.(neu|sof))?$/, true), texts: { name: string; text: string }[] = []
      const errors = (await this.folder(RADIO_FOLDER)).filter((x) => x.name === 'fehler.txt')
      for (const [f, at] of [...errors.map((x) => [x, ''] as const), ...notes.slice(0, 100).map((x) => [x, 'daten/'] as const)]) {
        const d = await this.radio.read(this.full(`${RADIO_FOLDER}/${at}${f.name}`)); texts.push({ name: f.name, text: d ? text(d.subarray(0, BIG)) + (d.length > BIG ? '\n… (+)' : '') : '? EIO' })
      }
      if (notes.length > 100) texts.push({ name: '…', text: `+ ${notes.length - 100}` })
      return { settings: this.settings, onCard: this.onCard, free: null, texts }
    })
  }
  models(radio: string): Promise<readonly RadioModel[]> {
    return this.via(radio, async () => {
      const out: RadioModel[] = []
      for (const f of (await this.notes(/-(fluege|frueher|weg)\.txt$/)).filter((x) => /^[A-Za-z0-9_-]{1,120}\.txt$/.test(x.name) && x.size <= 200_000).slice(0, 200)) {
        const d = await this.radio.read(this.full(`${RADIO_FOLDER}/daten/${f.name}`)), t = d ? text(d) : '', line = (k: string) => new RegExp(`^${k}=([^\\r\\n]*)`, 'm').exec(t)?.[1] ?? '', phases = line('phasen').split('\t').map((p) => p.trim()).filter(Boolean)
        if (phases.length) out.push({ name: (line('modell').trim() || f.name.slice(0, -4)).slice(0, 60), phases: phases.slice(0, 20).map((p) => p.slice(0, 60)), layout: line('layout').trim().slice(0, 60) })
      }
      return out
    })
  }
  modelFiles(radio: string, progress?: (part: number) => void): Promise<readonly RadioModelFile[]> { return this.via(radio, () => this.radio.modelFiles(this.onCard, progress)) }
  /** Nichts zwischengespeichert: Schliessen genügt */
  async eject(): Promise<boolean> { this.close(); return true }
}
