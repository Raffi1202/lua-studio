// Ordnet der PC die Sensoren gleich zu wie das Lua auf der Funke? Zufällige Layouts, Ausrüstungen und Sensorlisten, verglichen mit dem echten Lua
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as K from '../dist/core/fesm2022/lua-studio-core.mjs'
import { sensorDaten } from '../tools/sensoren-erzeugen.mjs'
const LUA54 = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((p) => p && existsSync(p)), LUA = fileURLToPath(new URL('../lua/luabuild', import.meta.url)), ohne = { skip: !LUA54 && 'kein Lua 5.4' }
const wuerfel = (n) => () => ((n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0) >>> 0) / 4294967296
// Name, AppID, Teilwert, Einheit, Band
const SENSOREN = [['ESC voltage', 0x0b50, 0, 2], ['ESC current', 0x0b50, 1, 4], ['ESC RPM', 0x0b60, 0, 41], ['ESC consumption', 0x0b60, 1, 5], ['ESC temp', 0x0b70, 0, 23], ['Current', 0x0200, 0, 4], ['VFAS', 0x0210, 0, 2], ['Cells', 0x0300, null, 2], ['Temp1', 0x0400, 0, 23], ['Temp2', 0x0410, 0, 23], ['RPM', 0x0500, 0, 41],
  ['Fuel', 0x0600, 0, 25], ['Fuel mAh', 0x0600, 0, 5], ['Altitude', 0x0100, 0, 10], ['VSpeed', 0x0110, 0, 16], ['Airspeed', 0x0a00, 0, 20], ['GPS', 0x0800, null, 0], ['GPS alt', 0x0820, 0, 10], ['GPS speed', 0x0830, 0, 20], ['GPS course', 0x0840, 0, 36], ['GPS sats', 0x0860, null, 0], ['ADC3', 0x0900, 0, 2], ['ADC4', 0x0910, 0, 2],
  ['BEC', 0x0e50, 0, 2], ['BEC2', 0x1010, 0, 2], ['RB U', 0x0b00, 0, 2], ['RB I', 0x0b00, 1, 4], ['RB mAh', 0x0b30, 0, 5], ['RB2', 0x0b10, 0, 2], ['RB35 U', 0x0f00, 0, 2], ['RB35 I', 0x0f00, 1, 4], ['RB35 U2', 0x0f00, 2, 2], ['RB35 alt', 0x0f30, 0, 10], ['K1', 0x0f80, 0, 4], ['K2', 0x0f80, 1, 4], ['K5', 0x0b0 + 0x0b00 + 0x10 - 0x10, 0, 4],
  ['SP U', 0x1030, 0, 2], ['SP T', 0x1030, 2, 23], ['Gas T1', 0x0d00, 0, 23], ['Gas T2', 0x0d10, 0, 23], ['Gas RPM', 0x0d20, 0, 41], ['Gas flow', 0x0d50, 0, 39], ['AES RPM', 0x0db0, 0, 41], ['AES T1', 0x0d90, 1, 23], ['AES T2', 0x0dc0, 0, 23], ['Pulses', 0x5102, 0, 0],
  ['EGT', 0x4400, 0, 23], ['RPM ECU', 0x4401, 0, 41], ['Throttle', 0x4402, 0, 25], ['ECU U', 0x4403, 0, 2], ['Pump', 0x4404, 0, 2], ['Fuel ECU', 0x4405, 0, 25], ['Status', 0x4406, 0, 0], ['JC RPM', 0x500d, 0, 41], ['JC EGT', 0x500c, 0, 23], ['JC fuel', 0x5010, 0, 25], ['JC ml', 0x5005, 0, 38], ['JC status', 0x5004, 0, 0], ['JC shaft', 0x500a, 0, 41], ['JC ECU', 0x500e, 0, 2],
  ['VFR', 0xf010, 0, 25], ['RSSI', 0xf101, 0, 31], ['RX', 0xf101, 1, 0], ['VFR 900', 0xf010, 0, 25, 1], ['RSSI 900', 0xf101, 0, 31, 1], ['RX VFR', 0xf011, 0, 25], ['RxBatt', 0xf104, 0, 2], ['RxBatt 1', 0xf108, 0, 2], ['RxBatt 2', 0xf108, 1, 2], ['LQ', 0xf200, 0, 25], ['RX RSSI', 0xf200, 1, 31],
  ['Headspeed', 0x5120, null, 41], ['PID prof', 0x5130, null, 0], ['Rate prof', 0x5131, null, 0], ['My volt', 0x5201, null, 2], ['Zyl 1', 0x5301, null, 23], ['Fuel press', 0x5302, null, 51], ['Trip', 0, null, 10], ['Rqly', 0, null, 25], ['1RSS', 0, null, 32], ['RxBt', 0, null, 2], ['Curr', 0, null, 4], ['Bat%', 0, null, 25], ['Capa', 0, null, 5], ['Power calc', 0, null, 8], ['GSpd', 0, null, 20], ['Hdg', 0, null, 36], ['Sats', 0, null, 0], ['Alt', 0, null, 10], ['VSpd', 0, null, 16]]
