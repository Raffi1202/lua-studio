// Funke am USB, nachgestellt mit Ordnern: ansehen, laden, bearbeiten, löschen
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import fsp from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as K from '../dist/core/fesm2022/lua-studio-core.mjs'
const { funkenZugriff, artVon, istFunke, funkenAmUsb, netzlaufwerke } = createRequire(import.meta.url)('../electron/funke.cjs')

const LUA54 = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((p) => p && existsSync(p))
const ID = Buffer.from('0102030405ab', 'hex'), PNG = 'data:image/png;base64,iVBORw0KGgo='
const einstellung = (sd, v = [0, 2, 29]) => Buffer.from([70, 82, 83, 75, 1, ...v, 9, 9, sd ? 0x7c : 0x5c])
/** Laufwerke anlegen: { SD: { 'sdcard.cpuid': … }, … } */
function laufwerke(t, plan) {
  const w = mkdtempSync(join(tmpdir(), 'lb-funke-')); t.after(() => rmSync(w, { recursive: true, force: true }))
  for (const [l, dateien] of Object.entries(plan)) { mkdirSync(join(w, l), { recursive: true }); for (const [n, d] of Object.entries(dateien)) { mkdirSync(join(w, l, n, '..'), { recursive: true }); writeFileSync(join(w, l, n), d) } }
  return { w, port: funkenZugriff({ wurzel: w }), da: (x) => existsSync(join(w, x)), lies: (x) => readFileSync(join(w, x), 'utf8'), liste: (x) => readdirSync(join(w, x)).sort() }
}
const X18 = (mehr = {}) => ({ RADIO: { 'radio.cpuid': ID, 'radio.bin': einstellung(true) }, ETHOS_SD: { 'sdcard.cpuid': ID, ...mehr }, FREMD: { 'x.txt': 'x' } })
const VORLAGE = K.TEMPLATES.find((v) => (v.models ?? [v.model]).includes('electric')).id
const LUA = [{ path: 'main.lua', data: Buffer.from('-- main') }, { path: 'kern.lua', data: Buffer.from('-- kern') }, { path: 'audio/de/akku.wav', data: Buffer.alloc(500, 3) }].map((f) => ({ ...f, data: new Uint8Array(f.data) }))
const projekt = (name = 'Extra 330') => K.applyTemplate({ ...K.newProject(name), models: ['electric'] }, VORLAGE)
const alles = (p, bilder = 0) => K.radioFiles(LUA, p, Array.from({ length: bilder }, (_, i) => ({ path: `${K.layoutId(p)}-${i + 1}.png`, data: new Uint8Array([i, 1]) })))
const L = 'ETHOS_SD/scripts/luabuild/layouts'

test('Funke finden und den Speicherort der Skripte wie die Suite bestimmen', async (t) => {
  const eine = laufwerke(t, X18()), [f, ...rest] = await eine.port.find(); assert.equal(rest.length, 0); assert.equal(f.problem, undefined); assert.equal(f.id, ID.toString('hex'))
  assert.deepEqual(await laufwerke(t, { STICK: { 'a.txt': '' } }).port.find(), [])
  // Intern: das Lua gehört auf RADIO, auch wenn auf der Karte ein altes liegt
  const p = projekt()
  for (const [bin, ziel] of [[einstellung(false), 'RADIO'], [einstellung(true), 'ETHOS_SD'], [einstellung(true, [0, 2, 18]), 'RADIO'], [einstellung(true, [1, 0, 0]), 'ETHOS_SD']]) {
    const x = laufwerke(t, { RADIO: { 'radio.cpuid': ID, 'radio.bin': bin }, ETHOS_SD: { 'sdcard.cpuid': ID } }), [r] = await x.port.find(); await K.installOnRadio(x.port, r.id, p, alles(p)); assert.ok(x.da(`${ziel}/scripts/luabuild/layouts/${K.layoutId(p)}.lua`), ziel)
  }
  // Skripte auf der Karte, aber keine Karte: melden statt am falschen Ort ablegen
  const ohne = laufwerke(t, { RADIO: { 'radio.cpuid': ID, 'radio.bin': einstellung(true) } }), [o] = await ohne.port.find(); assert.equal(o.problem, 'noCard'); await assert.rejects(ohne.port.list(o.id, 'luabuild'), /gone/)
  // Ältere Sender ohne eingebautes Laufwerk; zwei Funken nebeneinander
  const alt = laufwerke(t, { SD: { 'sdcard.cpuid': ID }, SD2: { 'sdcard.cpuid': Buffer.from('ab12') } }), zwei = await alt.port.find(); assert.equal(zwei.length, 2)
  await K.installOnRadio(alt.port, zwei[0].id, p, alles(p)); assert.equal([alt.da('SD/scripts'), alt.da('SD2/scripts')].filter(Boolean).length, 1)
})

