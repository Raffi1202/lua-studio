// Funke im Modus «Seriell»: Protokoll gegen eine nachgestellte Funke, lesen, laden, löschen
import test from 'node:test'
import assert from 'node:assert/strict'
import * as K from '../dist/core/fesm2022/lua-studio-core.mjs'
import fs, { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { modelldatei } from './modelldatei.mjs'

const z = (s) => [...Buffer.from(s), 0], text = (d) => Buffer.from(d.subarray(0, d.indexOf(0))).toString()
/** Antwortet wie die Firmware: zerstückelt, mit Logzeilen dazwischen, grosse Antworten in mehreren Rahmen */
function funke({ dateien = {}, antwort = 'ja', schonErlaubt = false, stumm = false, fassung = 11, ordner: extra = [], bruch = null, beschaeftigt = 0, platz = Infinity, tropft = 0 } = {}) {
  let hoerer, ende, erlaubt = schonErlaubt, zu = false; const befehle = [], wege = [], leer = new Set(extra)
  const sende = (b) => { for (let i = 0; i < b.length; i += 7) { const s = b.slice(i, i + 7); setImmediate(() => zu || hoerer(s)) } }
  const melde = (c, d) => sende(K.serialFrame(c, 0, Uint8Array.from(d)))
  const gib = (c, s, status, d = []) => { let i = 0; do { const t = d.slice(i, i + 900); i += 900; sende(K.serialFrame(c | 0x80, s, Uint8Array.from([status & 255, i >= d.length ? 1 : 0, ...t]))) } while (i < d.length) }
  const ordner = (p) => { const m = new Map(); let da = false; for (const [n, d] of Object.entries(dateien)) if (n.startsWith(p + '/')) { da = true; const r = n.slice(p.length + 1).split('/'); m.set(r[0], r.length > 1 ? null : d.length) } for (const n of leer) { if (n === p || n + '/' === p) da = true; else if (n.startsWith(p + '/')) { da = true; const r = n.slice(p.length + 1).split('/')[0]; if (!m.has(r)) m.set(r, null) } } return da ? [...m] : null }
  const lies = K.frameReader((c, s, d) => {
    befehle.push(c); if (stumm) return
    if (c === 1) { gib(c, s, 0, [fassung, 26, 2, 1, ...z('X18RS'), ...z('EU'), ...z('abc')]); if (antwort === 'ja') setTimeout(() => { erlaubt = true; melde(0xc3, z('Log ç')); melde(0xc2, [1]) }, 20); if (antwort === 'nein') setTimeout(() => melde(0xc2, [0]), 20); return }
    if (!erlaubt) return gib(c, s, -2)
    if (c >= 0x30 && beschaeftigt-- > 0) return gib(c, s, -5)
    if (c === 0x1b) return gib(c, s, 0)
    if (c === 0x30) { const l = ordner(text(d).replace(/\/$/, '')); return l ? gib(c, s, 0, l.flatMap(([n, g]) => [g === null ? 1 : 0, (g ?? 0) & 255, ((g ?? 0) >> 8) & 255, (g ?? 0) >> 16, 0, ...z(n)])) : gib(c, s, -4) }
    if (c === 0x31) { const x = dateien[text(d.subarray(4))]; if (x && tropft && x.length > 5000) { let i = 0; const naechster = () => { const t = x.slice(i, i + 1000); i += 1000; sende(K.serialFrame(c | 0x80, s, Uint8Array.from([0, i >= x.length ? 1 : 0, ...t]))); if (i < x.length) setTimeout(naechster, tropft) }; return naechster() } return x ? gib(c, s, 0, [...x]) : gib(c, s, -4) }
    const p = text(d.subarray(c === 0x32 ? 4 : 0)), oben = p.slice(0, p.lastIndexOf('/')); wege.push(p)
    // `bruch`: antwortet nicht mehr, wenn es true sagt
    if (bruch?.(c, p, wege.length)) return
    if (c === 0x32) { if (!ordner(oben)) return gib(c, s, -4); const at = Buffer.from(d).readUInt32LE(0), neu = d.length - 4 - p.length - 1, belegt = Object.entries(dateien).reduce((n, [f, x]) => n + (f === p && !at ? 0 : x.length), 0); if (belegt + neu > platz) return gib(c, s, -4)
      const alt = at ? dateien[p] : new Uint8Array(); assert.equal(alt.length, at, 'Teile lückenlos'); dateien[p] = Uint8Array.from([...alt, ...d.subarray(4 + p.length + 1)]); return gib(c, s, 0) }
    if (c === 0x33) { if (!(p in dateien)) return gib(c, s, -4); delete dateien[p]; leer.add(oben); return gib(c, s, 0) }
    if (c === 0x34) { if (!ordner(oben)) return gib(c, s, -4); leer.add(p); return gib(c, s, 0) }
    gib(c, s, -1)
  })
  return { befehle, wege, dateien, ab: () => { zu = true; ende() }, kanal: { write: async (d) => lies(d), listen: (d, e) => { hoerer = d; ende = e }, close: () => { zu = true }, later: (ms, f) => { const t = setTimeout(f, Math.min(ms, 300)); return () => clearTimeout(t) } } }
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
  const l = await r.modelFiles(false, (n) => teile.push(n)); assert.deepEqual(l.map((x) => x.path), ['MOTOR/Extra.bin', 'Größe.bin']); assert.deepEqual(l[1].data, gross); assert.deepEqual(teile, [0.5, 1])
  assert.deepEqual(K.modelsOnRadio(l).map((m) => [m.name, m.sensors.length]), [['Extra 330', 12], ['Gross', 0]])
  assert.deepEqual([...new Set(f.befehle)].sort(), [0x01, 0x1b, 0x30, 0x31], 'nur Lesebefehle')
  const n = funke({ dateien: { '/models/m1.bin': modelldatei(), 'SD:/scripts/luabuild/wahl/fremd_m1.txt': [...new TextEncoder().encode('# 1\n4660:3:9:-5\nende=1\n')], 'SD:/scripts/luabuild/wahl/lb-1234567_m1.txt': [1] } }), rn = new K.SerialRadio(n.kanal); await rn.connect(); const ln = await rn.modelFiles(true)
  assert.deepEqual(ln.map((x) => x.path), ['m1.bin', 'luabuild/wahl/fremd_m1.txt']); assert.deepEqual((await rn.modelFiles(false)).map((x) => x.path), ['m1.bin'], 'Notizen nur vom benutzten Speicher'); assert.deepEqual(K.modelsOnRadio(ln)[0].unknown, [{ appId: 0x1234, physId: 3, count: 9, value: -5 }])
  // schon erlaubt: keine zweite Frage
  const g = funke({ schonErlaubt: true, antwort: '' }), q = new K.SerialRadio(g.kanal); await q.connect(); assert.deepEqual(await q.modelFiles(false), [])
  // dieselbe Datei auf beiden Speichern: es gilt der, von dem Ethos arbeitet
  const b = funke({ dateien: { '/models/m1.bin': modelldatei('Intern'), 'SD:/models/m1.bin': modelldatei('Karte') } }), rb = new K.SerialRadio(b.kanal); await rb.connect()
  for (const [karte, name] of [[true, 'Karte'], [false, 'Intern']]) assert.deepEqual(K.modelsOnRadio(await rb.modelFiles(karte)).map((m) => m.name), [name])
})
test('Abgelehnt, keine Antwort, Kabel weg', async () => {
  await assert.rejects(new K.SerialRadio(funke({ antwort: 'nein' }).kanal).connect(), /refused/)
  await assert.rejects(new K.SerialRadio(funke({ stumm: true }).kanal).connect(), /silent/); await assert.rejects(new K.SerialRadio(funke({ antwort: '' }).kanal).connect(), /silent/)
  const f = funke({ stumm: true }), r = new K.SerialRadio(f.kanal), v = r.connect(); setTimeout(f.ab, 10); await assert.rejects(v, /gone/); assert.ok(r.closed); await assert.rejects(r.modelFiles(), /gone/)
})