const lua = (s) => '"' + [...new TextEncoder().encode(s)].map((b) => (b < 32 || b > 126 || b === 34 || b === 92 ? '\\' + String(b).padStart(3, '0') : String.fromCharCode(b))).join('') + '"'
const ARTEN = [['electric'], ['heli'], ['glider'], ['dlg'], ['jet'], ['gas'], ['electric', 'jet'], ['heli', 'gas'], ['glider', 'jet'], ['heli', 'jet'], ['electric', 'gas'], ['glider', 'gas'], ['free']]
function fall(z, mitWahl) {
  const eins = (l) => l[Math.floor(z() * l.length)], models = eins(ARTEN); let p = { ...K.newProject('Extra 330'), models, equipment: {} }
  for (const q of K.equipmentQuestions(p)) if (q.options && z() < .4) p = K.setEquipment(p, q.id, eins(q.options).value)
  const da = K.VALUES.filter((v) => K.available(v.id, p)).map((v) => v.id); for (let i = 0, n = 2 + Math.floor(z() * 10); i < n; i++) p = K.addPreset(p, p.pages.at(-1).id, eins(da)).project ?? p
  // je Gerät eine Physical ID; dieselbe Art auch zweimal, mit anderer ID oder Instanz
  const sensors = [], gesehen = new Set()
  for (let i = 0, n = 1 + Math.floor(z() * 16); i < n; i++) { const [name, id, sub, unit, band = 0] = eins(SENSOREN), appId = id && id < 0x4000 ? id + (z() < .2 ? 1 + Math.floor(z() * 3) : 0) : id, physId = id >= 0xf000 ? 24 + Math.floor(z() * 2) : eins([1, 2, 3, 0x1b]), s = { kind: id ? (id >= 0x5000 && id < 0x5400 ? 'diy' : 'sport') : z() < .5 ? 'crsf' : 'calculated', name, unit, appId, physId: id ? physId : 0, band, subId: id ? sub : null }, k = K.sensorKey(s); if (!gesehen.has(k)) { gesehen.add(k); sensors.push(s) } }
  const choice = {}
  if (mitWahl) for (const m of K.matchSensors(p, sensors)) if (z() < .3) { const frei = sensors.filter((s) => !Object.values(choice).includes(K.sensorKey(s))); choice[m.field] = z() < .3 || !frei.length ? '-' : K.sensorKey(eins(frei)) }
  return { p, sensors, choice }
}
async function vergleiche(faelle) {
  const text = `return {${faelle.map((f) => `{layout=${lua(K.layoutLua(f.p))},wahl=${Object.keys(f.choice).length ? lua(new TextDecoder().decode(K.choiceFile(f.p, { key: 'm', name: 'm', stamp: 'x1', choice: Object.fromEntries(Object.entries(f.choice).map(([k, to]) => [k, { to, nr: 1 }])) }).data)) : 'nil'},sensoren={${f.sensors.map((s) => `{${lua(s.name)},${s.appId},${s.physId},${s.appId ? K.sensorKey(s).split(':')[2] : -1},${s.band},${s.unit}}`).join(',')}}}`).join(',')}}`
  const aus = await new Promise((ok, no) => { const c = execFile(LUA54, [fileURLToPath(new URL('lua/zuordnung.lua', import.meta.url)), LUA], { maxBuffer: 5e7 }, (e, o, err) => (e ? no(new Error(err || e.message)) : ok(o))); c.stdin.end(text) })
  const zeilen = aus.trimEnd().split('\n'), mal = []; assert.equal(zeilen.length, faelle.length); let n = 0
  faelle.forEach((f, i) => {
    const [z, m, fehler] = zeilen[i].split('|'), ist = Object.fromEntries(z.split(' ').filter(Boolean).map((x) => x.split('='))), pc = K.matchSensors(f.p, f.sensors, f.choice), zeigt = m.split(' ').filter(Boolean)
    if (fehler) mal.push(`${i} ${fehler}`)
    const hat = pc.map((x) => x.field), fehlt = zeigt.filter((x) => !hat.includes(x) && !(/^cht/.test(x))), zuviel = hat.filter((x) => !zeigt.includes(x) && f.choice[x] === undefined); if (fehlt.length || zuviel.length) mal.push(`${i} ${f.p.models} Felder fehlen ${fehlt} zuviel ${zuviel}`)
    for (const x of pc) { if (ist[x.field] === 'nil') continue; n++; /* vom Lua selbst angelegt: Xicoy, JetCat */ const nr = x.sensor ? String(f.sensors.indexOf(x.sensor) + 1) : undefined; if (nr !== ist[x.field]) mal.push(`${i} ${f.p.models} ${x.field}${x.wanted ? '' : ' (dazu)'}: Lua ${ist[x.field] ? f.sensors[ist[x.field] - 1]?.name : '-'}, PC ${x.sensor?.name ?? '-'}${Object.keys(f.choice).length ? ' Wahl ' + JSON.stringify(f.choice) : ''} [${f.sensors.map((s) => `${s.name} ${s.appId.toString(16)}/${s.physId}`).join(', ')}]`) }
  })
  return { n, mal }
}
test('Die Tabellen der Sensorsuche sind auf dem Stand des Luas', ohne, () => { assert.equal(readFileSync(new URL('../projects/core/src/lib/sensors.data.ts', import.meta.url), 'utf8'), sensorDaten()) })
for (const [name, wahl, start] of [['ohne Wahl', false, 1], ['mit Wahl am PC', true, 777]]) test(`Zuordnung wie auf der Funke, ${name}`, ohne, async () => {
  const je = Number(process.env.FAELLE ?? 60), teile = await Promise.all([0, 1, 2, 3].map((k) => { const z = wuerfel(start + k * 1000); return vergleiche(Array.from({ length: je }, () => fall(z, wahl))) }))
  const mal = teile.flatMap((t) => t.mal); if (process.env.PROBE) console.log(mal.slice(0, Number(process.env.PROBE)).join('\n')); assert.equal(mal.length, 0, `${mal.length} von ${teile.reduce((n, t) => n + t.n, 0)} anders:\n${mal.slice(0, 8).join('\n')}`)
})

