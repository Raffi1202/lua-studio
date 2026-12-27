// Funke im Modus «Seriell»: Protokoll gegen eine nachgestellte Funke, nur Lesebefehle
import test from 'node:test'
import assert from 'node:assert/strict'
import * as K from '../dist/core/fesm2022/lua-builder-core.mjs'
import { modelldatei } from './modelldatei.mjs'

const z = (s) => [...Buffer.from(s), 0], text = (d) => Buffer.from(d.subarray(0, d.indexOf(0))).toString()
/** Antwortet wie die Firmware: zerstückelt, mit Logzeilen dazwischen, grosse Antworten in mehreren Rahmen */
function funke({ dateien = {}, antwort = 'ja', schonErlaubt = false, stumm = false } = {}) {
  let hoerer, ende, erlaubt = schonErlaubt, zu = false; const befehle = []
  const sende = (b) => { for (let i = 0; i < b.length; i += 7) { const s = b.slice(i, i + 7); setImmediate(() => zu || hoerer(s)) } }
  const melde = (c, d) => sende(K.serialFrame(c, 0, Uint8Array.from(d)))
  const gib = (c, s, status, d = []) => { let i = 0; do { const t = d.slice(i, i + 900); i += 900; sende(K.serialFrame(c | 0x80, s, Uint8Array.from([status & 255, i >= d.length ? 1 : 0, ...t]))) } while (i < d.length) }
  const ordner = (p) => { const m = new Map(); let da = false; for (const [n, d] of Object.entries(dateien)) if (n.startsWith(p + '/')) { da = true; const r = n.slice(p.length + 1).split('/'); m.set(r[0], r.length > 1 ? null : d.length) } return da ? [...m] : null }
  const lies = K.frameReader((c, s, d) => {
    befehle.push(c); if (stumm) return
    if (c === 1) { gib(c, s, 0, [11, 26, 2, 1, ...z('X18RS'), ...z('EU'), ...z('abc')]); if (antwort === 'ja') setTimeout(() => { erlaubt = true; melde(0xc3, z('Log ç')); melde(0xc2, [1]) }, 20); if (antwort === 'nein') setTimeout(() => melde(0xc2, [0]), 20); return }
    if (!erlaubt) return gib(c, s, -2)
    if (c === 0x1b) return gib(c, s, 0)
    if (c === 0x30) { const l = ordner(text(d)); return l ? gib(c, s, 0, l.flatMap(([n, g]) => [g === null ? 1 : 0, (g ?? 0) & 255, ((g ?? 0) >> 8) & 255, (g ?? 0) >> 16, 0, ...z(n)])) : gib(c, s, -4) }
    if (c === 0x31) { const x = dateien[text(d.subarray(4))]; return x ? gib(c, s, 0, [...x]) : gib(c, s, -4) }
    gib(c, s, -1)
  })
  return { befehle, ab: () => { zu = true; ende() }, kanal: { write: async (d) => lies(d), listen: (d, e) => { hoerer = d; ende = e }, close: () => { zu = true }, later: (ms, f) => { const t = setTimeout(f, Math.min(ms, 300)); return () => clearTimeout(t) } } }
}
test('Rahmen wie im Protokoll von Ethos', () => {
  // Gegenprobe mit radio_remote.py von FrSky (HELLO, Folge 1, Fassung 11)
  assert.equal(Buffer.from(K.serialFrame(1, 1, Uint8Array.of(11))).toString('hex'), 'e7010101000bbe5a')
  const da = [], lies = K.frameReader((...x) => da.push(x)), a = K.serialFrame(0x31, 5, Uint8Array.of(0xe7, 1, 2)), kaputt = a.slice(); kaputt[6] ^= 1
  for (const b of [0, 0xe7, 0xe7, 0x05, ...kaputt, ...a, ...a]) lies(Uint8Array.of(b))
  assert.equal(da.length, 2); assert.deepEqual([da[0][0], da[0][1], [...da[0][2]]], [0x31, 5, [0xe7, 1, 2]])
})
test('Verbinden, auf der Funke erlauben, Modelle von RADIO und SD lesen', async () => {
  const gross = modelldatei('Gross', { sensoren: Buffer.alloc(5000) }), f = funke({ dateien: { '/models/MOTOR/Extra.bin': modelldatei(), '/models/bild.png': [1], '/models/.x.bin': [1], 'SD:/models/Größe.bin': gross } }), r = new K.SerialRadio(f.kanal), teile = []
  await r.connect(); assert.equal(r.board, 'X18RS'); assert.equal(r.firmware, '26.2.1')
  const l = await r.modelFiles((n) => teile.push(n)); assert.deepEqual(l.map((x) => x.path), ['MOTOR/Extra.bin', 'Größe.bin']); assert.deepEqual(l[1].data, gross); assert.deepEqual(teile, [0.5, 1])
  assert.deepEqual(K.modelsOnRadio(l).map((m) => [m.name, m.sensors.length]), [['Extra 330', 12], ['Gross', 0]])
  assert.deepEqual([...new Set(f.befehle)].sort(), [0x01, 0x1b, 0x30, 0x31], 'nur Lesebefehle')
  const n = funke({ dateien: { '/models/m1.bin': modelldatei(), 'SD:/scripts/luabuild/wahl/fremd_m1.txt': [...new TextEncoder().encode('# 1\n4660:3:9:-5\nende=1\n')], 'SD:/scripts/luabuild/wahl/lb-1234567_m1.txt': [1] } }), rn = new K.SerialRadio(n.kanal); await rn.connect(); const ln = await rn.modelFiles()
  assert.deepEqual(ln.map((x) => x.path), ['m1.bin', 'luabuild/wahl/fremd_m1.txt']); assert.deepEqual(K.modelsOnRadio(ln)[0].unknown, [{ appId: 0x1234, physId: 3, count: 9, value: -5 }])
  // schon erlaubt: keine zweite Frage
  const g = funke({ schonErlaubt: true, antwort: '' }), q = new K.SerialRadio(g.kanal); await q.connect(); assert.deepEqual(await q.modelFiles(), [])
})
test('Abgelehnt, keine Antwort, Kabel weg', async () => {
  await assert.rejects(new K.SerialRadio(funke({ antwort: 'nein' }).kanal).connect(), /refused/)
  await assert.rejects(new K.SerialRadio(funke({ stumm: true }).kanal).connect(), /silent/); await assert.rejects(new K.SerialRadio(funke({ antwort: '' }).kanal).connect(), /silent/)
  const f = funke({ stumm: true }), r = new K.SerialRadio(f.kanal), v = r.connect(); setTimeout(f.ab, 10); await assert.rejects(v, /gone/); assert.ok(r.closed); await assert.rejects(r.modelFiles(), /gone/)
})
