// Prüft den gebauten Kern (dist/core), also genau das Paket, das die Suite bekäme
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync, readdirSync } from 'node:fs'
import { crc32, inflateRawSync } from 'node:zlib'
import * as K from '../dist/core/fesm2022/lua-studio-core.mjs'
/** ZIP lesen: Name → Inhalt, mit Prüfsumme */
const entpacken = (b) => {
  const ende = b.lastIndexOf('PK\x05\x06', undefined, 'latin1'), m = new Map(); let o = b.readUInt32LE(ende + 16)
  for (let i = b.readUInt16LE(ende + 10); i--;) {
    assert.equal(b.readUInt32LE(o), 0x02014b50); const [art, crc, zu, auf, n, x, k, ort] = [b.readUInt16LE(o + 10), b.readUInt32LE(o + 16), b.readUInt32LE(o + 20), b.readUInt32LE(o + 24), b.readUInt16LE(o + 28), b.readUInt16LE(o + 30), b.readUInt16LE(o + 32), b.readUInt32LE(o + 42)]
    const von = ort + 30 + b.readUInt16LE(ort + 26) + b.readUInt16LE(ort + 28), roh = b.subarray(von, von + zu), d = art ? inflateRawSync(roh) : roh, name = b.toString('utf8', o + 46, o + 46 + n)
    assert.equal(d.length, auf, name); assert.equal(crc32(d), crc, name); m.set(name, d); o += 46 + n + x + k
  }
  return m
}

test('Kern importiert nichts von aussen', () => {
  const ordner = new URL('../projects/core/src/', import.meta.url)
  for (const d of readdirSync(ordner, { recursive: true }).filter((n) => n.endsWith('.ts'))) {
    const text = readFileSync(new URL(d, ordner), 'utf8')
    for (const m of text.matchAll(/from '([^']+)'/g)) assert.match(m[1], /^\.\/?/, `${d}: ${m[1]}`)
    assert.doesNotMatch(text, /\b(document|window|localStorage|process|Buffer|require)\b[.(]/, d)
  }
})
const FENSTER = ['normal', 'compact'].flatMap((size) => [true, false].map((phase) => ({ size, phase })))
const mitFenster = (p, f) => K.showPhase(K.setScreen(p, { size: f.size }), f.phase)
/** Stehen Texte aufeinander oder über den Rand? Gekürzte Titel sind in kleinen Kacheln erlaubt. */
const eng = (items, w, h) => K.crowded(items.map((i) => ({ ...i, cut: undefined })), w, h)
const FELDER = [33, ...FENSTER.map((f) => K.screenLayout(f).cell.h)]
test('Katalog: Kennungen eindeutig, Namen in beiden Sprachen, jede Darstellung zeichnet', () => {
  assert.equal(new Set(K.VALUES.map((v) => v.id)).size, K.VALUES.length)
  for (const v of K.VALUES) {
    assert.ok(v.name.de && v.name.en, v.id)
    const views = K.viewsFor(v); assert.ok(views.length, v.id)
    for (const view of views) for (const language of ['de', 'en']) for (const x of [v.sample, 0, -1e6, 1e6]) {
      const [w, h] = K.MIN_SIZE[view], items = K.drawTile({ value: v, view, w: w * 33 - 6, h: h * 33 - 6, x, models: [], rule: undefined, language, cylinders: 2 })
      assert.ok(items.length, `${v.id} ${view}`)
      assert.doesNotMatch(JSON.stringify(items), /NaN|undefined|Infinity/, `${v.id} ${view} ${x}`)
    }
  }
})
test('Alle 16 Vorlagen: bekannte Werte, im Raster, ohne Überlappung, verlustfrei lesbar', () => {
  assert.equal(K.TEMPLATES.length, 16)
  for (const t of K.TEMPLATES) {
    const p = K.applyTemplate(K.toggleModel(K.newProject('x'), t.model), t.id)
    assert.equal(p.pages[0].tiles.length, t.tiles.length, t.id); assert.ok(!p.pages[0].tiles.some((k) => k.value === 'signal2Db'), t.id)
    const r = K.readProject(JSON.parse(JSON.stringify(p)))
    assert.equal(r.dropped, 0, t.id); assert.deepEqual(r.project, p)
  }
})
test('Alle Werte lassen sich setzen; volle Seite legt eine neue an', () => {
  let p = K.newProject('x'), seite = p.pages[0].id
  for (const v of K.VALUES) { const r = K.addTile(p, seite, v.id, K.viewsFor(v)[0]); p = r.project; seite = r.pageId }
  assert.equal(p.pages.reduce((n, s) => n + s.tiles.length, 0), K.VALUES.length)
  assert.ok(p.pages.length > 1); assert.equal(K.readProject(p).dropped, 0)
})
test('Verschieben: Rand, Überlappung und Mindestgrösse', () => {
  let p = K.newProject('x'); const s = p.pages[0].id
  const a = K.addTile(p, s, 'altitude', 'number'), b = K.addTile(a.project, s, 'rssi24', 'number'); p = b.project
  const setze = (id, x, y, w, h) => K.placeTile(p, s, id, { x, y, w, h })
  assert.equal(setze(a.tileId, 7, 0, 6, 3), p); assert.equal(setze(a.tileId, 19, 0, 6, 3), p); assert.equal(setze(a.tileId, 0, 0, 1, 1), p); assert.equal(setze(a.tileId, 0.5, 5, 6, 3), p)
  assert.equal(setze(a.tileId, 18, 9, 6, 3).pages[0].tiles[0].x, 18)
})
test('Titel ausblenden: weg aus der Zeichnung, kleinere Mindestgrösse, bleibt gespeichert, wächst beim Einblenden', () => {
  let p = K.newProject('x'); const s = p.pages[0].id, a = K.addTile(p, s, 'altitude', 'number'), k = (q) => q.pages[0].tiles[0]
  p = K.setTitle(a.project, s, a.tileId, false); p = K.placeTile(p, s, a.tileId, { x: 0, y: 11, w: 3, h: 1 }); assert.equal(k(p).h, 1)
  const r = K.readProject(JSON.parse(JSON.stringify(p))); assert.equal(r.dropped, 0); assert.deepEqual(r.project, p)
  p = K.setTitle(p, s, a.tileId, true); assert.deepEqual([k(p).x, k(p).y, k(p).w, k(p).h], [0, 10, 4, 2])
})
test('Jede Kachel in Mindestgrösse: alle Texte lesbar und in der Kachel, mit und ohne Titel, mit und ohne Min/Max/Ø', () => {
  for (const v of K.VALUES) for (const view of K.viewsFor(v)) for (const hideTitle of [false, true]) for (const stats of K.hasStats(v.id, view) ? [[], ['min'], ['min', 'max'], ['min', 'max', 'avg']] : [[]]) for (const language of ['de', 'en']) {
    for (const cell of FELDER) {
    const [w, h] = K.minSize({ view, hideTitle, stats }, cell), hh = h * cell - 6, wo = `${v.id} ${view} ${hideTitle} ${stats} ${cell}`
    const items = K.drawTile({ value: v, view, w: w * 33 - 6, h: hh, x: v.sample, models: [], language, hideTitle, stats })
    if (hideTitle) assert.ok(!items.some((i) => i.t === 'text' && i.text === v.name[language] && v.name[language] !== v.states?.[0].name[language]), wo)
    if (stats.length) assert.ok(items.some((i) => i.t === 'text' && Math.abs(i.y - hh + 6) < 0.01 && /(^|  )(Min|Max|Ø) /.test(i.text)), wo)
    assert.ok(!eng(items, w * 33 - 6, hh), wo)
    }
  }
})
test('Min/Max/Ø: umschalten, Reihenfolge, speichern, nicht bei Zeiten und Zuständen', () => {
  const p = K.newProject('x'), s = p.pages[0].id, a = K.addTile(p, s, 'altitude', 'number')
  let q = K.toggleStat(K.toggleStat(a.project, s, a.tileId, 'avg'), s, a.tileId, 'min'); assert.deepEqual(q.pages[0].tiles[0].stats, ['min', 'avg'])
  assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))).project, q)
  q = K.toggleStat(q, s, a.tileId, 'min'); assert.deepEqual(q.pages[0].tiles[0].stats, ['avg'])
  for (const v of K.VALUES.filter((v) => v.time || v.states)) assert.equal(K.hasStats(v.id, K.viewsFor(v)[0]), false)
})
test('Mehrere Modellarten; «frei» steht allein', () => {
  let p = K.newProject('x')
  p = K.toggleModel(K.toggleModel(p, 'jet'), 'glider'); assert.deepEqual(p.models, ['jet', 'glider'])
  p = K.toggleModel(p, 'free'); assert.deepEqual(p.models, ['free'])
  p = K.toggleModel(p, 'electric'); assert.deepEqual(p.models, ['electric'])
  const beide = K.libraryGroups(['jet', 'electric']).flatMap((g) => g.values.map((v) => v.id))
  for (const m of ['jet', 'electric']) for (const g of K.libraryGroups([m])) for (const v of g.values) assert.ok(beide.includes(v.id), v.id)
})
test('Alarme: Vorgabe, eigene Grenze, Reihenfolge', () => {
  for (const t of K.TEMPLATES) { const p = K.applyTemplate(K.toggleModel(K.newProject('x'), t.model), t.id); for (const id of K.alarmValues(p)) assert.equal(K.alarmOrderWrong(K.alarmRule(p, id)), false, `${t.id} ${id}`) }
  for (const v of K.VALUES) for (const m of K.MODEL_TYPES) { const l = K.limitsOf(v, [m.id]); if (!l) continue
    for (const g of [l.warn, l.alarm]) if (g !== null) assert.ok(l.below ? v.sample >= g : v.sample <= g, `Beispielwert ${v.id} (${v.sample}) löst bei ${m.id} Alarm aus (${g})`) }
  assert.equal(K.alarmOrderWrong(K.readRule({ below: true, warn: 20, alarm: 30 })), true)
  assert.equal(K.alarmOrderWrong(K.readRule({ below: false, warn: 20, alarm: 30 })), false)
})
test('Kaputte Projektdateien', () => {
  for (const x of [null, 1, 'a', [], {}, { schema: 2 }]) assert.equal(K.readProject(x), null)
  const p = K.newProject('x')
  const r = K.readProject({ ...p, models: ['jet', 'quatsch'], alarms: [null, { value: 'gibtsnicht' }], pages: [null, { id: 's', tiles: [null, { id: 'a', value: '?', view: 'number', x: 0, y: 0, w: 6, h: 3 }, { id: 'b', value: 'altitude', view: 'number', x: 'a', y: 0, w: 6, h: 3 }] }] })
  assert.equal(r.dropped, 7); assert.deepEqual(r.project.models, ['jet']); assert.equal(r.project.pages.length, 1)
  const zahl = (a) => K.readProject({ ...p, alarms: [{ value: 'cellVoltage', below: true, ...a }] }).dropped
  assert.equal(zahl({ warns: [], alarm: '3.5' }), 1); assert.equal(zahl({ warns: ['x', { at: 3.6 }], alarm: { at: 3.5 } }), 1); assert.equal(zahl({ warns: [], alarm: null }), 0); assert.equal(zahl({ warn: 3.6, alarm: 3.5 }), 0); assert.equal(zahl({ warn: null, alarm: 3.5 }), 0)
})
test('Vorgaben wie in den heutigen Luas: ausgeschaltete Grenzen, Vibration, Zustände und Kommastellen je Modellart', () => {
  const g = (id, m) => K.limitsOf(K.valueDef(id), [m])
  for (const id of ['bec', 'usedMah']) assert.deepEqual([g(id, 'heli').warn, g(id, 'heli').alarm], [null, null], id)
  for (const v of K.VALUES) for (const [m, l] of Object.entries(v.limits)) assert.equal(l.vibration, !['electric', 'jet'].includes(m), `${v.id} ${m}`)
  assert.deepEqual([g('vfr24', 'glider').warn, g('rxVfr', 'glider').alarm], [70, 50])
  const motor = K.valueDef('motorState'); assert.equal(K.forModels(motor, ['electric']).states.length, 2); assert.equal(K.forModels(motor, ['glider']).states.at(-1).name.de, 'LÄUFT')
  assert.equal(K.forModels(K.valueDef('packVoltage'), ['gas']).decimals, 2)
})
test('Ausrüstung: nach Modellart gruppiert, Zielzeit nur beim Poker, ungültige Antworten werden zur Vorgabe', () => {
  const ids = (p) => K.equipmentGroups(p).map((x) => x.id)
  assert.deepEqual(ids({ models: ['heli', 'electric'], equipment: {} }), ['electric', 'receiver', 'voice'])
  const dlg = (e) => K.equipmentQuestions({ models: ['dlg'], equipment: e }).some((q) => q.id === 'pokerTarget')
  assert.deepEqual(['1', '6', '7', '8', '9'].map((task) => dlg({ task })), [false, false, true, true, false]); assert.equal(dlg({}), false)
  const q = K.equipmentQuestions({ models: ['electric', 'jet'], equipment: {} }), f = (id) => q.find((x) => x.id === id)
  assert.equal(K.equipmentValue(f('cells'), 2.5), 3); assert.equal(K.equipmentValue(f('jetTank'), -5), 0); assert.equal(K.equipmentValue(f('turbine'), 'quatsch'), 'maker:0'); assert.equal(K.equipmentValue(f('capacity'), ''), 0) // nie eine erfundene Kapazität: Akku % wäre zu hoch
})
test('Kurve: Titel und Wert überlappen nie', () => {
  for (const v of K.VALUES) if (K.viewsFor(v).includes('curve')) for (const language of ['de', 'en']) {
    const [a, b] = K.drawTile({ value: v, view: 'curve', w: 192, h: 93, x: v.sample, models: [], language }).filter((i) => i.t === 'text')
    assert.ok(14 + a.width < 180 - b.width, `${v.id} ${language}`)
  }
})
test('Zwischenstände: festhalten, zurückholen ohne Verlust, höchstens 20, speichern', () => {
  let p = K.newProject('x'); const s = p.pages[0].id
  p = K.saveState(p, 1); assert.equal(K.saveState(p, 2), p)
  p = K.addTile(p, s, 'altitude', 'number').project; const mit = p.pages
  p = K.restoreState(p, p.saves[0].id, 3); assert.equal(p.pages[0].tiles.length, 0); assert.equal(p.saves.length, 2)
  p = K.restoreState(p, p.saves[0].id, 4); assert.deepEqual(p.pages, mit); assert.equal(p.saves.length, 2)
  const r = K.readProject(JSON.parse(JSON.stringify(p))); assert.equal(r.dropped, 0); assert.deepEqual(r.project, p)
  for (let i = 0; i < 30; i++) p = K.saveState({ ...p, name: 'n' + i }, i); assert.equal(p.saves.length, 20); assert.equal(p.saves[0].state.name, 'n29')
  assert.equal(K.removeSave(p, p.saves[0].id).saves.length, 19)
})
test('Farben: Sätze vollständig und lesbar, eigene Farben, kaputte Angaben, Zwischenstand', () => {
  for (const s of K.COLOR_SETS) { for (const k of K.COLOR_KEYS) assert.match(s.colors[k], /^#[0-9a-f]{6}$/); for (const k of ['value', 'text', 'label', 'warn', 'alarm']) assert.ok(K.contrast(s.colors[k], s.colors.tile) >= 4, `${s.id} ${k} ${K.contrast(s.colors[k], s.colors.tile)}`) }
  let p = K.saveState(K.newProject('x'), 1); assert.equal(K.colorSetOf(K.colorsOf(p)).id, 'standard')
  assert.equal(K.setColor(p, 'value', 'rot'), p); p = K.setColor(p, 'value', '#FF00AA'); assert.equal(p.colors.value, '#ff00aa'); assert.equal(K.colorSetOf(p.colors), undefined)
  assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))).project, p)
  assert.equal(K.colorSetOf(K.colorsOf(K.restoreState(p, p.saves[0].id, 2))).id, 'standard')
  assert.equal(K.readProject({ ...p, colors: { value: 'url(x)' } }).project.colors.value, K.COLORS.value)
  for (const v of K.VALUES.filter((x) => !x.states)) for (const view of K.viewsFor(v)) for (const i of K.drawTile({ value: v, view, w: 192, h: 192, x: v.sample, models: [], language: 'de', stats: [], colors: K.COLOR_SETS[5].colors })) assert.ok(Object.values(K.COLOR_SETS[5].colors).includes(i.fill ?? i.stroke) || (i.t === 'text' && K.contrast(i.fill, K.COLOR_SETS[5].colors.tile) >= 3.5), `${v.id} ${view}`)
})
test('Zustände wie «läuft» sind auf jeder Kachelfarbe lesbar', () => {
  for (const tile of [...K.COLOR_SETS.map((s) => s.colors.tile), '#808080', '#40dc6e', '#ff0000', '#0000ff']) for (const v of K.VALUES) for (const l of [v.states, ...Object.values(v.variants ?? {}).map((x) => x.states)]) for (const z of l ?? []) assert.ok(K.contrast(K.readable(z.color, tile), tile) >= 3.5, `${v.id} ${z.name.de} ${tile}`)
  assert.equal(K.readable('rgb(64,220,110)', K.COLORS.tile), 'rgb(64,220,110)')
})
test('Alarmgrenzen nie aus einer fremden Modellart, Zwischenstände behalten Namen und gewählten Stand', () => {
  for (const v of K.VALUES) for (const m of v.models) { const l = K.limitsOf(v, [m]); if (l && !v.limits[m]) assert.deepEqual([l.warn, l.alarm, l.vibration], [null, null, !['electric', 'jet'].includes(m)], `${v.id} ${m}`) }
  assert.equal(K.limitsOf(K.valueDef('current'), ['heli', 'electric']).warn, 80)
  let p = K.newProject('n'); const s = p.pages[0].id, a = K.addTile(p, s, 'altitude', 'number')
  p = K.saveState(a.project, 0); assert.equal(K.saveState(K.setTitle(K.setTitle(p, s, a.tileId, false), s, a.tileId, true), 1).saves.length, 1)
  for (let i = 1; i < 20; i++) p = K.saveState(K.setColor(p, 'value', '#0000' + String(i + 10)), i)
  const alt = p.saves.at(-1); p = K.restoreState({ ...p, name: 'neu', template: 'jet-sport' }, alt.id, 99)
  assert.equal(p.name, 'neu'); assert.equal(p.saves.length, 20); assert.ok(p.saves.includes(alt)); assert.equal(K.cylinderCount({ equipment: { cylinders: 'abc' } }), 2)
})
test('Empfang: Band, Anzahl und externes Modul getrennt, passende Kacheln, alte Projekte', () => {
  const da = (e, id) => K.libraryGroups(['jet'], e).find((g) => g.id === 'receiver').values.some((v) => v.id === id)
  assert.deepEqual([da({}, 'activeReceiver'), da({ receivers: '2' }, 'activeReceiver'), da({ receivers: '2' }, 'signal2Db'), da({ externalModule: 'yes' }, 'signal2Db')], [false, true, false, true])
  const p = K.newProject('x'), alt = (link) => K.readProject({ ...p, equipment: { link } }).project.equipment
  assert.deepEqual([alt('two'), alt('24+900'), alt('24')], [{ receivers: '2' }, { band: '24+900' }, {}])
  const gross = (e) => K.applyTemplate({ ...p, equipment: e }, 'jet-large').pages[0].tiles.map((t) => t.value)
  assert.ok(gross({}).includes('activeReceiver')); assert.ok(gross({ externalModule: 'yes' }).includes('signal2Db'))
})
test('Farbe je Kachel: Alarm geht vor, zurücksetzen ergibt denselben Stand', () => {
  const p = K.newProject('x'), s = p.pages[0].id, a = K.addTile(p, s, 'egt', 'ring'), v = K.valueDef('egt')
  const q = K.setTileColor(a.project, s, a.tileId, '#FF0000'); assert.equal(q.pages[0].tiles[0].color, '#ff0000'); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))).project, q)
  assert.equal(K.setTileColor(q, s, a.tileId, 'rot'), q); assert.deepEqual(K.setTileColor(q, s, a.tileId, null), a.project)
  const f = (x) => JSON.stringify(K.drawTile({ value: v, view: 'ring', w: 192, h: 192, x, models: ['jet'], language: 'de', color: '#ff0000', rule: K.alarmRule({ ...p, models: ['jet'] }, 'egt') }))
  assert.ok(f(600).includes('#ff0000')); assert.ok(!f(900).includes('#ff0000')); assert.ok(f(900).includes(K.COLORS.alarm))
})
test('Fenster und Leisten: Masse, keine Überschneidung, Kacheln bleiben, alte Projekte', () => {
  for (const f of FENSTER) { const l = K.screenLayout(K.screenOf(mitFenster(K.newProject('x'), f))), teile = [l.header, l.alarm, l.phase ?? l.area].filter(Boolean)
    assert.ok(l.alarm); assert.equal(!!l.phase, f.phase)
    for (let i = 1; i < teile.length; i++) assert.ok(teile[i].y >= teile[i - 1].y + teile[i - 1].h, JSON.stringify(f)); assert.equal(l.area.y + l.area.h, l.h); assert.ok(l.cell.h > 16, `${JSON.stringify(f)} ${l.cell.h}`)
    for (const i of K.drawBars(l, KOPF('x'.repeat(60)))) if (i.t === 'text') assert.ok(i.size >= 9 && i.y < l.h) }
  for (const t of K.TEMPLATES) for (const f of FENSTER) { const p = mitFenster(K.applyTemplate(K.newProject('x'), t.id), f); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 }); assert.equal(K.tooSmall(p, p.pages[0]).length, 0, `${t.id} ${JSON.stringify(f)}`) }
  let p = mitFenster(K.newProject('x'), { size: 'compact', phase: true }); const s = p.pages[0].id
  const a = K.addTile(p, s, 'altitude', 'number'), k = a.project.pages[0].tiles[0]; assert.equal(K.placeTile(a.project, s, k.id, { ...k, h: 2 }), a.project)
  // Zu niedrige Kachel aus dem Vollbild: bleibt, wird gemeldet, lässt sich verschieben und vergrössern
  let q = K.addTile(K.newProject('x'), s, 'altitude', 'number').project; const z = q.pages[0].id; q = K.placeTile(q, z, q.pages[0].tiles[0].id, { x: 0, y: 0, w: 6, h: 2 }); q = mitFenster(q, { size: 'compact', phase: true }); const n = q.pages[0].tiles[0]
  assert.equal(K.tooSmall(q, q.pages[0]).length, 1); assert.equal(K.placeTile(q, z, n.id, { ...n, x: 6 }).pages[0].tiles[0].x, 6); assert.equal(K.tooSmall(K.placeTile(q, z, n.id, { ...n, h: 3 }), K.placeTile(q, z, n.id, { ...n, h: 3 }).pages[0]).length, 0)
  assert.deepEqual(K.screenOf(K.readProject(K.newProject('x')).project), K.SCREEN)
})
test('Simulation: ohne Auslöser nie Alarm, mit Auslöser genau die gewählte Stufe, alle Displays', () => {
  for (const t of K.TEMPLATES) { const p = K.applyTemplate(K.toggleModel(K.newProject('x'), t.model), t.id)
    for (const id of new Set(p.pages[0].tiles.map((k) => k.value))) { const v = K.valueDef(id), r = K.alarmRule(p, id)
      for (let s = 0; s < 60; s += 0.7) { const x = K.simValue(v, p, s); assert.ok(Number.isFinite(x), id); if (r) for (const g of [...r.warns, r.alarm].flatMap((y) => (y ? [y.at] : []))) assert.ok(r.below ? x >= g : x <= g, `${id} ${x} ${g}`) } }
    for (const a of K.simAlarms(p)) { const v = K.valueDef(a.value), r = K.alarmRule(p, a.value), x = K.simValue(v, p, 5, a), ueber = (g) => !!g && (r.below ? x < g.at : x > g.at); assert.equal(ueber(r.alarm) ? 'alarm' : r.warns.some(ueber) ? 'warn' : '', a.level, `${t.id} ${a.value} ${x}`) } }
  for (const d of K.DISPLAYS) for (const f of FENSTER) if (d[f.size]) { const l = K.screenLayout(f, d[f.size]); assert.deepEqual([l.w, l.h], [...d[f.size]]); assert.ok(l.cell.h > 9 && l.area.y >= l.header.h)
    for (const alarm of [null, { text: 'Empfängerakku 2  6,9 V', level: 'alarm' }]) for (const i of K.drawBars(l, { ...KOPF('Modell'), now: { alarm, phase: 'Start' } })) assert.doesNotMatch(JSON.stringify(i), /NaN|undefined/) }
})
const KOPF = (title, fields = K.HEADER) => ({ title, language: 'de', colors: K.COLORS, fields, models: [], page: 1, pages: 4 })
test('Simulation mit eigenen Grenzen: Ruhe ohne Auslöser, nur wirklich erreichbare Stufen', () => {
  for (const v of K.VALUES) for (const m of v.models) { const p0 = K.toggleModel(K.newProject('x'), m), p1 = K.addTile(p0, p0.pages[0].id, v.id, K.viewsFor(v)[0]).project, r = K.alarmRule(p1, v.id); if (!r) continue
    for (const [a, b] of [[0.6, 0.8], [1.2, 1.5], [1, 1], [0.8, 0.6], [1.5, 1.2], [null, 0.7], [0.7, null]]) { const p = K.setAlarm(p1, K.readRule({ value: r.value, below: r.below, warn: a === null ? null : v.sample * a, alarm: b === null ? null : v.sample * b })), q = K.alarmRule(p, v.id), wert = K.valueDef(v.id)
      if (!v.time) for (let s = 0; s < 40; s += 0.7) assert.equal(K.levelOf(K.simValue(wert, p, s), q), 'ok', `${v.id} ${m} ${a} ${b}`)
      for (const x of K.simAlarms(p)) assert.equal(K.levelOf(K.simValue(K.valueDef(x.value), p, 3, x), K.alarmRule(p, x.value)), x.level) } }
})
test('Kopfleiste: alle Belegungen passen ins Display, Balken nur bei Messwerten, speichern', () => {
  const alle = [...K.HEADER_EXTRAS.map((e) => e.id), ...K.VALUES.map((v) => v.id)]
  for (const d of K.DISPLAYS) for (const size of ['normal', 'compact']) if (d[size]) { const l = K.screenLayout(K.screenOf(mitFenster(K.newProject('x'), { size, phase: true })), d[size])
    for (let n = 0; n < alle.length; n++) for (const bar of [false, true]) { const fields = [{ source: 'name' }, ...[0, 7, 19].map((k) => { const source = alle[(n + k) % alle.length]; return { source, ...(bar && K.canBar(source) ? { bar } : {}) } })]
      for (const i of K.drawHeader({ ...KOPF('Mein sehr langer Modellname'), fields, w: l.w, h: l.header.h })) { assert.doesNotMatch(JSON.stringify(i), /NaN|undefined/); assert.ok(i.x >= 0 && i.x <= l.w && (i.w ?? 0) + i.x <= l.w && i.y >= 0 && i.y <= l.header.h, JSON.stringify(i)) } } }
  let p = K.setHeader(K.newProject('x'), 3, { source: 'radioVoltage', bar: true }); assert.deepEqual(p.header, [{ source: 'name' }, null, null, { source: 'radioVoltage', bar: true }]); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 })
  p = K.setHeader(p, 3, { source: 'clock' }); assert.deepEqual(p.header[3], { source: 'clock' }); assert.equal(K.setHeader(p, 1, { source: 'gibtsnicht' }), p); assert.deepEqual(K.setHeader(p, 0, null).header[0], null)
  assert.ok(K.alarmValues(K.setHeader(K.toggleModel(K.newProject('x'), 'jet'), 1, { source: 'egt' })).includes('egt'))
  const b = (x) => JSON.stringify(K.drawHeader({ ...KOPF('x', [null, null, null, { source: 'radioVoltage', bar: true }]), w: 800, h: 44, live: () => x })); assert.ok(b(8).includes(K.COLORS.ok)); assert.ok(b(6.6).includes(K.COLORS.alarm))
})
const FOTO = (id, data = 'data:image/png;base64,iVBORw0KGgo=') => ({ id, name: 'Bild ' + id, w: 400, h: 300, data })
test('Bild: leere Kachel, laden, wegnehmen, Zwischenstände ohne Kopie, Unbenutztes fällt weg, Ungültiges auch', () => {
  let p = K.newProject('x'); const s = p.pages[0].id, a = K.addTile(p, s, 'photo', 'photo'); p = a.project; assert.equal(p.pages[0].tiles[0].photo, undefined); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 })
  p = K.setTilePhoto(K.addPhoto(p, FOTO('f1')), s, a.tileId, 'f1'); assert.equal(K.tidyPhotos(p), p); assert.equal(K.setTilePhoto(p, s, a.tileId, 'nein'), p); assert.deepEqual(K.tidyPhotos(K.setTilePhoto(p, s, a.tileId, null)), a.project)
  p = K.saveState(p, 1); assert.ok(!JSON.stringify(p.saves).includes('base64')); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 })
  const w = K.tidyPhotos(K.removeTile(p, s, a.tileId)); assert.deepEqual(w.photos, p.photos); assert.deepEqual(K.restoreState(w, p.saves[0].id, 2).pages, p.pages); assert.equal(K.tidyPhotos(K.removeSave(w, p.saves[0].id)).photos, undefined)
  const v = K.readProject({ ...p, photos: [], saves: [] }); assert.equal(v.dropped, 1); assert.equal(v.project.pages[0].tiles.length, 1)
  for (const data of ['https://x.y/z.png', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,"><script>']) { assert.equal(K.addPhoto(w, FOTO('f2', data)), w); assert.equal(K.readPhotos([FOTO('f2', data)]).length, 0) }
  assert.deepEqual(K.photoSize(4000, 3000), [800, 600]); assert.deepEqual(K.photoSize(300, 200), [300, 200]); assert.ok(Math.max(...K.photoSize(9000, 1000)) <= 1000); assert.equal(K.tooSmall(p, p.pages[0]).length, 0); assert.deepEqual(K.alarmValues(a.project), [])
})
test('Strich am Rand: je Kachel und für alle, aus und wieder ein ergibt denselben Stand', () => {
  const p = K.newProject('x'), s = p.pages[0].id, a = K.addTile(p, s, 'egt', 'ring'), q = K.setMarks(K.setMark(a.project, s, a.tileId, false), false)
  assert.equal(q.hideMarks, true); assert.equal(q.pages[0].tiles[0].hideMark, true); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))), { project: q, dropped: 0 }); assert.deepEqual(K.setMarks(K.setMark(q, s, a.tileId, true), true), a.project)
  for (const v of K.VALUES) for (const view of K.viewsFor(v)) { const z = (hideMark) => K.drawTile({ value: v, view, w: 190, h: 124, x: v.sample, models: [], language: 'de', hideMark }).length; assert.equal(z(true), z(false) - 1, v.id + view) }
})
test('Eigene Kacheln: speichern, lesen, in anderem Projekt einsetzen, Bild nur einmal', () => {
  let p = K.addPhoto(K.newProject('x'), FOTO('f1')); const s = p.pages[0].id, a = K.addTile(p, s, 'egt', 'ring'); p = K.setTitleText(K.setTileColor(K.setTilePhoto(a.project, s, a.tileId, 'f1'), s, a.tileId, '#ff0000'), s, a.tileId, 'Heck')
  const o = K.ownTile(p, p.pages[0].tiles[0], ' Mein EGT '); assert.equal(o.name, 'Mein EGT'); assert.deepEqual(K.readOwnTiles(JSON.parse(JSON.stringify([o, null, { id: 1 }, { ...o, look: { ...o.look, value: 'weg' } }]))).tiles, [o]); assert.equal(K.readOwnTiles([o, { id: 1 }]).rest.length, 1); assert.equal(K.readOwnTiles({}), null)
  let q = K.newProject('y'); const z = q.pages[0].id; for (let i = 0; i < 9; i++) { const r = K.addOwnTile(q, z, o); q = r.project } assert.equal(q.photos.length, 1); assert.equal(q.pages.length, 2); assert.equal(q.pages[0].tiles.length, 8)
  const t = q.pages[0].tiles[0]; assert.deepEqual([t.title, t.color, t.photo, t.w, t.h], ['Heck', '#ff0000', q.photos[0].id, 6, 6]); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))), { project: q, dropped: 0 })
  assert.ok(JSON.stringify(K.drawTile({ value: K.valueDef('egt'), view: 'number', w: 190, h: 90, x: 600, models: [], language: 'de', title: 'Heck' })).includes('"Heck"')); assert.deepEqual(K.setTitleText(K.setTitleText(a.project, s, a.tileId, 'Q'), s, a.tileId, ' '), a.project)
})
test('Funkband steuert die Bibliothek; Grossjet-Vorlage stellt auf zwei Empfänger', () => {
  const w = (band) => K.libraryGroups(['electric'], band ? { band } : {}).find((g) => g.id === 'receiver').values.map((v) => v.id)
  assert.ok(w().includes('vfr24') && !w().includes('vfr900')); assert.ok(!w('900').includes('rssi24') && w('900').includes('rssi900')); assert.ok(w('24+900').includes('rssi24') && w('24+900').includes('rssi900'))
  assert.equal(K.applyTemplate(K.newProject('x'), 'jet-large').equipment.receivers, '2'); assert.equal(K.applyTemplate({ ...K.newProject('x'), equipment: { receivers: '3' } }, 'jet-large').equipment.receivers, '3')
})
test('Zahl und Balken zeigen ihren Wert auf jedem Display, Startgrösse und Mindestgrösse', () => {
  let klein = 0
  for (const d of K.DISPLAYS) for (const f of FENSTER) if (d[f.size]) { const c = K.screenLayout(f, d[f.size]).cell, basis = K.screenLayout(f).cell.h
    for (const v of K.VALUES.filter((x) => !x.states)) for (const view of ['number', 'bar']) for (const [w, h] of [[6, Math.max(3, K.minSize({ view }, basis)[1])], K.minSize({ view }, basis)]) {
      const t = K.drawTile({ value: v, view, w: w * c.w - 6, h: h * c.h - 6, x: v.sample, models: [], language: 'de' }).filter((i) => i.t === 'text'), wo = `${d.id} ${JSON.stringify(f)} ${v.id} ${view} ${w}x${h} ${t.map((i) => i.size.toFixed(1))}`
      const breit = K.formatValue(v, v.sample, 'de').length + v.unit.length + 1; assert.ok(t[1].size >= 5.5 && (t[1].size >= 7.9 || w * c.w / breit < 14), wo); if (t[1].size < 9) klein++
      for (const i of t) assert.ok(i.y <= h * c.h - 6 && i.y - i.size * 0.75 >= -1, wo) } }
})
test('Funkband 900: Vorlage und Vorgabe der Kopfleiste; verlorene Angaben werden gezählt', () => {
  const p = K.applyTemplate({ ...K.newProject('x'), equipment: { band: '900' } }, 'electric-sport'); assert.ok(!p.pages[0].tiles.some((t) => /24$/.test(t.value))); assert.equal(K.headerOf(p)[3].source, 'vfr900')
  assert.equal(K.readProject({ ...K.newProject('x'), header: [{ source: 'weg' }, null, null, { source: 'name' }] }).dropped, 1)
  const a = K.addTile(K.newProject('x'), 's', 'egt', 'number').project; assert.equal(K.readProject({ ...a, pages: [{ ...a.pages[0], tiles: [{ ...a.pages[0].tiles[0], photo: 'weg' }] }] }).dropped, 1)
})
test('Fertige Kacheln: jeder Wert hat Thema und passende Form, Ausrüstung filtert, Suche findet alles', () => {
  for (const v of K.VALUES) { const p = K.presetOf(v.id); assert.ok(K.viewsFor(v).includes(p.view), v.id); if (p.stats.length) assert.ok(K.hasStats(v.id, p.view), v.id); if (v.states) assert.equal(p.view, 'status'); assert.equal(K.searchValues(v.name.de).includes(v), true) }
  assert.equal(K.shelves(K.VALUES).flatMap((s) => s.values).length, K.VALUES.length)
  const g = (m, e) => K.libraryGroups([m], e).find((x) => x.id === m).values.map((v) => v.id)
  assert.ok(!g('electric', {}).includes('battery2Pct') && g('electric', { batteries: '2' }).includes('battery2Pct') && g('glider', {}).includes('cell2Voltage')); assert.ok(g('gas', { cylinders: 2 }).includes('cylinder2') && !g('gas', { cylinders: 2 }).includes('cylinder3'))
  for (const f of FENSTER) { let p = mitFenster(K.newProject('x'), f), s = p.pages[0].id; for (const v of K.VALUES) { const r = K.addPreset(p, s, v.id); p = r.project; s = r.pageId } assert.equal(p.pages.reduce((n, x) => n + x.tiles.length, 0), K.VALUES.length); assert.ok(p.pages.every((x) => !K.tooSmall(p, x).length)); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 }) }
})