test('Laden, ansehen, bearbeiten, löschen', async (t) => {
  const x = laufwerke(t, X18({ 'scripts/luabuild/daten/M.txt': 'sensoren', 'scripts/luabuild/main.luac': 'alt', 'scripts/luabuild/main.lua': '-- alt', 'scripts/luabuild/layouts/lb-0000001.lua': '-- Lua Builder: Flügel ß\nreturn {}', 'scripts/luabuild/layouts/._lb-0000001.lua': 'x', 'scripts/luabuild/layouts/eigenes.lua': 'x', 'scripts/heli/main.lua': 'fremd' })), [{ id }] = await x.port.find()
  let p = projekt('Größe «1»'); p = K.addPhoto(p, { id: 'f1', name: 'Bild', w: 1, h: 1, data: PNG }); p = K.addPhoto(p, { id: 'unbenutzt', name: 'Bild', w: 1, h: 1, data: PNG }); p = { ...p, pages: p.pages.map((s, i) => (i ? s : { ...s, tiles: s.tiles.map((k, j) => (j ? k : { ...k, photo: 'f1' })) })) }; p = K.saveState(p, 5)
  const teile = []; await K.installOnRadio(x.port, id, p, alles(p, 2), (n) => teile.push(n)); assert.equal(teile.at(-1), 1)
  assert.equal(x.da('ETHOS_SD/scripts/luabuild/main.luac'), false, 'alte Übersetzung weg'); assert.equal(x.lies('ETHOS_SD/scripts/luabuild/main.lua'), '-- main')
  let l = await K.radioLayouts(x.port, id); assert.deepEqual(l.map((a) => [a.name, a.editable]), [['Flügel ß', false], ['Größe "1"', true]], 'Anführungszeichen, die die Schrift der Funke kennt')
  const mein = l.find((a) => a.id === K.layoutId(p)), { project: zurueck } = await K.radioProject(x.port, id, mein)
  assert.equal(zurueck.name, 'Größe «1»'); assert.equal(zurueck.saves, undefined); assert.deepEqual(zurueck.photos.map((f) => f.id), ['f1']); assert.ok(K.sameProject(p, zurueck)); assert.deepEqual(zurueck.pages, p.pages); assert.ok(!K.sameProject(p, { ...zurueck, name: 'x' }))
  assert.equal(await K.radioProject(x.port, id, l.find((a) => a.id === 'lb-0000001')), null)
  // Nochmals laden: nichts Gleiches wird neu geschrieben, überzählige Bilder gehen weg
  let geschrieben = null; const mit = { ...x.port, write: (i, d, s) => { geschrieben = d.map((y) => y.path); return x.port.write(i, d, s) } }
  await K.installOnRadio(mit, id, p, alles(p, 1)); assert.equal(geschrieben, null); assert.ok(!x.da(`${L}/${K.layoutId(p)}-2.png`))
  const q = { ...p, name: 'Neu' }; await K.installOnRadio(mit, id, q, alles(q, 1)); assert.deepEqual(geschrieben, [`luabuild/layouts/${K.layoutId(p)}.json`, `luabuild/layouts/${K.layoutId(p)}.lua`], 'Layout zuletzt')
  await K.removeFromRadio(x.port, id, K.layoutId(p)); assert.deepEqual(x.liste(L), ['._lb-0000001.lua', 'eigenes.lua', 'lb-0000001.lua'])
  await K.removeFromRadio(x.port, id, 'lb-0000001'); assert.deepEqual(x.liste(L), ['eigenes.lua'])
  assert.equal(x.lies('ETHOS_SD/scripts/luabuild/daten/M.txt'), 'sensoren'); assert.equal(x.lies('ETHOS_SD/scripts/heli/main.lua'), 'fremd'); assert.deepEqual(x.liste('RADIO'), ['radio.bin', 'radio.cpuid']); assert.deepEqual(x.liste('ETHOS_SD/scripts/luabuild'), ['audio', 'daten', 'kern.lua', 'layouts', 'main.lua'])
})

test('Fremde oder kaputte Projektdatei auf der Funke richtet nichts an', async (t) => {
  const p = projekt(), id7 = K.layoutId(p), x = laufwerke(t, X18({ [`scripts/luabuild/layouts/${id7}.lua`]: 'ohne Kopf' })), [{ id }] = await x.port.find(), datei = join(x.w, L, `${id7}.json`)
  for (const [inhalt, gut] of [['{', false], ['null', false], ['[]', false], [K.projectFile({ ...p, id: 'anderes' }), false], [K.projectFile(p), true]]) {
    writeFileSync(datei, inhalt); const [l] = await K.radioLayouts(x.port, id); assert.equal(l.name, id7); assert.equal(!!(await K.radioProject(x.port, id, l)), gut, inhalt.slice(0, 20))
  }
  writeFileSync(datei, Buffer.alloc(6_000_001, 32)); assert.equal((await K.radioLayouts(x.port, id))[0].editable, false)
})

test('Nur der Ordner luabuild ist erreichbar', async (t) => {
  const x = laufwerke(t, X18({ 'scripts/luabuild/daten/M.txt': 's', 'scripts/luabuild/layouts/lb-0000001.lua': 'x' })), [{ id }] = await x.port.find(), d = new Uint8Array([1])
  for (const o of ['', '..', 'luabuild/..', 'luabuild/daten', 'luabuild/daten/x', 'luabuild/DATEN', 'luabuild/Daten/x', 'heli', '/etc', 'luabuild\\..', null]) await assert.rejects(x.port.list(id, o), undefined, String(o))
  for (const f of ['../x.lua', 'luabuild/../x.lua', 'luabuild/daten/M.lua', 'luabuild/DATEN/M.lua', 'luabuild/x.txt', 'luabuild/a/../../x.lua', 'heli/main.lua', 'luabuild//x.lua', 'luabuild/x.lua\n', 7]) { await assert.rejects(x.port.read(id, f)); await assert.rejects(x.port.write(id, [{ path: f, data: d }])) }
  for (const f of ['luabuild/main.lua', 'luabuild/daten/M.txt', 'luabuild/layouts/eigenes.lua', 'luabuild/layouts', 'luabuild/layouts/lb-0000001.lua/..']) await assert.rejects(x.port.remove(id, [f]), undefined, f)
  await assert.rejects(x.port.write(id, [{ path: 'luabuild/x.lua', data: 'text' }])); await assert.rejects(x.port.write('gibtsnicht', [{ path: 'luabuild/x.lua', data: d }]), /gone/)
  assert.deepEqual(x.liste('ETHOS_SD/scripts/luabuild'), ['daten', 'layouts'])
})

