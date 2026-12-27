import { UNKNOWN_FILE } from './unknown'
import { utf8 } from './export'
import type { RadioModelFile, SerialChannel } from './ports'

/*
 * Funke im USB-Modus «Seriell»: Fernsteuerprotokoll von Ethos (Fassung 11, ab Ethos 26), hier nur mit den Befehlen zum Lesen.
 * Rahmen: 0xE7, Befehl, Folgenummer, Länge (u16), Nutzdaten, CRC-16/XMODEM. Eine Antwort trägt das oberste Bit im Befehl, beginnt mit
 * Status und Merkmalen (Bit 0: letzter Teil) und kann in mehreren Rahmen kommen. Die Funke fragt zuerst auf ihrem Bildschirm.
 */
const SYNC = 0xe7, VERSION = 11, MAX_DATA = 1024
const HELLO = 0x01, ALIVE = 0x1b, LIST = 0x30, READ = 0x31, CONNECTION = 0xc2
const MODELS = { files: 400, size: 300_000, depth: 3 }
/** «refused»: auf der Funke abgelehnt; «silent»: keine Antwort; «gone»: Kabel weg; «broken»: unerwartete Antwort */
export type SerialFault = 'refused' | 'silent' | 'gone' | 'broken'

export function crc16(d: Uint8Array): number { let c = 0; for (const b of d) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff } return c }
export function serialFrame(command: number, sequence: number, data: Uint8Array): Uint8Array {
  const body = Uint8Array.from([command, sequence, data.length & 255, data.length >> 8, ...data]), c = crc16(body); return Uint8Array.from([SYNC, ...body, c & 255, c >> 8])
}
/** Zerlegt den Datenstrom in Rahmen; was nicht stimmt, wird übersprungen */
export function frameReader(found: (command: number, sequence: number, data: Uint8Array) => void): (bytes: Uint8Array) => void {
  let buffer: number[] = []
  return (bytes) => {
    for (const b of bytes) buffer.push(b)
    for (;;) {
      const at = buffer.indexOf(SYNC); if (at < 0) { buffer = []; return } if (at) buffer = buffer.slice(at)
      if (buffer.length < 5) return
      const n = buffer[3] | (buffer[4] << 8); if (n > MAX_DATA) { buffer = buffer.slice(1); continue }
      if (buffer.length < n + 7) return
      const body = Uint8Array.from(buffer.slice(1, n + 5)); if ((buffer[n + 5] | (buffer[n + 6] << 8)) !== crc16(body)) { buffer = buffer.slice(1); continue }
      buffer = buffer.slice(n + 7); found(body[0], body[1], body.slice(4))
    }
  }
}
const joined = (parts: readonly Uint8Array[]): Uint8Array => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out }
const readText = (d: Uint8Array): string => { try { return decodeURIComponent([...d].map((b) => '%' + b.toString(16).padStart(2, '0')).join('')) } catch { return '' } }