test('Suche findet auch Themen, Bilder nur im Zwischenstand werden erkannt', () => {
  assert.deepEqual(K.searchShelves('temperatur').find((x) => x.id === 'heat').values.length, K.shelves(K.searchValues('')).find((x) => x.id === 'heat').values.length)
  assert(K.searchShelves('EGT').every((x) => x.id === 'heat')); assert.deepEqual(K.searchShelves('gibtsnicht'), [])
  const a = K.addTile(K.newProject('x'), '', K.PHOTO_VALUE, 'photo'), foto = { id: 'f1', name: 'f1', w: 2, h: 2, data: 'data:image/png;base64,AAAA' }
  let p = K.setTilePhoto(K.addPhoto(a.project, foto), a.pageId, a.tileId, 'f1'); assert.equal(K.savedOnlyPhotos(p), false)
  p = K.removeTile(K.saveState(p, 1), a.pageId, a.tileId); assert.equal(K.savedOnlyPhotos(p), true)
})

const L = (p) => K.screenLayout(K.screenOf(p))
const heil = (p) => { const s = K.screenOf(p), b = K.barAreas(s); assert.ok(b.every((x) => x.y >= K.firstRow(s) && x.y + x.h <= 12)); if (b[1]) assert.ok(!K.overlaps(b[0], b[1]))
  for (const page of p.pages) page.tiles.forEach((t, i) => { assert.ok(t.y >= K.firstRow(s) && t.y + t.h <= 12, 'im Raster'); for (const o of [...b, ...page.tiles.slice(i + 1)]) assert.ok(!K.overlaps(t, o), 'überdeckt') })
  assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 }) }
