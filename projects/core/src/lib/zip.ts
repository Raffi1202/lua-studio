/** Kleiner ZIP-Schreiber ohne Kompression, mit dem Datum des Exports: Programme, die nach dem Datum gehen, erkennen die neueren Dateien */
const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
function crc32(d: Uint8Array): number { let c = 0xffffffff; for (const b of d) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const bytes = (...parts: readonly (readonly [number, 2 | 4])[]) => Uint8Array.from(parts.flatMap(([x, n]) => Array.from({ length: n }, (_, i) => (x >>> (8 * i)) & 255)))
/** Pfade nur aus Zeichen des ASCII-Bereichs */
export function zip(files: readonly { readonly path: string; readonly data: Uint8Array }[], now = new Date()): Uint8Array {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), day = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const out: Uint8Array[] = [], index: Uint8Array[] = []; let at = 0
  for (const f of files) {
    const name = Uint8Array.from([...f.path].map((c) => c.charCodeAt(0))), n = f.data.length
    // Version 2.0, keine Kompression, Zeit und Datum, Prüfsumme, Grössen, Länge des Namens
    const head = [[20, 2], [0, 2], [0, 2], [time, 2], [day, 2], [crc32(f.data), 4], [n, 4], [n, 4], [name.length, 2], [0, 2]] as const
    out.push(bytes([0x04034b50, 4], ...head), name, f.data)
    index.push(bytes([0x02014b50, 4], [20, 2], ...head, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), name)
    at += 30 + name.length + n
  }
  const size = index.reduce((n, x) => n + x.length, 0)
  const all = [...out, ...index, bytes([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])]
  const zipped = new Uint8Array(all.reduce((n, x) => n + x.length, 0)); let p = 0
  for (const x of all) { zipped.set(x, p); p += x.length }
  return zipped
}