test('Abbruch beim Laden: die alten Dateien bleiben ganz', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(); await K.installOnRadio(x.port, id, p, alles(p)); const lua = x.lies(`${L}/${K.layoutId(p)}.lua`)
  const fsp = fs.promises, open = fsp.open; let n = 0
  fsp.open = async (...a) => { if (++n === 3) throw Object.assign(new Error('voll'), { code: 'ENOSPC' }); return open.apply(fsp, a) }
  const q = { ...p, name: 'Anders' }, neu = K.radioFiles(LUA.map((f) => ({ ...f, data: new Uint8Array([...f.data, 1]) })), q, [])
  try { await assert.rejects(K.installOnRadio(x.port, id, q, neu), (e) => e.code === 'ENOSPC') } finally { fsp.open = open }
  assert.equal(x.lies('ETHOS_SD/scripts/luabuild/kern.lua'), '-- kern'); assert.equal(x.lies(`${L}/${K.layoutId(p)}.lua`), lua); assert.ok(![...x.liste(L), ...x.liste('ETHOS_SD/scripts/luabuild')].some((f) => f.endsWith('.neu')))
  // Reste eines harten Abbruchs (Kabel weg) räumt das nächste Laden weg
  writeFileSync(join(x.w, L, 'lb-0000009.lua.neu'), 'halb'); await K.installOnRadio(x.port, id, q, neu); assert.ok(!x.da(`${L}/lb-0000009.lua.neu`)); assert.match(x.lies(`${L}/${K.layoutId(p)}.lua`), /Anders/)
  rmSync(join(x.w, 'ETHOS_SD'), { recursive: true }); await assert.rejects(K.radioLayouts(x.port, id), /gone/)
})

test('Stand von der Funke übernehmen: der vom PC bleibt als Zwischenstand', () => {
  let alt = K.addPhoto(projekt(), { id: 'f1', name: 'B', w: 1, h: 1, data: PNG }); alt = { ...alt, pages: alt.pages.map((s, i) => (i ? s : { ...s, tiles: s.tiles.map((k, j) => (j ? k : { ...k, photo: 'f1' })) })) }
  const { photos: _, ...ohne } = alt, neu = { ...ohne, name: 'Funke', pages: projekt().pages }, r = K.replaceProject(alt, neu, 9)
  assert.equal(r.name, 'Funke'); assert.equal(r.id, alt.id); assert.equal(r.saves[0].state.name, 'Extra 330'); assert.deepEqual(r.photos.map((f) => f.id), ['f1'])
  assert.deepEqual(K.restoreState(r, r.saves[0].id, 10).pages, alt.pages); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(r))).project, r)
})

test('Duplizieren: eigenes Layout, Original bleibt', async (t) => {
  let p = K.addPhoto(projekt(), { id: 'f1', name: 'B', w: 1, h: 1, data: PNG }); p = K.saveState({ ...p, pages: p.pages.map((s, i) => (i ? s : { ...s, tiles: s.tiles.map((k, j) => (j ? k : { ...k, photo: 'f1' })) })) }, 3)
  const vorher = JSON.stringify(p), k = K.copyProject(p, 'Extra Kopie', ['Extra', 'Extra Kopie', 'Extra Kopie 2']); assert.equal(JSON.stringify(p), vorher)
  assert.equal(k.name, 'Extra Kopie 3'); assert.notEqual(k.id, p.id); assert.notEqual(K.layoutId(k), K.layoutId(p)); assert.equal(k.saves, undefined); assert.deepEqual([k.pages, k.alarms, k.equipment, k.photos], [p.pages, p.alarms, p.equipment, p.photos])
  const lang = 'x'.repeat(40); assert.equal(K.copyProject(p, lang, [lang]).name, 'x'.repeat(38) + ' 2')
  const x = laufwerke(t, X18()), [{ id }] = await x.port.find(); await K.installOnRadio(x.port, id, p, alles(p)); await K.installOnRadio(x.port, id, k, alles(k)); assert.equal((await K.radioLayouts(x.port, id)).length, 2)
  await K.removeFromRadio(x.port, id, K.layoutId(k)); const [l] = await K.radioLayouts(x.port, id); assert.ok(K.sameProject((await K.radioProject(x.port, id, l)).project, p))
})