test('Ring: die Zahl ist nie abgeschnitten, sonst steht sie ohne Ring gross da', () => {
  let ringe = 0
  for (const d of K.DISPLAYS) for (const [id, xs] of [['batteryPct', [5, 99, 100]], ['speed', [187]], ['flightTime', [599, 600]], ['engineTime', [7200]]]) for (let w = 60; w < 320; w += 17) for (let h = 40; h < 180; h += 3) for (const x of xs) {
    const items = K.drawTile({ value: K.valueDef(id), view: 'ring', w, h, x, models: [], rule: undefined, language: 'de', stats: [], fonts: K.fontsOf(d.fonts) }), texte = items.filter((i) => i.t === 'text').map((i) => i.text)
    const soll = K.formatValue(K.valueDef(id), x, 'de'); ringe += items.some((i) => i.t === 'arc') ? 1 : 0
    if (w >= 120) assert.ok(texte.some((t) => t === soll || t.startsWith(soll + ' ')), `${d.id} ${id} ${w}x${h}: ${texte}`)
  }
  assert.ok(ringe > 1000)
})
test('Alarm- und Flugphasenleiste: Breite, Lage, gemeinsame Zeile', () => {
  let p = K.showPhase(K.newProject('x'), true); const voll = L(p)
  assert.equal(K.setBarSpan(p, 'alarm', { x: 0, w: 24 }), p); assert.deepEqual([voll.alarm.x, voll.alarm.w, voll.alarm.h, Math.round(voll.phase.h)], [6, 788, 26, 51])
  p = K.setBarSpan(p, 'phase', { x: 20, w: 12 }); assert.deepEqual(K.barSpan(p.screen, 'phase').x, 12); assert.equal(L(p).area.h, voll.area.h)
  p = K.setBarSpan(p, 'alarm', { x: 0, w: 12 }); const n = L(p); assert.equal(n.alarm.y, n.phase.y); assert(n.cell.h > voll.cell.h); assert(n.alarm.x + n.alarm.w < n.phase.x); heil(p)
  // Wird die Alarmleiste wieder breit, rückt alles andere darunter
  const q = K.setBarSpan(p, 'alarm', { x: 0, w: 24 }); heil(q); assert.ok(L(q).phase.y > L(q).alarm.y + 20); assert.equal(q.screen.alarmSpan, undefined)
  assert.equal(K.readScreen({ alarmSpan: { x: 20, w: 12 } }).alarmSpan, undefined); assert.equal(K.readScreen({ alarmSpan: { x: 0, w: 2 } }).alarmSpan, undefined)
  assert.deepEqual(K.barSpan(K.setBarSpan(p, 'alarm', { x: 3, w: 1 }).screen, 'alarm'), { x: 3, w: 6 })
  // Frühere Fassungen: unter und neben der Alarmleiste
  assert.deepEqual(K.readScreen({ size: 'normal', phaseBar: true }), K.showPhase(K.newProject('x'), true).screen)
  assert.deepEqual(K.readScreen({ size: 'normal', phaseBar: true, alarmSpan: { x: 0, w: 12 }, phaseSpan: { x: 12, w: 12 } }), p.screen); assert.deepEqual(K.readScreen({ size: 'compact', phaseBar: false }), { size: 'compact' })
})
test('Flugphasenleiste: überall hin, höher, entfernen und neu einsetzen', () => {
  for (const t of K.TEMPLATES) for (const size of ['normal', 'compact']) {
    const p0 = K.setScreen(K.applyTemplate(K.newProject('x'), t.id), { size }), p = K.showPhase(p0, true), hoch = L(p).phase.y; heil(p); const aus = K.showPhase(p, false); assert.deepEqual([aus.pages, aus.screen.top, aus.screen.phase], [p0.pages, undefined, undefined], t.id); assert.deepEqual(K.showPhase(aus, true), p); heil(aus)
    const unten = K.placePhase(p, { ...p.screen.phase, y: 10 }); heil(unten); assert.ok(Math.abs(L(unten).phase.y + L(unten).phase.h + 3 - L(unten).h) < 1, 'ganz unten'); assert.deepEqual(K.showPhase(K.showPhase(unten, false), true), p, 'entfernt und neu eingesetzt: wie beim ersten Mal'); assert.deepEqual(K.showPhase(unten, false).pages, p0.pages)
    const oben = K.placePhase(unten, { ...unten.screen.phase, y: K.firstRow(unten.screen) }); heil(oben); assert.ok(Math.abs(L(oben).phase.y - hoch) < 1, 'wieder oben'); assert.deepEqual(oben, p)
    let m = p; for (let n = 0; n < 12; n++) { const x = K.movePhase(m, 1); if (x === m) break; assert.ok(L(x).phase.y > L(m).phase.y); heil(x); m = x } assert.deepEqual(m, unten, 'mit der Taste bis unten')
    for (const f of [p, unten]) for (const h of [1, 3, 6, 2]) { const g = K.setPhaseHeight(f, h); heil(g); assert.equal(g.screen.phase.h, h); assert.deepEqual(K.setPhaseHeight(g, 2), f, `${t.id} ${h}`) }
    // Vorlage wählen: genau das Bild der Vorschau, ohne die bisherigen Leisten
    const w = K.applyTemplate(K.setBarSpan(unten, 'alarm', { x: 0, w: 8 }), t.id), nur = (q) => q.pages[0].tiles.map(({ id, ...k }) => k); heil(w); assert.deepEqual([nur(w), L(w)], [nur(p0), L(p0)], t.id)
  }
})
test('Platz neben schmalen Leisten ist für Kacheln frei', () => {
  let p = K.setBarSpan(K.newProject('x'), 'alarm', { x: 0, w: 12 }); const s = p.pages[0].id; p = K.addTile(p, s, 'altitude', 'number').project; heil(p); const k = p.pages[0].tiles[0]; assert.deepEqual([k.x, k.y], [12, -1])
  assert.ok(K.boxOf(L(p), k).y >= L(p).header.h); assert.equal(K.placeTile(p, s, k.id, { ...k, x: 6 }), p, 'nicht über die Alarmleiste'); assert.equal(K.placeTile(p, s, k.id, { ...k, y: -2 }), p)
  const q = K.setBarSpan(p, 'alarm', { x: 0, w: 24 }); heil(q); assert.deepEqual(q.pages[0].tiles[0].h, k.h)
  // Zufällige Folge: nie eine Überdeckung, keine Kachel geht verloren
  let z = 7; const w = (n) => { z = (z * 1103515245 + 12345) % 2147483648; return Math.floor((z / 2147483648) * n) }
  for (let r = 0; r < 40; r++) { let x = K.applyTemplate(K.newProject('x'), K.TEMPLATES[w(K.TEMPLATES.length)].id); x = K.addTile(K.addPage(x).project, 'neu', 'altitude', 'number').project; const n = x.pages.flatMap((y) => y.tiles).length; x = K.showPhase(x, true)
    for (let i = 0; i < 40; i++) { const a = w(5), f = x.screen.phase, y = K.firstRow(x.screen); x = a === 0 ? K.placePhase(x, { ...f, x: w(20), y: y + w(12 - y) }) : a === 1 ? K.setPhaseHeight(x, 1 + w(6)) : a === 2 ? K.setBarSpan(x, w(2) ? 'alarm' : 'phase', { x: w(20), w: 6 + w(19) }) : a === 3 ? K.movePhase(x, w(2) ? 1 : -1) : (() => { const pg = x.pages[0], t = pg.tiles[w(pg.tiles.length)]; return K.placeTile(x, pg.id, t.id, { ...t, x: w(24), y: y + w(12 - y) }) })(); heil(x); assert.equal(x.pages.flatMap((y) => y.tiles).length, n) } }
  // Volle Seite: neue Kachel auf neuer Seite liegt nicht unter der Leiste
  let v = K.showPhase(K.newProject('x'), true); v = K.placePhase(v, { ...v.screen.phase, y: 5 }); for (let i = 0; i < 6; i++) v = K.addTile(v, v.pages.at(-1).id, 'altitude', 'curve').project; heil(v)
})
test('Flugphasen: Farbe nach Namen, Textgrösse, Liste', () => {
  let p = K.showPhase(K.newProject('x'), true); const bild = (q, name) => K.drawBars(L(q), { ...KOPF('x'), phases: K.phasesOf(q, 'de'), now: { phase: name } }), flaeche = (q, n) => bild(q, n).filter((i) => i.t === 'rect').at(-1).fill, gross = (q) => bild(q, 'Speed').filter((i) => i.t === 'text').at(-1).size
  p = K.setPhases(p, [{ name: 'Start' }, { name: 'Speed', color: '#ff8800' }]); assert.equal(flaeche(p, ' speed'), '#ff8800'); assert.equal(flaeche(p, 'Start'), K.COLORS.ok); assert.equal(flaeche(p, 'Fremd'), K.COLORS.ok)
  const g = K.setPhaseText(p, 1.5); assert.ok(gross(g) > gross(p)); assert.equal(K.setPhaseText(g, 1).screen.phase.text, undefined); { let vor = 0; for (const t of [0.7, 1, 1.5, 2.2]) { const q = K.setPhaseText(K.setPhaseHeight(p, 1), t); heil(q); assert.ok(gross(q) > vor * 1.2, `Textgrösse ${t} wirkt`); vor = gross(q) } } assert.ok(gross(K.setPhaseHeight(K.setPhaseText(p, 2.2), 1)) <= L(K.setPhaseHeight(p, 1)).phase.h); heil(g)
  assert.deepEqual(K.readPhases([{ name: 'A', color: 'rot' }, null, 3]), [{ name: 'A' }]); assert.equal(K.readPhases([]), undefined); assert.equal(K.setPhases(p, Array.from({ length: 30 }, (_, i) => ({ name: `${i}` }))).phases.length, K.PHASES_MAX)
})
test('Zusammengehörende Zahlen passen zusammen: Zellen, Tank, Alarme innerhalb einer Anzeige', () => {
  let p = K.toggleModel(K.newProject('x'), 'electric'); p = { ...p, equipment: { cells: 12, heliCells: 6 } }; const pack = K.valueDef('packVoltage'), zelle = K.valueDef('cellVoltage')
  assert.equal(K.cellCount(p, 'packVoltage'), 12); assert.equal(K.cellCount({ ...p, models: ['heli'] }, 'packVoltage'), 6); assert.ok(Math.abs(K.sampleOf(p, pack) - 12 * zelle.sample) < 1e-9)
  p = K.addTile(p, p.pages[0].id, 'packVoltage', 'cells').project; assert.ok(K.alarmValues(p).includes('cellVoltage')); const a = K.simAlarms(p).find((x) => x.value === 'cellVoltage' && x.level === 'alarm')
  for (let t = 0; t < 60; t += 0.7) { assert.equal(K.simValue(pack, p, t, a), 12 * K.simValue(zelle, p, t, a)); const c = K.simValue(zelle, p, t), bild = JSON.stringify(K.drawTile({ value: pack, view: 'cells', w: 392, h: 200, x: 12 * c, models: p.models, language: 'de', cells: 12, parts: [{ id: 'cellVoltage', x: c, rule: K.alarmRule(p, 'cellVoltage') }] })); assert.ok(!bild.includes(K.COLORS.warn) && !bild.includes(K.COLORS.alarm)); assert.ok(bild.includes(`"${c.toFixed(2).replace('.', ',')}"`)) }
  let j = K.toggleModel(K.newProject('x'), 'jet'); j = { ...j, equipment: { jetTank: 5000 } }; for (const t of [0, 3, 9]) assert.equal(K.simValue(K.valueDef('fuelMl'), j, t), 50 * K.simValue(K.valueDef('fuelPct'), j, t))
})

test('Gezeichnete Anzeigen: Ausrüstung, weitere Werte, fertige Kacheln', () => {
  const p = { ...K.toggleModel(K.newProject('x'), 'electric'), equipment: { band: '24+900', cells: 4, batteries: '2', cells2: 8 } }
  assert.deepEqual(K.partsOf(p, 'linkQuality', 'link'), ['vfr24', 'rssi24', 'vfr900', 'rssi900']); assert.deepEqual(K.partsOf({ ...p, equipment: { externalModule: 'yes' } }, 'linkQuality', 'link'), ['vfr24', 'rssi24', 'rx2SignalPct']); assert.deepEqual(K.partsOf(p, 'fuelPct', 'tank'), []); assert.deepEqual(K.partsOf(K.toggleModel(K.newProject('x'), 'gas'), 'fuelPct', 'tank'), ['fuelMl'])
  assert.deepEqual([K.cellCount(p, 'packVoltage'), K.cellCount(p, 'pack2Voltage'), K.cellCount(null, 'cellVoltage')], [4, 8, 6])
  for (const v of K.VALUES) { const f = K.presetsOf(v.id); assert.equal(new Set(f.map((x) => x.view)).size, f.length); for (const x of f) { assert.ok(K.viewsFor(v).includes(x.view), v.id + x.view); if (x.stats.length) assert.ok(K.hasStats(v.id, x.view), v.id); const r = K.addPreset(p, p.pages[0].id, v.id, x); assert.equal(r.project.pages[0].tiles[0].view, x.view); assert.equal(K.readProject(JSON.parse(JSON.stringify(r.project))).dropped, 0) } }
  // Alarm: die betroffene Zeile und jede Zelle färben sich nach ihrer eigenen Grenze
  const rot = K.COLORS.alarm, zeichne = (o) => K.drawTile({ view: 'link', value: K.valueDef('linkQuality'), x: 100, w: 400, h: 124, models: [], language: 'de', ...o })
  assert.equal(zeichne({ parts: [{ id: 'vfr24', x: 20, rule: K.readRule({ below: true, warn: 70, alarm: 50 }) }] }).filter((i) => i.fill === rot).length, 2, 'Balken und Strich am Rand')
  assert.ok(zeichne({ view: 'cells', value: K.valueDef('packVoltage'), x: 18, cells: 6, parts: [{ id: 'cellVoltage', x: 3, rule: K.readRule({ below: true, warn: 3.5, alarm: 3.3 }) }] }).filter((i) => i.fill === rot).length >= 6)
})

test('Mehrere Warnungen je Wert: 400 und 600 mAh orange, 750 mAh rot', () => {
  let p = K.toggleModel(K.newProject('x'), 'electric'); p = K.addTile(p, p.pages[0].id, 'usedMah', 'number').project
  const stufe = (at, o = {}) => ({ ...K.newStep(p, 'usedMah', at), ...o }), C = K.COLORS
  p = K.setAlarm(p, { ...K.alarmRule(p, 'usedMah'), warns: [stufe(600), stufe(400, { color: '#ffff00', sound: false }), stufe(600)], alarm: stufe(750) }); const r = K.alarmRule(p, 'usedMah')
  assert.deepEqual(r.warns.map((x) => x.at), [400, 600]); assert.deepEqual([399, 401, 601, 751].map((x) => K.levelOf(x, r)), ['ok', 'warn', 'warn', 'alarm']); assert.deepEqual([399, 401, 601, 751].map((x) => K.levelColor(x, r, C)), [null, '#ffff00', C.warn, C.alarm])
  assert.equal(K.levelColor(751, { ...r, alarm: stufe(750, { show: false }) }, C), C.warn); assert.equal(K.alarmOrderWrong(r), false); assert.equal(K.alarmOrderWrong({ ...r, warns: [stufe(800)] }), true)
  const a = K.simAlarms(p); assert.deepEqual(a.map((x) => [x.level, x.at]), [['warn', 400], ['warn', 600], ['alarm', 750]])
  const x = a.map((y) => K.simValue(K.valueDef('usedMah'), p, 3, y)); assert.ok(x[0] > 400 && x[0] < 600 && x[1] > 600 && x[1] < 750 && x[2] > 750); assert.ok(K.simValue(K.valueDef('usedMah'), p, 3) < 400)
  assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))).project.alarms, p.alarms); assert.equal(K.setAlarm(p, { ...r, warns: [1, 2, 3, 4, 5, 6].map((y) => stufe(y)) }).alarms[0].warns.length, K.WARN_MAX)
  // Regel aus einer früheren Fassung
  assert.deepEqual(K.readProject({ ...p, alarms: [{ value: 'usedMah', below: false, warn: 400, alarm: null, color: false, sound: false, speech: true, vibration: true }] }).project.alarms, [{ value: 'usedMah', below: false, warns: [{ at: 400, show: false, sound: false, speech: true, vibration: true }], alarm: null }])
})
test('Empfangsanzeige: jede Zeile einzeln anpassen', () => {
  let p = { ...K.toggleModel(K.newProject('x'), 'glider'), equipment: { band: '24+900' } }; const r = K.addTile(p, p.pages[0].id, 'signalPct', 'link'), s = r.pageId, k = r.tileId, v = K.valueDef('signalPct'); p = r.project
  const teile = K.partsOf(p, 'signalPct', 'link'), texte = (q) => K.drawTile({ value: v, view: 'link', w: 392, h: 130, x: 97, models: p.models, language: 'de', parts: teile.map((id) => ({ id })), rows: q.pages[0].tiles[0].rows }), wort = (q) => texte(q).filter((i) => i.t === 'text').map((i) => i.text)
  assert.ok(['RX', '2,4 GHz', '900 MHz', 'Min 85', 'RSSI 78 dB', 'RSSI 64 dB'].every((x) => wort(p).includes(x)), wort(p).join())
  const setze = (q, id, o) => K.setRow(q, s, k, id, o); let q = setze(setze(setze(p, 'main', { name: 'Haupt', side: 'none' }), 'vfr24', { side: 'min', color: '#ff00aa' }), 'vfr900', { hide: true })
  const w = wort(q); assert.ok(w.includes('Haupt') && !w.includes('RX') && !w.includes('900 MHz') && !w.some((x) => x.startsWith('RSSI')) && w.filter((x) => x.startsWith('Min')).length === 1, w.join()); assert.ok(texte(q).some((i) => i.fill === '#ff00aa'))
  assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))), { project: q, dropped: 0 }); assert.ok(K.alarmValues(p).includes('vfr900') && !K.alarmValues(q).includes('vfr900'))
  q = setze(q, 'vfr24', { hide: true }); assert.deepEqual(setze(q, 'main', { hide: true }), q, 'die letzte Zeile bleibt'); assert.deepEqual(K.setView(q, s, k, 'ring').pages[0].tiles[0].rows, q.pages[0].tiles[0].rows)
  assert.deepEqual(setze(setze(p, 'main', { name: 'A' }), 'main', { name: '' }), p); const kaputt = JSON.parse(JSON.stringify(p)); kaputt.pages[0].tiles[0].rows = { main: null, fremd: { hide: true }, vfr24: { color: 'rot', side: 'x' } }; assert.deepEqual(K.readProject(kaputt).project, p)
})
test('Leiste an jeder Stelle: jede neue Kachel überlebt das Laden oder wird gar nicht erst angelegt', () => {
  for (const size of ['normal', 'compact']) for (let h = 1; h <= 6; h++) for (let y = 0; y + h <= 12; y++) { let p = K.setPhaseHeight(K.showPhase(K.setScreen(K.newProject('x'), { size }), true), h); p = { ...p, screen: { size, phase: { x: 0, w: 24, y, h } } }
    for (const [v, a] of [['cylinderMax', 'cylinders'], ['altitude', 'ring'], ['packVoltage', 'cells'], ['altitude', 'number'], ['altitude', 'curve']]) for (const r of [K.addTile(p, p.pages[0].id, v, a), K.addPreset(p, p.pages[0].id, v, { view: a, stats: [] })]) { heil(r.project); assert.equal(r.project.pages.flatMap((s) => s.tiles).length, r.tileId ? 1 : 0); if (!r.tileId) assert.equal(r.project, p) } }
})
test('Flugphasenleiste einschalten geht immer, auch wenn Kacheln in die oberste Zeile ragen; Vorlagenwechsel nimmt sie weg', () => {
  for (const t of K.TEMPLATES) { let p = K.setBarSpan(K.applyTemplate(K.newProject('x'), t.id), 'alarm', { x: 0, w: 6 }); const s = p.pages[0], k = s.tiles.filter((x) => x.y === 0).at(-1); p = K.placeTile(p, s.id, k.id, { ...k, y: -1, h: k.h + 1 }); assert.equal(p.pages[0].tiles.find((x) => x.id === k.id).y, -1, t.id); const q = K.showPhase(p, true); heil(q); assert.ok(q.screen.phase, t.id) 
    const w = K.applyTemplate({ ...K.setPhaseHeight(q, 6) }, K.TEMPLATES[0].id); heil(w); assert.equal(w.screen.phase, undefined); heil(K.showPhase(w, true)) }
  // neben die schmale Alarmleiste ablegen: ganz oben, ohne leere Zeile
  let n = K.setBarSpan(K.applyTemplate(K.newProject('x'), K.TEMPLATES[0].id), 'alarm', { x: 0, w: 12 }); n = K.placePhase(K.showPhase(n, true), { x: 12, w: 12, y: 10, h: 2 }); const oben = K.placePhase(n, { ...n.screen.phase, y: K.firstRow(n.screen) }); heil(oben); assert.equal(L(oben).phase.y, L(oben).alarm.y)
  // Kachel nach oben und zurück: keine leere Zeile bleibt
  let z = K.setBarSpan(K.newProject('x'), 'alarm', { x: 0, w: 12 }); z = K.addTile(z, z.pages[0].id, 'altitude', 'number').project; z = K.setBarSpan(z, 'alarm', { x: 0, w: 24 }); const k = z.pages[0].tiles[0]; z = K.placeTile(z, z.pages[0].id, k.id, { ...k, y: 4 }); heil(z); assert.equal(z.screen.top, undefined)
})
test('Beschädigte Leiste: die Kacheln gehen vor; Beispielwerte im Editor lösen nie Alarm aus', () => {
  const p = K.applyTemplate(K.newProject('x'), K.TEMPLATES[0].id); for (const screen of [{ size: 'normal', phase: { x: 0, w: 24, y: 0, h: 3 } }, { size: 'normal', top: 99, phase: { x: 0, w: 24, y: 3, h: 1 } }, { top: -3 }, { size: 3, phase: 'x', last: { x: 1 } }]) { const r = K.readProject({ ...p, screen }); assert.equal(r.dropped, 0); assert.deepEqual(r.project.pages, p.pages) }
  const o = K.showPhase(p, true); o.pages[0].tiles[0].y === 0 && assert.equal(K.readProject({ ...K.placeTile(K.setBarSpan(p, 'alarm', { x: 0, w: 6 }), p.pages[0].id, p.pages[0].tiles.at(-1).id, p.pages[0].tiles.at(-1)), screen: { top: 99 } }).dropped, 0)
  for (const v of K.VALUES) for (const m of v.models) for (const [a, b] of [[0.2, 0.4], [1.5, 1.2], [1, 1]]) { let q = K.toggleModel(K.newProject('x'), m); const r = K.alarmRule(q, v.id); if (!r || v.states) continue; q = K.setAlarm(q, K.readRule({ value: v.id, below: r.below, warn: v.sample * a, alarm: v.sample * b })); assert.equal(K.levelOf(K.calmSample(q, v), K.alarmRule(q, v.id)), 'ok', `${v.id} ${m}`) }
})

