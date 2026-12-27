// Modelldatei zum Prüfen: Kopf, Name und Schluss sind nachgebaut, die zwölf Sensoreinträge hat Ethos 26.2.1 im Simulator geschrieben
const SENSOREN = Buffer.from('00000000000a500b0c455343205370616e6e756e67020201000000006419000000e803000000000000102700000000010a500b09455343205374726f6d0402010000000060ea00000a001d00102700000000000a600b0c45534320447265687a61686c2900010000000090d00300000101020101102700000000010a600b0d4553432056657262726175636805000100000000983a000000102700000000000a700b094553432054656d702e170001e2ffffff640000000000000000102700000000001a10f00356465219000100000000640000000010273200000000001801f104525353491f0001000000006400000000102720000000230000002a0000002d00000000000100001a00010548c3b668650a0201f0d8ffffa08601000001102700000100ff010003044c69506f02020100000000c00d000000e80300000000000010270200000000100251095869636f79204547540000010000000010270000001027e803000000000000000004011400000000000852782052535349311f000101ffffff0000000000102701060000000000000443454c4c020201c0bdf0ff40420f00', 'hex')
const crc = (d) => { let c = 0; for (const b of d) { c ^= b << 8; for (let i = 0; i < 8; i++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xffff } return c }
/** Ethos schreibt die Zahl der Sensoren (u16) direkt vor den ersten */
const zaehle = (b) => (b === SENSOREN ? 12 : b.zahl ?? 0)
export function modelldatei(name = 'Extra 330', { sensoren = SENSOREN, zahl = zaehle(sensoren), fassung = [2, 29], modell = true } = {}) {
  const n = Buffer.from(name), rumpf = Buffer.concat([Buffer.from([0, 0, n.length]), n, Buffer.alloc(300), Buffer.from([zahl & 255, zahl >> 8]), sensoren, Buffer.from('UUUU')]), kopf = Buffer.alloc(16)
  kopf.write('FRSK'); kopf.writeUInt16LE(1, 4); kopf[6] = fassung[0]; kopf[7] = fassung[1]; kopf.writeUInt32LE(rumpf.length, 8); kopf[12] = modell ? 0x81 : 0x80; kopf.writeUInt16LE(crc(rumpf), 14)
  return new Uint8Array(Buffer.concat([kopf, rumpf]))
}
/** Eintrag eines S.Port-Sensors nach demselben Muster */
export function sensor(name, appId, { physId = 0x0a, subId = 0, band = 0, einheit = 2, art = 0 } = {}) {
  const n = Buffer.from(name), k = Buffer.from([art, 0, band, 0, subId ?? 0xff, physId, appId & 255, appId >> 8, n.length]), r = Buffer.alloc(19)
  r[0] = einheit; r.writeInt32LE(0, 3); r.writeInt32LE(100000, 7); r.writeInt32LE(10000, 15)
  return Object.assign(Buffer.concat([k, n, r]), { zahl: 1 })
}
export const sensoren = (...l) => Object.assign(Buffer.concat(l), { zahl: l.length })