test('Viele Fragen gleichzeitig: keine meldet eine Funke, die da ist, als weg', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(); await K.installOnRadio(x.port, id, p, alles(p))
  const zufall = (n) => new Promise((r) => setTimeout(r, n % 7)); await Promise.all(Array.from({ length: 300 }, async (_, i) => { await zufall(i); return i % 3 ? x.port.list(id, 'luabuild/layouts') : i % 2 ? x.port.find().then((l) => assert.equal(l.length, 1)) : x.port.read(id, 'luabuild/main.lua') }))
  // Andere Funke am selben Ort: das Gemerkte gilt nicht mehr
  for (const f of ['ETHOS_SD/sdcard.cpuid', 'RADIO/radio.cpuid']) writeFileSync(join(x.w, f), Buffer.from('ffee')); await assert.rejects(x.port.list(id, 'luabuild'), /gone/)
})
test('Zwei Karten derselben Funke: nichts schreiben, melden', async (t) => {
  const x = laufwerke(t, { ...X18(), KOPIE: { 'sdcard.cpuid': ID } }), [f] = await x.port.find(); assert.equal(f.problem, 'twice')
  await assert.rejects(x.port.write(f.id, [{ path: 'luabuild/x.lua', data: new Uint8Array(1) }]), /gone/); assert.ok(!x.da('ETHOS_SD/scripts') && !x.da('KOPIE/scripts'))
})
test('Abbruch beim Tauschen heisst «cut», nochmals laden behebt es', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(), fsp = fs.promises, rename = fsp.rename; let n = 0
  fsp.rename = async (...a) => { if (++n === 2) throw Object.assign(new Error('weg'), { code: 'EIO' }); return rename.apply(fsp, a) }
  const laut = console.error; console.error = () => {}; try { await assert.rejects(K.installOnRadio(x.port, id, p, alles(p)), /cut/) } finally { fsp.rename = rename; console.error = laut }
  await K.installOnRadio(x.port, id, p, alles(p)); assert.ok(x.da(`${L}/${K.layoutId(p)}.lua`)); assert.ok(!x.liste('ETHOS_SD/scripts/luabuild').some((f) => f.endsWith('.neu')))
})
test('Kartenfehler bei angeschlossener Funke heisst nicht «gone», abgezogen schon', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(), fsp = fs.promises, open = fsp.open; let weg = false
  fsp.open = async (d, ...r) => { if (String(d).endsWith('main.lua.neu')) { if (weg) rmSync(join(x.w, 'ETHOS_SD'), { recursive: true }); throw Object.assign(new Error('EIO'), { code: 'EIO' }) } return open.call(fsp, d, ...r) }
  try { await assert.rejects(K.installOnRadio(x.port, id, p, alles(p)), (e) => artVon(e) === 'other'); assert.deepEqual(await K.interruptedOnRadio(x.port, id), []); weg = true; await assert.rejects(K.installOnRadio(x.port, id, p, alles(p)), (e) => artVon(e) === 'gone') } finally { fsp.open = open }
})
test('Härtetest: Reste gelöschter Layouts und «._» gehen weg, ein Verweis statt eines Ordners wird nie beschrieben', async (t) => {
  const N = 'scripts/luabuild/layouts', x = laufwerke(t, X18({ [`${N}/lb-weg0001.json`]: '{}', [`${N}/lb-weg0001-1.png`]: 'x', [`${N}/lb-weg0002.lua.neu`]: 'x', [`${N}/lb-da00001.lua`]: 'return {}', [`${N}/lb-da00001-1.png`]: 'x', [`${N}/eigenes.json`]: '{}', [`${N}/._lb-x.lua.neu`]: 'x' })), [{ id }] = await x.port.find(), p = projekt()
  await K.installOnRadio(x.port, id, p, alles(p)); assert.deepEqual(x.liste(L), ['eigenes.json', 'lb-da00001-1.png', 'lb-da00001.lua', `${K.layoutId(p)}.json`, `${K.layoutId(p)}.lua`].sort())
  const y = laufwerke(t, X18({ 'scripts/x.txt': '' })), [f] = await y.port.find(); mkdirSync(join(y.w, 'FREMD/ziel')); symlinkSync(join(y.w, 'FREMD/ziel'), join(y.w, 'ETHOS_SD/scripts/luabuild'))
  await assert.rejects(K.installOnRadio(y.port, f.id, p, alles(p))); assert.deepEqual(y.liste('FREMD/ziel'), [])
})