test('Nachprüfung: Entfernen lässt keine Zeilen zurück, Löschen schliesst Zeilen, Empfang nie leer, Zeilen bleiben beim Darstellungswechsel', () => {
  // Entfernen lässt nichts zurück
  let p = K.showPhase(K.newProject('x'), true); assert.deepEqual(K.showPhase(p, false).screen, { size: 'normal' })
  p = K.placePhase(p, { x: 0, y: 6, w: 24, h: 2 }); assert.equal(p.screen.top ?? 0, 0); assert.deepEqual(K.showPhase(p, false).screen, { size: 'normal' })
  // Kachel neben der Alarmleiste löschen: die zusätzliche Zeile verschwindet
  p = K.applyTemplate(K.newProject('x'), 'electric-sport'); const id = p.pages[0].id
  const extra = { ...p, screen: { ...K.screenOf(p), top: 2 }, pages: [...p.pages, { id: 's2', name: '', tiles: [{ id: 'k9', value: 'current', view: 'number', x: 0, y: -2, w: 8, h: 2 }] }] }
  assert.equal(K.screenOf(K.removeTile(extra, 's2', 'k9')).top ?? 0, 0); assert.equal(K.screenOf(K.removePage(extra, 's2')).top ?? 0, 0); assert.equal(K.screenOf(K.removeTile(extra, id, 'x')).top, 2)
  // Empfang: alles ausgeblendet zeigt alles, Name übersteht einen Wechsel der Darstellung und das Laden
  const rows = { main: { hide: true, name: 'Haupt' }, vfr24: { hide: true } }, q = { ...K.newProject('y'), equipment: { band: '24' }, pages: [{ id: 's', name: '', tiles: [{ id: 'k', value: 'linkQuality', view: 'link', x: 0, y: 0, w: 12, h: 6, rows }] }] }
  assert.ok(K.rowHidden({ main: { hide: true } }, ['vfr24', 'rssi24'], 'main')); assert.ok(!K.rowHidden(rows, ['vfr24', 'rssi24'], 'main'))
  assert.deepEqual(K.setRow(q, 's', 'k', 'vfr24', { hide: true }).pages[0].tiles[0].rows, { main: { name: 'Haupt' }, vfr24: { hide: true } })
  const ring = K.setView(q, 's', 'k', 'ring'), back = K.setView(K.readProject(JSON.parse(JSON.stringify(ring))).project, 's', 'k', 'link')
  assert.equal(ring.pages[0].tiles[0].view, 'ring'); assert.deepEqual(back.pages[0].tiles[0].rows, rows)
  // Beispielwert bleibt im Bereich
  for (const at of [99, 100]) assert.equal(K.calmSample({ ...K.newProject('z'), alarms: [{ value: 'batteryPct', below: true, warns: [{ at, show: true, sound: true, speech: true, vibration: true }], alarm: null }] }, K.valueDef('batteryPct')), 100)
})

test('Zellenzahl an der Kachel: automatisch hat Platz für 8S, sonst genau die gewählten Zellen, dieselbe Angabe wie in der Ausrüstung', () => {
  const v = K.valueDef('packVoltage'), saeulen = (p, w = 392, h = 200) => { const x = K.sampleOf(p, v), d = K.drawTile({ value: v, view: 'cells', w, h, x, models: p.models, language: 'de', cells: K.cellCount(p, v.id), slots: K.cellSlots(p, v.id), parts: [{ id: 'cellVoltage' }] }); return [d.filter((i) => i.t === 'rect' && i.fill === K.COLORS.track).length, d.filter((i) => i.t === 'text' && /^3,\d\d$/.test(i.text)).length] }
  for (const m of ['electric', 'heli', 'free', null]) { let p = m ? K.toggleModel(K.newProject('x'), m) : K.newProject('x'); assert.deepEqual(saeulen(p), [8, 6], String(m)); assert.equal(K.chosenCells(p, 'packVoltage'), null)
    for (const n of [1, 4, 8, 14]) { p = K.setCells(p, 'packVoltage', n); assert.deepEqual(saeulen(p), [n, n], `${m} ${n}`); assert.ok(Math.abs(K.sampleOf(p, v) - n * K.valueDef('cellVoltage').sample) < 0.01); assert.equal(K.chosenCells(p, 'cellVoltage'), n) }
    assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))).project, p); assert.equal(K.chosenCells(K.setCells(p, 'packVoltage', null), 'packVoltage'), null) }
  // Von der Zahl auf Zellen umschalten: volle Grösse, wenn Platz ist; sonst die kleinste
  const z = K.addTile(K.newProject('x'), K.newProject('x').pages[0].id, 'packVoltage', 'number'), um = K.setView(z.project, z.pageId, z.tileId, 'cells').pages[0].tiles[0]; assert.deepEqual([um.w, um.h], [12, 6])
  const eng = K.addTile(z.project, z.pageId, 'altitude', 'number').project, k = K.setView(eng, z.pageId, z.tileId, 'cells').pages[0].tiles.find((x) => x.id === z.tileId); assert.equal(k.view, 'cells'); assert.ok(k.w < 12)
  const zwei = K.setCells(K.newProject('x'), 'pack2Voltage', 5); assert.equal(K.chosenCells(zwei, 'packVoltage'), null); assert.equal(K.setCells(zwei, 'altitude', 3), zwei)
})

test('Teile der gezeichneten Anzeigen einzeln weglassen, Zylinderzahl und Tankgrösse an der Kachel', () => {
  const bild = (p, wert, view, t) => { const v = K.valueDef(wert); return K.drawTile({ value: v, view, w: 392, h: 230, x: K.sampleOf(p, v), models: p.models, language: 'de', off: t.off, color: t.color, cells: K.cellCount(p, wert), slots: K.cellSlots(p, wert), cylinders: K.cylinderCount(p), parts: K.partsOf(p, wert, view).map((id) => ({ id })) }) }, texte = (...a) => bild(...a).filter((i) => i.t === 'text').map((i) => i.text).join(' ')
  for (const [m, wert, view, zeichen] of [['electric', 'packVoltage', 'cells', { total: /22,7 +V/, values: /3,80 3,/, diff: /Δ/ }], ['gas', 'cylinderMax', 'cylinders', { names: /Z1/, values: /\d+ +°C \D/, diff: /Diff/ }], ['jet', 'fuelPct', 'tank', { amount: /ml/ }], ['electric', 'usedMah', 'button', { value: /mAh Auf 0/ }]]) {
    let p = K.toggleModel(K.newProject('x'), m); const r = K.addTile(p, p.pages[0].id, wert, view), t = (q) => q.pages.flatMap((s) => s.tiles)[0]; p = r.project; assert.ok(r.tileId); assert.deepEqual(K.tileParts(p, wert, view), Object.keys(zeichen))
    for (const [teil, muster] of Object.entries(zeichen)) { const q = K.togglePart(p, r.pageId, r.tileId, teil); if (muster.source !== zeichen.values?.source || view === 'cells') { assert.match(texte(p, wert, view, t(p)), muster); assert.doesNotMatch(texte(q, wert, view, t(q)), muster, teil) } else assert.ok(texte(q, wert, view, t(q)).length < texte(p, wert, view, t(p)).length)
      assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))), { project: q, dropped: 0 }); assert.deepEqual(K.togglePart(q, r.pageId, r.tileId, teil), p) }
    // Alles weg: nichts ragt hinaus, nichts ist ungültig
    let leer = p; for (const x of Object.keys(zeichen)) leer = K.togglePart(leer, r.pageId, r.tileId, x); for (const i of bild(leer, wert, view, t(leer))) for (const k of ['x', 'y', 'w', 'h', 'size']) if (k in i) assert.ok(Number.isFinite(i[k]) && (k === 'x' || k === 'y' || i[k] > 0), `${view} ${k}`)
    assert.ok(bild(p, wert, view, { ...t(p), color: '#123456' }).some((i) => i.fill === '#123456'), view)
  }
  // Min/Max/Ø wie bei jeder anderen Kachel, auch je Zeile des Empfangs
  for (const v of K.VALUES) for (const view of K.viewsFor(v)) assert.equal(K.hasStats(v.id, view), !v.states && !v.time && K.varies(v.id) && !['link', 'button', 'list'].includes(view), `${v.id} ${view}`)
  for (const s of ['min', 'max', 'avg']) assert.ok(K.linkRows(K.valueDef('linkQuality'), ['vfr24', 'rssi24'], 'de').every((x) => x.sides.includes(s)))
  let g = K.toggleModel(K.newProject('x'), 'gas'); assert.equal(K.cylinderCount(K.setCylinders(g, 4)), 4); assert.equal(K.cylinderCount(K.setCylinders(g, 99)), 5); g = K.setTank(g, 700); assert.equal(K.tankSize(g), 700); assert.equal(Math.round(K.sampleOf(g, K.valueDef('fuelMl'))), Math.round(7 * K.valueDef('fuelPct').sample)); assert.equal(K.tankSize(K.setTank(g, 0)), 0)
})

test('Alarme: jeder Zahlenwert kann warnen, unter oder über wählbar, Zeiten und umgerechnete Werte', () => {
  const an = (id, m = K.valueDef(id).models[0]) => { const p = K.toggleModel(K.newProject('x'), m); return K.addTile(p, p.pages[0].id, id, K.viewsFor(K.valueDef(id))[0]).project }
  for (const v of K.VALUES) { const p = an(v.id), zahl = !v.states && Object.keys(v.ranges).length > 0 && !['flights', 'launches', 'turbineRuns', 'pidProfile', 'rateProfile', 'altitudeMax', 'releaseHeight', 'launchHeight', 'launchBest'].includes(v.id); assert.equal(K.alarmValues(p).includes(v.id), zahl, v.id); if (zahl && !Object.keys(v.limits).length && v.id !== 'battery2Pct') { const r = K.alarmRule(p, v.id); assert.deepEqual([r.warns, r.alarm], [[], null], v.id) } }
  for (const [id, unter] of [['packVoltage', true], ['battery2Pct', true], ['radioVoltage', true], ['rssi24', true], ['fuelMl', true], ['power', false], ['flightTime', false], ['turbineRpm', false]]) assert.equal(K.alarmRule(an(id), id).below, unter, id)
  // Beide Richtungen, jede Zahl: Ruhe ohne Auslöser, mit Auslöser genau diese Stufe
  const stufe = (at) => ({ at, show: true, sound: true, speech: true, vibration: false })
  for (const v of K.VALUES) for (const m of v.models) { const p0 = an(v.id, m); if (!K.alarmRule(p0, v.id)) continue; const x = K.sampleOf(p0, v)
    for (const below of [true, false]) for (const [a, b] of below ? [[0.8, 0.6], [1.3, 1.1], [1, 0.9]] : [[1.2, 1.4], [0.7, 0.9], [1, 1.1]]) {
      const p = K.setAlarm(p0, { value: v.id, below, warns: [stufe(x * a)], alarm: stufe(x * b) }), r = K.alarmRule(p, v.id)
      for (let t = 0; t < 700; t += 6.7) assert.equal(K.levelOf(K.simValue(v, p, t), r), 'ok', `${v.id} ${m} ${below} ${a} ${t}`)
      assert.equal(K.levelOf(K.calmSample(p, v), r), 'ok', `${v.id} ${m} Editor`)
      const s = K.simAlarms(p).filter((y) => y.value === v.id); assert.deepEqual(s.map((y) => y.level).sort(), ['alarm', 'warn'], `${v.id} ${m} ${below} ${a}`); for (const y of s) assert.equal(K.levelOf(K.simValue(v, p, 9, y), r), y.level)
    } }
  // Grenze auf der Gesamtspannung: die Zelle geht mit
  let p = K.toggleModel(K.newProject('x'), 'electric'); p = K.addTile(p, p.pages[0].id, 'packVoltage', 'cells').project; p = K.setAlarm(p, { value: 'packVoltage', below: true, warns: [], alarm: stufe(21) }); const a = K.simAlarms(p).find((y) => y.value === 'packVoltage')
  assert.equal(K.simValue(K.valueDef('packVoltage'), p, 3, a), 6 * K.simValue(K.valueDef('cellVoltage'), p, 3, a)); assert.ok(K.simValue(K.valueDef('packVoltage'), p, 3, a) < 21)
  const q = K.setBelow(an('flightTime'), 'flightTime', true); assert.equal(K.alarmRule(q, 'flightTime').below, true); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))).project, q); assert.equal(K.setBelow(q, 'flightTime', true), q)
})
test('Min/Max/Ø überstehen den Wechsel der Darstellung, ohne dort Platz zu brauchen', () => {
  let p = K.toggleModel(K.newProject('x'), 'electric'); const s = p.pages[0].id; p = K.addTile(p, s, 'linkQuality', 'number').project; const id = p.pages[0].tiles[0].id, k = (q) => q.pages[0].tiles[0]
  for (const x of K.STATS) p = K.toggleStat(p, s, id, x)
  const q = K.setView(p, s, id, 'link'); assert.deepEqual(k(q).stats, k(p).stats); assert.deepEqual(K.minSize(k(q)), K.minSize({ ...k(q), stats: undefined })); assert.deepEqual(K.footStats(k(q)), [])
  assert.equal(K.pageLoad(q.pages[0]).percent, K.pageLoad({ ...q.pages[0], tiles: [{ ...k(q), stats: undefined }] }).percent)
  assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))), { project: q, dropped: 0 }); assert.deepEqual(k(K.setView(q, s, id, 'number')).stats, [...K.STATS])
})
test('Kopfleiste: eigener Titel, auch knapp, nie bei Modellname und Uhrzeit', () => {
  let p = K.setHeader(K.toggleModel(K.newProject('x'), 'jet'), 1, { source: 'egt', title: 'Abgas' }); const b = (q) => JSON.stringify(K.drawHeader({ ...KOPF('x', K.headerOf(q)), w: 480, h: 30 }))
  assert.ok(b(p).includes('Abgas')); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))).project, p); assert.ok(!b(K.setHeader(p, 1, { hideTitle: true })).includes('Abgas')); assert.equal(K.setHeader(p, 1, { title: ' ' }).header[1].title, undefined); assert.equal(K.setHeader(p, 1, { source: 'speed', title: undefined }).header[1].title, undefined)
  assert.deepEqual(['name', 'clock', 'page', 'egt'].map(K.hasHeaderTitle), [false, false, true, true])
})
test('Alarmreihenfolge, ausgeblendete Hauptzeile und niedrige Kachel', () => {
  for (const below of [true, false]) assert.equal(K.alarmOrderWrong(K.readRule({ below, warn: 30, alarm: 30 })), true)
  let p = K.toggleModel(K.newProject('x'), 'electric'); const s = p.pages[0].id; p = K.addTile(p, s, 'linkQuality', 'link').project
  assert.ok(K.alarmValues(p).includes('linkQuality')); assert.ok(!K.alarmValues(K.setRow(p, s, p.pages[0].tiles[0].id, 'main', { hide: true })).includes('linkQuality'))
  const v = K.valueDef('batteryPct'), z = K.drawTile({ value: v, view: 'number', w: 74, h: 32, x: 64, models: ['electric'], language: 'de', stats: ['min'] }).find((i) => i.t === 'text' && i.text.startsWith('64')); assert.ok(z.size > 9, `${z.size}`)
})

test('Schriften: wirkliche Breite, Kürzen, Zeichen ausserhalb der Ethos-Schrift, jeder Sender', () => {
  assert.equal(K.plain('Zelle – ½ «A»…'), 'Zelle - ? "A"..'); for (const n of ['X18RS', 'X20RS', 'X14', 'X18']) { const F = K.fontsOf(n); assert.equal(F.length, 7); for (const f of F) assert.equal(f.w.length, K.FONT_CHARS.length) }
  for (const F of ['X18RS', 'X18'].map(K.fontsOf)) for (const t of ['12,4 V', 'Motorstrom', '112000 U/min']) for (const max of [20, 60, 200]) { const l = K.levelFor(F, t, 40, max), c = K.clip(F, t, l, max); assert.ok(K.textWidth(F, c, l) <= max || /^\d/.test(c) || c.length < 4, `${t} ${max} ${c}`) }
  assert.equal(K.clip(K.FONT, '12,4 V', 0, 26), '12'); assert.equal(K.clip(K.FONT, '-0,96 V', 0, 26), '-1,0'); assert.equal(K.clip(K.FONT, '-0,4 V', 0, 8), '0'); assert.equal(K.clip(K.FONT, '3,85 V', 0, 20), '3,9'); assert.equal(K.clip(K.FONT, '12345,6', 0, 26), '12k'); assert.equal(K.clip(K.FONT, '12,4 V', 0, 32), '12,4'); assert.equal(K.clip(K.FONT, '112000', 0, 30), '112k'); assert.equal(K.clip(K.FONT, '1850', 0, 20), '1.9k'); assert.equal(K.clip(K.FONT, '130° SO', 0, 32), '130°')
})
test('Jede Kachel auf jedem Display: nichts liegt aufeinander, auch ohne Wert', () => {
  for (const d of K.DISPLAYS) for (const f of FENSTER) if (d[f.size]) { const s = K.screenOf(mitFenster(K.newProject('x'), f)), l = K.screenLayout(s, d[f.size], K.fontsOf(d.fonts)), basis = K.screenLayout(s).cell.h
    for (const v of K.VALUES) for (const view of K.viewsFor(v)) for (const hideTitle of [false, true]) for (const stats of [[], ['min', 'max', 'avg']]) for (const x of [v.sample, null]) {
      const [a, b] = K.minSize({ view, hideTitle, stats }, basis), w = a * l.cell.w - 6, h = b * l.cell.h - 6
      assert.ok(!eng(K.drawTile({ value: v, view, w, h, x, models: [], language: 'de', hideTitle, stats, fonts: l.fonts }), w, h), `${v.id} ${view} ${hideTitle} ${stats} ${x} ${d.id}`) } }
})