/** Eine Verbindung. Jede neue muss auf der Funke bestätigt werden, darum bleibt sie bis zum Schliessen offen. */
export class SerialRadio {
  private sequence = 0
  private readonly open = new Map<number, { readonly parts: Uint8Array[]; readonly done: (status: number | null) => void }>()
  private accepted: boolean | null = null
  private ended = false
  private readonly waiting = new Set<() => void>()
  /** Bezeichnung wie «X18RS» und Fassung von Ethos, sobald verbunden */
  board = ''
  firmware = ''
  constructor(private readonly channel: SerialChannel) {
    channel.listen(frameReader((c, s, d) => this.frame(c, s, d)), () => { this.ended = true; for (const o of [...this.open.values()]) o.done(null); this.wake() })
  }
  get closed(): boolean { return this.ended }
  private wake(): void { for (const f of [...this.waiting]) f() }
  private frame(command: number, sequence: number, data: Uint8Array): void {
    if (sequence === 0) { if (command === CONNECTION && data.length) { this.accepted = data[0] !== 0; this.wake() } return }
    const o = this.open.get(sequence); if (!o || !(command & 0x80) || data.length < 2) return
    o.parts.push(data.slice(2)); if (data[1] & 1) o.done(data[0] > 127 ? data[0] - 256 : data[0])
  }
  /** Status null: keine Antwort oder Kabel weg */
  private ask(command: number, data: Uint8Array, ms: number): Promise<{ readonly status: number | null; readonly data: Uint8Array }> {
    this.sequence = (this.sequence % 255) + 1; const s = this.sequence, parts: Uint8Array[] = []
    return new Promise((answer) => {
      const stop = this.channel.later(ms, () => done(null)), done = (status: number | null) => { stop(); this.open.delete(s); answer({ status, data: joined(parts) }) }
      if (this.ended) { done(null); return }
      this.open.set(s, { parts, done }); void this.channel.write(serialFrame(command, s, data)).catch(() => done(null))
    })
  }
  private fault(status: number | null): Error { return new Error((this.ended ? 'gone' : status === null ? 'silent' : status === -2 ? 'refused' : 'broken') satisfies SerialFault) }
  /** Anmelden und warten, bis die Verbindung auf der Funke erlaubt ist. Manche Fassungen antworten erst danach. */
  async connect(ms = 60_000): Promise<void> {
    let no = (): void => undefined; const refused = new Promise<null>((stop) => { no = () => { if (this.accepted === false || this.ended) stop(null) }; this.waiting.add(no) })
    try {
      const hello = await Promise.race([this.ask(HELLO, Uint8Array.of(VERSION), ms), refused])
      if (!hello) throw this.fault(-2)
      if (hello.status !== 0) throw this.fault(hello.status)
      const d = hello.data, end = d.indexOf(0, 4); this.firmware = [...d.slice(1, 4)].join('.'); this.board = readText(d.slice(4, end < 0 ? d.length : end))
      if ((await this.ask(ALIVE, new Uint8Array(), 5000)).status === 0) this.accepted = true
      if (this.accepted === null) await new Promise<void>((go) => { const stop = this.channel.later(ms, () => go()), f = () => { if (this.accepted !== null || this.ended) { stop(); this.waiting.delete(f); go() } }; this.waiting.add(f) })
      if (!this.accepted) throw this.fault(this.accepted === false ? -2 : null)
    } finally { this.waiting.delete(no) }
  }
  private async folder(path: string): Promise<readonly { readonly name: string; readonly folder: boolean; readonly size: number }[] | null> {
    const r = await this.ask(LIST, Uint8Array.from([...utf8(path), 0]), 15_000); if (r.status === null) throw this.fault(null); if (r.status) return null
    const d = r.data, out: { name: string; folder: boolean; size: number }[] = []
    for (let i = 0; i + 5 < d.length; ) { const end = d.indexOf(0, i + 5); if (end < 0) break; const name = readText(d.slice(i + 5, end)); if (name && !name.startsWith('.')) out.push({ name, folder: d[i] !== 0, size: (d[i + 1] | (d[i + 2] << 8) | (d[i + 3] << 16) | (d[i + 4] << 24)) >>> 0 }); i = end + 1 }
    return out
  }
  /** Alle Modelldateien von RADIO und SD-Karte, wie `modelFiles` am Laufwerk */
  async modelFiles(progress?: (part: number) => void): Promise<readonly RadioModelFile[]> {
    const found: { readonly full: string; readonly path: string }[] = []
    const walk = async (root: string, rel: string, depth: number): Promise<void> => {
      for (const f of [...((await this.folder(root + (rel && `/${rel}`))) ?? [])].sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const path = rel ? `${rel}/${f.name}` : f.name; if (found.length >= MODELS.files) return
        if (f.folder) { if (depth < MODELS.depth) await walk(root, path, depth + 1) } else if (/\.bin$/i.test(f.name) && f.size <= MODELS.size) found.push({ full: `${root}/${path}`, path })
      }
    }
    await walk('/models', '', 0); await walk('SD:/models', '', 0)
    for (const root of ['/scripts/luabuild/wahl', 'SD:/scripts/luabuild/wahl']) for (const f of (await this.folder(root)) ?? []) if (!f.folder && f.size <= 8000 && UNKNOWN_FILE.test(`luabuild/wahl/${f.name}`)) found.push({ full: `${root}/${f.name}`, path: `luabuild/wahl/${f.name}` })
    const out: RadioModelFile[] = []
    for (const [i, f] of found.entries()) {
      const r = await this.ask(READ, Uint8Array.from([0, 0, 0, 0, ...utf8(f.full), 0]), 20_000); if (r.status === null) throw this.fault(null)
      if (r.status === 0) out.push({ path: f.path, data: r.data }); progress?.((i + 1) / found.length)
    }
    return out
  }
  close(): void { this.channel.close() }
}