test('Trennen: beide Laufwerke, und nur gemeldet, wenn wirklich weg', async (t) => {
  for (const [plattform, geht] of [['darwin', true], ['darwin', false], ['win32', true], ['win32', false]]) {
    const x = laufwerke(t, X18()), rufe = [], port = funkenZugriff({ wurzel: x.w, plattform, starte: async (prog, args) => { rufe.push([prog, ...args].join(' ')); const l = rufe.length === 1 ? 'ETHOS_SD' : 'RADIO'; if (!geht && l === 'RADIO') return plattform === 'darwin' ? null : ''; rmSync(join(x.w, l), { recursive: true }); return '' } }), [{ id }] = await port.find()
    assert.equal(await port.eject(id), geht, plattform); assert.equal(rufe.length, 2); assert.match(rufe[0], plattform === 'darwin' ? /diskutil eject .*ETHOS_SD/ : /powershell/)
  }
})
test('Anderer Stand auf der Funke: erkannt, nur wenn dieser PC ihn nicht kennt, und als Zwischenstand aufgehoben', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(), anders = { ...p, name: 'Vom anderen PC' }; assert.equal(await K.unknownOnRadio(x.port, id, p), null)
  await K.installOnRadio(x.port, id, anders, alles(anders)); assert.equal((await K.unknownOnRadio(x.port, id, p)).name, 'Vom anderen PC'); assert.equal(await K.unknownOnRadio(x.port, id, anders), null)
  assert.equal(await K.unknownOnRadio(x.port, id, { ...p, synced: K.projectMark(anders) }), null)
  const k = K.keepOther(p, anders, 5); assert.equal(k.saves[0].state.name, 'Vom anderen PC'); assert.deepEqual(k.pages, p.pages); assert.equal(K.keepOther(k, anders, 6), k); const s = { ...k, synced: K.projectMark(p) }; assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(s))), { project: s, dropped: 0 })
  assert.ok(!K.projectFile(s).includes('synced')); assert.equal(K.copyProject(s, 'x').synced, undefined); assert.equal(K.restoreState(s, k.saves[0].id, 7).synced, s.synced)
})
test('Teile aus einer neueren Fassung werden gezählt, eine unlesbare Datei sperrt die Liste nicht', async (t) => {
  const p = projekt(), x = laufwerke(t, X18({ 'scripts/luabuild/layouts/lb-0000002.lua': Buffer.alloc(8_000_001, 32) })), [{ id }] = await x.port.find(); await K.installOnRadio(x.port, id, p, alles(p))
  const datei = join(x.w, L, `${K.layoutId(p)}.json`), j = JSON.parse(readFileSync(datei, 'utf8')); j.pages[0].tiles[0].value = 'zukunft'; writeFileSync(datei, JSON.stringify(j))
  const l = await K.radioLayouts(x.port, id); assert.equal(l.length, 2); assert.equal((await K.radioProject(x.port, id, l.find((a) => a.id === K.layoutId(p)))).dropped, 1)
})