test('Export: Paket für die Suite, gültiges Lua auch bei bösen Namen, feste Dateinamen', () => {
  const böse = 'x"]] os.remove("a") --[[\n\\ ß 😀 end', bild = 'data:image/png;base64,iVBORw0KGgo=', utf8 = (d) => Buffer.from(d).toString('utf8')
  let p = { ...K.newProject(böse), models: ['electric'] }; p = K.applyTemplate(p, 'electric-sport'); const t = p.pages[0].tiles[0]; p = K.setTitleText(p, p.pages[0].id, t.id, böse)
  p = K.addPhoto(p, { id: 'b1', name: 'Bild', w: 10, h: 10, data: bild }); p = K.addTile(K.addPage(p).project, K.addPage(p).pageId, 'photo', 'photo', 'b1').project
  const lua = K.layoutLua(p); assert.equal(lua.split('\n')[0].slice(0, 16), '-- Lua Builder: '); assert.match(lua, /^[\x20-\x7e\nÄÖÜäöüßéèàç]+$/); assert.equal(lua.split('\n')[1], 'return {')
  // Umbenennen ändert die Datei nicht, ein anderes Projekt bekommt eine andere
  assert.equal(K.layoutId(p), K.layoutId({ ...p, name: 'anders' })); assert.notEqual(K.layoutId(p), K.layoutId({ ...p, id: p.id + '1' })); assert.match(K.layoutId(p), /^lb-[0-9a-z]{7}$/)
  assert.deepEqual(K.missingOnRadio(p), []); assert.ok(!K.missingOnRadio(K.applyTemplate({ ...p, models: ['jet'] }, 'jet-sport')).some((v) => ['egt', 'turbineState', 'engineTime'].includes(v.id)))
  // Jede fertige Kachel bekommt auf der Funke Daten, bei jeder Modellart, zu der sie gehört
  for (const v of K.VALUES) for (const m of v.models) { let q = { ...K.newProject('x'), models: [m] }; q = K.addPreset(q, q.pages[0].id, v.id).project; assert.deepEqual(K.missingOnRadio(q).map((x) => x.id), [], `${v.id} ${m}`) }
  const jet = (turbine, jetTank) => /turbine=(\{[^}]*\})(?:,tank=(\d+))?/.exec(K.layoutLua(K.applyTemplate({ ...p, models: ['jet'], equipment: { turbine, jetTank } }, 'jet-sport')))?.slice(1)
  assert.deepEqual(jet('maker:2', 3000), ['{maker=2}', '3000']); assert.deepEqual(jet('vspeak:1', 0), ['{vspeak=1}', undefined]); assert.ok(!lua.includes('turbine='))
  const main = new TextEncoder().encode('local VERSION = "1.2.3"'), files = K.radioFiles([{ path: 'main.lua', data: main }, { path: 'audio/de/akku.wav', data: new Uint8Array(3000).fill(7) }], p, [{ path: 'b.png', data: new Uint8Array([1]) }])
  const ordner = mkdtempSync(join(tmpdir(), 'lb-zip-')), datei = join(ordner, 'p.zip')
  try {
    writeFileSync(datei, K.suitePackage(files, p)); const zip = entpacken(readFileSync(datei)); if (process.platform !== 'win32') execFileSync('unzip', ['-q', '-t', datei])   // Windows hat kein unzip
    const inhalt = (n) => zip.get(n), m = JSON.parse(inhalt('ethos_lua_manifest.json'))
    assert.deepEqual([m.manifestVersion, m.key, m.version, m.folder, m.files], [1, 'local.luabuild', '1.2.3', 'luabuild', ['luabuild/*', 'luabuild/audio/**', 'luabuild/layouts/**']]); assert.ok(m.introduction.length <= 1024)
    assert.equal(utf8(inhalt(`luabuild/layouts/${K.layoutId(p)}.lua`)), lua); assert.equal(inhalt('luabuild/audio/de/akku.wav').length, 3000); assert.equal(inhalt('luabuild/layouts/b.png').length, 1)
  } finally { rmSync(ordner, { recursive: true, force: true }) }
  assert.equal(K.packageName({ name: 'Mein/Flügel: ß?' }), 'Lua Studio V2 - Mein Fluegel ss.zip'); assert.equal(K.packageName({ name: '???' }), 'Lua Studio V2 - Layout.zip')
})

test('Knöpfe als eigene Kachel: nur der Knopf, ohne Zahl und Titel, je Modellart nur was dazu passt', () => {
  const namen = (m) => K.buttonPresets(K.VALUES.filter((v) => v.models.includes(m))).map((b) => b.value)
  assert.deepEqual(namen('electric'), ['usedMah', 'distance', 'trip']); assert.ok(namen('jet').includes('fuelPct'))
  for (const [s, n] of [['startpunkt', 1], ['trip', 1], ['knopf', 6], ['tank voll', 1], ['mAh auf', 1], ['starts auf', 1], ['arbeitszeit', 1], ['reset', 6], ['gibtsnicht', 0], ['temperatur', 0]]) assert.equal(K.searchButtons(s).length, n, s)
  for (const b of K.searchButtons('knopf')) {
    let p = K.newProject('x'); const r = K.addPreset(p, p.pages[0].id, b.value, b.preset), t = r.project.pages[0].tiles[0]; p = r.project
    assert.deepEqual([t.view, t.off, t.hideTitle], ['button', ['value'], true]); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 })
    for (const d of K.DISPLAYS) for (const size of ['normal', 'compact']) if (d[size]) for (const language of ['de', 'en']) { const L = K.screenLayout(K.screenOf(K.setScreen(p, { size })), d[size], K.fontsOf(d.fonts)), b = K.boxOf(L, { ...t, w: 5, h: 2 }); assert.deepEqual(K.drawTile({ value: K.valueDef(b.value ?? t.value), view: 'button', w: b.w - 6, h: b.h - 6, x: 5, models: p.models, language, off: t.off, hideTitle: true, fonts: L.fonts }).filter((i) => i.t === 'text').map((i) => i.text.replace(/ +/g, ' ')), [K.ONLY_TEXT[K.resetOf(t.value)][language]], d.id + size) }
    assert.ok(K.isPlainButton(t)); assert.ok(!K.isPlainButton({ ...t, off: [] })); assert.match(K.layoutLua(p), /noMark\s*=\s*true/)
    assert.match(K.layoutLua(p), /off=\{value=true\}|off\s*=\s*\{\s*value\s*=\s*true/)
  }
})

test('Flüge-Seite: auf jedem Display mit der Vorgabe jeder Modellart nichts abgeschnitten, Knopf Zurück nur ab Seite 2', () => {
  const fehlt = new Set()
  for (const m of ['electric', 'heli', 'jet', 'gas', 'glider', 'dlg', 'free']) for (const size of ['normal', 'compact']) for (const d of K.DISPLAYS) for (const language of ['de', 'en']) for (const back of [true, false]) {
    if (!d[size]) continue
    let p = { ...K.newProject('x'), models: [m] }; p = K.setScreen(p, { size }); p = K.addTile(p, p.pages[0].id, 'flights', 'list').project
    const L = K.screenLayout(K.screenOf(p), d[size], K.fontsOf(d.fonts)), b = K.boxOf(L, p.pages[0].tiles[0]); assert.ok(K.flightsWide(b.w - 6, b.h - 6), d.id + size)
    const bild = K.drawTile({ value: K.valueDef('flights'), view: 'list', w: b.w - 6, h: b.h - 6, x: 12, models: p.models, language, fonts: L.fonts, back, shown: { pick: 11, running: 12 } }), text = bild.filter((i) => i.t === 'text')
    for (const i of text) if (i.cut && !/^\d/.test(i.text)) fehlt.add(`${m} ${size} ${d.id} ${language} ${i.text} ${Math.round(i.max)}`)
    assert.equal(text.some((i) => /ZURÜCK|BACK/.test(i.text)), back)
  }
  assert.deepEqual([...fehlt], [])
})

test('Kontrolle aller Kacheln: jede angebotene Einstellung passt zum Wert und verändert das Bild', () => {
  const V = (id) => K.viewsFor(K.valueDef(id))
  for (const id of ['turbineRuns', 'pidProfile', 'rateProfile', 'thermalTime', 'phaseTime']) assert.deepEqual(V(id), ['number'], id)
  assert.deepEqual(V('launches'), ['number', 'button']); assert.deepEqual(V('flightPhase'), ['status'])
  assert.deepEqual(V('flights'), ['number', 'list'])
  for (const v of K.VALUES) { const stetig = !v.states && !v.time && K.varies(v.id); assert.equal(V(v.id).includes('curve'), stetig, v.id); if (!stetig) assert.deepEqual(K.colStats(v.id).filter((s) => s !== 'last'), [], v.id) }
  for (const id of ['flights', 'usedMah', 'usedPct', 'energy', 'fuelUsed', 'fuelPct', 'fuelMl', 'timeLeft', 'launches', 'turbineRuns', 'altitudeMax', 'releaseHeight', 'launchHeight', 'launchBest']) assert.ok(!K.varies(id), id)
  for (const id of ['egt', 'current', 'packVoltage', 'speed', 'altitude', 'vario', 'escTemp', 'linkQuality', 'batteryPct']) assert.ok(K.varies(id), id)
  const D = K.DISPLAYS[0].normal, F = K.fontsOf(K.DISPLAYS[0].fonts); let n = 0
  for (const v of K.VALUES) for (const view of K.viewsFor(v)) for (const m of v.models) for (const pur of view === 'button' ? [false, true] : [false]) {
    const p = K.addTile({ ...K.newProject('x'), models: [m], equipment: { cells: 6, band: 'both', jetTank: '2000', gasTank: '700', cylinders: '4', receivers: '2' } }, null, v.id, view).project ?? null
    const q = p ?? K.addTile({ ...K.newProject('x'), models: [m] }, K.newProject('x').pages[0].id, v.id, view).project, t0 = { ...q.pages[0].tiles[0], ...(pur ? { off: ['value'] } : {}) }, b = K.placeOf(K.screenLayout(K.screenOf(q), D, F), t0), dv = K.forModels ? K.forModels(v, [m]) : v
    const bild = (c = {}) => { const t = { ...t0, ...c }; return JSON.stringify(K.drawTile({ value: v, view, w: b.w, h: b.h, x: v.sample, models: [m], language: 'de', fonts: F, measured: { min: v.sample * 0.7, max: v.sample * 1.3 + 1, avg: v.sample + 0.5 }, history: Array.from({ length: 40 }, (_, i) => v.sample * (0.8 + i / 100)), parts: K.partsOf(q, v.id, view).map((id) => ({ id, x: K.valueDef(id).sample })), off: t.off, stats: t.stats, color: t.color, hideTitle: t.hideTitle, hideMark: t.hideMark, title: t.title })) }
    const anders = (was, c) => { n++; assert.notEqual(bild(c), bild(), `${v.id} ${view}${pur ? ' (nur Knopf)' : ''}: «${was}» bewirkt nichts`) }
    anders('Titel', { hideTitle: !t0.hideTitle }); anders('Eigener Titel', { hideTitle: false, title: 'Xyz' })
    if (K.hasMark(t0, b.w, b.h)) anders('Strich', { hideMark: true })
    if (K.hasColor(view) && !pur) anders('Farbe', { color: '#ff00ff' })
    if (K.hasStats(v.id, view)) for (const s of K.STATS) anders(s, { stats: [s] })
    if (view !== 'button') for (const x of K.tileParts(q, v.id, view)) anders(x, { off: [x] })
  }
  assert.ok(n > 1000, String(n))
  // Zwei oder drei von Min/Max/Ø zusammen: auf dem 800er-Display haben in Startgrösse alle Platz; sonst sagt es das Kachelfenster
  const A = K.DISPLAYS[0], LA = K.screenLayout(K.screenOf(K.newProject('x')), A.normal, K.fontsOf(A.fonts))
  for (const v of K.VALUES) for (const view of K.viewsFor(v)) if (K.hasStats(v.id, view)) for (const language of ['de', 'en']) for (const stats of [['min', 'max'], ['min', 'avg'], ['min', 'max', 'avg']]) {
    const g = K.START_SIZE[view], b = K.placeOf(LA, { x: 0, y: 0, w: g[0], h: g[1] }); assert.deepEqual(K.missingStats({ value: v, view, w: b.w, h: b.h, x: v.sample, models: v.models, language, stats, fonts: LA.fonts }), [], `${v.id} ${view} ${stats}`) }
  assert.deepEqual(K.missingStats({ value: K.valueDef('rpm'), view: 'number', w: 90, h: 40, x: 5000, models: [], language: 'de', stats: ['min', 'max', 'avg'] }).length > 0, true)
  // Alte Projekte: sinnlose Darstellung wird zur Zahl, die Kachel bleibt; Min/Max entfällt
  const alt = { schema: 1, id: 'a', name: 'Alt', models: ['electric'], pages: [{ id: 's', name: '', tiles: [{ id: 'k', value: 'flights', view: 'ring', x: 0, y: 0, w: 6, h: 6 }, { id: 'l', value: 'usedMah', view: 'curve', stats: ['max'], x: 6, y: 0, w: 12, h: 6 }] }] }, r = K.readProject(alt)
  for (const v of K.VALUES) for (const view of ['ring', 'bar', 'curve']) for (const hideTitle of [false, true]) for (const stats of [[], ['max'], ['min', 'max', 'avg']]) { const [w, h] = K.minSize({ view, hideTitle, stats }); if (v.states) continue
    const x = K.readProject({ ...alt, pages: [{ id: 's', name: '', tiles: [{ id: 'k', value: v.id, view, hideTitle, stats, x: 0, y: 0, w, h }] }] }); assert.equal(x.project.pages[0].tiles.length, 1, `${v.id} ${view} ${w}x${h} ${stats}`) }
  assert.equal(r.dropped, 0); assert.deepEqual(r.project.pages[0].tiles.map((t) => [t.view, t.stats]), [['number', undefined], ['number', undefined]])
  assert.equal(K.canBar('flights'), false)
  // Der reine Knopf zeigt keinen Wert, also gibt es dafür auch keinen Alarm einzustellen
  const nur = K.addPreset(K.toggleModel(K.newProject('x'), 'jet'), null, 'fuelPct', K.searchButtons('tank voll')[0].preset).project; assert.ok(!K.alarmValues(nur).includes('fuelPct'))
})
test('Segler und DLG: Flugwerte zuoberst, ohne Motor keine Kacheln für Antrieb und Antriebsakku', () => {
  const g = (m, e) => K.libraryGroups([m], e).find((x) => x.id === m).values, ids = (e) => g('glider', e).map((v) => v.id), motor = ['batteryPct', 'packVoltage', 'current', 'usedMah', 'motorState', 'engineTime']
  assert.equal(K.shelves(g('glider'), 'glider')[0].id, 'flight'); assert.equal(K.shelves(g('dlg'), 'dlg')[0].id, 'flight'); assert.equal(K.shelves(g('electric'), 'electric')[0].id, 'battery')
  for (const id of motor) { assert.ok(!ids({}).includes(id), id); assert.ok(ids({ gliderKind: '2' }).includes(id), id) }
  assert.ok(ids({}).includes('releaseHeight')); assert.ok(!K.buttonPresets(g('glider')).some((b) => b.value === 'usedMah'))
})

test('Jede Ausrüstungsfrage bewirkt etwas: im Layout, in den angebotenen Kacheln oder in der Vorschau', () => {
  const arten = ['electric', 'heli', 'jet', 'glider', 'dlg', 'gas'], paare = arten.flatMap((a) => arten.map((b) => (a === b ? [a] : [a, b])))
  for (const m of paare) {
    let p = { ...K.newProject('x'), models: m }
    for (const v of K.VALUES.filter((v) => v.models.some((x) => m.includes(x)))) p = K.addPreset(p, p.pages.at(-1).id, v.id).project
    const look = (q) => K.layoutLua(q) + JSON.stringify(K.libraryGroups(q.models, q.equipment).map((g) => g.values.map((v) => v.id))) + JSON.stringify(q.pages.flatMap((s) => s.tiles.map((t) => K.partsOf(q, t.value, t.view))))
    // Auch Fragen, die erst nach einer anderen Antwort erscheinen
    const cases = new Map(K.equipmentQuestions(p).map((q) => [q.id, [q, {}]]))
    for (const q of K.equipmentQuestions(p)) for (const o of q.options ?? []) for (const x of K.equipmentQuestions({ ...p, equipment: { [q.id]: o.value } })) if (!cases.has(x.id)) cases.set(x.id, [x, { [q.id]: o.value }])
    for (const [id, [q, before]] of cases) { const base = { ...p, equipment: before }, a = look(base); assert.ok((q.options?.map((o) => o.value) ?? [q.min, q.max]).some((x) => look({ ...base, equipment: { ...before, [id]: x } }) !== a), `${m}: ${id} bewirkt nichts`) }
  }
})
test('ECU-Akku: Grenzen, Bereich und Beispiel nach Akkuart und Zellen, eigene Grenzen gehen vor', () => {
  const jet = (equipment, alarms = []) => ({ ...K.newProject('x'), models: ['jet'], equipment, alarms }), at = (p) => { const r = K.alarmRule(p, 'ecuBattery'); return [r.warns[0].at, r.alarm.at] }
  assert.deepEqual(at(jet({})), [7.4, 7]); assert.deepEqual(at(jet({ ecuBatteryType: '2' })), [6.2, 6]); assert.deepEqual(at(jet({ ecuBatteryType: '4', ecuCells: 6 })), [6.9, 6.6]); assert.deepEqual(at(jet({ ecuCells: 3 })), [11.1, 10.5])
  const own = K.setAlarm(jet({}), { ...K.alarmRule(jet({}), 'ecuBattery'), warns: [], alarm: K.newStep(jet({}), 'ecuBattery', 6.5) }); assert.equal(K.alarmRule({ ...own, equipment: { ecuCells: 3 } }, 'ecuBattery').alarm.at, 6.5)
  for (const t of ['1', '2', '3', '4']) for (const n of [1, 2, 3, 6]) { const p = jet({ ecuBatteryType: t, ecuCells: n }), v = K.valueDef('ecuBattery'), [lo, hi] = K.rangeOf(K.withEquipment(v, p), p.models), [warn, alarm] = at(p), x = K.calmSample(p, v); assert.ok(lo < alarm && alarm < warn && warn < x && x < hi, `${t} ${n}: ${lo} ${alarm} ${warn} ${x} ${hi}`) }
  for (const models of [['gas', 'jet'], ['jet', 'gas']]) assert.deepEqual(at({ ...jet({ ecuCells: 3 }), models }), [11.1, 10.5])
  // Beim Verbrenner bleibt der Bereich, wie er ist
  assert.deepEqual(K.rangeOf(K.withEquipment(K.valueDef('ecuBattery'), { models: ['gas'], equipment: { ecuCells: 6 } }), ['gas']), [0, 17])
})
test('Entfernte Fragen: alte Projekte öffnen ohne Verlust, Ansage je Flugphase bleibt gespeichert', () => {
  let p = { ...K.newProject('x'), models: ['dlg', 'jet', 'heli'], equipment: { turbines: '3', motorOffPosition: '2', launchPhase: 4, launchEnd: '3', phaseColor2: '3', phaseVoice1: '8' }, phases: [{ name: 'A', voice: 8 }, { name: 'B', voice: 99 }, { name: 'C', color: '#112233', voice: 3 }] }
  p = K.addPreset(p, p.pages[0].id, 'launches').project
  const r = K.readProject(JSON.parse(JSON.stringify(p))); assert.equal(r.dropped, 0); assert.equal(r.project.pages[0].tiles.length, 1); assert.ok(K.layoutLua(r.project).length > 100)
  assert.deepEqual(r.project.phases, [{ name: 'A', voice: 8 }, { name: 'B' }, { name: 'C', color: '#112233', voice: 3 }])
  assert.equal(K.phasesSpoken(p), true); assert.equal(K.phasesSpoken({ ...p, models: ['glider'] }), true); assert.equal(K.phasesSpoken({ ...p, models: ['jet'], equipment: { phaseCall: 'no' } }), false)
})
test('Vorlagen für Segler passen zum Motor', () => {
  const p = { ...K.newProject('x'), models: ['glider'], equipment: {} }, werte = (q) => q.pages[0].tiles.map((t) => t.value)
  assert.ok(!werte(K.applyTemplate(p, 'glider-contest')).includes('engineTime')); assert.equal(K.applyTemplate(p, 'glider-contest').equipment.gliderKind, undefined)
  assert.ok(werte(K.applyTemplate({ ...p, equipment: { gliderKind: '2' } }, 'glider-contest')).includes('engineTime'))
  const e = K.applyTemplate(p, 'glider-electric'); assert.equal(e.equipment.gliderKind, '2'); assert.ok(werte(e).includes('engineTime'))
})