const { funkenZugriff } = createRequire(import.meta.url)('../electron/funke.cjs')
const ID = Uint8Array.of(1, 2, 3, 4, 5, 0xab), einst = (sd) => Uint8Array.from([70, 82, 83, 75, 1, 0, 2, 29, 9, 9, sd ? 0x7c : 0x5c]), b = (x) => new Uint8Array(Buffer.from(x))
const LUA = [['main.lua', '-- main\nlocal VERSION = "0.5.2"\n'], ['kern.lua', '-- kern'], ['audio/de/akku.wav', 'w'.repeat(5000)]].map(([path, t]) => ({ path, data: b(t) }))
const VORLAGE = K.TEMPLATES.find((v) => (v.models ?? [v.model]).includes('electric')).id, projekt = (n = 'Extra 330') => K.applyTemplate({ ...K.newProject(n), models: ['electric'] }, VORLAGE)
const alles = (p, bilder = 0) => K.radioFiles(LUA, p, Array.from({ length: bilder }, (_, i) => ({ path: `${K.layoutId(p)}-${i + 1}.png`, data: new Uint8Array([i, 1]) })))
const RADIO = { 'RADIO:/radio.cpuid': ID, 'RADIO:/radio.bin': einst(true), 'SD:/sdcard.cpuid': ID }
const DATEN = { 'SD:/scripts/luabuild/daten/Extra.txt': b('modell=Extra 330\nphasen=Start\tLandung\nlayout=lb-1234567\n'), 'SD:/scripts/luabuild/daten/Extra-fluege.txt': b('geheim'), 'SD:/scripts/andere/main.lua': b('fremd') }
async function anschluss(o) { const f = funke({ ...o, dateien: { ...RADIO, ...o?.dateien } }), r = new K.SerialRadio(f.kanal); await r.connect(); const port = await K.SerialPort.on(r), [info] = await port.find(); return { f, r, port, id: info?.id, info } }