test('Unterbrochenes Laden bleibt auf der Karte erkennbar, bis es nachgeholt ist', async (t) => {
  const p = projekt(), q = { ...projekt(), id: 'anderes' }, x = laufwerke(t, X18()), [{ id }] = await x.port.find(), l = K.layoutId(p); await K.installOnRadio(x.port, id, p, alles(p)); await K.installOnRadio(x.port, id, q, alles(q)); assert.deepEqual(await K.interruptedOnRadio(x.port, id), [])
  writeFileSync(join(x.w, L, `${l}.lua.neu`), 'halb'); writeFileSync(join(x.w, 'ETHOS_SD/scripts/luabuild/kern.lua.neu'), 'halb'); writeFileSync(join(x.w, L, 'lb-0000009.lua.neu'), 'halb')
  assert.deepEqual([...(await K.interruptedOnRadio(x.port, id))].sort(), ['', l, 'lb-0000009'].sort())
  await K.installOnRadio(x.port, id, q, alles(q)); assert.deepEqual(await K.interruptedOnRadio(x.port, id), [l]) // das andere Layout ist selbst noch gemischt
  await K.installOnRadio(x.port, id, p, alles(p)); assert.deepEqual(await K.interruptedOnRadio(x.port, id), [])
  writeFileSync(join(x.w, L, `${l}.lua.neu`), 'halb'); await K.removeFromRadio(x.port, id, l); assert.deepEqual(await K.interruptedOnRadio(x.port, id), [])
})
test('Ein Stand, den diese Fassung nicht ganz lesen kann, wird nicht still überschrieben', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(), f = join(x.w, L, `${K.layoutId(p)}.json`); await K.installOnRadio(x.port, id, p, alles(p)); assert.equal(await K.unknownOnRadio(x.port, id, p), null)
  const o = JSON.parse(x.lies(`${L}/${K.layoutId(p)}.json`))
  const mit = (g) => { const q = structuredClone(o); g(q); return JSON.stringify(q) }
  for (const s of [mit((q) => (q.neu = 1)), mit((q) => (q.pages[0].neu = 1)), mit((q) => (q.pages[0].tiles[0].neu = 1)), mit((q) => q.models.push('neueart')), '{kaputt', JSON.stringify({ ...o, schema: 99 }), JSON.stringify({ ...o, pages: o.pages.map((s) => ({ ...s, tiles: [...s.tiles, { id: 'neu', value: 'gibtsnochnicht', col: 0, row: 0, w: 2, h: 2, view: 'value' }] })) })]) { writeFileSync(f, s); assert.equal(await K.unknownOnRadio(x.port, id, p), 'unread', s.slice(0, 40)) }
})
test('Fremde Dateien auf «.neu» stören nicht; ein eigener halber Stand gilt nicht als fremd', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(); await K.installOnRadio(x.port, id, p, alles(p)); writeFileSync(join(x.w, 'ETHOS_SD/scripts/luabuild/Meine Notiz.neu'), 'x')
  assert.deepEqual(await K.interruptedOnRadio(x.port, id), []); await K.installOnRadio(x.port, id, p, alles(p)); assert.ok(x.da('ETHOS_SD/scripts/luabuild/Meine Notiz.neu'))
  const q = { ...p, name: 'Neuer Name' }; assert.equal(await K.unknownOnRadio(x.port, id, { ...q, synced: `abc.${K.projectMark(p)}` }), null); assert.equal((await K.unknownOnRadio(x.port, id, { ...q, synced: 'abc' })).name, p.name)
  assert.equal(K.readProject(JSON.parse(JSON.stringify({ ...p, synced: `abc.${K.projectMark(p)}` }))).project.synced, `abc.${K.projectMark(p)}`)
})
test('Fehlerbericht: Einstellungen nur als «.neu» zählen mit, eine unlesbare Datei hält die übrigen nicht auf', async (t) => {
  const d0 = 'scripts/luabuild/daten/', x = laufwerke(t, X18({ [d0 + 'a.txt']: 'A', [d0 + 'a.txt.neu']: 'halb', [d0 + 'b.txt.neu']: 'B', [d0 + 'c-fluege.txt.neu']: 'Flug', [d0 + 'd.txt.sof']: 'D', [d0 + 'c-fluege.txt.sof']: 'Flug', [d0 + 'zu.txt']: 'Z' })), [f] = await x.port.find(), offen = fsp.open
  t.after(() => { fsp.open = offen }); fsp.open = (p, ...r) => String(p).endsWith('zu.txt') ? Promise.reject(Object.assign(new Error('zu'), { code: 'EACCES' })) : offen(p, ...r)
  assert.deepEqual((await x.port.diagnose(f.id)).texts, [{ name: 'a.txt', text: 'A' }, { name: 'b.txt.neu', text: 'B' }, { name: 'd.txt.sof', text: 'D' }, { name: 'zu.txt', text: '? EACCES' }])
})
test('Fehlerbericht: Das Lua behält Fehler vom letzten Einschalten, viele fehlende Bilder verdrängen nichts', { skip: !LUA54 && 'Lua 5.4 fehlt' }, (t) => {
  const o = mkdtempSync(join(tmpdir(), 'lb-melde-')); t.after(() => rmSync(o, { recursive: true, force: true }))
  const q = readFileSync(new URL('../lua/luabuild/main.lua', import.meta.url), 'utf8'), i = q.indexOf('local function kern(w)'); assert.ok(i > 0)
  const lauf = (text) => { writeFileSync(join(o, 'x.lua'), `system = {} print = function() end\n${q.slice(0, i)}\n${text}`); execFileSync(LUA54, ['x.lua'], { cwd: o }); return readFileSync(join(o, 'fehler.txt'), 'utf8') }
  lauf('melde("zeichne", "ALTER ABSTURZ")'); const s = lauf('for i = 1, 20 do melde("Bild " .. i, "fehlt") end melde("wecke", "SPAETER ABSTURZ")')
  assert.match(s, /ALTER ABSTURZ/); assert.match(s, /SPAETER ABSTURZ/); assert.equal(s.match(/Bild /g).length, 4)
  let g = ''; for (let i = 0; i < 30; i++) g = lauf(`melde("wecke", "Lauf ${i} " .. ("x"):rep(400))`); assert.ok(g.length < 5000, String(g.length)); assert.match(g, /Lauf 29 /); assert.match(g, /^(Lua|\d{4}-)/)
})
test('Fehlerbericht: Angaben der Funke, Fehler und Sensoren, aber keine Flüge und keine Kennung', async (t) => {
  const p = projekt(), x = laufwerke(t, X18({ 'scripts/luabuild/fehler.txt': 'Lua 0.2.0\n2026-12-24 zeichne: kaputt\n', 'scripts/luabuild/daten/SEGLER_Modell_A.txt': 'i_vfr=1:2:3:4', 'scripts/luabuild/daten/SEGLER_Modell_A-fluege.txt': 'geheimer Flug', 'scripts/luabuild/daten/model01.txt': 'x'.repeat(25000) })), [f] = await x.port.find(), id = f.id
  await K.installOnRadio(x.port, id, p, alles(p)); const vorher = JSON.stringify(x.liste('ETHOS_SD/scripts/luabuild')), d = await x.port.diagnose(id); assert.equal(d.onCard, true); assert.ok(d.free > 0); assert.deepEqual(d.texts.map((y) => y.name).sort(), ['SEGLER_Modell_A.txt', 'fehler.txt', 'model01.txt']); assert.match(d.texts.find((y) => y.name === 'model01.txt').text, /^x{20000}\n… \(\+\)$/)
  const files = await K.compareRuntime(x.port, id, [...LUA, { path: 'neu.lua', data: Buffer.from('x') }, { path: 'kern.lua', data: Buffer.from('-- KERN') }]); assert.deepEqual([files.missing, files.other], [['neu.lua'], ['kern.lua']])
  const { id: _, ...info } = f
  for (const language of ['de', 'en']) {
    const r = { at: new Date(2026, 11, 24, 9, 5), language, about: 'Lua Studio V2 0.1.0', said: 'Es zeigt nichts', radios: [info], diagnosis: d, files, layouts: await K.radioLayouts(x.port, id), interrupted: [''], project: { ...p, photos: [{ id: 'f', data: PNG }] }, projects: 3, log: ['x  y'] }, s = K.reportText(r)
    for (const w of ['Es zeigt nichts', 'zeichne: kaputt', 'i_vfr=1:2:3:4', 'neu.lua', p.name, '0.1.0']) assert.ok(s.includes(w), w)
    for (const w of [ID.toString('hex'), 'geheimer Flug', 'undefined', 'NaN', '[object']) assert.ok(!s.includes(w), w)
    const l = K.reportFiles(r); assert.equal(l.length, 2); assert.ok(!Buffer.from(l[1].data).toString().includes('base64')); assert.ok(JSON.parse(Buffer.from(l[1].data).toString()).pages); assert.match(K.reportName(r.at, language), /2026-12-24 0905\.zip$/)
  }
  assert.ok(K.reportText({ at: new Date(), language: 'de', about: '', said: '', radios: [], diagnosis: null, files: null, layouts: [], interrupted: [], project: null, projects: 0, log: [] }).includes('nicht angeschlossen')); assert.equal(JSON.stringify(x.liste('ETHOS_SD/scripts/luabuild')), vorher)
})