test('Einstellungen an der Kachel wirken bei jeder Modellart, auch wenn die Kachel zu einer anderen gehört', () => {
  const arten = ['electric', 'heli', 'jet', 'glider', 'dlg', 'gas', 'free'], paare = [[], ...arten.map((a) => [a]), ...arten.flatMap((a) => arten.filter((b) => a !== b && a !== 'free' && b !== 'free').map((b) => [a, b]))]
  const slots = (p) => K.layoutData(p).pages[0].tiles[0]
  for (const models of paare) for (const alt of [{}, { cells: 6, heliCells: 2, cells2: 5, jetTank: 900, gasTank: 800, cylinders: '1' }]) {
    const leer = { ...K.newProject('x'), models, equipment: alt }, id = leer.pages[0].id, wer = `${models} ${JSON.stringify(alt)}`
    for (const wert of ['packVoltage', 'pack2Voltage']) { let p = K.addTile(leer, id, wert, 'cells').project
      for (const n of [3, 8, 14, 1]) { p = K.setCells(p, wert, n); assert.equal(K.chosenCells(p, wert), n, wer); assert.equal(K.cellSlots(p, wert), n, wer); assert.equal(K.cellCount(p, wert), n, wer); assert.equal(slots(p).slots, n, wer); assert.equal(K.layoutData(p).equipment[wert === 'packVoltage' ? 'cells' : 'cells2'], n, wer) }
      p = K.setCells(p, wert, null); assert.equal(K.chosenCells(p, wert), null, wer); assert.equal(K.cellSlots(p, wert), 8, wer) }
    let p = K.setCylinders(K.addTile(leer, id, 'cylinderMax', 'cylinders').project, 4); assert.equal(K.cylinderCount(p), 4, wer); assert.equal(slots(p).cylinders, 4, wer)
    p = K.setTank(K.addTile(leer, id, 'fuelPct', 'tank').project, 1500); assert.equal(K.tankSize(p), 1500, wer); assert.equal(K.layoutData(p).equipment.tank, 1500, wer)
  }
})

test('Antworten zu Akku und Tank bleiben beim Wechsel der Modellart und in alten gemischten Projekten', () => {
  const E = (models, equipment) => { const p = K.readProject(JSON.parse(JSON.stringify({ ...K.newProject('x'), models, equipment }))).project, e = K.layoutData(p).equipment; return [e.type, e.cells, e.capacity, e.tank] }
  const akku = { batteryType: '4', cells: 6, capacity: 5000 }
  for (const m of [['electric'], ['heli'], ['electric', 'heli'], ['heli', 'electric']]) assert.deepEqual(E(m, akku), [4, 6, 5000, undefined], String(m))
  for (const m of [['electric'], ['heli'], ['electric', 'heli'], ['heli', 'electric']]) assert.deepEqual(E(m, { heliBatteryType: '3', heliCells: 12, heliCapacity: 3000 }), [4, 12, 3000, undefined], String(m))
  for (const m of [['jet', 'gas'], ['gas', 'jet']]) for (const t of ['gasTank', 'jetTank']) assert.equal(E(m, { [t]: 1000 })[3], 1000, `${m} ${t}`)
  assert.equal(E(['glider', 'electric'], { gliderKind: '2', gliderCapacity: 2200 })[2], 2200)
  let e = K.withAnswer({}, 'batteryType', '4'); assert.equal(e.heliBatteryType, '3'); e = K.withAnswer(e, 'batteryType', '3'); assert.equal(e.heliBatteryType, undefined); assert.equal(K.savedAnswer(e, 'heliBatteryType'), undefined)
  e = K.withAnswer(e, 'heliBatteryType', '3'); assert.equal(e.batteryType, '4'); assert.deepEqual(K.withAnswer({}, 'band', '900'), { band: '900' })
})

test('Grenzen, Bereich und Beispiel folgen Akkuart, Zellenzahl, Kapazität und Tank', () => {
  const g = (m, equipment, id) => { const p = { ...K.newProject('x'), models: [m], equipment }, r = K.alarmRule(p, id); return [r.warns[0]?.at, r.alarm?.at] }, b = (m, equipment, id) => { const p = { ...K.newProject('x'), models: [m], equipment }; return K.rangeOf(K.forProject(K.valueDef(id), p), [m]) }
  // E-Segler: Antriebsakku, nicht die LiFe-Grenzen des Empfängerakkus; Segler ohne Motor: sein Empfängerakku
  assert.deepEqual(g('glider', { gliderKind: '2' }, 'cellVoltage'), [3.5, 3.3]); assert.deepEqual(g('glider', { gliderKind: '2', gliderBatteryType: '3' }, 'cellVoltage'), [3.1, 2.9]); assert.deepEqual(g('glider', { rxPack: '3:2' }, 'cellVoltage'), [3.1, 2.9]); assert.deepEqual(g('glider', { rxPack: '4:2' }, 'cellVoltage'), [3.4, 3.2])
  for (const [t, soll] of [['1', [3.5, 3.3]], ['2', [3.5, 3.3]], ['3', [3.1, 2.9]], ['4', [3.2, 3]], ['5', [1.1, 1]]]) { assert.deepEqual(g('electric', { batteryType: t }, 'cellVoltage'), soll); assert.deepEqual(g('electric', { batteries: '2', battery2Type: t }, 'cell2Voltage'), soll) }
  assert.deepEqual(g('heli', {}, 'cellVoltage'), [3.6, 3.5]); assert.deepEqual(g('heli', { heliBatteryType: '3' }, 'cellVoltage'), [3.2, 3]); assert.deepEqual(g('electric', { batteries: '2' }, 'battery2Pct'), [30, 20])
  assert.deepEqual(g('glider', {}, 'rxBattery'), [7.4, 7]); assert.deepEqual(g('glider', { rxPack: '5:5' }, 'rxBattery'), [5.75, 5.5])
  assert.deepEqual(b('electric', { cells: 6 }, 'packVoltage'), [19.8, 25.2]); assert.deepEqual(b('electric', { capacity: 2200 }, 'usedMah'), [0, 2200]); assert.deepEqual(b('gas', { gasTank: 800 }, 'fuelMl'), [0, 800]); assert.deepEqual(b('gas', { gasTank: 800 }, 'fuelUsed'), [0, 800])
  // Ab Werk meldet kein Akku im Beispiel einen Alarm
  for (const batteryType of ['1', '2', '3', '4', '5']) { const p = { ...K.newProject('x'), models: ['electric'], equipment: { batteryType } }, v = K.valueDef('cellVoltage'), x = K.calmSample(p, v), [lo, hi] = b('electric', { batteryType }, 'cellVoltage'); assert.equal(K.levelOf(x, K.alarmRule(p, 'cellVoltage')), 'ok'); assert.ok(x > lo && x < hi); assert.ok(K.cellScale(p, 'cellVoltage')[0] <= lo && K.cellScale(p, 'cellVoltage')[1] >= hi) }
  assert.match(K.layoutLua(K.addPreset({ ...K.newProject('x'), models: ['glider'], equipment: { gliderKind: '2', gliderBatteryType: '4' } }, '', 'batteryPct').project), /type=4/)
  for (const [m, unter, ueber] of [['heli', 1000, 2400], ['gas', 2000, 9000]]) { const p = { ...K.newProject('x'), models: [m] }, x = K.calmSample(p, K.valueDef('rpm')); assert.ok(x > unter && x < ueber, m) }
})
test('Segler ohne Motor: «Motor aus» steht nicht zur Wahl, mit Motor schon', () => {
  const w = (gliderKind) => K.equipmentGroups({ models: ['glider'], equipment: { gliderKind } }).flatMap((g) => g.questions).find((q) => q.id === 'releaseSource').options.map((o) => o.value)
  assert.deepEqual(w('1'), ['1', '2', '4']); assert.deepEqual(w('2'), ['1', '2', '3', '4'])
})
test('Simulation: Verbrauch steigt, Akku und Tank sinken, Zähler bleiben', () => {
  const p = { ...K.newProject('x'), models: ['electric', 'gas'], alarms: [] }
  for (const [id, way] of [['usedMah', 1], ['usedPct', 1], ['energy', 1], ['fuelUsed', 1], ['batteryPct', -1], ['fuelPct', -1], ['timeLeft', -1], ['workingTime', -1], ['flights', 0], ['launches', 0]]) { const v = K.valueDef(id); let vor = K.simValue(v, p, 0), weg = 0; for (let t = 1; t < 90; t++) { const x = K.simValue(v, p, t); assert.ok(way * (x - vor) >= 0 && (way || x === vor), `${id} ${t}`); weg += Math.abs(x - vor); vor = x } if (way) assert.ok(weg > 0, id) }
})
test('Farbe geht auch bei niedrigen Kacheln, die Flugliste bekommt eine ganze Seite, Werte der Turbine gelten bei «Alles frei» als vorhanden', () => {
  let p = K.addTile({ ...K.newProject('x'), models: ['electric'] }, '', 'current', 'number').project; const s = p.pages[0], t = s.tiles[0]
  p = { ...p, pages: [{ ...s, tiles: [{ ...t, w: 2, h: 1 }] }] }; const q = K.setTileColor(p, s.id, t.id, '#ff0000'); assert.deepEqual(q.pages[0].tiles[0], { ...t, w: 2, h: 1, color: '#ff0000' }); assert.equal(K.setTileColor(q, s.id, t.id, null).pages[0].tiles[0].color, undefined)
  const f = K.addPreset({ ...p, pages: [{ ...s, tiles: [{ ...t, w: 6, h: 6 }] }] }, s.id, 'flights', { ...K.presetOf('flights'), view: 'list', stats: [] }); assert.notEqual(f.pageId, s.id); const l = f.project.pages.find((x) => x.id === f.pageId).tiles[0]; assert.equal(l.w, 24); assert.ok(l.h >= 10)
  const z = K.addTile(K.newProject('x'), '', 'flights', 'number').project, zl = K.setView(z, z.pages[0].id, z.pages[0].tiles[0].id, 'list').pages[0].tiles[0]; assert.deepEqual([zl.w >= 24, zl.h >= 10], [true, true])
  const frei = (...ids) => K.missingOnRadio(ids.reduce((x, id) => K.addTile(x, x.pages.at(-1).id, id, K.viewsFor(K.valueDef(id))[0]).project, { ...K.newProject('x'), models: ['free'] })).map((v) => v.id)
  assert.deepEqual(frei('turbineRpm', 'egt', 'fuelPct', 'ecuBattery'), []); assert.ok(frei('fuelFlow').includes('fuelFlow')); assert.deepEqual(frei('cylinderMax', 'fuelPct'), []); assert.deepEqual(frei('rxBatteryPct'), ['rxBatteryPct'])
  for (const models of [['glider', 'jet'], ['jet', 'glider']]) { const r = K.alarmRule({ ...K.newProject('x'), models, equipment: { rxPack: '3:2' } }, 'cellVoltage'); assert.deepEqual([r.warns[0].at, r.alarm.at], [3.1, 2.9]) }
})
test('ZIP trägt das Datum des Exports', () => {
  const z = K.zip([{ path: 'a', data: new Uint8Array([1]) }], new Date(2026, 11, 23, 19, 50, 10)), n = (i) => z[i] | (z[i + 1] << 8)
  assert.equal(n(10), (19 << 11) | (50 << 5) | 5); assert.equal(n(12), (46 << 9) | (12 << 5) | 23)
})

test('Akkuart im Widget-Menü: dieselben Grenzen, die das Studio mit dieser Akkuart setzt', () => {
  const frage = { electric: ['batteryType'], heli: ['heliBatteryType'], glider: ['gliderBatteryType', 'rxPack'] }
  for (const models of [['electric'], ['heli'], ['glider'], ['electric', 'heli'], ['heli', 'electric'], ['glider', 'heli'], ['glider', 'electric'], ['gas', 'heli'], ['jet', 'heli'], ['dlg', 'heli'], ['jet', 'electric'], ['dlg', 'glider']]) for (const kind of models.includes('glider') ? ['1', '2'] : ['1']) {
    const p0 = { ...K.newProject('T'), models, equipment: { gliderKind: kind } }, l = K.cellLimits(p0), first = models.find((m) => K.valueDef('cellVoltage').models.includes(m)), sail = first === 'glider' && kind === '1' && !K.hasFlightBattery(p0)
    for (let t = 1; t <= 5; t++) {
      const q = sail ? 'rxPack' : ['batteryType', 'heliBatteryType', 'gliderBatteryType'].find((x) => K.equipmentQuestions(p0).some((y) => y.id === x)); if (!q) continue
      const wahl = K.equipmentQuestions(p0).find((x) => x.id === q).options.map((o) => String(o.value)), v = q === 'rxPack' ? wahl.find((x) => x.startsWith(t + ':')) : q === 'heliBatteryType' ? { 1: '1', 2: '2', 4: '3' }[t] : wahl.find((x) => x === String(t)); if (!v) continue
      const r = K.alarmRule({ ...p0, equipment: { ...p0.equipment, [q]: v } }, 'cellVoltage'); assert.deepEqual([r.warns[0].at, r.alarm.at], l[t - 1], `${models} ${kind} Art ${t}`)
    }
  }
  assert.ok(!K.layoutLua(K.setAlarm({ ...K.newProject('T'), models: ['electric'] }, K.alarmRule({ ...K.newProject('T'), models: ['electric'] }, 'cellVoltage'))).includes('types='), 'eigene Grenzen bleiben')
})

test('Anzahl Empfänger: «3» aus älteren Projekten gilt als «2 oder mehr»', () => {
  const q = K.equipmentQuestions({ models: ['electric'], equipment: {} }).find((x) => x.id === 'receivers')
  assert.deepEqual(q.options.map((o) => o.value), ['1', '2']); assert.deepEqual([K.equipmentValue(q, '3'), K.equipmentValue(q, 3), K.equipmentValue(q, '2'), K.equipmentValue(q, undefined)], ['2', '2', '2', '1'])
})

test('Segler mit Electric: der Motor geht mit Electric wieder weg, eine eigene Antwort bleibt', () => {
  const start = { ...K.newProject('T'), models: ['glider'] }, mit = K.toggleModel(start, 'electric')
  assert.equal(mit.equipment.gliderKind, '2'); assert.deepEqual(K.toggleModel(mit, 'electric').equipment, {})
  assert.deepEqual(K.toggleModel(K.readProject(JSON.parse(JSON.stringify(mit))).project, 'electric').equipment, {})
  const eigen = { ...mit, equipment: K.withAnswer(mit.equipment, 'gliderKind', '2') }; assert.deepEqual(K.toggleModel(eigen, 'electric').equipment, { gliderKind: '2' })
})
test('Der Katalog im Repo ist genau das, was «npm run daten» erzeugt', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path'), { execFileSync } = await import('node:child_process')
  const ziel = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'lb-')), 'k.ts'), wurzel = path.join(import.meta.dirname, '..')
  execFileSync(process.execPath, [path.join(wurzel, 'tools/katalog-erzeugen.mjs'), ziel]); assert.equal(fs.readFileSync(ziel, 'utf8'), fs.readFileSync(path.join(wurzel, 'projects/core/src/lib/catalog.data.ts'), 'utf8'))
})
test('Mindestgrössen: Kacheln aus älteren Projekten bleiben, lassen sich verschieben und gestalten; Vorlagen sind gross genug', () => {
  const alt = (value, view, w, h, mehr = {}) => { const p = K.newProject('T'); return { ...p, models: ['electric', 'gas'], pages: [{ ...p.pages[0], tiles: [{ id: 'a', value, view, x: 0, y: 0, w, h, ...mehr }] }] } }
  for (const p of [alt('current', 'number', 4, 2, { stats: ['min', 'max'] }), alt('current', 'column', 3, 3), alt('cylinderMax', 'cylinders', 6, 5), alt('usedMah', 'button', 5, 2)]) {
    const r = K.readProject(JSON.parse(JSON.stringify(p))), t = r.project.pages[0].tiles[0], s = r.project.pages[0].id, wo = t.view
    assert.equal(r.dropped, 0, wo); assert.deepEqual([t.w, t.h], [p.pages[0].tiles[0].w, p.pages[0].tiles[0].h], wo); assert.equal(K.tooSmall(r.project, r.project.pages[0]).length, 1, wo)
    const q = K.placeTile(r.project, s, 'a', { x: 5, y: 4, w: t.w, h: t.h }).pages[0].tiles[0]; assert.deepEqual([q.x, q.w, q.h], [5, t.w, t.h], wo)
    assert.equal(K.placeTile(r.project, s, 'a', { x: 0, y: 0, w: t.w - 1, h: t.h }), r.project, wo)
  }
  for (const m of K.MODEL_TYPES.map((x) => x.id ?? x)) for (const v of K.templatesFor([m])) { const q = K.applyTemplate({ ...K.newProject('T'), models: [m] }, v.id); assert.ok(q.pages[0].tiles.length, v.id); for (const s of q.pages) assert.equal(K.tooSmall(q, s).length, 0, v.id) }
})
test('Härtetest: doppelte Kennungen, Emoji, eigene hohe Kachel, Bilder, widersprüchliche Grenzen', () => {
  const T = (id, x) => ({ id, value: 'rpm', view: 'number', x, y: 0, w: 6, h: 3 }), datei = { schema: 1, id: 'd', name: 'x'.repeat(39) + '😀', models: ['jet', 'jet'], equipment: {}, template: null, alarms: [], pages: [{ id: 's', name: '', tiles: [T('k', 0), T('k', 6)] }, { id: 's', name: '', tiles: [T('k', 0)] }] }
  const p = K.readProject(datei).project, ids = p.pages.flatMap((s) => [s.id, ...s.tiles.map((t) => t.id)]); assert.equal(new Set(ids).size, ids.length); assert.deepEqual(p.models, ['jet']); assert.equal(p.name, 'x'.repeat(39)); assert.equal(K.cutText('ab😀', 3), 'ab'); assert.equal(K.cutText('ab😀', 4), 'ab😀')
  assert.ok(!('gliderKind' in ['electric', 'glider', 'free'].reduce((q, m) => K.toggleModel(q, m), K.newProject('x')).equipment))
  const o = K.ownTile(K.newProject('x'), { id: 'k', value: 'fuelUsed', view: 'bar', x: 0, y: -3, w: 16, h: 13 }, 'hoch'); assert.equal(K.readOwnTiles(JSON.parse(JSON.stringify([o]))).tiles.length, 1)
  const bild = (i) => ({ id: `f${i}`, name: 'B', w: 10, h: 10, data: 'data:image/png;base64,' + String(i).repeat(1_300_000) }), mit = (i) => { const a = K.addTile(K.newProject('x'), '', 'photo', 'photo').project, q = K.addPhoto(a, bild(i)); return K.setTilePhoto(q, q.pages[0].id, q.pages[0].tiles[0].id, `f${i}`) }
  let q = mit(1); for (let i = 2; i < 7; i++) { q = K.replaceProject(q, { ...mit(i), id: q.id }, i); assert.ok(q.photos.reduce((n, x) => n + x.data.length, 0) <= K.PHOTO_LIMIT.all); assert.equal(q.saves[0].at, i); assert.ok(q.photos.some((x) => x.id === `f${i}`) && q.photos.some((x) => x.id === `f${i - 1}`)) }
  const g = (value, below, at) => ({ value, below, warns: [{ at, show: true, sound: false, speech: false, vibration: false }], alarm: null }), w = { ...K.newProject('x'), models: ['electric'], equipment: { cells: 6 }, alarms: [g('cellVoltage', true, 3.5), g('packVoltage', false, 5)] }; assert.ok(K.calmSample(w, K.valueDef('cellVoltage')) > 3.5)
})

