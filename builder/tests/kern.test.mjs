// Prüft den gebauten Kern (dist/core), also genau das Paket, das die Suite bekäme
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import * as K from '../dist/core/fesm2022/lua-builder-core.mjs'

test('Kern importiert nichts von aussen', () => {
  const ordner = new URL('../projects/core/src/', import.meta.url)
  for (const d of readdirSync(ordner, { recursive: true }).filter((n) => n.endsWith('.ts'))) {
    const text = readFileSync(new URL(d, ordner), 'utf8')
    for (const m of text.matchAll(/from '([^']+)'/g)) assert.match(m[1], /^\.\/?/, `${d}: ${m[1]}`)
    assert.doesNotMatch(text, /\b(document|window|localStorage|process|Buffer|require)\b[.(]/, d)
  }
})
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
    assert.equal(p.pages[0].tiles.length, t.tiles.length, t.id)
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
  assert.equal(K.alarmOrderWrong({ below: true, warn: 20, alarm: 30 }), true)
  assert.equal(K.alarmOrderWrong({ below: false, warn: 20, alarm: 30 }), false)
})
test('Kaputte Projektdateien', () => {
  for (const x of [null, 1, 'a', [], {}, { schema: 2 }]) assert.equal(K.readProject(x), null)
  const p = K.newProject('x')
  const r = K.readProject({ ...p, models: ['jet', 'quatsch'], alarms: [null, { value: 'gibtsnicht' }], pages: [null, { id: 's', tiles: [null, { id: 'a', value: '?', view: 'number', x: 0, y: 0, w: 6, h: 3 }, { id: 'b', value: 'altitude', view: 'number', x: 'a', y: 0, w: 6, h: 3 }] }] })
  assert.equal(r.dropped, 4); assert.deepEqual(r.project.models, ['jet']); assert.equal(r.project.pages.length, 1)
})