test('Laden: Ordner anlegen, schreiben, nachlesen; danach ist dasselbe da wie über das Laufwerk', async (t) => {
  const p = projekt(), id = K.layoutId(p), alt = { 'SD:/scripts/luabuild/main.lua': b('-- alt'.repeat(500)), 'SD:/scripts/luabuild/main.luac': b('alt'), [`SD:/scripts/luabuild/layouts/${id}-7.png`]: b('altes Bild'), 'SD:/scripts/luabuild/layouts/lb-zzzzzzz.lua': b('-- Lua Builder: Fremdes\n') }
  for (const vorher of [{ ...DATEN }, { ...DATEN, ...alt }]) {
    const w = mkdtempSync(join(tmpdir(), 'lb-seriell-')); t.after(() => rmSync(w, { recursive: true, force: true }))
    for (const [n, d] of Object.entries({ ...RADIO, ...vorher })) { const x = join(w, n.replace(':', '')); mkdirSync(join(x, '..'), { recursive: true }); writeFileSync(x, d) }
    const platte = funkenZugriff({ wurzel: w }), a = await anschluss({ dateien: { ...vorher } }), stand = []
    assert.deepEqual([a.info.name, a.info.problem, a.id], ['X18RS', undefined, (await platte.find())[0].id], 'dieselbe Kennung wie am Laufwerk')
    await K.installOnRadio(platte, a.id, p, alles(p, 2)); await K.installOnRadio(a.port, a.id, p, alles(p, 2), (n) => stand.push(n))
    const laufwerk = Object.fromEntries(fs.readdirSync(w, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => { const x = join(e.parentPath, e.name), n = x.slice(w.length + 1); return [n.replace('/', ':/'), readFileSync(x).toString('hex')] }))
    assert.deepEqual(Object.fromEntries(Object.entries(a.f.dateien).map(([n, d]) => [n, Buffer.from(d).toString('hex')]).sort()), Object.fromEntries(Object.entries(laufwerk).sort()))
    assert.ok(Math.abs(stand.at(-1) - 1) < 1e-9 && stand.every((n, i) => !i || n >= stand[i - 1])); assert.deepEqual(await K.interruptedOnRadio(a.port, a.id), [])
    assert.ok(a.f.wege.every((x) => /^SD:\/scripts(\/luabuild(\/(?!daten).*)?)?$/.test(x)), 'nur im Ordner luabuild und nie in «daten»')
    // Nochmals dasselbe: nichts wird geschrieben
    const n = a.f.wege.length; await K.installOnRadio(a.port, a.id, p, alles(p, 2)); assert.equal(a.f.wege.length, n)
    assert.equal((await K.radioLayouts(a.port, a.id)).find((l) => l.id === id).name, 'Extra 330'); assert.equal((await K.luaOnRadio(a.port, a.id, LUA)).state, 'same'); assert.equal((await K.unknownOnRadio(a.port, a.id, p)), null)
    await K.removeFromRadio(a.port, a.id, id); assert.equal(Object.keys(a.f.dateien).some((x) => x.includes(id)), false); assert.ok(a.f.dateien['SD:/scripts/luabuild/main.lua'])
  }
})
test('Balken beim Aktualisieren: Vergleich, Platztest, Schreiben und Nachlesen zählen alle, ohne langen Stillstand', async () => {
  const neu = [...LUA, ...Array.from({ length: 40 }, (_, i) => ({ path: `audio/de/neu${i}.wav`, data: new Uint8Array(3000).fill(i) }))], a = await anschluss({ dateien: { ...DATEN, 'SD:/scripts/luabuild/main.lua': b('-- alt'), 'SD:/scripts/luabuild/kern.lua': b('-- kern'), 'SD:/scripts/luabuild/audio/de/akku.wav': b('w'.repeat(5000)) } }), stand = [[0, false, 0]]
  await K.updateLua(a.port, a.id, neu, (n, s) => stand.push([n, s, a.f.befehle.length])); const ganz = a.f.befehle.length
  assert.deepEqual(stand.at(-1).slice(0, 2), [1, true]); assert.ok(stand.every(([n, s], i) => !i || (n >= stand[i - 1][0] && s >= stand[i - 1][1])), 'nie zurück')
  for (let i = 1; i < stand.length; i++) { assert.ok(stand[i][0] - stand[i - 1][0] < 0.1, `Sprung bei ${stand[i][0]}`); assert.ok(stand[i][2] - stand[i - 1][2] < ganz / 5, `Stillstand bei ${stand[i][0]}`) }
})
test('Speicherort der Skripte wie am Laufwerk; Funke ohne Karte und ohne Namen für den eingebauten Speicher', async () => {
  const p = projekt(), wo = async (dateien) => { const f = funke({ dateien }), r = new K.SerialRadio(f.kanal); await r.connect(); const port = await K.SerialPort.on(r), [i] = await port.find(); if (i.problem) return i.problem; await K.installOnRadio(port, i.id, p, alles(p)); return Object.keys(f.dateien).find((n) => n.endsWith('/luabuild/main.lua')) }
  assert.equal(await wo({ ...RADIO }), 'SD:/scripts/luabuild/main.lua'); assert.equal(await wo({ ...RADIO, 'RADIO:/radio.bin': einst(false) }), 'RADIO:/scripts/luabuild/main.lua')
  assert.equal(await wo({ 'RADIO:/radio.cpuid': ID, 'RADIO:/radio.bin': einst(true) }), 'noCard'); assert.equal(await wo({ '/radio.cpuid': ID, '/models/x.bin': b('x'), '/radio.bin': einst(false) }), '/scripts/luabuild/main.lua')
})
test('Kabel weg beim Laden: an jeder Stelle erkennbar, nochmals laden räumt auf', async () => {
  const p = projekt(), id = K.layoutId(p), vorher = { ...DATEN, 'SD:/scripts/luabuild/main.lua': b('-- alt'), 'SD:/scripts/luabuild/kern.lua': b('-- alt'), [`SD:/scripts/luabuild/layouts/${id}.lua`]: b('-- alt') }
  const ganz = await anschluss({ dateien: { ...vorher } }); await K.installOnRadio(ganz.port, ganz.id, p, alles(p)); let gemischt = 0
  for (let n = 1; n <= ganz.f.wege.length; n++) {
    const a = await anschluss({ dateien: { ...vorher }, bruch: (_c, _p, i) => i >= n }), fehler = await K.installOnRadio(a.port, a.id, p, alles(p)).then(() => null, (e) => e.message)
    assert.ok(['gone', 'cut'].includes(fehler), `${n}: ${fehler}`); assert.deepEqual(await a.port.find(), [])
    const neu = (x) => Buffer.from(a.f.dateien[x] ?? []).equals(Buffer.from(ganz.f.dateien[x])), teile = Object.keys(ganz.f.dateien).filter((x) => x.startsWith('SD:/scripts/luabuild/') && !Buffer.from(ganz.f.dateien[x]).equals(Buffer.from(vorher[x] ?? []))), da = teile.filter(neu).length
    const w = await anschluss({ dateien: a.f.dateien }), reste = await K.interruptedOnRadio(w.port, w.id)
    if (da && da < teile.length) { gemischt++; assert.equal(fehler, 'cut'); assert.ok(reste.length, `${n}: gemischt und nicht erkannt`) }
    await K.installOnRadio(w.port, w.id, p, alles(p)); assert.deepEqual(await K.interruptedOnRadio(w.port, w.id), []); for (const x of Object.keys(ganz.f.dateien)) assert.deepEqual(Buffer.from(w.f.dateien[x]), Buffer.from(ganz.f.dateien[x]), x)
  }
  assert.ok(gemischt > 5)
  const u = await anschluss({ dateien: { ...vorher }, bruch: (c, x) => c === 0x32 && x.endsWith('main.lua') }); await assert.rejects(K.updateLua(u.port, u.id, LUA), /cut/); const v = await anschluss({ dateien: u.f.dateien }); assert.deepEqual(await K.interruptedOnRadio(v.port, v.id), ['']); await K.updateLua(v.port, v.id, LUA); assert.deepEqual(await K.interruptedOnRadio(v.port, v.id), []); assert.equal((await K.luaOnRadio(v.port, v.id, LUA)).state, 'same')
})
test('Beschäftigt, langsam, voll, Karte gezogen, Kabel wirklich weg', async () => {
  const p = projekt(), lua = 'SD:/scripts/luabuild/main.lua', b1 = await anschluss({ dateien: { ...DATEN }, beschaeftigt: 4 }); await K.installOnRadio(b1.port, b1.id, p, alles(p)); assert.ok(b1.f.dateien[lua])
  // Die Antwort dauert länger als die Wartezeit, es kommt aber laufend etwas
  const t = await anschluss({ dateien: { 'SD:/scripts/luabuild/kern.lua': new Uint8Array(9000).fill(65) }, tropft: 60 }); assert.equal((await t.port.read(t.id, 'luabuild/kern.lua')).length, 9000)
  // Kein Platz: solange nichts ersetzt ist, bleibt der alte Stand heil und es heisst «voll»
  const vorher = { ...DATEN, [lua]: b('-- alt'), 'SD:/scripts/luabuild/kern.lua': b('-- alt') }, gross = (d) => Object.values({ ...RADIO, ...d }).reduce((n, x) => n + x.length, 0)
  const v = await anschluss({ dateien: { ...vorher }, platz: gross(vorher) + 2000 }); await assert.rejects(K.installOnRadio(v.port, v.id, p, alles(p)), /^Error: full$/); assert.deepEqual(Object.keys(v.f.dateien).filter((x) => x.includes('luabuild')).sort(), Object.keys(vorher).filter((x) => x.includes('luabuild')).sort()); assert.equal(Buffer.from(v.f.dateien[lua]).toString(), '-- alt'); assert.deepEqual(await K.interruptedOnRadio(v.port, v.id), [])
  const n = await anschluss({ dateien: { ...DATEN }, platz: gross(DATEN) + 2000 }); await assert.rejects(K.installOnRadio(n.port, n.id, p, alles(p)), /^Error: full$/); assert.ok((await K.interruptedOnRadio(n.port, n.id)).length, 'erstes Laden halb: erkennbar')
  // Karte gezogen, die Verbindung steht noch: kein leerer Ordner, sondern ein Fehler
  const k = await anschluss({ dateien: { ...vorher } }); for (const x of Object.keys(k.f.dateien)) if (x.startsWith('SD:')) delete k.f.dateien[x]; await assert.rejects(K.radioLayouts(k.port, k.id), /other/)
  const a = await anschluss({ dateien: { ...vorher }, bruch: (c, x) => { if (c === 0x32 && x === 'SD:/scripts/luabuild/kern.lua') { a.f.ab(); return true } } }); await assert.rejects(K.installOnRadio(a.port, a.id, p, alles(p)), /cut/); assert.deepEqual(await a.port.find(), [])
})
test('Falsch angekommen, fremde Wege, zu altes Ethos, Fehlerbericht', async () => {
  const p = projekt(), a = await anschluss({ dateien: { ...DATEN } }), g = await anschluss({ dateien: { ...DATEN } }), lies = g.r.read.bind(g.r); g.r.read = async (x) => { const d = await lies(x); return x.endsWith('kern.lua') && d ? d.map((y) => y ^ 1) : d }
  await assert.rejects(K.installOnRadio(g.port, g.id, p, alles(p)), /cut/, 'nachgelesen und verglichen')
  for (const x of ['luabuild/daten/Extra.txt', 'luabuild/../andere/main.lua', 'andere/main.lua', 'luabuild/x.exe', '/luabuild/main.lua', 'models/x.bin', 'luabuild/DATEN/x.lua']) { await assert.rejects(a.port.write(a.id, [{ path: x, data: b('x') }]), /other/, x); await assert.rejects(a.port.remove(a.id, [x]), /other/, x); await assert.rejects(a.port.read(a.id, x), /other/, x) }
  await assert.rejects(a.port.remove(a.id, ['luabuild/main.lua']), /other/); await assert.rejects(a.port.list(a.id, 'luabuild/daten'), /other/); await assert.rejects(a.port.list('anders', 'luabuild'), /gone/); assert.equal(a.f.wege.length, 0)
  const d = await a.port.diagnose(a.id); assert.deepEqual([d.settings, d.onCard, d.texts.map((x) => x.name)], ['0.2.29', true, ['Extra.txt']]); assert.deepEqual(await a.port.models(a.id), [{ name: 'Extra 330', phases: ['Start', 'Landung'], layout: 'lb-1234567' }]); assert.equal(a.f.wege.length, 0)
  assert.equal(await a.port.eject(), true); assert.deepEqual(await a.port.find(), []); await assert.rejects(a.port.list(a.id, 'luabuild'), /gone/)
  const alt = funke({ fassung: 9 }), r = new K.SerialRadio(alt.kanal); await r.connect(); await assert.rejects(K.SerialPort.on(r), /old/)
})