test('Flugliste: immer eine eigene, volle Seite', () => {
  const e = K.newProject('F'), liste = (p) => p.pages.filter((s) => s.tiles.some((t) => t.view === 'list')), voll = (p) => { for (const s of liste(p)) { assert.equal(s.tiles.length, 1); const { x, y, w, h } = s.tiles[0]; assert.deepEqual({ x, y, w, h }, K.listArea(K.screenOf(p))); assert.ok(h >= 4 && w === 24); assert.ok(K.barAreas(K.screenOf(p)).every((b) => b.y >= y + h || b.y + b.h <= y)) } }
  let p = K.addPreset(e, '', 'altitude').project, r = K.addTile(p, p.pages[0].id, 'flights', 'list'); assert.equal(r.project.pages.length, 2); assert.equal(r.pageId, r.project.pages[1].id); voll(r.project)
  const allein = K.addTile(e, '', 'flights', 'list').project; assert.equal(allein.pages.length, 1); voll(allein)
  // Nichts daneben, nicht kleiner, nicht verschoben
  const neben = K.addPreset(allein, allein.pages[0].id, 'altitude').project; assert.equal(neben.pages.length, 2); voll(neben); const l = allein.pages[0].tiles[0]
  assert.equal(K.placeTile(allein, allein.pages[0].id, l.id, { ...l, w: 12 }), allein); assert.equal(K.placeTile(allein, allein.pages[0].id, l.id, { ...l, h: 6 }), allein)
  // Leisten kommen, wandern, gehen
  for (const size of ['normal', 'compact']) { let q = K.showPhase(K.setScreen(r.project, { size }), true); voll(q); assert.ok(K.screenOf(q).phase); for (let n = 0; n < 12; n++) { q = K.movePhase(q, 1); voll(q) } for (let h = 1; h <= 4; h++) { q = K.setPhaseHeight(q, h); voll(q) } q = K.setBarSpan(q, 'alarm', { x: 0, w: 12 }); voll(q); q = K.showPhase(q, false); voll(q) }
  // Zahl auf Liste umstellen: eigene Seite, dieselbe Kachel; zurück ist sie wieder normal gross
  p = K.addPreset(K.addPreset(e, '', 'altitude').project, '', 'speed').project; const z = K.addTile(p, p.pages[0].id, 'flights', 'number'), v = K.setView(z.project, z.pageId, z.tileId, 'list'); voll(v); assert.equal(v.pages.length, 2); assert.equal(v.pages[0].tiles.length, 2); assert.equal(v.pages[1].tiles[0].id, z.tileId)
  const n = K.setView(v, v.pages[1].id, z.tileId, 'number').pages[1].tiles[0]; assert.deepEqual([n.view, n.w, n.h], ['number', 6, 3])
  // Schmale Liste aus einem älteren Projekt bleibt beim Laden; auf die ganze Breite gezogen füllt sie die Seite
  const alt = K.readProject({ ...e, pages: [{ id: 's', name: '', tiles: [{ id: 'k', value: 'flights', view: 'list', x: 0, y: 0, w: 8, h: 4 }] }] }); assert.equal(alt.dropped, 0); assert.equal(alt.project.pages[0].tiles[0].w, 8); voll(K.placeTile(alt.project, 's', 'k', { x: 0, y: 0, w: 24, h: 4 }))
})

test('Keine Änderung macht eine Kachel so klein, dass sie beim nächsten Laden fehlt', () => {
  const views = ['number', 'ring', 'bar', 'column', 'curve', 'battery', 'segments', 'button', 'tank', 'link', 'cells', 'status']
  for (const size of ['normal', 'compact']) for (const v of K.VALUES) for (const from of K.viewsFor(v)) for (const to of K.viewsFor(v)) {
    if (from === to || !views.includes(from) || !views.includes(to)) continue
    // Dicht an dicht, damit nichts wachsen kann
    let p = { ...K.newProject('x'), screen: { size } }; const s = p.pages[0].id, [w, h] = K.minSize({ value: v.id, view: from }, K.cellOf(p))
    for (let y = 0; y + h <= 12; y += h) for (let x = 0; x + w <= 24; x += w) p = K.withTile(p, s, { value: v.id, view: from, w, h }, { x, y, w, h }).project
    const n = p.pages[0].tiles.length, q = K.setView(p, s, p.pages[0].tiles[0].id, to), r = K.readProject(JSON.parse(JSON.stringify(q)))
    assert.equal(r.dropped, 0, `${v.id} ${from} -> ${to} ${size}`); assert.equal(r.project.pages.flatMap((x) => x.tiles).length, n)
  }
})
test('Neben eine alte, schmale Flugliste kommt keine neue Kachel', () => {
  const p = { ...K.newProject('T'), models: ['electric'] }, seite = p.pages[0], alt = { ...p, pages: [{ ...seite, tiles: [{ id: 'l', value: 'flights', view: 'list', x: 0, y: 0, w: 12, h: 6 }, { id: 'z', value: 'current', view: 'number', x: 12, y: 0, w: 6, h: 3 }] }] }
  const r = K.addPreset(alt, seite.id, 'usedMah').project
  assert.equal(r.pages.length, 2); assert.deepEqual(r.pages[0].tiles.map((t) => t.id), ['l', 'z'])
})
test('Flugliste: allein auf der Seite füllt sie immer den ganzen Platz', () => {
  const list = (h, y = 0) => ({ id: 'l', value: 'flights', view: 'list', x: 0, y, w: 24, h }), page = (tiles) => ({ ...K.newProject('x'), pages: [{ id: 's', name: '', tiles }] })
  assert.equal(K.readProject(page([list(6)])).project.pages[0].tiles[0].h, 12)
  const p = K.readProject(page([{ id: 'z', value: 'current', view: 'number', x: 0, y: 0, w: 6, h: 3 }, list(5, 3)])).project
  assert.equal(p.pages[0].tiles[1].h, 5); const t = K.removeTile(p, 's', 'z').pages[0].tiles[0]; assert.deepEqual([t.x, t.y, t.w, t.h], [0, 0, 24, 12])
})

test('Empfängerakku mit BEC: Fragen, Grenzen, Name und Kacheln folgen', () => {
  const p = (equipment) => ({ ...K.newProject('T'), models: ['glider'], equipment }), fragen = (e) => K.equipmentQuestions(p(e)).map((q) => q.id).filter((x) => x.startsWith('rx'))
  assert.deepEqual(fragen({}), ['rxSupply', 'rxPack']); assert.deepEqual(fragen({ rxSupply: '2' }), ['rxSupply', 'rxBecPack', 'rxBecVolt']); assert.deepEqual(fragen({ gliderKind: '2', rxSupply: '3' }), ['rxSupply', 'rxBecVolt'])
  // Ohne Motor gibt es keinen Antriebsakku; eine alte Antwort darauf gilt dann nicht
  const wahl = (e) => K.equipmentQuestions(p(e)).find((q) => q.id === 'rxSupply').options.length; assert.equal(wahl({}), 2); assert.equal(wahl({ gliderKind: '2' }), 3); assert.equal(K.rxSupply(p({ rxSupply: '3' })), 1); assert.equal(K.rxSupply(p({ rxSupply: '3', gliderKind: '2' })), 3)
  const v = (e, id) => K.forProject(K.valueDef(id), p(e)), bec = { rxSupply: '2', rxBecPack: '1:3', rxBecVolt: '8.4' }
  assert.equal(v(bec, 'rxBattery').name.de, 'BEC'); assert.equal(v(bec, 'rxBattery').sample, 8.4); assert.deepEqual([v(bec, 'rxBattery').limits.glider.warn, v(bec, 'rxBattery').limits.glider.alarm], [7.7, 7.4])
  assert.equal(v({}, 'rxBattery').name.de, 'Empfängerakku'); assert.deepEqual(v(bec, 'packVoltage').ranges.glider, [9.9, 12.6]); assert.equal(K.chosenCells(p(bec), 'packVoltage'), 3); assert.equal(K.chosenCells(p({}), 'packVoltage'), null)
  const kacheln = (e) => K.libraryGroups(['glider'], e).filter((g) => ['glider', 'receiver'].includes(g.id)).flatMap((g) => g.values.map((x) => x.id))
  // Die Flugliste nennt den Wert wie die Kachel. Gespeichert wird der Name nicht
  const liste = (q) => K.colName(K.flightCols(q, [{ value: 'rxBattery', stat: 'min' }])[0], 'de'); assert.equal(liste(p(bec)), 'BEC'); assert.equal(liste(p({})), K.valueDef('rxBattery').name.de)
  assert.equal(K.readCols(K.flightCols(p(bec), [{ value: 'rxBattery', stat: 'min' }]))[0].shown, undefined)
  // Vom E-Segler auf Segler umgestellt: gefragt wird nach dem, was dann gilt. «BEC» steht nur einmal in der Bibliothek, mit den Grenzen
  assert.deepEqual(fragen({ rxSupply: '3' }), ['rxSupply', 'rxPack'])
  for (const e of [bec, { gliderKind: '2', rxSupply: '3' }]) { const g = K.libraryGroups(['glider'], e).find((x) => x.id === 'receiver').values.filter((x) => x.name.de === 'BEC'); assert.deepEqual(g.map((x) => x.id), ['rxBattery']); assert.ok(!K.searchShelves('bec', p(e)).some((x) => x.values.some((y) => y.id === 'bec'))); assert.ok(K.searchShelves('bec', p(e)).some((x) => x.values.some((y) => y.id === 'rxBattery'))) }
  assert.ok(K.libraryGroups(['glider'], {}).find((x) => x.id === 'receiver').values.some((x) => x.id === 'bec')); assert.deepEqual([v(bec, 'rxBatteryPct').limits.glider.warn, v(bec, 'rxBatteryPct').limits.glider.alarm], [30, 20])
  assert.ok(kacheln(bec).includes('packVoltage')); assert.ok(!kacheln({}).includes('packVoltage')); assert.ok(kacheln(bec).includes('rxBatteryPct')); assert.ok(!kacheln({ gliderKind: '2', rxSupply: '3' }).includes('rxBatteryPct'))
  const L = (e) => K.layoutData(K.addPreset(p(e), '', 'rxBatteryPct').project).equipment.rxPack
  assert.deepEqual(L({}), { type: 1, cells: 2, from: undefined }); assert.deepEqual(L(bec), { type: 1, cells: 3, from: 1 }); assert.equal(L({ ...bec, gliderKind: '2' }).from, 2); assert.equal(L({ rxSupply: '3', gliderKind: '2' }), undefined)
})

test('Zellen des Empfängerakkus vor dem BEC: Grenzen, Säulen und Akkuart nach dem Empfängerakku, der Antriebsakku behält seine', () => {
  const p = (models, equipment) => ({ ...K.newProject('T'), models, equipment }), g = (q, id) => { const r = K.alarmRule(q, id); return [r.warns[0].at, r.alarm.at] }, bec = { gliderKind: '2', rxSupply: '2', rxBecPack: '3:3' }
  const a = p(['glider'], bec); assert.deepEqual([g(a, 'cellVoltage'), g(a, 'cell2Voltage'), g(a, 'cell3Voltage')], [[3.5, 3.3], [3.1, 2.9], [3.5, 3.3]]); assert.deepEqual(K.cellScale(a, 'pack2Voltage'), [2.5, 3.6])
  const L = K.layoutData(K.addPreset(a, '', 'cell2Voltage').project); assert.equal(L.equipment.type2, 3); assert.deepEqual(L.rules.cell2Voltage.types[2], [3.1, 2.9])
  const b = p(['electric', 'glider'], { ...bec, batteries: '2' }); assert.deepEqual([g(b, 'cellVoltage'), g(b, 'cell2Voltage'), g(b, 'cell3Voltage')], [[3.5, 3.3], [3.5, 3.3], [3.1, 2.9]])
  // Segler ohne Motor und Elektro: die Reihenfolge der Modellarten ändert nichts
  for (const models of [['glider', 'electric'], ['electric', 'glider']]) { const q = p(models, { gliderKind: '1', rxPack: '3:2', batteryType: '1' }); assert.deepEqual(g(q, 'cellVoltage'), [3.5, 3.3]); assert.deepEqual(K.curveOf(q), K.CURVES[0]) }
})

test('Titel und Wert ausrichten', () => {
  const i = (view, id = 'vario', mehr = {}) => ({ value: K.valueDef(id), view, w: 330, h: 164, x: 1.8, models: [], language: 'de', ...mehr })
  assert.equal(K.alignOf(i('number'), 'titleAlign'), 'left'); assert.equal(K.alignOf(i('number'), 'valueAlign'), 'right'); assert.equal(K.alignOf(i('number', 'vario', { valueAlign: 'center' }), 'valueAlign'), 'center')
  assert.equal(K.alignOf(i('ring'), 'valueAlign'), null); assert.equal(K.alignOf(i('ring'), 'titleAlign'), 'center'); assert.equal(K.alignOf(i('number', 'vario', { hideTitle: true }), 'titleAlign'), null); assert.equal(K.alignOf(i('curve'), 'titleAlign'), null)
  assert.equal(K.alignOf(i('status', 'flightPhase', { x: 1 }), 'valueAlign'), 'center')
  for (const [view, id, wie] of [['battery', 'batteryPct', 'right'], ['segments', 'batteryPct', 'right'], ['tank', 'fuelPct', 'left']]) assert.equal(K.alignOf(i(view, id, { x: 60 }), 'valueAlign'), wie, view)
  // Nichts ragt aus der Kachel, egal wie klein
  for (const v of K.VALUES) for (const view of K.viewsFor(v)) for (const [w, h] of [[330, 164], [122, 60], [200, 40]]) for (const a of K.ALIGNS) for (const t of K.drawTile({ ...i(view, v.id), w, h, x: v.sample, titleAlign: a, valueAlign: a })) if (t.t === 'text') {
    const usual = K.drawTile({ ...i(view, v.id), w, h, x: v.sample }).find((o) => o.t === 'text' && o.text === t.text); if (!usual || usual.x === t.x) continue
    const b = K.textWidth(K.FONT, t.text, K.FONT.findIndex((f) => f.em === t.size)), x0 = t.anchor === 'start' ? t.x : t.anchor === 'middle' ? t.x - b / 2 : t.x - b
    if (Number.isFinite(b)) assert.ok(x0 >= 7 && x0 + b <= w - 4, `${v.id} ${view} ${w}x${h} ${a}: ${t.text} ${x0} bis ${x0 + b}`)
  }
  let p = K.addTile({ ...K.newProject('T'), models: ['glider'] }, null, 'vario', 'number'); const id = p.tileId, s = p.pageId; p = K.setAlign(K.setAlign(p.project, s, id, 'valueAlign', 'center'), s, id, 'titleAlign', 'right')
  assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 }); assert.match(K.layoutLua(p), /ta=3/); assert.match(K.layoutLua(p), /va=2/)
  assert.equal(K.setAlign(p, s, id, 'valueAlign', null).pages[0].tiles[0].valueAlign, undefined)
})

test('Jede Vorlage bringt die Flugliste als eigene Seite mit', () => {
  const listen = (p) => p.pages.filter((s) => s.tiles.some((t) => t.view === 'list'))
  for (const t of K.TEMPLATES) for (const screen of [undefined, { size: 'normal' }, { size: 'compact' }, { size: 'normal', phase: { x: 0, y: 10, w: 24, h: 2 } }, { size: 'compact', alarmSpan: { x: 0, w: 12 } }]) {
    const leer = { ...K.newProject('T'), models: [t.model], ...(screen ? { screen } : {}) }, p = K.applyTemplate(K.readProject(leer).project, t.id), wo = t.id + ' ' + JSON.stringify(screen)
    assert.equal(p.pages.length, 2, wo); assert.ok(K.isFlightPage(p.pages[1]), wo); assert.deepEqual((({ x, y, w, h }) => ({ x, y, w, h }))(p.pages[1].tiles[0]), K.listArea(K.screenOf(p)), wo)
    assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(p))), { project: p, dropped: 0 }, wo); assert.match(K.layoutLua(p), /flights/)
    // Nochmals oder eine andere Vorlage: es bleibt bei einer Liste, eigene Seiten bleiben
    const q = K.applyTemplate(K.applyTemplate(p, t.id), K.TEMPLATES[0].id); assert.equal(listen(q).length, 1, wo); assert.equal(q.pages[1].id, p.pages[1].id)
  }
  assert.equal(K.applyTemplate(K.newProject('T'), null).pages.length, 1)
  // Die Liste stand auf Seite 1: sie wird ersetzt und kommt als eigene Seite wieder
  const eins = { ...K.newProject('T'), models: ['electric'] }, nur = { ...eins, pages: [K.applyTemplate(eins, 'electric-sport').pages[1]] }, r = K.applyTemplate(nur, 'electric-sport'); assert.equal(r.pages.length, 2); assert.equal(listen(r).length, 1)
  // Gelöscht bleibt gelöscht, bis wieder eine Vorlage gewählt wird
  const ohne = K.removePage(r, r.pages[1].id); assert.equal(listen(ohne).length, 0)
})

test('Rückgängig lässt Zwischenstände und Funke, wie sie sind', () => {
  const a = K.applyTemplate({ ...K.newProject('T'), models: ['electric'] }, 'electric-sport'), b = { ...K.removeTile(a, a.pages[0].id, a.pages[0].tiles[0].id), synced: 'neu' }, c = K.saveState(b, 5)
  assert.ok(K.changedContent(a, b)); assert.ok(!K.changedContent(b, c)); assert.ok(!K.changedContent(b, { ...b, synced: 'x' }))
  const u = K.undoTo(c, { ...a, synced: 'alt' }); assert.deepEqual(u.pages, a.pages); assert.equal(u.synced, 'neu'); assert.deepEqual(u.saves, c.saves)
  assert.equal(K.undoTo({ ...b, synced: undefined }, { ...a, synced: 'alt' }).synced, undefined)
  // Ein gelöschtes Bild kommt mit zurück, eines nur im Zwischenstand bleibt
  const bild = (id) => ({ id, data: 'data:image/png;base64,' + id, w: 10, h: 10 }), mit = { ...a, photos: [bild('f1')] }, ohne = { ...a, photos: [bild('f2')], saves: c.saves }; assert.deepEqual(K.undoTo(ohne, mit).photos.map((x) => x.id).sort(), ['f1', 'f2'])
})
test('Alarm bei Telemetrie-Ausfall: Einstellung', () => {
  const p = { ...K.newProject('T'), models: ['electric'] }; assert.deepEqual(K.lostAlarm(p), { sound: true, speech: true, vibration: false }); assert.match(K.layoutLua(p), /lost=\{sound=true,speech=true\}/)
  const q = K.setLost(K.setLost(p, { sound: false }), { speech: false }); assert.match(K.layoutLua(q), /lost=\{\}/); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))).project.lost, q.lost); assert.deepEqual(K.setLost(q, { sound: true, speech: true }), p)
  for (const lost of [5, null, 'x', []]) assert.ok(K.readProject({ ...p, lost })); assert.deepEqual(K.readProject({ ...p, lost: { sound: 1 } }).project.lost, { sound: false, speech: false, vibration: false })
})