test('Seite vorschlagen: nur Kacheln mit Sensor, ohne Lücke zum Rand, ohne Überdeckung, gross genug', () => {
  const z = wuerfel(77), flaeche = []; let leer = 0
  for (let i = 0; i < 400; i++) {
    const f = fall(z, i % 2 > 0), m = { sensors: f.sensors, choice: f.choice }, q = K.suggestPage(f.p, m), wo = `${i} ${f.p.models}`; if (!q) { leer++; continue }
    const l = q.pages[0].tiles, made = K.madeByLua(q), ohneS = [...K.valuesWithoutSensor(q, l.map((t) => t.value), m.sensors, m.choice)].filter((x) => !made.has(x)), rows = Math.max(...K.applyTemplate(f.p, K.templatesFor(f.p.models)[0].id).pages[0].tiles.map((t) => t.y + t.h))
    assert.deepEqual(ohneS, [], wo); assert.ok(l.length, wo); assert.equal(new Set(l.map((t) => t.id)).size, l.length, wo)
    for (const a of l) { assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 24 && a.y + a.h <= rows, `${wo} ${a.value} ausserhalb`); for (const b of l) assert.ok(a === b || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${wo} ${a.value} auf ${b.value}`) }
    assert.deepEqual(K.tooSmall(q, q.pages[0]).map((t) => t.value), [], wo); assert.equal(q.template, null); assert.ok(K.layoutLua(q).startsWith('--'), wo)
    flaeche.push(l.reduce((n, t) => n + t.w * t.h, 0) / (24 * rows))
  }
  assert.ok(leer < 5, leer); assert.ok(flaeche.reduce((a, b) => a + b, 0) / flaeche.length > .8, flaeche.reduce((a, b) => a + b, 0) / flaeche.length)
})
const S = (name, appId, subId, unit) => ({ kind: 'sport', name, unit, appId, physId: 3, band: 0, subId }), REGLER = [S('ESC voltage', 0xb50, 0, 2), S('ESC current', 0xb50, 1, 4)], ZELLEN = S('Cells', 0x300, null, 2)
const bau = (models, equipment, ...v) => v.reduce((q, x) => K.addPreset(q, q.pages.at(-1).id, x).project ?? q, { ...K.newProject('T'), models, equipment })
const kontrolle = (p, sensors, choice = {}) => K.checkBeforeLoad(p, sensors && { sensors, choice }).map((i) => i.kind + (i.block ? '!' : ''))
test('Kontrolle vor dem Laden', () => {
  const p = bau(['electric'], {}, 'cellVoltage', 'current')
  assert.deepEqual(kontrolle(p, null), []); assert.deepEqual(kontrolle(p, []), ['none']); assert.deepEqual(kontrolle(p, REGLER), ['cells!']); assert.deepEqual(kontrolle(p, [...REGLER, ZELLEN]), [])
  const [i] = K.checkBeforeLoad(p, { sensors: REGLER, choice: {} }); assert.deepEqual(i.values, ['cellVoltage']); assert.deepEqual(kontrolle(K.answerCells(p, i, 6), REGLER), []); assert.equal(K.answerCells(p, i, 0), p)
  // Verbrauch allein oder Akku % vom Sensor braucht keine Zellenzahl, der Alarm der Gesamtspannung schon
  assert.deepEqual(kontrolle(bau(['electric'], {}, 'current', 'usedMah'), [...REGLER, S('ESC consumption', 0xb60, 1, 5)]), []); assert.deepEqual(kontrolle(bau(['electric'], {}, 'batteryPct'), [...REGLER, S('Fuel', 0x600, 0, 25)]), []); assert.deepEqual(kontrolle(bau(['electric'], {}, 'packVoltage'), REGLER), ['cells!'])
  // Rotorflight nennt die Zellenzahl selbst und legt den Verbrauch an
  assert.deepEqual(kontrolle(bau(['heli'], { device: '1' }, 'cellVoltage', 'usedMah', 'pidProfile'), REGLER), []); assert.deepEqual(kontrolle(bau(['heli'], {}, 'cellVoltage', 'usedMah'), REGLER), ['cellsHeli']); assert.deepEqual(kontrolle(bau(['heli'], { heliCells: 6 }, 'cellVoltage'), REGLER), []); assert.deepEqual(kontrolle(bau(['heli'], { device: '0' }, 'cellVoltage', 'usedMah'), REGLER), ['cells!', 'sensor'])
  assert.deepEqual(kontrolle(bau(['heli'], {}, 'cellVoltage', 'usedMah'), [...REGLER, ZELLEN]), ['device']); assert.deepEqual(kontrolle(bau(['heli'], { device: '0' }, 'usedMah'), [...REGLER, ZELLEN]), ['sensor']); assert.deepEqual(kontrolle(bau(['heli'], {}, 'current'), [...REGLER, ZELLEN]), [])
  // Ohne eigene Frage nach der Zellenzahl gilt dieselbe Sperre, die Antwort landet an der Kachel
  for (const [art, a] of [[['free'], {}], [['gas'], {}], [['glider'], { gliderKind: '1' }]]) {
    const q = bau(art, a, 'cellVoltage'), l = K.checkBeforeLoad(q, { sensors: REGLER, choice: {} }), z = l.find((x) => x.kind === 'cells'); assert.ok(z?.block, art[0]); const r = K.answerCells(q, z, 4); assert.equal(K.chosenCells(r, 'cellVoltage'), 4, art[0]); assert.ok(!kontrolle(r, REGLER).includes('cells!'), art[0])
  }
  // Xicoy und JetCat kommen vom Lua, der Kraftstoffdruck nicht
  assert.deepEqual(kontrolle(bau(['jet'], {}, 'turbineRpm', 'egt', 'fuelPct'), [S('VFR', 0xf010, 0, 25)]), []); assert.deepEqual(kontrolle(bau(['electric'], {}, 'altitude'), [ZELLEN]), ['sensor'])
  const zwei = [ZELLEN, { ...ZELLEN, physId: 5 }]; assert.deepEqual(kontrolle(p, [...REGLER, ...zwei]), ['several']); assert.deepEqual(kontrolle(p, [...REGLER, ...zwei], { zellen: K.sensorKey(zwei[1]) }), [])
  const aus = K.setAlarm(p, { ...K.alarmRule(p, 'cellVoltage'), warns: [], alarm: null }); assert.deepEqual(kontrolle(aus, [...REGLER, ZELLEN]), ['alarm']); assert.deepEqual(kontrolle(K.resetAlarm(aus, 'cellVoltage'), [...REGLER, ZELLEN]), [])
  assert.deepEqual(kontrolle(bau(['gas'], {}, 'fuelPressure'), [S('Fuel press', 0x5302, null, 51)]).includes('motor'), true)
  // Nur Spannung: das Lua merkt nicht, dass geflogen wird. Mit Strom schon.
  const spannung = S('LiPo', 0x0300, null, 1)
  assert.equal(kontrolle(bau(['electric'], {}, 'cellVoltage'), [spannung]).includes('flight'), true)
  assert.equal(kontrolle(bau(['electric'], {}, 'cellVoltage'), [spannung, S('Current', 0x0200, null, 2)]).includes('flight'), false)
  assert.equal(kontrolle(bau(['glider'], {}, 'cellVoltage'), [spannung]).includes('flight'), false)
  assert.equal(kontrolle(bau(['free'], {}, 'cellVoltage'), [spannung]).includes('flight'), true)
  // Höhensensor da, aber keine Kachel dafür: das Lua sucht ihn nicht
  const hoehe = S('Altitude', 0x0100, null, 9), nurKachel = kontrolle(bau(['electric'], {}, 'cellVoltage'), [spannung, hoehe])
  assert.ok(nurKachel.includes('flightTile') && !nurKachel.includes('flight'))
  assert.ok(!kontrolle(bau(['electric'], {}, 'cellVoltage', 'altitude'), [spannung, hoehe]).some((x) => x.startsWith('flight')))
})
