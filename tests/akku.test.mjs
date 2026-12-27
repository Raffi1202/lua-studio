// Akku % (Berechnungsart, Tabelle), Verzögerung der Alarme, Bildausschnitt, Flugphasen von der Funke
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as K from '../dist/core/fesm2022/lua-studio-core.mjs'
const { funkenZugriff } = createRequire(import.meta.url)('../electron/funke.cjs')
const LUA54 = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((p) => p && existsSync(p)), LUA = fileURLToPath(new URL('../lua/luabuild', import.meta.url))
const mit = (...werte) => werte.reduce((p, v) => K.addPreset(p, p.pages.at(-1).id, v).project ?? K.addPreset(p, p.pages.at(-1).id, v), { ...K.newProject('Extra 330'), models: ['electric'], equipment: {} })
const wieder = (p) => { const r = K.readProject(JSON.parse(JSON.stringify(p))); assert.equal(r.dropped, 0); return r.project }
const EIGEN = [[3.5, 0], [4, 50], [4.2, 100]]

test('Vorgabe der Tabelle: im Studio und im Lua dieselbe', () => {
  const t = readFileSync(join(LUA, 'werte.lua'), 'utf8'), a = t.slice(t.indexOf('local KENNLINIE = {')), zeilen = a.slice(0, a.indexOf('\n}')).split('\n').slice(1).map((z) => [...z.matchAll(/\d+(?:\.\d+)?/g)].map((m) => +m[0]))
  assert.deepEqual(zeilen, K.CURVES.map((c) => c.flat())); for (const c of K.CURVES) assert.ok(K.goodCurve(c))
})
test('Akku % auf der Funke: Spannung, Berechnungsart, Tabelle, Verzögerung, Flugphasen', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const p = mit('batteryPct', 'usedMah', 'packVoltage'), r = K.alarmRule(p, 'batteryPct')
  const t = K.setPercentFrom(K.setCurve(['batteryPct', 'packVoltage', 'cellVoltage'].reduce((q, v) => { const x = K.alarmRule(q, v); return x ? K.setAlarm(q, K.withWait(x, 3)) : q }, p), EIGEN), 4); assert.ok(r)
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/prozent.lua', import.meta.url)), LUA, K.layoutLua(p), K.layoutLua(t)], { encoding: 'utf8' }); assert.match(aus, /^gut \d+\n$/)
})
test('Modell aus oder Sensor ausgefallen: die letzten Werte bleiben grau stehen', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const q = mit('current', 'escTemp', 'usedMah', 'batteryPct', 'cellVoltage', 'signalPct'), z = K.addPreset(q, q.pages.at(-1).id, 'packVoltage', { view: 'cells', stats: ['min'] }), p = z.project; assert.ok(z.tileId); let jet = { ...K.newProject('T'), models: ['jet'], equipment: { jetTank: 2000 } }; jet = K.addPreset(jet, jet.pages.at(-1).id, 'fuelPct', { view: 'tank', stats: [] }).project
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/rest.lua', import.meta.url)), LUA, K.layoutLua(p), K.layoutLua({ ...mit('timeLeft', 'usedMah', 'current', 'signalPct'), models: ['gas', 'electric'] }), K.layoutLua(jet)], { encoding: 'utf8' }); assert.match(aus, /^gut \d+\n$/)
})
test('Berechnungsart und Tabelle nur, wo danach gefragt wird', () => {
  const q = K.setCurve(K.setPercentFrom(mit('batteryPct'), 3), EIGEN), d = K.layoutData({ ...q, models: ['jet'] }).equipment; assert.equal(d.percent, undefined); assert.equal(d.curve, undefined); assert.equal(K.layoutData(q).equipment.percent, 3)
})
test('Berechnungsart und Tabelle im Projekt', () => {
  const p = mit('batteryPct'); assert.equal(K.percentFrom(p), 1); assert.ok(K.hasFlightBattery(p)); assert.deepEqual(K.curveOf(p), K.CURVES[0]); assert.ok(!K.hasFlightBattery({ ...K.newProject('x'), models: ['jet'] }))
  assert.equal(K.layoutData(p).equipment.percent, undefined); assert.equal(K.layoutData(p).equipment.curve, undefined)
  const q = K.setCurve(K.setPercentFrom(p, 4), EIGEN); assert.deepEqual(wieder(q).percent, { from: 4, type: 1, curve: EIGEN }); assert.equal(K.layoutData(q).equipment.percent, 4); assert.deepEqual(K.layoutData(q).equipment.curve, EIGEN.flat())
  // Zurück auf die Vorgabe hinterlässt nichts; eine andere Akkuart nimmt ihre eigene Vorgabe, die eigene Tabelle kommt mit LiPo zurück
  assert.equal('percent' in K.setPercentFrom(K.setCurve(q, null), 1), false); assert.equal('percent' in K.setCurve(K.setCurve(p, EIGEN), K.CURVES[0]), false)
  const lifeP = { ...q, equipment: { batteryType: '3' } }; assert.equal(K.ownCurve(lifeP), null); assert.deepEqual(K.curveOf(lifeP), K.CURVES[2]); assert.equal(K.layoutData(lifeP).equipment.curve, undefined)
  assert.deepEqual(K.curveOf({ ...lifeP, equipment: { batteryType: '1' } }), EIGEN)
})
test('Tabelle ändern: nur zwischen die Nachbarn, leer und voll bleiben', () => {
  const c = K.CURVES[0]; assert.deepEqual(K.editCurve(c, 2, { percent: 15 })[2], [3.7, 15]); assert.equal(K.editCurve(c, 2, { percent: 5 }), null); assert.equal(K.editCurve(c, 2, { volt: 3.75 }), null); assert.equal(K.editCurve(c, 2, { volt: NaN }), null); assert.equal(K.editCurve(c, 0, { volt: 3.6 }), null); assert.equal(K.editCurve(c, 0, { volt: 3.2 })[0][0], 3.2)
  let x = c; for (let i = 0; i < 20; i++) { const n = K.addCurveRow(x); if (!n) break; assert.ok(K.goodCurve(n)); x = n } assert.equal(x.length, K.CURVE_MAX)
  assert.equal(K.dropCurveRow(c, 0), c); assert.equal(K.dropCurveRow(c, c.length - 1), c); while (x.length > 2) x = K.dropCurveRow(x, 1); assert.ok(K.goodCurve(x)); assert.equal(K.dropCurveRow(x, 1), x)
  for (const curve of [[[3, 0]], [[3, 0], [3, 100]], [[4, 0], [3, 100]], [[3, 1], [4, 100]], [[3, 0], [3.5, 60], [3.6, 50], [4, 100]], [[3, 0], [99, 100]], 'x', [[3, 0], ['4', 100]], Array.from({ length: 30 }, (_, i) => [3 + i / 20, Math.round(i / 29 * 100)])]) assert.equal(K.readPercent({ type: 1, curve }), null, JSON.stringify(curve))
  for (const x of [null, 7, { from: 9 }, { from: '4' }, { from: 1 }, { type: 9, curve: EIGEN }]) assert.equal(K.readPercent(x), null)
})
test('Verzögerung der Alarme', () => {
  const p = mit('batteryPct', 'packVoltage', 'escTemp', 'bec'), r = (id, q = p) => K.alarmRule(q, id); assert.deepEqual(['batteryPct', 'packVoltage', 'escTemp', 'bec'].map((id) => K.alarmWait(r(id))), [10, 10, 1, 1])
  const d = K.layoutData(p).rules; assert.equal(d.batteryPct.wait, 10); assert.equal(d.escTemp.wait, undefined)
  const q = K.setAlarm(p, K.withWait(r('escTemp'), 5)); assert.equal(K.layoutData(wieder(q)).rules.escTemp.wait, 5)
  assert.equal(K.layoutData(K.setAlarm(p, K.withWait(r('batteryPct'), 1))).rules.batteryPct.wait, undefined); assert.equal(K.alarmWait(wieder(K.setAlarm(p, K.withWait(r('batteryPct'), 1))).alarms[0]), 1)
  assert.equal('wait' in K.withWait({ ...r('batteryPct'), wait: 5 }, 10), false); for (const [n, soll] of [[-5, 0], [999, 60], [2.6, 3], [NaN, 10], ['7', 10], [undefined, 10]]) assert.equal(K.alarmWait(K.withWait(r('batteryPct'), n)), soll)
})
const FOTO = { id: 'f', name: 'Bild', w: 800, h: 600, data: 'data:image/png;base64,iVBORw0KGgo=' }
test('Ausschnitt eines Bilds: ohne Angabe wie bisher, sonst nie über den Rand und nie verzerrt', () => {
  const nah = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} statt ${b}`)
  for (const [w, h] of [[190, 190], [784, 120], [90, 400], [60, 45]]) for (const c of [undefined, { zoom: 1, x: 0, y: 0 }, { zoom: 2.5, x: 0.9, y: 0.1 }, { zoom: 8, x: 1, y: 1 }]) {
    const b = K.cropBox(FOTO, w, h, c), a = K.cropArea(FOTO, w, h, c); nah(b.w / b.h, 800 / 600); assert.ok(b.x <= 1e-9 && b.y <= 1e-9 && b.x + b.w >= w - 1e-6 && b.y + b.h >= h - 1e-6); assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 1 + 1e-9 && a.y + a.h <= 1 + 1e-9); nah((a.w * 800) / (a.h * 600), w / h)
    if (!c) { nah(b.x, (w - b.w) / 2); nah(b.y, (h - b.h) / 2); nah(b.w, 800 * Math.max(w / 800, h / 600)) }
    if (c) { const t = K.tidyCrop(FOTO, w, h, c); if (t) assert.deepEqual(K.tidyCrop(FOTO, w, h, t), t) }
  }
  assert.equal(K.tidyCrop(FOTO, 190, 190, { zoom: 1, x: 0.5, y: 0.9 }), undefined); for (const x of [null, {}, { zoom: 0.5, x: 0, y: 0 }, { zoom: 2, x: 2, y: 0 }, { zoom: NaN, x: 0, y: 0 }]) assert.equal(K.readCrop(x), undefined)
})
test('Ausschnitt im Projekt: bleibt beim Speichern und Kopieren, geht mit dem Bild', () => {
  let p = K.addPhoto(K.addPhoto(K.newProject('x'), FOTO), { ...FOTO, id: 'g' }); const r = K.addTile(p, p.pages[0].id, 'photo', 'photo', 'f'), s = p.pages[0].id, t = (q) => q.pages[0].tiles[0], crop = { zoom: 2, x: 0.4, y: 0.6 }
  p = K.setCrop(r.project, s, r.tileId, crop); assert.deepEqual(t(wieder(p)).crop, crop); assert.deepEqual(t(K.setTilePhoto(p, s, r.tileId, 'f')).crop, crop); assert.equal('crop' in t(K.setTilePhoto(p, s, r.tileId, 'g')), false); assert.equal('crop' in t(K.setTilePhoto(p, s, r.tileId, null)), false); assert.equal('crop' in t(K.setCrop(p, s, r.tileId, undefined)), false)
  assert.deepEqual(t(K.copyProject(p, 'y')).crop, crop); const own = K.ownTile(p, t(p), 'Meine'), l = K.readOwnTiles(JSON.parse(JSON.stringify([own]))); assert.equal(l.rest.length, 0); assert.deepEqual(l.tiles[0].look.crop, crop)
  assert.deepEqual(t(K.useTemplate(K.newProject('z'), K.ownTemplate(p, 'V'))).crop, crop)
})
test('Flugphasen übernehmen: Farbe und Ansage bekannter Namen bleiben', () => {
  const p = K.setPhases(K.newProject('x'), [{ name: 'Thermik', color: '#112233', voice: 2 }, { name: 'Alt' }]), q = K.takePhases(p, ['Reise', 'thermik', ' ', 'Reise', 'Landung Ä'], 'de')
  assert.deepEqual(q.phases, [{ name: 'Reise' }, { name: 'thermik', color: '#112233', voice: 2 }, { name: 'Landung Ä' }]); assert.equal(K.takePhases(p, [], 'de'), p); assert.equal(K.takePhases(p, Array.from({ length: 40 }, (_, i) => 'P' + i), 'de').phases.length, K.PHASES_MAX)
})
test('Flugphasen erkennen: das Modell mit diesem Layout zählt, eigene Namen werden nie still ersetzt', () => {
  const p = K.newProject('x'), l = K.layoutId(p), m = (name, layout, ...phases) => ({ name, layout, phases }), s = (q, ...x) => K.matchPhases(q, l, x), A = m('A', l, 'Reise', 'Speed'), B = m('B', 'lb-2', 'Start'), C = m('C', l, 'speed', 'Kreisen')
  assert.deepEqual(s(p, B, A), { state: 'take', names: ['Reise', 'Speed'], models: ['A'] }); assert.deepEqual(s(p, A, B, C).names, ['Reise', 'Speed', 'Kreisen']); assert.equal(s(p, B).state, 'take'); assert.equal(s(K.takePhases(p, ['Schweben'], 'de'), B).state, 'choose'); assert.equal(s(K.takePhases(p, ['Start'], 'de'), B).state, 'same'); assert.equal(s(p, B, m('D', '', 'X')).state, 'choose'); assert.equal(s(p).state, 'none')
  const q = K.takePhases(p, ['Reise', 'Speed'], 'de'); assert.equal(q.phasesFromRadio, true); assert.equal(s(q, A).state, 'same'); assert.equal(s(wieder(q), m('A', l, 'Reise', 'Thermik')).state, 'take')
  const f = K.setPhases(q, [{ name: 'Reise', color: '#112233' }, { name: 'Speed' }]); assert.equal(f.phasesFromRadio, true); assert.deepEqual(K.takePhases(f, ['Cruise', 'Speed'], 'de').phases, [{ name: 'Cruise', color: '#112233' }, { name: 'Speed' }])
  const e = K.setPhases(f, [{ name: 'Mein' }, { name: 'Speed' }]); assert.equal('phasesFromRadio' in e, false); assert.equal(s(e, A).state, 'differs'); assert.equal(K.usesPhases(p), false); assert.equal(K.usesPhases(K.showPhase(p, true)), true)
})
test('Modelle der Funke: nur Name, Layout und Flugphasen, nur lesend', async (t) => {
  const w = mkdtempSync(join(tmpdir(), 'lb-modelle-')), o = join(w, 'SD/scripts/luabuild/daten'); t.after(() => rmSync(w, { recursive: true, force: true })); mkdirSync(join(w, 'SD'), { recursive: true }); writeFileSync(join(w, 'SD/sdcard.cpuid'), Buffer.from('0102', 'hex'))
  const port = funkenZugriff({ wurzel: w }), [f] = await port.find(); assert.deepEqual(await port.models(f.id), []) // noch kein Ordner
  mkdirSync(o, { recursive: true }); for (const [n, x] of Object.entries({ 'extra.txt': '# 2\nlayout=lb-1\nmodell=Extra 330\nphasen=Reise\tLandung Ä\ni_uGes=1:2:3:4\nende=1\n', 'ohne.txt': '# 2\nlayout=lb-1\nende=1\n', 'extra-fluege.txt': 'phasen=falsch\n', 'model01.txt': 'phasen=Start\n', 'x.txt.neu': 'phasen=falsch\n', '._extra.txt': 'phasen=falsch\n' })) writeFileSync(join(o, n), x)
  const vorher = readdirSync(o); assert.deepEqual(await port.models(f.id), [{ name: 'Extra 330', phases: ['Reise', 'Landung Ä'], layout: 'lb-1' }, { name: 'model01', phases: ['Start'], layout: '' }]); assert.deepEqual(readdirSync(o), vorher); await assert.rejects(port.models('ffff'), /gone/)
})
test('Priorität der Alarme: Vorgabe wie im Lua, eigene bleibt gespeichert, die Vorgabe steht nicht im Projekt', () => {
  const p = mit('batteryPct', 'escTemp', 'flightTime'), r = (id) => K.alarmRule(p, id) ?? { value: id, below: false, warns: [], alarm: { at: 300, show: true, sound: true, speech: true, vibration: false } }
  assert.deepEqual(['batteryPct', 'escTemp', 'flightTime'].map((id) => K.alarmPrio(r(id))), [1, 2, 3])
  const q = K.setAlarm(p, K.withPrio(r('escTemp'), 1)); assert.equal(K.alarmPrio(wieder(q).alarms[0]), 1); assert.equal(K.layoutData(wieder(q)).rules.escTemp.prio, 1); assert.equal('prio' in K.withPrio(q.alarms[0], 2), false); assert.equal('prio' in K.withPrio(r('escTemp'), 7), false)
  const lua = readFileSync(join(LUA, 'alarm.lua'), 'utf8'), l = [...lua.matchAll(/for id in \("([^"]+)"\):gmatch\("%w\+"\) do RANG\[id\] = (\d)/g)].map((m) => [m[1].split(' '), +m[2]]); assert.equal(l.length, 2)
  for (const v of K.VALUES) assert.equal(K.alarmPrio({ value: v.id }), l.find(([ids]) => ids.includes(v.id))?.[1] ?? 2, v.id); for (const [ids] of l) for (const id of ids) assert.ok(K.valueDef(id), id)
})
test('Alarmgrenzen im Widget-Menü: ändern, merken, neue Grenze aus dem Studio, Rechengrenze', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const a = mit('packVoltage'), r = K.alarmRule({ ...a, equipment: { ...a.equipment, cells: '3' } }, 'packVoltage') ?? { value: 'packVoltage', below: true, warns: [], alarm: null }, schritt = (at) => ({ at, show: true, sound: true })
  const grenzen = (p, warn, alarm) => K.setAlarm(p, { ...r, value: 'packVoltage', below: true, warns: [schritt(warn)], alarm: schritt(alarm), wait: 10 })
  const gross = (models, equipment) => { const alle = K.VALUES.filter((v) => v.models.some((m) => models.includes(m))).map((v) => v.id)
  let voll = alle.reduce((p, v) => { const x = K.addPreset(p, p.pages.at(-1).id, v); let q = x.project ?? x; if (q === p) { const s = K.addPage(p); q = s.project ?? s; const y = K.addPreset(q, q.pages.at(-1).id, v); q = y.project ?? y } return q }, { ...K.newProject('Extra 330'), models, equipment })
  for (const v of K.alarmValues(voll)) { const x = K.alarmRule(voll, v); if (x) voll = K.setAlarm(voll, { ...x, below: false, warns: [1, 2, 3, 4, 5].map(schritt), alarm: schritt(6) }) }
  return voll }, voll = gross(['electric', 'gas'], { cylinders: '5' }), alles = gross(['electric', 'jet', 'glider', 'dlg', 'gas', 'heli'], { cylinders: '5', batteries: '2', gliderKind: '2', rxSupply: '2', task: '7' })
  let gemischt = mit('signalDb', 'vario', 'flightTime', 'usedMah', 'rpm', 'cellVoltage', 'escTemp')
  for (const [value, below, warns, alarm] of [['signalDb', true, [50, 45], 40], ['vario', true, [-3], -5], ['flightTime', false, [240, 300], 360], ['usedMah', false, [400, 600, 750], 900], ['rpm', false, [9000], 9500], ['cellVoltage', true, [3.55], 3.35], ['escTemp', false, [70], 85]]) gemischt = K.setAlarm(gemischt, { value, below, warns: warns.map(schritt), alarm: schritt(alarm) })
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/alarmgrenzen.lua', import.meta.url)), LUA, K.layoutLua(grenzen(a, 11.1, 10.5)), K.layoutLua(grenzen(a, 10.8, 10.5)), K.layoutLua(mit('cellVoltage')), K.layoutLua(voll), K.layoutLua(gemischt), K.layoutLua(mit('packVoltage', 'motorState')), K.layoutLua(alles)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }); assert.match(aus, /^gut \d+\n$/)
})
test('Alarme in Sonderfällen: Motor steht, zwei Widgets, Grenzen über Kreuz, dBm, Turbine ohne Kachel, stehende Werte', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const st = (at) => ({ at, show: true, sound: true, speech: true }), prio = (l, id, n) => l.replace(new RegExp(`(\\n? *${id}=\\{)(?=[^\\n]*warns=)`), `$1prio=${n},`), mk = (models, equipment, ids, ...alarms) => K.layoutLua(alarms.reduce((q, [value, below, wait, warns, alarm]) => K.setAlarm(q, { value, below, wait, warns: warns.map(st), alarm: alarm === null ? null : st(alarm) }), ids.reduce((q, x) => K.addPreset(q, q.pages.at(-1).id, x).project ?? q, { ...K.newProject('T'), models, equipment })))
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/alarmfaelle.lua', import.meta.url)), LUA,
    mk(['gas'], { gasTank: '500', cylinders: '2' }, ['fuelPressure', 'rpm']), mk(['electric'], { cells: '2' }, ['cellVoltage', 'packVoltage'], ['packVoltage', true, 1, [], null]),
    mk(['electric'], { cells: '6' }, ['usedMah', 'cellVoltage'], ['usedMah', false, 1, [400, 600, 750], 5000]), mk(['jet'], {}, ['egt']),
    mk(['electric'], {}, ['flightTime', 'current'], ['flightTime', false, 1, [30], 60]), mk(['electric'], {}, ['signalDb']), mk(['dlg'], {}, ['rxBattery'], ['rxBattery', true, 10, [], 2]), mk(['electric'], {}, ['signalDb'], ['signalDb', true, 1, [-90], -100]),
    mk(['electric'], {}, ['altitude'], ['altitude', false, 1, [120], null]), mk(['electric'], {}, ['altitude'], ['altitude', false, 1, [150], null]), mk(['electric'], {}, ['altitude'], ['altitude', false, 1, [120, 150], null]),
    mk(['electric'], { cells: '6', capacity: '1000' }, ['usedMah', 'usedPct', 'batteryPct', 'current'], ['usedMah', false, 1, [600], 5000]), mk(['heli', 'electric'], {}, ['headSpeed', 'current'], ['headSpeed', true, 1, [1500], 1400]), mk(['electric'], {}, ['speed', 'current'], ['speed', true, 1, [], 40]), mk(['electric'], {}, ['speed', 'current'], ['speed', true, 1, [60], 40]),
    mk(['electric'], { cells: '6' }, ['flightTime', 'escTemp', 'cellVoltage', 'altitude', 'current'], ['flightTime', false, 1, [], 40], ['escTemp', false, 1, [], 85], ['cellVoltage', true, 1, [], 3.3], ['altitude', false, 1, [], 120], ['current', false, 1, [], 500]),
    mk(['electric'], { cells: '6' }, ['flightTime', 'cellVoltage', 'current'], ['flightTime', false, 1, [], 40], ['cellVoltage', true, 1, [3.5], 3.3], ['current', false, 1, [], 500]),
    prio(prio(mk(['electric'], { cells: '6' }, ['flightTime', 'escTemp', 'cellVoltage', 'current'], ['flightTime', false, 1, [], 40], ['escTemp', false, 1, [], 85], ['cellVoltage', true, 1, [], 3.3], ['current', false, 1, [], 500]), 'flightTime', 1), 'cellVoltage', 3)], { encoding: 'utf8' }); assert.match(aus, /^gut \d+\n$/)
})
test('Widget-Menü: jede Wahl wirkt wie dieselbe Angabe im Studio', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const mk = (models, equipment, ...v) => v.reduce((q, x) => K.addPreset(q, q.pages.at(-1).id, x).project ?? q, { ...K.newProject('T'), models, equipment }), faelle = [], text = (s) => JSON.stringify(s).replace(/\\u([0-9a-f]{4})/g, '\\u{$1}')
  const frage = (name, p, id) => { const q = K.equipmentQuestions(p).find((x) => x.id === id); assert.ok(K.layoutData(p).menu?.some((x) => x.id === id), name + ' ' + id)
    for (const o of q.options) faelle.push(`{name=${text(`${name} ${id} ${o.value}`)},frage=${text(id)},antwort=${text(o.value)},basis=${text(K.layoutLua(p))},soll=${text(K.layoutLua({ ...p, equipment: { ...p.equipment, [id]: o.value } }))}}`) }
  const felder = (name, p, e, l) => faelle.push(`{name=${text(name)},felder={${Object.entries(l).map(([k, v]) => `[${text(k)}]=${v}`).join(',')}},basis=${text(K.layoutLua(p))},soll=${text(K.layoutLua({ ...p, equipment: { ...p.equipment, ...e } }))}}`)
  const saeulen = (p) => K.addTile(K.addTile(p, p.pages.at(-1).id, 'cellVoltage', 'cells').project, p.pages.at(-1).id, 'packVoltage', 'cells').project
  const rx = ['rxBattery', 'rxBattery2', 'rxBatteryPct', 'batteryPct', 'cellVoltage', 'packVoltage']
  for (const [n, e] of [['Segler', {}], ['Segler LiFe', { rxPack: '3:2' }], ['E-Segler', { gliderKind: '2', gliderBatteryType: '4' }]]) { frage(n, saeulen(mk(['glider'], e, ...rx)), 'rxPack'); const b = saeulen(mk(['glider'], { ...e, rxSupply: '2' }, ...rx)); frage(n, b, 'rxBecPack'); frage(n, b, 'rxBecVolt') }
  frage('E-Segler BEC am Antrieb', mk(['glider'], { gliderKind: '2', rxSupply: '3' }, 'rxBattery'), 'rxBecVolt')
  for (const t of ['1', '5', '7']) { const p = mk(['dlg'], { task: t }, 'workingTime'); frage('DLG', p, 'task'); frage('DLG', p, 'phaseCall') } frage('DLG stumm', mk(['dlg'], { phaseCall: 'no' }, 'flightTime'), 'phaseCall')
  for (const m of [['jet'], ['electric', 'jet'], ['jet', 'gas']]) for (const [t, n] of [[1, 2], [3, 3]]) { const p = mk(m, { ecuBatteryType: String(t), ecuCells: n }, 'ecuBattery', 'egt'), r = K.setAlarm(p, { ...K.alarmRule(p, 'ecuBattery'), warns: [{ ...K.alarmRule(p, 'ecuBattery').warns[0], at: 7 }] })
    for (const a of [1, 2, 3, 4]) for (const z of [1, 3, 6]) { felder(`${m} ${t}/${n} ECU ${a}/${z}`, p, { ecuBatteryType: String(a), ecuCells: z }, { 'ECU-Akkuart': a, 'ECU-Zellen (0 = wie am PC)': z }); if (z === 3) felder(`${m} eigene Grenze ECU ${a}/${z}`, r, { ecuBatteryType: String(a), ecuCells: z }, { 'ECU-Akkuart': a, 'ECU-Zellen (0 = wie am PC)': z }) } }
  for (const t2 of ['1', '3']) { const p = mk(['electric'], { batteries: '2', battery2Type: t2, cells2: 4 }, 'cell2Voltage', 'pack2Voltage', 'battery2Pct', 'cellVoltage'), eigen = K.setAlarm(p, { value: 'cell2Voltage', below: true, warns: [{ at: 3.6, show: true, sound: true }], alarm: { at: 3.4, show: true, sound: true } })
    for (const q of [p, eigen]) for (const a of [1, 2, 3, 4, 5]) felder(`Akku 2 ${t2} -> ${a}`, q, { battery2Type: String(a), cells2: 6 }, { 'Akkuart Akku 2': a, 'Zellen Akku 2 (0 = PC)': 6 }); for (const a of [1, 4]) felder(`Akku 2 ${t2} nur Art ${a}`, p, { battery2Type: String(a) }, { 'Akkuart Akku 2': a }) }
  assert.ok(faelle.length > 150, faelle.length)
  const zwei = K.layoutLua(mk(['electric'], { batteries: '2' }, 'cell2Voltage', 'battery2Pct', 'cellVoltage', 'usedPct')), alt = zwei.replace(/\nsecond=true,/, '').replace(/(cell2Voltage=\{)types=\{(?:\{[^}]*\},?)*\},/, '$1'); assert.notEqual(alt, zwei); assert.ok(!/second=/.test(alt))
  const extra = { akku2: zwei, alt, segler: K.layoutLua(mk(['glider'], { rxSupply: '2' }, 'cellVoltage', 'packVoltage', 'rxBattery')), dlg: K.layoutLua(mk(['dlg'], {}, 'workingTime', 'flightPhase')) }
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/menuewahl.lua', import.meta.url)), LUA], { input: `return {${faelle.join(',')}},{${Object.entries(extra).map(([k, v]) => `${k}=${text(v)}`).join(',')}}`, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] }); const mal = faelle.filter((x) => /frage="rxPack",antwort="3:2"/.test(x)).length; assert.equal(mal, 3); assert.equal(aus, `gut ${faelle.length + 3 * mal + 6}\n`)
})
test('Modell in einen anderen Ordner verschoben oder geklont: Einstellungen und Flugliste stimmen', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const a = ['cellVoltage', 'packVoltage', 'usedMah'].reduce((q, v) => K.addPreset(q, q.pages.at(-1).id, v).project ?? q, { ...K.newProject('T'), models: ['electric'] }), p = K.addTile(a, null, 'flights', 'list').project
  assert.equal(execFileSync(LUA54, [fileURLToPath(new URL('lua/umzug.lua', import.meta.url)), LUA, K.layoutLua(p)], { encoding: 'utf8' }), 'gut\n')
})
test('Am PC gewählte Sensoren: einmal übernommen, danach geht die Funke vor', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const p = ['cellVoltage', 'packVoltage', 'usedMah', 'current', 'altitude'].reduce((q, v) => K.addPreset(q, q.pages.at(-1).id, v).project ?? q, { ...K.newProject('T'), models: ['electric'] })
  assert.equal(execFileSync(LUA54, [fileURLToPath(new URL('lua/wahl.lua', import.meta.url)), LUA, K.layoutLua(p)], { encoding: 'utf8' }), 'gut\n')
})
test('Fehlersuche 26.12.: Zellensensoren, Kraftstoff, 900 MHz, Ah, derselbe Sensor zweimal', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const mk = (models, equipment, ...ids) => K.layoutLua(ids.reduce((q, v) => K.addPreset(q, q.pages.at(-1).id, v).project ?? q, { ...K.newProject('T'), models, equipment }))
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/jagd.lua', import.meta.url)), LUA, mk(['electric'], {}, 'batteryPct', 'cellVoltage', 'packVoltage'), mk(['electric'], { cells: '6' }, 'batteryPct', 'cellVoltage', 'packVoltage', 'usedMah'),
    mk(['gas'], { gasTank: '500' }, 'fuelPct', 'fuelMl', 'rpm'), mk(['electric'], {}, 'rssi24', 'rssi900', 'vfr24', 'vfr900', 'signalPct', 'signalDb'), mk(['heli', 'gas'], {}, 'rpm', 'headSpeed')], { encoding: 'utf8' }); assert.match(aus, /^gut \d+\n$/)
})
test('Regler mit eigenem Zähler: die Kachel zeigt ihn nach dem Umstecken, die Flugliste verliert nichts', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const a = ['usedMah', 'usedPct', 'batteryPct', 'current'].reduce((q, v) => K.addPreset(q, q.pages.at(-1).id, v).project ?? q, { ...K.newProject('T'), models: ['electric'] }), p = K.addTile(a, null, 'flights', 'list').project
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/regler.lua', import.meta.url)), LUA, K.layoutLua(p)], { encoding: 'utf8' })
  assert.match(aus, /gut\n$/)
})
test('Befunde der Code-Prüfung vom 27.12.2026', { skip: !LUA54 && 'kein Lua 5.4' }, () => {
  const mitWerten = (model, ...ids) => ids.reduce((q, v) => K.addPreset(q, q.pages.at(-1).id, v).project ?? q, { ...K.newProject('T'), models: [model] })
  const dbm = K.addTile(mitWerten('electric', 'signalDb', 'usedMah', 'flightTime'), null, 'flights', 'list').project
  for (const s of dbm.pages) for (const k of s.tiles) if (k.value === 'flights') k.cols = [{ value: 'date', stat: 'last' }, { value: 'signalDb', stat: 'min' }]
  const aus = execFileSync(LUA54, [fileURLToPath(new URL('lua/pruefung.lua', import.meta.url)), LUA, K.layoutLua(dbm), K.layoutLua(mitWerten('glider', 'altitude', 'releaseHeight', 'thermalGain', 'flightTime'))], { encoding: 'utf8' })
  assert.match(aus, /gut\n$/)
})