test('Eigene Vorlagen: speichern, einsetzen, weitergeben', () => {
  const bild = (id, n = 10) => ({ id, name: 'Ferien privat.jpg', data: 'data:image/png;base64,' + id + 'A'.repeat(n), w: 10, h: 10 })
  let p = K.applyTemplate({ ...K.newProject('Mein Geheimname'), models: ['electric'] }, 'electric-sport'); p = K.setLost(K.addPage(p).project, { sound: false }); p = { ...p, photos: [bild('f1'), bild('f2')], synced: 'x' }
  p = { ...p, pages: p.pages.map((s, i) => (i === 2 ? { ...s, tiles: [{ id: 'k9', value: K.PHOTO_VALUE ?? 'photo', view: 'photo', x: 0, y: 0, w: 6, h: 6, photo: 'f1' }] } : s)) }; p = K.readProject(K.saveState(p, 1)).project; assert.equal(p.pages[2].tiles.length, 1)
  const o = K.ownTemplate(p, ' Sport '), text = K.templateFile(o); assert.equal(o.name, 'Sport'); assert.equal(o.project.photos.length, 1)
  for (const x of ['Geheimname', 'privat', 'synced', 'saves', p.id]) assert.ok(!text.includes(x), x)
  const r = K.readTemplateFile(text); assert.equal(r.dropped, 0); assert.notEqual(r.own.id, o.id); assert.deepEqual(r.own.project, o.project); assert.deepEqual(K.readOwnTemplates(JSON.parse(JSON.stringify([o, { kaputt: 1 }]))), { templates: [o], rest: [{ kaputt: 1 }] }); assert.equal(K.readOwnTemplates({}), null)
  // Einsetzen: genau das Gespeicherte, ohne zusätzliche Flugliste; Name, Zwischenstände und Funke bleiben
  const ziel = K.saveState({ ...K.newProject('Extra'), models: ['jet'], synced: 'm', photos: [{ ...bild('f1'), data: 'data:image/png;base64,anders' }] }, 2), q = K.useTemplate(ziel, r.own), nackt = (x) => x.pages.map((s) => s.tiles.map(({ id, photo, ...t }) => t))
  assert.deepEqual([q.id, q.name, q.synced, q.saves], [ziel.id, 'Extra', 'm', ziel.saves]); assert.deepEqual(nackt(q), nackt(p)); assert.deepEqual(q.models, ['electric']); assert.deepEqual(q.lost, p.lost)
  assert.equal(q.photos.length, 2); assert.equal(q.photos.find((x) => x.id === q.pages[2].tiles[0].photo).data, p.photos[0].data); assert.equal(q.photos[0].data, ziel.photos[0].data); assert.deepEqual(K.readProject(JSON.parse(JSON.stringify(q))), { project: K.readProject(q).project, dropped: 0 })
  assert.equal(new Set([...q.pages, ...K.useTemplate(q, o).pages].map((s) => s.id)).size, 6)
  // Zu viele Bilder: das Projekt bleibt, wie es ist
  const voll = { ...ziel, photos: [bild('f7', 1_300_000), bild('f8', 1_300_000)] }, gross = { ...o, project: { ...o.project, photos: [{ ...o.project.photos[0], data: bild('zz', 1_300_000).data }] } }, belegt = K.saveState({ ...voll, pages: [{ ...voll.pages[0], tiles: [{ ...p.pages[2].tiles[0], photo: 'f7' }, { ...p.pages[2].tiles[0], id: 'k2', x: 6, photo: 'f8' }] }] }, 3)
  assert.equal(K.useTemplate(belegt, gross), null); assert.ok(K.useTemplate(voll, gross))
  // Fremde und kaputte Dateien
  for (const x of ['', '{', '[]', 'null', '5', '{"kind":"lua-builder-vorlage"}', JSON.stringify({ kind: 'x', name: 'a', project: o.project }), JSON.stringify({ kind: 'lua-builder-vorlage', name: 'a', project: K.newProject('leer') }), JSON.stringify({ kind: 'lua-builder-vorlage', name: 5, project: o.project }), text + ' '.repeat(K.TEMPLATE_FILE_MAX)]) assert.equal(K.readTemplateFile(x), null, x.slice(0, 40))
  const boese = JSON.parse(text); boese.project.pages[0].tiles[0].value = 'gibtsnicht'; boese.project.saves = [1]; boese.project.synced = 'y'; boese.name = 'x'.repeat(500); const b = K.readTemplateFile(JSON.stringify(boese)); assert.equal(b.dropped, 1); assert.equal(b.own.name.length, 40); assert.ok(!('saves' in b.own.project) && !('synced' in b.own.project))
  assert.equal(K.templateFileName({ ...o, name: 'Größe/../x' }), 'Lua Studio V2 Vorlage - Groesse x.json')
})
test('Rückgängig wirft nie Zwischenstände weg, Riesenzahlen und fremde Angaben fallen weg', () => {
  const bild = (id, n) => ({ id, name: id, data: 'data:image/png;base64,' + id + 'A'.repeat(n), w: 10, h: 10 }), kachel = (photo) => [{ id: 'k' + photo, value: K.PHOTO_VALUE, view: 'photo', x: 0, y: 0, w: 6, h: 6, photo }]
  const p = K.applyTemplate({ ...K.newProject('T'), models: ['electric'] }, 'electric-sport'), mit = (id) => ({ ...p, photos: [bild('f1', 1.6e6), bild('f2', 1.6e6)].filter((x) => x.id === id), pages: [{ ...p.pages[0], tiles: kachel(id) }] })
  let jetzt = mit('f2'); for (let i = 1; i < 5; i++) jetzt = K.saveState(K.setColor(jetzt, 'value', '#0000' + (10 + i)), i)
  assert.equal(K.undoTo(jetzt, mit('f1')), null); assert.equal(jetzt.saves.length, 4); assert.equal(K.undoTo(jetzt, { ...jetzt, name: 'x' }).saves.length, 4)
  const r = K.readProject({ ...p, equipment: { cells: 1e300, capacity: 5000, x: 'y'.repeat(100) }, alarms: [{ value: 'current', warn: 80, alarm: 1e300 }] }).project
  assert.deepEqual(r.equipment, { capacity: 5000 }); assert.equal(r.alarms[0].alarm, null); assert.equal(r.alarms[0].warns.length, 1)
  assert.deepEqual(K.ownTemplate({ ...p, equipment: { cells: 6, mail: 'a@b' } }, 'v').project.equipment, { cells: 6 })
})

test('Eigene Vorlagen: gleicher Name bekommt eine Nummer, Tank und Zeitpunkt haben Grenzen', () => {
  const p = K.addPreset({ ...K.newProject('T'), models: ['jet'], equipment: { jetTank: '1e300' } }, '', 'egt').project, v = K.ownTemplate(p, 'Jet')
  assert.equal(K.freeName(v, []).name, 'Jet'); assert.equal(K.freeName(v, [v]).name, 'Jet (2)'); assert.equal(K.freeName({ ...v, name: 'Jet (2)' }, [v, { ...v, name: 'Jet (2)' }]).name, 'Jet (3)')
  const lang = 'x'.repeat(40); assert.equal(K.freeName({ ...v, name: lang }, [{ ...v, name: lang }]).name.length, 40)
  assert.equal(K.tankSize(p), 50000); assert.ok(!/e\+/.test(K.layoutLua(p)))
  assert.equal(K.readProject({ ...p, saves: [{ id: 'z1', at: 1e300, state: p }] }).project.saves?.length ?? 0, 0)
})

test('Fehlersuche 26.12.: Alarmgrenzen folgen Akkuart und Zellenzahl, solange die Zahl nicht selbst gewählt ist', () => {
  const mk = (models, equipment, ...v) => v.reduce((p, x) => K.addPreset(p, p.pages[0].id, x).project, { ...K.newProject('T'), models, equipment }), zahlen = (p, v) => { const r = K.alarmRule(p, v); return [...r.warns.map((s) => s.at), r.alarm?.at] }
  const nurTon = (p, v) => { const r = K.alarmRule(p, v); return K.setAlarm(p, { ...r, warns: r.warns.map((s) => ({ ...s, vibration: !s.vibration, sound: false })) }) }
  for (const [models, v, id, von, nach] of [[['electric'], 'cellVoltage', 'batteryType', '3', '1'], [['jet'], 'ecuBattery', 'ecuCells', '2', '3'], [['glider'], 'rxBattery', 'rxPack', '1:2', '3:2']]) {
    const a = mk(models, { [id]: von }, v), soll = zahlen(K.setEquipment(a, id, nach), v), b = K.setEquipment(nurTon(a, v), id, nach)
    assert.notDeepEqual(zahlen(a, v), soll, v); assert.deepEqual(zahlen(b, v), soll, v); assert.equal(K.alarmRule(b, v).warns[0].sound, false); assert.ok(!K.ownLimits(b, v)); assert.deepEqual(zahlen(K.setEquipment(b, id, von), v), zahlen(a, v))
    const r = K.alarmRule(a, v), eigen = K.setAlarm(a, { ...r, warns: [{ ...r.warns[0], at: r.warns[0].at + 0.07 }] }); assert.deepEqual(zahlen(K.setEquipment(eigen, id, nach), v)[0], r.warns[0].at + 0.07); assert.ok(K.ownLimits(eigen, v))
  }
  // Auch auf der Funke folgt die Zellenspannung dann noch der Akkuart
  assert.ok(K.layoutData(nurTon(mk(['electric'], {}, 'cellVoltage'), 'cellVoltage')).rules.cellVoltage.types)
})
test('Fehlersuche 26.12.: Vorlage mit zwei Akkus, unpassende Kacheln, Höchstwerte, Titel mit Ziffer', () => {
  const zwei = K.TEMPLATES.find((t) => t.tiles.some((x) => x.value === 'cell2Voltage')); assert.equal(K.applyTemplate({ ...K.newProject('T'), models: ['electric'] }, zwei.id).equipment.batteries, '2')
  let p = K.applyTemplate({ ...K.newProject('T'), models: ['electric'] }, 'electric-sport'); assert.equal(K.misfits(p).length, 0); p = K.toggleModel(K.toggleModel(p, 'electric'), 'jet'); assert.ok(K.misfits(p).length > 0)
  const q = K.removeMisfits(p); assert.equal(K.misfits(q).length, 0); assert.ok(q.pages.some((s) => s.tiles.some((t) => t.value === 'flights'))); assert.equal(K.misfits({ ...p, models: ['free'] }).length, 0)
  const tank = { ...K.newProject('T'), models: ['gas'], equipment: { jetTank: 50000 } }; assert.equal(K.tankSize(tank), K.equipmentValue(K.equipmentQuestions(tank).find((x) => x.id === 'gasTank'), 50000))
  const F = K.fontsOf('X18RS'), w = 90; assert.equal(K.clip(F, '1240 U/min', 6, 60), '1.2k'); const t = K.clip(F, '2 Akku vorne links', 3, w); assert.ok(t.endsWith('..') && K.textWidth(F, t, 3) <= w, t)
})
test('Fehlersuche Runde 2: Ausrüstung wechseln meldet unpassende Kacheln, Vorlagen passen immer zur Ausrüstung', () => {
  const neu = (m) => ({ ...K.newProject('T'), models: [m] }), ids = (p) => K.misfits(p).map((t) => t.value)
  const zwei = K.applyTemplate(neu('electric'), K.TEMPLATES.find((t) => t.tiles.some((x) => x.value === 'battery2Pct')).id); assert.deepEqual(ids(zwei), [])
  const eins = K.setEquipment(zwei, 'batteries', '1'); assert.ok(ids(eins).includes('battery2Pct')); assert.deepEqual(ids(K.removeMisfits(eins)), [])
  for (const t of K.TEMPLATES) for (const q of K.equipmentQuestions(neu(t.model))) for (const o of q.options ?? []) {
    const p = K.applyTemplate(K.setEquipment(neu(t.model), q.id, o.value), t.id); assert.deepEqual(ids(p), [], `${t.id} ${q.id}=${o.value}`)
    const k = p.pages[0].tiles.map((x) => x.value + x.view); assert.equal(new Set(k).size, k.length, `doppelt: ${t.id} ${q.id}=${o.value}`)
  }
  // Nur der Ton ist umgestellt: Die Grenze folgt auch der Vorlage, die den Motor einschaltet
  let s = K.addPreset(neu('glider'), neu('glider').pages[0].id, 'cellVoltage').project ?? neu('glider'); const r = K.alarmRule(s, 'cellVoltage'); s = K.setAlarm(s, { ...r, alarm: { ...r.alarm, sound: false } })
  const e = K.applyTemplate(s, K.TEMPLATES.find((t) => t.model === 'glider' && K.needsMotor(t)).id); assert.equal(K.alarmRule(e, 'cellVoltage').alarm.at, K.alarmRule({ ...e, alarms: [] }, 'cellVoltage').alarm.at)
})
/** Kleiner Nachbau von IndexedDB und localStorage: `zu` = Öffnen scheitert so oft, `sperre` = Schreiben scheitert, `platz` = Zeichen im localStorage */
const ablageWelt = async (welt) => {
  const { LocalStore } = await import('../projects/app/src/local-store.ts')
  const spaeter = (o, f) => { queueMicrotask(f); return o }
  const speicher = welt.speicher
  Object.assign(globalThis, {
    IDBKeyRange: { bound: (a, b) => (k) => k >= a && k <= b },
    indexedDB: { open: () => { const r = {}; return spaeter(r, () => { if (welt.zu-- > 0) return r.onerror(); r.result = { transaction: (_, art) => { const t = {}, neu = new Map(welt.fest), q = (result) => ({ result }); t.objectStore = () => ({ get: (k) => q(neu.get(k)), getAllKeys: () => q([...neu.keys()]), getAll: (f) => q([...neu].filter(([k]) => f(k)).map(([, v]) => v)), put: (v, k) => q(neu.set(k, v)), delete: (k) => q(neu.delete(k)) }); setTimeout(() => { if (art === 'readwrite' && welt.sperre) { t.error = new Error('voll'); return t.onabort() } if (art === 'readwrite') welt.fest = neu; t.oncomplete() }); return t } }; r.onsuccess() }) } },
    localStorage: new Proxy({ getItem: (k) => speicher.get(k) ?? null, removeItem: (k) => { speicher.delete(k) }, setItem: (k, v) => { if (v.length > welt.platz) throw new Error('voll'); speicher.set(k, v) } }, { ownKeys: () => [...speicher.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }),
  })
  return new LocalStore()
}
test('Ablage: Datenbank beim Start zu = Fehler statt leer, voller Speicher behält die letzte gesicherte Fassung', async () => {
  const welt = { fest: new Map(), speicher: new Map(), zu: 0, sperre: false, platz: 1e6 }, neu = () => ablageWelt(welt)
  let a = await neu(); await a.saveTemplates('["A","B"]'); await a.save('p1', 'Alt'); assert.deepEqual([await a.loadTemplates(), (await a.list())[0].text, welt.speicher.size], ['["A","B"]', 'Alt', 0])
  welt.zu = 2; a = await neu(); assert.equal(await a.loadTemplates(), '["A","B"]', 'ein kurzer Aussetzer schadet nicht')
  welt.zu = 99; a = await neu(); await assert.rejects(a.list()); await assert.rejects(a.loadTiles()); await assert.rejects(a.loadTemplates()); await a.save('p2', 'Neues')
  welt.zu = 0; a = await neu(); assert.deepEqual((await a.list()).map((x) => x.text).sort(), ['Alt', 'Neues']); assert.equal(await a.loadTemplates(), '["A","B"]')
  // Datenbank lehnt ab: «Neu 1» passt noch in den localStorage, «Neu 2 …» nicht mehr
  welt.sperre = true; await assert.rejects(a.save('p1', 'Neu 1')); welt.platz = 10; await assert.rejects(a.save('p1', 'Neu 2 mit laengerem Namen'))
  welt.sperre = false; a = await neu(); assert.equal((await a.list()).find((x) => x.id === 'p1').text, 'Neu 1'); assert.equal(welt.speicher.size, 0)
  // Nur der localStorage ist voll: der neue Stand gilt, die ältere Kopie geht danach weg
  welt.sperre = true; welt.platz = 1e6; await assert.rejects(a.save('p1', 'Neu 3')); welt.sperre = false; welt.platz = 10; await a.save('p1', 'Neu 4 mit laengerem Namen'); assert.equal((await a.list()).find((x) => x.id === 'p1').text, 'Neu 4 mit laengerem Namen'); assert.equal(welt.speicher.size, 0)
})
test('Vorlage «Grosser Jet»: auch englisch passt jeder Titel, wo er deutsch passt', () => {
  const p = K.applyTemplate({ ...K.newProject('x'), models: ['jet'] }, K.TEMPLATES.find((t) => t.model === 'jet' && t.tiles.some((x) => x.value === 'rxBattery2')).id); let n = 0
  for (const d of K.DISPLAYS) for (const size of ['normal', 'compact']) { if (!d[size]) continue; const L = K.screenLayout({ ...K.screenOf(p), size }, d[size], K.fontsOf(d.fonts))
    for (const x of p.pages[0].tiles.filter((t) => t.value === 'rxBattery2')) { const v = K.forProject(K.valueDef(x.value), p), b = K.placeOf(L, x), cut = (language) => K.drawTile({ fonts: L.fonts, value: v, view: x.view, w: b.w, h: b.h, x: 7.8, models: p.models, language, parts: [] }).filter((i) => i.cut).map((i) => i.text); n++; if (!cut('de').length) assert.deepEqual(cut('en'), [], `${d.id} ${size}`) } }
  assert.ok(n > 4)
})
test('Elektro und Segler ohne Motor: der erste Sensor gehört dem Antriebsakku', () => {
  const von = (models, e) => K.rxSensor({ models, equipment: { rxSupply: '2', ...e } })
  assert.deepEqual([von(['glider']), von(['electric', 'glider']), von(['heli', 'glider']), von(['electric', 'glider'], { batteries: '2' }), von(['glider'], { gliderKind: '2' }), von(['electric'])], [1, 2, 2, 3, 2, 0])
})
test('Funkband gewechselt: die eigene Kopfleiste zieht mit', () => {
  const q = (p) => K.headerOf(p).map((f) => f?.source ?? null); let p = K.setHeader(K.toggleModel(K.newProject('x'), 'electric'), 1, { source: 'clock' })
  p = K.setEquipment(p, 'band', '900'); assert.deepEqual(q(p), ['name', 'clock', null, 'vfr900']); p = K.setEquipment(p, 'band', '24'); assert.deepEqual(q(p), ['name', 'clock', null, 'vfr24'])
  p = K.setHeader(K.setEquipment(p, 'band', '24+900'), 2, { source: 'vfr900', title: 'Weit' }); assert.deepEqual(q(p), ['name', 'clock', 'vfr900', 'vfr24']); assert.deepEqual(q(K.setEquipment(p, 'band', '900')), ['name', 'clock', 'vfr900', 'signalDb'])
  assert.equal(K.setEquipment(K.newProject('x'), 'band', '900').header, undefined)
})
test('«Alles frei» und keine Modellart: die Funke erkennt den Flug nach der Vorlage', () => {
  const e = (models, id) => K.layoutData(K.applyTemplate({ ...K.newProject('x'), models }, id)).equipment
  for (const m of [['free'], []]) {
    assert.ok(e(m, 'gas-single').gas && e(m, 'gas-multi').gas); assert.equal(e(m, 'glider-thermal').glider.kind, 1); assert.equal(e(m, 'glider-electric').glider.kind, 2); assert.equal(e(m, 'glider-thermal').rxPack, undefined)
    assert.deepEqual({ ...e(m, 'dlg-training').dlg, phases: null }, { ...e(['dlg'], 'dlg-training').dlg, phases: null }, 'Phasenansagen gibt es nur mit der Modellart'); const x = e(m, 'electric-sport'); assert.ok(!x.gas && !x.glider && !x.dlg)
  }
  assert.equal(e(['glider'], 'glider-thermal').glider.free, undefined); assert.equal(e(['electric'], 'glider-thermal').glider, undefined)
  const LUA54 = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((x) => x && existsSync(x)); if (!LUA54) return
  const d = mkdtempSync(join(tmpdir(), 'lb-frei-')), hier = import.meta.dirname
  try {
    writeFileSync(join(d, 'l.lua'), `local H = dofile(arg[1] .. "/tests/lua/funke.lua")(arg[1] .. "/lua/luabuild") H.dateien["layouts/lb-1.lua"] = arg[2] H.tele.an, H.tele.x = true, 1
local alt, vfr, rxb = H.q("Altitude", 0x0100, 2, UNIT_METER, 0), H.q("VFR", 0xF010, 24, UNIT_PERCENT, 98), H.q("RxBatt", 0xF104, 24, UNIT_VOLT, 7.9)
local u, c1, fl = H.q("RPM", 0x0D20, 3, UNIT_RPM, 0), H.q("CHT 1", 0x0D00, 3, UNIT_CELSIUS, 20), H.q("Fuel flow", 0x0D50, 3, UNIT_MILLILITER_PER_MINUTE, 0)
H.liste = arg[3] == "gas" and { alt, vfr, rxb, u, c1, fl } or { alt, vfr, rxb } local w = H.start({}) H.lauf({ w }, 40)
u.x, fl.x, c1.x = 5000, 60, 140 for i = 1, 30 do alt.x = i * 4 H.lauf({ w }, 1) end H.lauf({ w }, 90) for i = 29, 0, -1 do alt.x = i * 4 H.lauf({ w }, 1) end u.x, fl.x = 0, 0 H.lauf({ w }, 60)
local D = w.D io.write(tostring((D.flightTime or {}).x or 0), " ", tostring((D.flights or {}).x or 0), " ", tostring((D.engineTime or {}).x or 0), " ", tostring((D.rxBattery or {}).x or 0))`)
    const lauf = (models, id, art) => execFileSync(LUA54, [join(d, 'l.lua'), join(hier, '..'), K.layoutLua(K.applyTemplate({ ...K.newProject('x'), models }, id)), art], { encoding: 'utf8' }).split(' ').map(Number)
    for (const [id, art] of [['gas-single', 'gas'], ['gas-multi', 'gas'], ['glider-thermal', 'glider'], ['glider-contest', 'glider'], ['glider-electric', 'glider'], ['dlg-training', 'dlg']]) { const soll = lauf([art], id, art), ist = lauf(['free'], id, art); assert.ok(Math.max(soll[0], soll[2]) > 60 && soll[1] === 1, `${id} ${soll}`); assert.deepEqual(ist.slice(0, 3), [soll[0] || soll[2], soll[1], soll[2]], `${id}: ${ist} statt ${soll}`) /* das Layout der Modellart Gas führt keine Flugzeit, dort gilt die Motorlaufzeit */; if (id !== 'glider-electric') assert.equal(ist[3], soll[3], `${id} Empfängerakku`) /* dessen freie Flugliste hat keinen */ }
  } finally { rmSync(d, { recursive: true, force: true }) }
})