test('Lua aktualisieren: nur das Programm wird ersetzt, alles andere bleibt Byte für Byte', async (t) => {
  const v = (n, mehr = '') => new Uint8Array(Buffer.from(`local VERSION = "${n}"\n${mehr}`)), lua = (n, mehr) => [{ path: 'kern.lua', data: v('x', mehr) }, { path: 'main.lua', data: v(n) }, { path: 'neu.lua', data: v('neu') }, { path: 'audio/de/akku.wav', data: new Uint8Array(500).fill(3) }]
  const neu = lua('0.3.0', 'neu'), p = projekt(), id7 = K.layoutId(p), O = 'ETHOS_SD/scripts/luabuild'
  const x = laufwerke(t, X18({ 'scripts/luabuild/daten/M.txt': 'sensoren', 'scripts/luabuild/daten/M-fluege.txt': 'fluege', 'scripts/luabuild/fehler.txt': 'f', 'scripts/luabuild/main.luac': 'alt', 'scripts/luabuild/kern.luac': 'alt', 'scripts/heli/main.lua': 'fremd' })), [{ id }] = await x.port.find()
  assert.equal(await K.luaOnRadio(x.port, id, []), null)
  await K.installOnRadio(x.port, id, p, K.radioFiles(lua('0.2.0', 'alt').filter((f) => f.path !== 'neu.lua'), p, [{ path: `${id7}-1.png`, data: new Uint8Array([1, 2]) }]))
  writeFileSync(join(x.w, L, 'lb-0000001.lua'), 'ohne Projekt'); writeFileSync(join(x.w, L, `${id7}.luac`), 'uebersetzt')
  const rest = () => Object.fromEntries(readdirSync(x.w, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).filter((f) => !/luabuild\/([a-z]+\.luac?|audio\/.*)$/.test(f)).map((f) => [f, readFileSync(f, 'latin1')]))
  const vorher = rest(); assert.equal(Object.keys(vorher).length, 13)
  assert.equal((await K.luaOnRadio(x.port, id, neu)).state, 'old')
  let pfade = null; const mit = { ...x.port, write: (i, d, s) => { pfade = d.map((y) => y.path); return x.port.write(i, d, s) } }, teile = []
  writeFileSync(join(x.w, O, 'kern.luac'), 'alt'); await K.updateLua(mit, id, neu, (n, schreibt) => teile.push([n, schreibt])); assert.deepEqual(teile.at(-1), [1, true])
  assert.ok(teile[0][0] > 0 && !teile[0][1], 'der Vergleich zählt schon mit, gilt aber nicht als Schreiben'); assert.ok(teile.every(([n, s], i) => !i || (n >= teile[i - 1][0] && s >= teile[i - 1][1])), 'nie zurück')
  assert.deepEqual(pfade, ['luabuild/kern.lua', 'luabuild/neu.lua', 'luabuild/main.lua'], 'gleiche Ansagen nicht nochmals, main.lua zuletzt'); assert.ok(!x.da(`${O}/kern.luac`)); assert.deepEqual(rest(), vorher)
  assert.equal((await K.luaOnRadio(x.port, id, neu)).state, 'same'); pfade = null; teile.length = 0; await K.updateLua(mit, id, neu, (n, schreibt) => teile.push([n, schreibt])); assert.equal(pfade, null, 'zweites Mal schreibt nichts'); assert.deepEqual(teile.at(-1), [1, false], 'auch ohne Schreiben bis ans Ende'); assert.ok(teile.every(([, s]) => !s))
  // Nummern werden als Zahlen verglichen; gleiche Nummer mit anderem Inhalt oder fehlenden Teilen gilt als älter
  for (const [n, art] of [['0.10.0', 'newer'], ['0.3.1', 'newer'], ['0.3', 'old'], ['0.2.9', 'old'], ['1.0', 'newer'], ['0.3.0', 'same']]) { writeFileSync(join(x.w, O, 'main.lua'), v(n)); assert.deepEqual(await K.luaOnRadio(x.port, id, neu), { state: art, version: n, mine: '0.3.0' }, n) }
  writeFileSync(join(x.w, O, 'kern.lua'), 'anders'); assert.equal((await K.luaOnRadio(x.port, id, neu)).state, 'old')
  rmSync(join(x.w, O, 'main.lua')); assert.equal((await K.luaOnRadio(x.port, id, neu)).state, 'old')
})

