// Modelle der Funke lesen: Sensoren aus der Datei von Ethos, nur lesend
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import * as K from '../dist/core/fesm2022/lua-builder-core.mjs'
import { modelldatei, sensor, sensoren } from './modelldatei.mjs'
const { funkenZugriff } = createRequire(import.meta.url)('../electron/funke.cjs')
const LUA54 = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((p) => p && existsSync(p))

test('Sensoren aus einer Datei von Ethos 26.2.1: Name, Nummer, Teilwert, Physical ID, Band', () => {
  const m = K.readModelFile(modelldatei()); assert.equal(m.name, 'Extra 330')
  assert.deepEqual(m.sensors.map((s) => [s.kind, s.name, s.appId, s.physId, s.band, s.subId]), [
    ['sport', 'ESC Spannung', 0x0b50, 10, 0, 0], ['sport', 'ESC Strom', 0x0b50, 10, 0, 1], ['sport', 'ESC Drehzahl', 0x0b60, 10, 0, 0], ['sport', 'ESC Verbrauch', 0x0b60, 10, 0, 1], ['sport', 'ESC Temp.', 0x0b70, 10, 0, 0],
    ['sport', 'VFR', 0xf010, 26, 0, 0], ['sport', 'RSSI', 0xf101, 24, 0, 0], ['sport', 'Höhe', 0x0100, 26, 1, 0], ['sport', 'LiPo', 0x0300, 1, 1, null], ['diy', 'Xicoy EGT', 0x5102, 16, 0, 0], ['crsf', 'Rx RSSI1', 0, 0, 0, null], ['calculated', 'CELL', 0, 0, 0, null]])
  assert.deepEqual(K.readModelFile(modelldatei('Leer', { sensoren: Buffer.alloc(0) })), { name: 'Leer', sensors: [] })
})
test('Was nicht sicher stimmt, gilt als nicht lesbar', () => {
  const gut = modelldatei(), mit = (f) => { const d = gut.slice(); f(d); return K.readModelFile(d) }
  assert.equal(mit((d) => { d[400] ^= 1 }), null, 'Prüfsumme'); assert.equal(K.readModelFile(gut.subarray(0, 500)), null, 'abgeschnitten'); assert.equal(mit((d) => { d[0] = 0 }), null, 'keine Datei von Ethos')
  for (const fassung of [[1, 6], [2, 19], [2, 30], [3, 0]]) assert.equal(K.readModelFile(modelldatei('A', { fassung })), null, fassung.join('.'))
  assert.equal(K.readModelFile(modelldatei('A', { modell: false })), null, 'Einstellungen der Funke'); assert.equal(K.readModelFile(new Uint8Array()), null)
  // Zufällige Bytes in einer gültigen Hülle: nie ein Absturz
  let z = 7; for (let i = 0; i < 300; i++) { const b = Buffer.alloc(200); for (let k = 0; k < 200; k++) { z = (z * 1103515245 + 12345) & 0x7fffffff; b[k] = z >> 16 } assert.ok(K.readModelFile(modelldatei('Z', { sensoren: b }))) }
})
test('Der Schlüssel eines Modells ist derselbe wie im Lua', { skip: !LUA54 }, () => {
  const namen = ['MOTOR/Extra 330', 'Größe_1-2', 'a.b/ö', 'x'], lua = readFileSync(new URL('../lua/luabuild/speicher.lua', import.meta.url), 'utf8').match(/^local function dateiZu.*$/m)[0]
  const aus = execFileSync(LUA54, ['-e', `${lua}\nfor _, n in ipairs({ ${namen.map((n) => JSON.stringify(n)).join(', ')} }) do print(dateiZu(n)) end`], { encoding: 'utf8' }).trim().split('\n')
  assert.deepEqual(namen.map((n) => `daten/${K.modelKey(`${n}.bin`)}.txt`), aus)
})
test('Modelldateien von RADIO und SD-Karte: Unterordner ja, Verweise und Fremdes nein, geschrieben wird nie', async (t) => {
  const w = mkdtempSync(join(tmpdir(), 'lb-modell-')); t.after(() => rmSync(w, { recursive: true, force: true }))
  const leg = (x, d, zeit) => { const p = join(w, x); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, d); if (zeit) utimesSync(p, zeit, zeit) }, ID = Buffer.from('0102030405ab', 'hex')
  leg('RADIO/radio.cpuid', ID); leg('RADIO/radio.bin', Buffer.from([70, 82, 83, 75, 1, 0, 2, 29, 9, 9, 0x7c])); leg('SD/sdcard.cpuid', ID)
  leg('RADIO/models/MOTOR/Extra.bin', modelldatei('Extra 330'), 1000); leg('SD/models/MOTOR/Extra.bin', modelldatei('Extra neu', { sensoren: sensor('Strom', 0x0200) }), 2000)
  leg('SD/models/alt.bin', modelldatei('Uralt', { fassung: [1, 5] })); leg('SD/models/._alt.bin', 'x'); leg('SD/models/bild.png', 'x'); leg('SD/models/gross.bin', Buffer.alloc(400000)); leg('GEHEIM/fremd.bin', modelldatei('Fremd'))
  symlinkSync(join(w, 'GEHEIM'), join(w, 'SD/models/verweis')); symlinkSync(join(w, 'GEHEIM/fremd.bin'), join(w, 'SD/models/v.bin'))
  const port = funkenZugriff({ wurzel: w }), [f] = await port.find(), l = await port.modelFiles(f.id)
  assert.deepEqual(l.map((x) => x.path), ['MOTOR/Extra.bin', 'MOTOR/Extra.bin', 'alt.bin'])
  assert.deepEqual(K.modelsOnRadio(l).map((m) => [m.path, m.key, m.name, m.sensors?.length ?? null]), [['alt', 'alt', 'alt', null], ['MOTOR/Extra', 'MOTOR_Extra', 'Extra neu', 1]])
  for (const x of ['../models/alt.bin', 'models/alt.bin', 'luabuild/../../models/alt.bin']) { await assert.rejects(port.write(f.id, [{ path: x, data: new Uint8Array(1) }])); await assert.rejects(port.remove(f.id, [x])) }
  // Funke ohne Modellordner
  rmSync(join(w, 'RADIO/models'), { recursive: true }); rmSync(join(w, 'SD/models'), { recursive: true }); assert.deepEqual(await port.modelFiles(f.id), [])
})
