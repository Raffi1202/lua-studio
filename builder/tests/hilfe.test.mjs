// Wiki und Erklärungen: jeder Wert, jede Frage und jede Angabe «data-help» der Oberfläche hat einen Text in beiden Sprachen
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { HELP, VALUES, MODEL_TYPES, equipmentGroups, helpFor, searchHelp, tileHelp, viewsFor, newProject, presetsOf, addPreset, layoutData } from '../dist/core/fesm2022/lua-builder-core.mjs'

const alle = HELP.flatMap((c) => c.entries), ids = alle.map((e) => e.id)
test('Texte vollständig, Kennungen eindeutig', () => {
  assert.equal(new Set(ids).size, ids.length)
  for (const e of alle) for (const l of ['de', 'en']) { assert.ok(e.title[l].trim() && e.text[l].trim(), e.id); assert.ok(!/ß|\s{2}/.test(e.text[l]), e.id) }
})
test('jeder Wert steht genau einmal im Wiki', () => assert.deepEqual(ids.filter((i) => i.startsWith('v:')).map((i) => i.slice(2)).sort(), VALUES.map((v) => v.id).sort()))
test('jede Frage zur Ausrüstung ist erklärt', () => {
  const p = { ...newProject('x'), models: MODEL_TYPES.map((m) => m.id) }
  const fragen = new Set([p, ...MODEL_TYPES.map((m) => ({ ...p, models: [m.id] }))].flatMap((q) => ['', '2', 'both', 'elektro', 'carb', 'ecu'].flatMap((b) => equipmentGroups({ ...q, equipment: b ? { batteries: b, gliderKind: b, engineKind: b, band: b } : {} }).flatMap((g) => g.questions.map((f) => f.id)))))
  assert.ok(fragen.size > 15); for (const f of fragen) assert.equal(helpFor('eq:' + f).length, 1, f)
})
test('jede Kachel hat eine Erklärung', () => { for (const v of VALUES) for (const a of [...viewsFor(v), ...presetsOf(v.id).map((p) => p.view)]) { const t = tileHelp(v.id, a); assert.equal(helpFor(t).length, t.split(' ').length, t) } })
test('jede Angabe in der Oberfläche zeigt auf einen Text', () => {
  const ordner = new URL('../projects/ui/src/lib/', import.meta.url), text = readdirSync(ordner).map((f) => readFileSync(new URL(f, ordner), 'utf8')).join('\n')
  const fest = [...text.matchAll(/data-help="([^"[\]]+)"|help: '([^']+)'/g)].map((m) => m[1] ?? m[2]).filter((x) => /^[a-zA-Z: ]+$/.test(x))
  assert.ok(fest.length > 50); for (const x of fest) assert.equal(helpFor(x).length, 1, x)
  for (const x of ['alarm:sound', 'alarm:speech', 'alarm:vibration', 'bar:alarm', 'bar:phase', 'build:mine', 'build:library']) assert.equal(helpFor(x).length, 1, x)
})
test('Suche: jeder Eintrag findet sich über seinen eigenen Titel', () => { for (const l of ['de', 'en']) { for (const c of HELP) for (const e of c.entries) assert.ok(searchHelp(e.title[l], l).some((x) => x.entries.some((y) => y.id === e.id)), `${l}: ${e.title[l]}`); assert.equal(searchHelp('???', l).length, 0); assert.ok(searchHelp(' ', l).length) } })
test('Suche', () => { for (const [w, l] of [['DLG', 'de'], ['Glider', 'de'], ['Gas Engine', 'de'], ['Segler', 'de'], ['Drehzahl', 'de'], ['throttle', 'en']]) assert.ok(searchHelp(w, l).length, w); assert.ok(searchHelp('egt', 'de').every((c) => c.entries.every((e) => /\begt/i.test(c.name.de + ' ' + e.title.de + ' ' + e.text.de)))); assert.ok(searchHelp('xicoy', 'de').length); assert.equal(searchHelp('qqqq', 'de').length, 0); assert.ok(searchHelp('layout menu', 'en').length) })
test('jede Zeile im Widget-Menü der Funke ist erklärt', () => {
  const lua = readFileSync(new URL('../lua/luabuild/menue.lua', import.meta.url), 'utf8'), [sens, menue] = [lua.slice(0, lua.indexOf('for i = 1, 5')), lua.slice(lua.indexOf('return function(w, F'))]
  const text = Object.fromEntries(['menu', 'sensors'].map((k) => [k, Object.fromEntries(['de', 'en'].map((l) => [l, HELP.find((c) => c.id === k).entries.map((e) => e.title[l] + ' ' + e.text[l]).join('\n')]))]))
  // Zeilen des Menüs: form.addLine(t("…", "…") und die Namen, die an schalter, nummer, zahl gehen
  const kurz = (s) => s.replace(/ \(0 = .*\)$/, '').replace(/ %s$/, ''), zeilen = [...menue.matchAll(/(?:addLine\(|zahl\(|nummer\(|schalten\(|= \{ )t\("([^"]+)", "([^"]+)"\)/g)].map((m) => [kurz(m[1]), kurz(m[2])]).filter(([d]) => !['wie im Builder', 'automatisch'].includes(d))
  assert.ok(zeilen.length > 22, zeilen.length); for (const [d, e] of zeilen) { assert.ok(text.menu.de.includes(d), d); assert.ok(text.menu.en.includes(e), e) }
  // Fragen des Builders, die das Menü mit ihrem Namen übernimmt (export.ts, MENU_QUESTIONS)
  const mk = (models, equipment, ...v) => v.reduce((q, x) => addPreset(q, q.pages.at(-1).id, x).project ?? q, { ...newProject('T'), models, equipment })
  const fragen = [mk(['glider'], {}, 'rxBattery'), mk(['glider'], { rxSupply: '2' }, 'rxBattery', 'rxBatteryPct'), mk(['dlg'], {}, 'workingTime')].flatMap((p) => layoutData(p).menu)
  assert.deepEqual([...new Set(fragen.map((q) => q.id))].sort(), ['phaseCall', 'rxBecPack', 'rxBecVolt', 'rxPack', 'task']); for (const q of fragen) { assert.ok(text.menu.de.includes(q.de), q.de); assert.ok(text.menu.en.includes(q.en), q.en) }
  const bereiche = [...lua.matchAll(/addExpansionPanel\((.*)\)$/gm)].flatMap((m) => [...m[1].matchAll(/t\("([^"]+)", "([^"]+)"\)/g)])   // aufklappbare Bereiche stehen im Titel
  const titel = (l) => HELP.find((c) => c.id === 'menu').entries.map((e) => e.title[l]).join('\n')
  assert.ok(bereiche.length > 5, bereiche.length); for (const [, d, e] of bereiche) { assert.ok(titel('de').includes(d), d); assert.ok(titel('en').includes(e), e) }
  const namen = [...sens.matchAll(/= \{ "([^"]+)", "([^"]+)" \}/g)].map((m) => [m[1], m[2]])
  assert.ok(namen.length > 35, namen.length); for (const [d, e] of namen) { assert.ok(text.sensors.de.includes(d), d); assert.ok(text.sensors.en.includes(e), e) }
})
test('Bilder im Wiki: in beiden Sprachen da, jeder Rahmen erklärt und im Bild', () => {
  const ordner = new URL('../projects/ui/hilfe/', import.meta.url), liste = JSON.parse(readFileSync(new URL('bilder.json', ordner), 'utf8'))
  const quelle = stripTypeScriptTypes(readFileSync(new URL('../projects/ui/src/lib/help-pictures.ts', import.meta.url), 'utf8')).replace(/^export /gm, ''), bilder = new Function(quelle + '\nreturn HELP_FIGURES')()
  const benutzt = new Set()
  for (const [id, l] of Object.entries(bilder)) { assert.ok(ids.includes(id), id); for (const f of l) { const b = liste[f.picture]; assert.ok(b, f.picture); benutzt.add(f.picture)
    for (const s of ['de', 'en']) { assert.equal(b[s].length, f.notes.length, f.picture); assert.ok(f.notes.every((n) => n[s].trim())); for (const [x, y, w, h] of b[s]) assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 100 && y + h <= 100, `${f.picture} ${s}`)
      const d = readFileSync(new URL(`${s}/${f.picture}.webp`, ordner)); assert.equal(d.toString('latin1', 8, 12), 'WEBP') } } }
  assert.deepEqual([...benutzt].sort(), Object.keys(liste).sort())
  for (const s of ['de', 'en']) assert.deepEqual(readdirSync(new URL(s + '/', ordner)).sort(), Object.keys(liste).map((n) => n + '.webp').sort())
})