test('Lua aktualisieren: ein Abbruch bleibt erkennbar und ist mit nochmals Aktualisieren behoben', async (t) => {
  const p = projekt(), x = laufwerke(t, X18()), [{ id }] = await x.port.find(); await K.installOnRadio(x.port, id, p, alles(p)); const vorher = x.lies(`${L}/${K.layoutId(p)}.lua`)
  const neu = [...LUA.slice(0, 2).map((f) => ({ ...f, data: new Uint8Array(Buffer.from('-- neu ' + f.path)) })), LUA[2]], O = join(x.w, 'ETHOS_SD/scripts/luabuild')
  const echt = fsp.rename; let n = 0; fsp.rename = async (a, b) => { if (++n === 2) throw Object.assign(new Error('EIO'), { code: 'EIO' }); return echt(a, b) }
  try { await assert.rejects(K.updateLua(x.port, id, neu), /cut|gone/) } finally { fsp.rename = echt }
  assert.deepEqual(await K.interruptedOnRadio(x.port, id), ['']); writeFileSync(join(O, 'layouts', 'lb-0000001.lua.neu'), 'x')
  await K.updateLua(x.port, id, neu); assert.equal((await K.luaOnRadio(x.port, id, neu)).state, 'same'); assert.deepEqual(await K.interruptedOnRadio(x.port, id), ['lb-0000001'], 'Reste eines Layouts gehören dem Layout')
  assert.equal(x.lies(`${L}/${K.layoutId(p)}.lua`), vorher)
})

test('Vor dem Aktualisieren steht, was sich ändert: nur Neueres und nur zu den Modellarten der Funke', () => {
  const nummer = /local VERSION = "([\d.]+)"/.exec(readFileSync(new URL('../lua/luabuild/main.lua', import.meta.url), 'utf8'))[1]
  assert.equal(K.LUA_VERSIONS[0].version, nummer, 'zu jeder neuen Nummer gehört ein Eintrag in lua-changes.ts')
  for (const v of K.LUA_VERSIONS) for (const x of [...v.resets, ...v.changed, ...v.fixed]) for (const s of ['de', 'en']) assert.ok(x.text[s].trim() && !/undefined|ß/.test(x.text[s]))
  const heli = K.luaChanges('0.2.0', nummer, ['heli']), alle = K.luaChanges('0.2.0', nummer, null), text = (l) => l.changed.map((x) => x.text.de).join(' ')
  assert.match(text(heli), /Kopfdrehzahl/); assert.doesNotMatch(text(heli), /Turbinenwerte|Landung/); assert.ok(alle.changed.length > heli.changed.length); assert.match(text(alle), /Turbinenwerte/)
  assert.deepEqual(K.luaChanges(nummer, nummer, null), { resets: [], changed: [], fixed: [] })
})

test('Freigabe am USB: nur die FrSky-Funke, auf dem Mac nach Nummern, unter Windows nach der Gerätekennung', () => {
  const ja = [{ vendor_id: 1155, product_id: 22352, name: 'FrSky X18RS Serial Port' }, { vendorId: 1155, productId: 22352 }, { name: 'USB Serial Device', device_instance_id: 'USB\\VID_0483&PID_5750&MI_00\\6&1A2B3C&0&0000' }, { device_instance_id: 'usb\\vid_0483&pid_5750\\335C3353' }]
  const nein = [undefined, {}, { name: 'COM5', token: 'x' }, { vendor_id: 1155, product_id: 22336 }, { vendor_id: 6790, product_id: 22352 }, { device_instance_id: 'USB\\VID_0483&PID_5740\\1' }, { device_instance_id: 'USB\\VID_1A86&PID_55D3\\VID_0483&PID_5750' }, { device_instance_id: 'USB\\VID_0483&PID_57501\\1' }, { bluetooth_device_path: 'D0:3E' }]
  for (const g of ja) assert.equal(istFunke(g), true, JSON.stringify(g))
  for (const g of nein) assert.equal(istFunke(g), false, JSON.stringify(g))
})

test('Mac: Funke am USB erkannt, Bootloader, Flugregler und ST-Link nicht', () => {
  const geraet = (o) => `+-o Gerät@1  <class IOUSBHostDevice>\n    {\n${Object.entries(o).map(([k, v]) => `      "${k}" = ${typeof v === 'number' ? v : `"${v}"`}`).join('\n')}\n    }\n`
  const dfu = geraet({ idVendor: 1155, idProduct: 57105, 'USB Product Name': 'DFU in FS Mode', 'USB Vendor Name': 'STMicroelectronics' }), regler = geraet({ idVendor: 1155, idProduct: 22336, 'USB Product Name': 'STM32 Virtual ComPort' }), stlink = geraet({ idVendor: 1155, idProduct: 14155 })
  assert.deepEqual(funkenAmUsb(dfu + regler + stlink + geraet({ idVendor: 1452, idProduct: 1 })), [])
  assert.deepEqual(funkenAmUsb(dfu + geraet({ idVendor: 1155, idProduct: 22352, 'USB Product Name': 'FrSky X18RS Interface', 'USB Vendor Name': 'FrSky' })), ['X18RS'])
  assert.deepEqual(funkenAmUsb(geraet({ idVendor: 1155, idProduct: 22314 })), [''])
})
test('Windows: Netzlaufwerke werden erkannt', () => {
  assert.deepEqual([...netzlaufwerke('Status       Lokal     Remote                    Netzwerk\r\n-----\r\nOK           N:        \\\\nas\\daten               Microsoft Windows Network\r\nNicht verfgb z:        \\\\alt\\x\r\nOK                     \\\\nas\\ohne\r\n')], ['N', 'Z'])
  assert.equal(netzlaufwerke(null).size, 0)
})
