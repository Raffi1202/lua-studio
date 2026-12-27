// Die Vorschau und das Lua auf der Funke müssen dasselbe zeichnen: zufällige Projekte, jedes Display, beide Sprachen, auch ohne Werte
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as K from '../dist/core/fesm2022/lua-studio-core.mjs'

const LUA = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((p) => p && existsSync(p))
const zufall = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32 }
const farbe = (c) => (c[0] === '#' ? parseInt(c.slice(1), 16) : c.match(/\d+/g).map(Number).reduce((a, b) => a * 256 + b, 0))
const lua = (x) => (x === null || x === undefined ? 'nil' : typeof x === 'string' ? `"${[...Buffer.from(x)].map((b) => '\\' + String(b).padStart(3, '0')).join('')}"` : Array.isArray(x) ? `{${x.map(lua).join(',')}}` : typeof x === 'object' ? `{${Object.entries(x).filter(([, y]) => y !== null && y !== undefined).map(([k, y]) => `[${lua(k)}]=${lua(y)}`).join(',')}}` : String(x))

function zufallsprojekt(seed) {
  const r = zufall(seed), wahl = (l) => l[Math.floor(r() * l.length)], ja = (p) => r() < p
  let p = K.newProject('Test ' + 'Äöm W2'.slice(0, Math.floor(r() * 7))); p = { ...p, models: ja(0.3) ? [wahl(['heli', 'jet', 'glider', 'gas'])] : ['electric'], equipment: { band: wahl(['24', '900', '24+900']), externalModule: wahl(['yes', 'no']), cells: wahl([0, 1, 3, 6, 8, 12]), cylinders: wahl(['1', '2', '5']) } }
  if (ja(0.5)) p = K.setScreen(p, { size: 'compact' }); if (ja(0.5)) p = K.showPhase(p, true)
  if (ja(0.3)) p = K.setBarSpan(p, 'alarm', { x: Math.floor(r() * 12), w: 12 }); if (ja(0.3)) p = K.setPhaseText(p, wahl([0.5, 1.5, 2]))
  if (ja(0.5)) p = { ...p, colors: wahl(K.COLOR_SETS).colors }
  const werte = K.VALUES
  p = { ...p, header: [0, 1, 2, 3].map(() => (ja(0.2) ? null : { source: wahl(['name', 'clock', 'page', ...werte.map((v) => v.id)]), ...(ja(0.3) ? { title: 'Eigen' } : {}), ...(ja(0.2) ? { hideTitle: true } : {}) })).map((f) => f && (K.canBar(f.source) && ja(0.4) ? { ...f, bar: true } : f)) }
  let s = p.pages[0].id
  for (let i = 0; i < 9; i++) {
    const v = wahl(werte), view = wahl(K.viewsFor(v)), a = K.addTile(p, s, v.id, view); p = a.project; s = a.pageId
    if (ja(0.3)) p = K.setTitle(p, s, a.tileId, false); if (ja(0.2)) p = K.setTitleText(p, s, a.tileId, 'Mein Titel ß')
    for (const m of K.STATS) if (K.hasStats(v.id, view) && ja(0.4)) p = K.toggleStat(p, s, a.tileId, m)
    if (K.hasColor(view) && ja(0.3)) p = K.setTileColor(p, s, a.tileId, '#5cb8ff'); if (ja(0.2)) p = K.setMark(p, s, a.tileId, false)
    for (const was of ['titleAlign', 'valueAlign']) if (ja(0.4)) p = K.setAlign(p, s, a.tileId, was, wahl(K.ALIGNS))
    for (const t of K.tileParts(p, v.id, view)) if (ja(0.3)) p = K.togglePart(p, s, a.tileId, t)
    if (view === 'link') for (const id of ['main', ...K.partsOf(p, v.id, view).filter((x) => !x.startsWith('rssi'))]) if (ja(0.4)) p = K.setRow(p, s, a.tileId, id, wahl([{ hide: true }, { name: 'Band' }, { color: '#ff00ff' }, { side: wahl(['none', 'min', 'max', 'avg']) }]))
    if (view === 'list' && ja(0.6)) p = K.setCols(p, s, a.tileId, Array.from({ length: 1 + Math.floor(r() * 10) }, () => { const c = wahl(['date', 'clock', ...werte.filter((x) => K.colStats(x.id).length).map((x) => x.id)]); return { value: c, stat: wahl(K.colStats(c)), ...(ja(0.2) ? { name: 'Eigener ß' } : {}) } }))
    if (K.limitsOf(v, p.models) && ja(0.5)) { const [lo, hi] = K.rangeOf(v, p.models), below = ja(0.5), at = (q) => Math.round((lo + (hi - lo) * q) * 100) / 100, st = (q) => ({ at: at(q), show: ja(0.8), sound: true, speech: true, vibration: false, ...(ja(0.3) ? { color: '#ffee00' } : {}) }); p = K.setAlarm(p, { value: v.id, below, warns: [st(0.5), ...(ja(0.5) ? [st(0.4)] : [])], alarm: ja(0.7) ? st(below ? 0.2 : 0.8) : null }) }
    // Grösse ändern, soweit Platz ist
    const t = p.pages.find((x) => x.id === s).tiles.find((x) => x.id === a.tileId); for (let n = 0; n < 3; n++) p = K.placeTile(p, s, a.tileId, { ...t, w: t.w + Math.floor(r() * 7) - 3, h: t.h + Math.floor(r() * 5) - 2 })
  }
  return K.readProject(JSON.parse(JSON.stringify(p))).project
}
function bausteine(items) {
  return items.flatMap((i) => (i.t === 'rect' ? (i.opacity ? [] : [['rect', i.x, i.y, i.w, i.h, i.r, farbe(i.fill)]]) : i.t === 'text' ? [['text', i.x, i.y, i.text, i.font, farbe(i.fill), { start: 0, middle: 1, end: 2 }[i.anchor], i.width]] : i.t === 'arc' ? [['arc', i.x, i.y, i.r, i.from, i.to, farbe(i.stroke), i.width]] : i.t === 'line' ? [['line', i.points.flat(), farbe(i.stroke), i.width]] : []))
}
const gleich = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.01 : Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => gleich(x, b[i])) : a === b)

test('Funke und Vorschau zeichnen dasselbe', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const ordner = mkdtempSync(join(tmpdir(), 'lb-')), zahl = Number(process.env.FAELLE ?? 60)
  try {
    writeFileSync(join(ordner, 'schrift.lua'), 'return ' + lua(Object.fromEntries(['X18RS', 'X20RS', 'X14', 'X18'].map((n) => [n, K.fontsOf(n).map((f) => ({ h: f.h, w: Object.fromEntries([...K.FONT_CHARS].map((c, i) => [c, f.w[i]])) }))]))))
    const faelle = [], soll = []
    for (let n = 1; n <= zahl; n++) {
      const S = Number(process.env.AB ?? 0), p = zufallsprojekt((n + S) * 7919), r = zufall(n + S), datei = `l${n}.lua`; writeFileSync(join(ordner, datei), K.layoutLua(p))
      const d = K.DISPLAYS.filter((x) => x[p.screen?.size ?? 'normal'])[n % 4 === 3 && p.screen?.size === 'compact' ? 0 : n % (p.screen?.size === 'compact' ? 4 : 5)], [w, h] = d[p.screen?.size ?? 'normal'], L = K.screenLayout(K.screenOf(p), [w, h], K.fontsOf(d.fonts)), de = r() < 0.5, language = de ? 'de' : 'en'
      const rund = (x) => Math.round(x * 1000) / 1000 + 0.0001234, live = {}
      const ids = new Set([...p.pages.flatMap((s) => s.tiles.flatMap((t) => [t.value, ...K.partsOf(p, t.value, t.view)])), ...K.headerOf(p).flatMap((f) => (f ? [f.source] : []))])
      for (const id of ids) { const v0 = K.valueDef(id); if (!v0 || r() < 0.12) continue
        const v = K.withPhases(K.forModels(v0, p.models), p), [lo, hi] = K.rangeOf(v, p.models), x = v.states ? v.states[Math.floor(r() * v.states.length)].value : Math.max(/^(rssi|signal2?Db)/.test(id) ? 0 : -1e9, rund(lo + (hi - lo) * (r() * 1.2 - 0.1))), m = r() < 0.2 ? {} : { min: rund(lo), max: rund(hi), avg: rund((lo + hi) / 2) }
        live[id] = { x, m, liste: /^cylinder/.test(id) ? Array.from({ length: Number(p.equipment.cylinders ?? 2) }, () => rund(80 + r() * 100)) : /voltage/i.test(id) ? Array.from({ length: Math.floor(r() * 9) }, () => rund(3.2 + r())) : [], verlauf: Array.from({ length: Math.floor(r() * 45) }, () => rund(lo + (hi - lo) * r())) } }
      const colors = K.colorsOf(p), regel = (id) => K.alarmRule(p, id), phasen = K.phasesOf(p, language), meldung = r() < 0.6 ? { t: 'Zelle  3,31 V', c: farbe(r() < 0.5 ? colors.warn : colors.alarm) } : null, phase = phasen[Math.floor(r() * phasen.length)].name
      const basis = { layout: datei, fonts: d.fonts, w, h, de, live, name: 'Mein Modell W' }
      faelle.push({ ...basis, seite: 0, phase, meldung }); soll.push([`${n} Leisten ${d.id}`, bausteine(K.drawBars(L, { title: 'Mein Modell W', language, colors, fields: K.headerOf(p), models: p.models, equipment: p.equipment, page: 1, pages: p.pages.length, phases: phasen, rule: regel, live: (id) => live[id]?.x ?? null, now: { phase, alarm: meldung && { text: meldung.t, level: 'warn', color: '#' + meldung.c.toString(16).padStart(6, '0') } } }))])
      p.pages.forEach((s, si) => s.tiles.forEach((t, ti) => {
        const v = K.forProject(K.valueDef(t.value), p), b = K.boxOf(L, t), q = live[t.value], cols = K.flightCols(p, t.cols), flights = t.view === 'list' && n % 3 ? K.sampleFlights(p, cols, (n * 7) % 30).map((e) => ({ ...e, v: e.v.map((x, k) => { const c = cols.findIndex((q) => q.value === cols[k].value && q.stat === cols[k].stat); return c === n % 7 ? null : typeof x === 'number' ? rund(e.v[c]) : x }) })) : []
        const liste = t.view === 'list' ? { fluege: flights.map((e) => ({ n: e.n, ...Object.fromEntries(cols.map((c, k) => [`${c.value}.${c.stat}`, e.v[k]])) })) } : undefined
        const shown = flights.length ? { from: n % 4 ? 0 : Math.min(3, flights.length - 1), pick: flights[n % flights.length].n, running: n % 2 ? flights[0].n : undefined } : {}
        if (liste) Object.assign(liste, { oben: shown.from ?? 0, wahl: flights.length ? (n % flights.length) + 1 : undefined, laeuft: shown.running ? 1 : undefined })
        faelle.push({ ...basis, seite: si + 1, kachel: ti + 1, liste })
        soll.push([`${n} ${t.value} ${t.view} ${d.id} ${JSON.stringify(t)}`, [['box', b.x, b.y, b.w, b.h], ...bausteine(K.drawTile({ value: v, view: t.view, w: b.w - 6, h: b.h - 6, x: q?.x ?? null, models: p.models, rule: regel(t.value), language, cylinders: K.cylinderCount(p), cells: K.cellCount(p, v.id), slots: K.cellSlots(p, v.id), scale: K.cellScale(p, v.id), list: q?.liste ?? [], history: q?.verlauf ?? [], measured: q?.m ?? {}, fonts: L.fonts, colors, color: t.color, titleAlign: t.titleAlign, valueAlign: t.valueAlign, off: t.off, cols: t.cols, flights, shown, back: si > 0, rows: t.rows, title: t.title, hideTitle: t.hideTitle, hideMark: t.hideMark || p.hideMarks, stats: t.stats,
          parts: K.partsOf(p, t.value, t.view).map((id) => ({ id, x: live[id]?.x ?? null, measured: live[id]?.m ?? {}, rule: regel(id) })) }))]])
      }))
    }
    writeFileSync(join(ordner, 'faelle.lua'), 'return {\n' + faelle.map((f) => lua(f)).join(',\n') + '\n}')
    execFileSync(LUA, [fileURLToPath(new URL('./lua/gleichheit.lua', import.meta.url)), fileURLToPath(new URL('../lua/luabuild', import.meta.url)), ordner], { stdio: ['ignore', 'inherit', 'inherit'] })
    const ist = readFileSync(join(ordner, 'lua.jsonl'), 'utf8').trim().split('\n').map((z) => JSON.parse(z))
    assert.equal(ist.length, soll.length); let fehler = 0; const zeigen = []
    soll.forEach(([wo, s], i) => { if (gleich(s, ist[i])) return; fehler++; const k = s.findIndex((x, j) => !gleich(x, ist[i][j])); if (zeigen.length < 12) zeigen.push(`${wo}\n   soll ${JSON.stringify(s[k])?.slice(0, 300)}\n   ist  ${JSON.stringify(ist[i][k])?.slice(0, 300)}  (${s.length}/${ist[i].length})`) })
    assert.equal(fehler, 0, `${fehler} von ${soll.length} verschieden:\n` + zeigen.join('\n'))
    assert.ok(soll.length > zahl * 5)
  } finally { rmSync(ordner, { recursive: true, force: true }) }
})

test('Messwerte und Alarme der Funke', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  assert.equal(execFileSync(LUA, [fileURLToPath(new URL('./lua/laufzeit.lua', import.meta.url)), fileURLToPath(new URL('../lua/luabuild', import.meta.url))], { encoding: 'utf8' }).trim(), 'gut')
})

test('Turbine der Funke: Suche, Rahmen, Ausfall', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  assert.equal(execFileSync(LUA, [fileURLToPath(new URL('./lua/turbine.lua', import.meta.url)), fileURLToPath(new URL('../lua/luabuild', import.meta.url))], { encoding: 'utf8' }).trim(), 'gut')
})

test('Flüge der Funke: aufzeichnen, löschen, Verbrauch und Tank zurücksetzen', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  assert.equal(execFileSync(LUA, [fileURLToPath(new URL('./lua/fluege.lua', import.meta.url)), fileURLToPath(new URL('../lua/luabuild', import.meta.url))], { encoding: 'utf8' }).trim(), 'gut')
  assert.equal(execFileSync(LUA, [fileURLToPath(new URL('./lua/fluege2.lua', import.meta.url)), fileURLToPath(new URL('../lua/luabuild', import.meta.url))], { encoding: 'utf8' }).trim(), 'gut')
})
/** Layout mit diesen Werten als Text für die Funke */
function funkeLayout(models, values, equipment = {}) {
  let p = { ...K.newProject('T'), models, equipment }
  for (const v of values) { const r = K.addPreset(p, p.pages[p.pages.length - 1].id, v); p = r.project ?? r }
  return K.layoutLua(p)
}
function listenLayout(mehr = []) {
  const p = K.addTile({ ...K.newProject('T'), models: ['electric'] }, null, 'flights', 'list').project
  return K.layoutLua(['usedMah', 'current', 'flightTime', ...mehr].reduce((q, v) => { const r = K.addPreset(q, q.pages.at(-1).id, v); return r.project ?? r }, p))
}
const LUABUILD = fileURLToPath(new URL('../lua/luabuild', import.meta.url))
const funke = (name, ...mehr) => execFileSync(LUA, [fileURLToPath(new URL(`./lua/${name}.lua`, import.meta.url)), fileURLToPath(new URL('../lua/luabuild', import.meta.url)), ...mehr], { encoding: 'utf8' }).trim()
test('Werte von Flugreglern, die Ethos nicht als Sensor anlegt: das Lua legt sie an, je nach gewähltem Gerät; Unbekanntes wird notiert', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  assert.equal(funke('geraet', funkeLayout(['heli'], ['usedMah', 'pidProfile', 'rateProfile', 'batteryPct', 'cellVoltage', 'governor'], { device: '1' }), funkeLayout(['electric'], ['current', 'usedMah']), funkeLayout(['electric'], ['usedMah', 'satellites'], { device: '3' }), funkeLayout(['heli'], ['usedMah', 'pidProfile', 'rateProfile', 'batteryPct', 'cellVoltage', 'governor']), funkeLayout(['jet'], ['turbineRpm', 'fuelMl', 'turbineState'])), 'gut')
})
test('Turbinen-Sensoren entstehen von selbst, fehlende Sensoren werden laufend gesucht', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const jet = (e) => funkeLayout(['jet'], ['turbineRpm', 'egt', 'fuelPct', 'ecuBattery', 'turbineState'], e)
  assert.equal(funke('anlegen', jet({}), funkeLayout(['electric'], ['rpm', 'current', 'packVoltage']), jet({ turbine: 'maker:2' }), jet({ turbine: 'maker:1' })), 'gut')
})
/** Alle Werte einer Modellart auf ihren fertigen Kacheln */
const alleWerte = (m) => K.VALUES.filter((v) => v.models.includes(m)).map((v) => v.id).concat(m === 'heli' ? [] : ['flights'])
for (const [fall, m, ausr] of [['segler', 'glider', {}], ['esegler', 'glider', { gliderKind: '2' }], ['dlg', 'dlg', { task: '2' }], ['gas', 'gas', { gasTank: 1000 }], ['heli', 'heli', {}]])
  test(`Ganze Flüge auf der Funke: ${fall}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('modelle', funkeLayout([m], alleWerte(m), ausr), fall), 'gut') })
for (const [m, ausr] of [['electric', { batteries: '2', capacity: 5000 }], ['heli', {}], ['jet', {}], ['glider', { gliderKind: '2' }], ['dlg', {}], ['gas', { gasTank: 1000, cylinders: '5' }]])
  test(`Jede fertige Kachel bekommt auf der Funke einen Wert: ${m}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('modelle', funkeLayout([m], alleWerte(m), ausr), 'alles'), 'gut') })
for (const [fall, models, values, ausr] of [
  ['elektro', ['electric'], ['flightTime', 'flights', 'current', 'usedMah', 'packVoltage'], { capacity: 2000, cells: '6' }],
  ['segler', ['glider'], ['flightTime', 'flights', 'altitude', 'altitudeMax'], {}], ['turbine', ['jet'], ['flightTime', 'flights', 'engineTime', 'turbineState', 'turbineRpm'], {}],
  ['wurf', ['dlg'], ['flightTime', 'flights', 'launches'], {}], ['uhr', ['electric'], ['stopwatch'], {}],
  ['akku', ['electric'], ['flightTime', 'flights', 'current', 'usedMah', 'packVoltage', 'batteryPct'], { capacity: 2000, cells: '6' }],
  ['esegler', ['glider'], ['flightTime', 'flights', 'altitude', 'altitudeMax', 'releaseHeight', 'engineTime', 'batteryPct', 'usedMah'], { gliderKind: '2', capacity: 2000, cells: '6' }],
]) test(`Aufzeichnung per Schalter und Stoppuhr: ${fall}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  assert.equal(funke('aufzeichnung', fall === 'elektro' ? listenLayout(['flights', 'packVoltage']) : funkeLayout(models, values, ausr), fall), 'gut')
  if (fall === 'elektro') assert.equal(funke('aufzeichnung', funkeLayout(models, values, ausr), 'ohneliste'), 'gut')
})
const GPS_WERTE = ['distance', 'trip', 'position', 'course', 'satellites', 'flightTime', 'flights', 'current']
for (const fall of ['normal', 'frueh', 'neustart', 'ausfall', 'zwei', 'loeschen', 'trip', 'ohnesat', 'schalter', 'hoehe', 'warm', 'sprung', 'flug', 'tiefer', 'hang', 'paket', 'gpshoehe', 'akkuschalter', 'ohne']) test(`GPS auf der Funke: ${fall}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const p = K.addTile({ ...K.newProject('T'), models: [fall === 'hang' ? 'glider' : 'electric'] }, null, 'flights', 'list').project
  const q = (fall === 'ohne' ? ['current', 'flightTime'] : ['gpshoehe', 'tiefer', 'hang'].includes(fall) ? [...GPS_WERTE, 'altitude'] : GPS_WERTE).reduce((q, v) => { const r = K.addPreset(q, q.pages.at(-1).id, v); return r.project ?? r }, p)
  const text = K.layoutLua({ ...q, pages: q.pages.map((s) => ({ ...s, tiles: s.tiles.map((t) => (t.view === 'list' && fall !== 'ohne' ? { ...t, cols: [{ value: 'flightTime', stat: 'last' }, { value: 'distance', stat: 'max' }, { value: 'trip', stat: 'last' }] } : t)) })) })
  assert.equal(funke('gps', text, fall), 'gut')
})
/** Flugliste mit bestimmten Spalten */
function spaltenLayout(models, equipment, cols, mehr = []) {
  const p = K.addTile({ ...K.newProject('T'), models, equipment }, null, 'flights', 'list').project
  const q = mehr.reduce((q, v) => { const r = K.addPreset(q, q.pages.at(-1).id, v); return r.project ?? r }, p)
  return K.layoutLua({ ...q, pages: q.pages.map((s) => ({ ...s, tiles: s.tiles.map((t) => (t.view === 'list' ? { ...t, cols } : t)) })) })
}
test('Flugliste: Kraftstoff steht nach «Aus», Stoppuhr als Spalte', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  assert.equal(funke('aufzeichnung', spaltenLayout(['gas'], { gasTank: 1000 }, [{ value: 'fuelUsed', stat: 'last' }, { value: 'engineTime', stat: 'last' }], ['engineTime', 'flightTime']), 'gasliste'), 'gut')
  assert.equal(funke('aufzeichnung', spaltenLayout(['electric'], {}, [{ value: 'stopwatch', stat: 'last' }], ['stopwatch', 'current', 'flightTime']), 'uhrliste'), 'gut')
})
test('Ganze Flüge auf der Funke: Segler mit Turbine', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  assert.equal(funke('modelle', funkeLayout(['glider', 'jet'], ['altitude', 'releaseHeight', 'thermalGain', 'altitudeMax', 'engineTime', 'flightTime', 'flights', 'fuelPct', 'turbineState', 'turbineRpm', 'egt']), 'turbosegler'), 'gut')
})
test('Ganze Flüge auf der Funke: Segler mit FES und Turbine, das Studio setzt den Motor selbst', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const models = ['glider', 'electric', 'jet'], { equipment } = models.reduce((p, m) => K.toggleModel(p, m), { ...K.newProject('T'), models: [] })
  assert.equal(equipment.gliderKind, '2')
  assert.equal(funke('modelle', funkeLayout(models, ['altitude', 'releaseHeight', 'thermalGain', 'altitudeMax', 'engineTime', 'flightTime', 'flights', 'fuelPct', 'turbineState', 'turbineRpm', 'turbineRuns', 'motorState', 'current', 'usedMah', 'cellVoltage'], equipment), 'fes'), 'gut')
})
for (const [fall, models, values, ausr] of [
  ['turbinenheli', ['heli', 'jet'], ['rpm', 'governor', 'turbineState', 'turbineRpm', 'egt', 'fuelPct', 'engineTime', 'flightTime', 'flights', 'turbineRuns', 'rxBattery', 'altitude'], { jetTank: 5000 }],
  ['benzinheli', ['heli', 'gas'], ['headSpeed', 'rpm', 'governor', 'engineState', 'cylinder1', 'cylinderMax', 'fuelPct', 'fuelFlow', 'engineTime', 'flightTime', 'flights', 'rxBattery'], { gasTank: 1000, cylinders: '2' }],
  ['motorsegler', ['glider', 'gas'], ['altitude', 'releaseHeight', 'thermalGain', 'altitudeMax', 'engineState', 'rpm', 'fuelPct', 'cylinderMax', 'engineTime', 'flightTime', 'flights'], { gasTank: 1000, cylinders: '2', gliderKind: '2' }],
  ['electricturbine', ['electric', 'jet'], ['motorState', 'current', 'usedMah', 'rpm', 'batteryPct', 'packVoltage', 'turbineState', 'turbineRpm', 'fuelPct', 'engineTime', 'flightTime', 'flights', 'turbineRuns'], { jetTank: 3000, cells: '6', capacity: 4000 }],
  ['hybrid', ['electric', 'gas'], ['motorState', 'current', 'usedMah', 'rpm', 'batteryPct', 'packVoltage', 'engineState', 'cylinderMax', 'fuelPct', 'engineTime', 'flightTime', 'flights'], { gasTank: 1000, cylinders: '2', cells: '6', capacity: 4000 }],
  ['f5k', ['dlg', 'electric'], ['launchHeight', 'launches', 'launchBest', 'thermalGain', 'altitudeMax', 'motorState', 'current', 'usedMah', 'packVoltage', 'flightTime', 'flights', 'workingTime'], { cells: '6', capacity: 4000 }],
]) test(`Kombination auf der Funke: ${fall}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const known = values.filter((v) => K.valueDef(v))
  if (process.env.PROBE && known.length !== values.length) console.log(fall, 'unbekannt', values.filter((v) => !known.includes(v)))
  const aus = funke('kombi', funkeLayout(models, known, ausr), fall)
  if (process.env.PROBE) console.log(aus)
  assert.ok(aus.endsWith('gut'), aus)
})
{
  const E = (v = []) => funkeLayout(['electric'], ['current', 'packVoltage', ...v]), F = ['engineTime', 'flightTime', 'flights']
  const mitListe = (models, values, equipment = {}) => { let p = { ...K.newProject('T'), models, equipment }; for (const v of values) p = K.addPreset(p, p.pages.at(-1).id, v).project; return K.layoutLua({ ...p, pages: p.pages.map((s) => ({ ...s, tiles: s.tiles.map((t) => (t.value === 'flights' ? { ...t, view: 'list', cols: [{ value: 'date', stat: 'last' }, { value: 'engineTime', stat: 'last' }, { value: 'flightTime', stat: 'last' }] } : t)) })) }) }
  for (const [fall, a, b] of [['spaet', E()], ['neustart', E()], ['zwei', E(), E(['usedMah'])],
    ['teiler', funkeLayout(['heli'], ['rpm', 'governor']), funkeLayout(['heli', 'gas'], ['rpm', 'headSpeed', 'engineState'], { gasTank: 1000 })],
    ['hybrid', mitListe(['electric', 'gas'], ['current', 'engineState', 'fuelPct', ...F], { gasTank: 1000 })], ['electricturbine', mitListe(['electric', 'jet'], ['current', 'turbineState', 'turbineRpm', ...F])],
    ['durchhybrid', mitListe(['electric', 'gas'], ['current', 'engineState', ...F], { gasTank: 1000 })], ['durchturbine', mitListe(['electric', 'jet'], ['current', 'turbineState', ...F])],
    ['rollhybrid', mitListe(['electric', 'gas'], ['current', 'engineState', ...F], { gasTank: 1000 })], ['rollturbine', mitListe(['electric', 'jet'], ['current', 'turbineState', ...F])],
    ['ersthybrid', mitListe(['electric', 'gas'], ['current', 'engineState', ...F], { gasTank: 1000 })], ['erstturbine', mitListe(['electric', 'jet'], ['current', 'turbineState', ...F])],
    ['ersthybrid', mitListe(['electric', 'gas'], ['current', 'engineState', ...F], { gasTank: 1000 }), 'halt'], ['erstturbine', mitListe(['electric', 'jet'], ['current', 'turbineState', ...F]), 'halt'],
    ['tausch', funkeLayout(['gas'], ['cylinder1', 'cylinder2', 'rpm', 'fuelPct'], { gasTank: 1000, cylinders: '2' })],
    ['segler', mitListe(['glider', 'jet'], ['altitude', 'turbineState', 'turbineRpm', ...F])], ['jet', funkeLayout(['jet'], ['turbineState', 'turbineRpm', 'throttle', ...F])]])
    test(`Sensoren kommen zurück, Flüge mit mehreren Antrieben: ${fall}${b === 'halt' ? ' mit Halt' : ''}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('rueckkehr', a, fall, ...(b ? [b] : [])), 'gut') })
}
test('Sensorspeicher der Funke: höchstens 51 Einträge, alte Formate lesbar', { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('speicher'), 'gut') })

test('Ausrüstungsfragen wirken auf der Funke: zweiter Akku, Vergaser, Flugphasen, Poker', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const akku = (type) => funke('fragen', 'akku2', funkeLayout(['electric'], ['batteryPct', 'battery2Pct'], { batteries: '2', battery2Type: type })).split(' ').map(Number)
  const [a, gleich] = akku('1'), [b, ion] = akku('4'); assert.equal(a, gleich); assert.equal(a, b); assert.ok(ion > a + 10, `${ion} ${a}`)
  const gas = (engineKind, ...phys) => funke('fragen', 'vergaser', funkeLayout(['gas'], ['cylinderMax', 'ecuBattery', 'rpm'], { engineKind }), ...phys)
  assert.equal(gas('ecu', '13'), 'ecu zwei'); assert.equal(gas('ecu'), 'ecu eins'); assert.equal(gas('carb'), '- zwei')
  const dlg = (equipment, phases) => { const p = { ...K.newProject('T'), models: ['dlg'], equipment, ...(phases ? { phases } : {}) }; return K.layoutLua(['flightTime', 'launches', 'launchHeight', 'workingTime'].reduce((q, v) => K.addPreset(q, q.pages.at(-1).id, v).project, p)) }
  const phasen = [{ name: 'Speed' }, { name: 'Landung', voice: 2 }, { name: 'Start', voice: 8 }]
  assert.equal(funke('fragen', 'phasen', dlg({}, phasen)), 'gut'); assert.equal(funke('fragen', 'phasen', dlg({ phaseCall: 'no' }, phasen), 'aus'), 'gut')
  // Auswahl am PC und Liste auf der Funke: gleiche Nummern, jede Ansage liegt in beiden Sprachen vor und findet sich über ihren eigenen Namen
  const ansagen = readFileSync(join(LUABUILD, 'alarm.lua'), 'utf8').match(/local PHASEN = [^]*?\n-- /)[0].match(/\{ "phase_\w+"|\{\}/g).map((x) => x.match(/phase_\w+/)?.[0])
  assert.equal(ansagen.length, K.PHASE_VOICES.length - 1); assert.equal(ansagen[7], undefined); assert.equal(new Set(ansagen).size, ansagen.length)
  for (const a of ansagen) if (a) for (const s of ['de', 'en']) assert.ok(existsSync(join(LUABUILD, 'audio', s, a + '.wav')), `${s} ${a}`)
  assert.deepEqual(K.PHASE_VOICE_CHOICES.flatMap((g) => g.voices.map((v) => v.id)), K.PHASE_VOICES.map((_, i) => i)); for (const v of K.PHASE_VOICE_CHOICES.flatMap((g) => g.voices)) assert.equal(v.name, K.PHASE_VOICES[v.id])
  const namen = ansagen.flatMap((a, i) => (a ? [K.PHASE_VOICES[i + 1].de, `${K.PHASE_VOICES[i + 1].en} 2`.replace(/(\d) 2$/, '$1')].map((n) => `${n}=${a}`) : []))
  const worte = { Landeklappen: 'landeklappen', 'Start-Klappen': 'startklappen', 'THERMIK_LINKS': 'thermik_links', Thermik2: 'thermik', Krähe: 'butterfly', RÜCKENFLUG: 'ruecken', F3D: null, 'Seite 3D': '3d', 'Idle-Up 2': 'drehzahl2', 'Motor AUS': 'motor_aus', 'Speed Motor': 'speed', Hang: 'hang', Change: null, Kreisel: null, Windenstart: 'winde', Handstart: 'handstart', Autorotation: 'autorotation', Auto: 'automatik',
    'Power Off': 'motor_aus', 'Ohne Motor': 'motor_aus', MotorAus: 'motor_aus', 'Butterfly aus': null, 'Klappen off': null, 'Thermik Motor aus': 'thermik', 'Take off': 'start', 'Take-off flaps': 'startklappen',
    'Landung Motor': 'landung', 'Landing Wind': 'landung', 'Landung mit Klappen': 'landung', 'Slope Landing': 'landung', 'Auto Land': 'landung', 'Thermik Normal': 'thermik', 'Engine Start': 'start', 'Speed Wind': 'speed', 'Butterfly Landung': 'landung', 'Landeanflug Klappen': 'anflug',
    Rückenwind: null, Triangle: null, Transport: null, Bremsklappen: 'bremse', 'Auto Rotation': 'autorotation', Hold: 'gas_halten', 'Heading Hold': null, 'TH Hold': 'gas_halten', PosHold: 'position', 'Winch Start': 'winde', 'Gummi Start': 'gummi', 'Hand Start': 'handstart', Drehzahl1: 'drehzahl1', Überlandflug: 'strecke', Kraehe: 'butterfly', Woelbklappen: 'woelbung',
    'Thermik aus': null, 'Speed off': null, 'Kein Start': null, 'Without launch': null, 'No flaps landing': 'landung', 'Klappen aus Landung': 'landung', 'Landing Gear off': null, 'Speed Brake off': null, 'Kein Winch Launch': null, 'No hand launch': null, 'Thermik links aus': null, 'Keine Reise': null, 'Launch Mode Off': null, 'Start ausgeschaltet': null, 'Klappen deaktiviert': null, 'Not-Landung': 'landung', 'Motor ausgeschaltet': 'motor_aus', 'Engine Kill': 'motor_aus',
    'Motor ausgefahren': 'motor', 'Motor eingefahren': null, 'No Flaps': null, 'Without brakes': null, 'Klappen (aus)': null, 'Motor/aus': 'motor_aus', 'Motor Stopp': 'motor_aus', 'Engine Cut': 'motor_aus', 'No Power': 'motor_aus', Instabil: null, 'No flaps landing': 'landung',
    'Landung Fahrwerk': 'landung', 'Landing Gear': 'fahrwerk', 'Schlepp Landung': 'landung', Schleppstart: 'schlepp', 'Winde Landung': 'landung', 'Fast Landing': 'landung', Fast: 'speed', 'Zoom Speed': 'zoom', Flugreise: 'strecke', 'Drehzahl 12': null, Trennen: null, Einsteiger: null, Tower: null, 'Low Level': null, 'Slow Speed': 'langsam', Speedbrake: 'bremse' }
  assert.equal(funke('fragen', 'phasenworte', dlg({}, [{ name: 'X' }]), [...namen, ...Object.entries(worte).map(([n, a]) => `${n}=${a ? 'phase_' + a : 'flugphase 7'}`)].join('\n')), 'gut')
  // eigene Wahl mit einer neuen Nummer gilt vor dem Namen
  assert.equal(funke('fragen', 'phasenworte', dlg({}, [{ name: 'Speed', voice: 18 }]), `Speed=${ansagen[17]}`), 'gut')
  // Bei jeder Modellart, gemischt und ohne; ein Layout vor 0.5.6 nennt die Ansage noch nicht
  for (const models of [...K.MODEL_TYPES.map((m) => [m.id]), [], ['glider', 'jet']]) {
    const lua = (equipment) => { const p = { ...K.newProject('T'), models, equipment, phases: phasen }; return K.layoutLua(K.addPreset(p, p.pages[0].id, 'flightTime').project) }, an = lua({}), name = models.join('+') || 'ohne'
    assert.equal(funke('fragen', 'phasen', an), 'gut', name); assert.equal(funke('fragen', 'phasen', lua({ phaseCall: 'no' }), 'aus'), 'gut', name); assert.equal(funke('fragen', 'phasenmenue', an), 'gut', name)
    if (models[0] === 'dlg') { // die Wahl stand in dlg.phases, die Frage war schon im Menü
      const frueher = (l) => l.replace(/,?phases=(true|false)(?=[,}])/, (x) => { wahl = x.includes('true'); return '' }).replace(/dlg=\{/, () => (wahl ? 'dlg={phases=true,' : 'dlg={')).replace('e={phases=false}', 'e={dlg={phases=false}}').replace('e={phases=true}', 'e={dlg={phases=true}}'); let wahl
      assert.equal(funke('fragen', 'phasenmenue', frueher(an)), 'gut', 'früherer Wurfgleiter'); assert.equal(funke('fragen', 'phasen', frueher(lua({ phaseCall: 'no' })), 'aus'), 'gut', 'früherer Wurfgleiter, nein'); continue
    }
    const alt = an.replace(/,?phases=true/, '').replace(/\nmenu=.*/, ''); assert.ok(!alt.includes('phaseCall') && !alt.includes('phases=true'), name); assert.equal(funke('fragen', 'phasenmenue', alt), 'gut', `${name}, altes Layout`)
  }
  // «Alles frei» mit der Vorlage eines Wurfgleiters: dlg ohne phases und ohne Frage
  const frei = K.layoutLua({ ...K.applyTemplate({ ...K.newProject('T'), models: ['free'], equipment: {} }, 'dlg-training'), phases: phasen }).replace(/,?phases=true/, '').replace(/\nmenu=.*/, '')
  assert.ok(frei.includes('dlg={') && !frei.includes('phaseCall') && !frei.includes('phases=true')); assert.equal(funke('fragen', 'phasenmenue', frei), 'gut')
  assert.equal(funke('fragen', 'poker', dlg({ task: '7', pokerTarget: 30, launchDetection: '2', landingDetection: '2' })), 'gut')
})

for (const [fall, m, values, ausr] of [
  ['zylinder', ['gas'], ['cylinderMax', 'rpm'], { cylinders: '3' }], ['uhr', ['dlg'], ['workingTime'], { task: '2' }], ['sprit', ['gas'], ['fuelUsed', 'fuelPct', 'flights', 'rpm'], { gasTank: 1000 }],
  ['suche', ['dlg'], ['launches', 'workingTime', 'flightTime'], {}], ['drehzahl', ['gas'], ['engineState', 'timeLeft', 'engineTime'], {}], ['empfang', ['electric'], ['signalPct', 'signalDb'], {}],
  ['esegler', ['glider'], ['engineTime', 'flightTime', 'flights'], { gliderKind: '2' }], ['weiter', ['glider'], ['altitudeMax', 'flightTime', 'releaseHeight'], {}], ['wurf', ['dlg'], ['launchHeight', 'launches'], {}],
  ['mix', ['glider', 'gas'], ['engineTime', 'flightTime', 'altitudeMax'], {}], ['profile', ['heli', 'gas'], ['pidProfile', 'rpm'], {}],
  ['wechsel', ['electric'], ['altitudeMax', 'current', 'flightTime'], {}], ['probelauf', ['glider'], ['altitudeMax', 'engineTime', 'flightTime'], { gliderKind: '2' }], ['fluss', ['gas'], ['fuelUsed', 'rpm'], { gasTank: 1000 }],
  ['pause', ['dlg'], ['flightTime', 'workingTime'], { task: '7', pokerTarget: 30, launchDetection: '2', landingDetection: '2' }], ['zwei', ['glider'], ['flightTime', 'altitudeMax'], {}], ['sd', ['glider'], ['flightTime', 'altitudeMax'], {}],
  ['neustart', ['glider'], ['flightTime', 'altitudeMax', 'engineTime'], { gliderKind: '2' }], ['vorlauf', ['glider'], ['flightTime', 'altitudeMax', 'current', 'energy'], { gliderKind: '2' }], ['schnell', ['electric'], ['altitudeMax', 'current', 'usedMah'], {}],
  ['anker', ['electric'], ['batteryPct', 'usedMah', 'energy', 'flightTime'], {}], ['gps', ['electric'], ['altitude'], {}], ['stumm', ['gas'], ['fuelPct', 'rpm'], { gasTank: 1000 }], ['stumm2', ['glider'], ['thermalGain', 'altitudeMax', 'flightTime'], {}],
  ['neuwidget', ['electric'], ['batteryPct', 'signalPct'], {}], ['zweilayouts', ['electric'], ['batteryPct', 'signalPct'], {}], ['leer', ['gas'], ['fuelPct', 'rpm'], { gasTank: 1000 }],
  ['erstmenue', ['electric'], ['batteryPct', 'current', 'throttle'], {}], ['zweizaehler', ['gas'], ['fuelPct', 'fuelUsed', 'rpm'], { gasTank: 1000 }], ['zweitakt', ['electric'], ['usedMah', 'flights', 'current'], {}], ['zaehler', ['glider'], ['flightTime', 'flights', 'altitudeMax', 'engineTime'], { gliderKind: '2' }], ['wuerfe', ['dlg'], ['launches', 'launchBest', 'flightTime', 'flights'], {}], ['akkumenue', ['electric'], ['cellVoltage', 'packVoltage', 'usedMah'], { capacity: 2200 }],
  ['fotos', ['electric'], ['signalPct'], {}], ['boden', ['electric'], ['current', 'packVoltage', 'flightTime'], {}], ['tippen', ['electric'], ['signalPct'], {}], ['finger', ['electric'], ['signalPct', 'usedMah'], {}],
  ['neusuche', ['electric'], ['signalPct'], {}], ['nachtanken', ['jet'], ['fuelPct', 'turbineRpm'], { turbine: 'maker:0', jetTank: 3000 }]])
  test(`Prüfbefund bleibt behoben: ${fall}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
    // Der Zähler «flights» gehört auch ohne Flugliste dazu
    let p = { ...K.newProject('T'), models: m, equipment: ausr }
    for (const v of [...new Set([...values, 'flights'])]) p = K.addPreset(p, p.pages.at(-1).id, v).project
    p = { ...p, pages: p.pages.map((s) => ({ ...s, tiles: s.tiles.map((t) => (t.value === 'flights' ? { ...t, view: ['sprit', 'zwei', 'boden', 'tippen', 'nachtanken'].includes(fall) ? 'list' : 'number' } : t)) })) }
    if (fall === 'boden') p = { ...p, pages: p.pages.map((s) => ({ ...s, tiles: s.tiles.map((t) => (t.view === 'list' ? { ...t, cols: [{ value: 'date', stat: 'last' }, { value: 'packVoltage', stat: 'last' }] } : t)) })) }
    if (fall === 'nachtanken') p = { ...p, pages: p.pages.map((s) => ({ ...s, tiles: s.tiles.map((t) => (t.view === 'list' ? { ...t, cols: [{ value: 'fuelPct', stat: 'last' }] } : t)) })) }
    if (fall === 'fotos') { // fünf Seiten mit je einem eigenen Bild
      for (let i = 1; i <= 5; i++) { p = K.addPhoto(p, { id: `b${i}`, name: 'B', w: 10, h: 10, data: 'data:image/png;base64,AAA' + 'ABCDE'[i - 1] }); const s = K.addPage(p); p = K.addTile(s.project, s.pageId, 'photo', 'photo', `b${i}`).project }
      p = { ...p, pages: p.pages.slice(1) }
    }
    if (fall === 'finger') { // Knopf auf Seite 1, Flugliste auf Seite 2
      p = { ...p, pages: p.pages.map((s) => ({ ...s, tiles: s.tiles.filter((t) => t.value !== 'flights').map((t) => (t.value === 'usedMah' ? { ...t, view: 'button' } : t)) })) }
      p = K.addPage(p).project
      p = K.addPreset(p, p.pages.at(-1).id, 'flights', { topic: 'state', view: 'list', stats: [] }).project
    }
    if (fall === 'akkumenue') p = K.addTile(p, p.pages[0].id, 'cellVoltage', 'cells').project
    assert.equal(funke('befunde', fall, K.layoutLua(p), ...(['zweizaehler', 'zweitakt', 'wuerfe'].includes(fall) ? [funkeLayout(['electric'], ['current', 'packVoltage'])] : fall === 'zaehler' ? [listenLayout()] : [])), 'gut')
  })
test('Widget-Menü: nur Zeilen, mit denen Layout und Modell etwas anfangen', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const menue = (m, v, e) => funke('befunde', 'menue', funkeLayout(m, v, e)).split('|')
  for (const [m, v] of [[['glider'], ['altitude', 'flightTime']], [['dlg'], ['launchHeight', 'flightTime']]]) { const z = menue(m, v); for (const n of ['Akkuart', 'Gaskanal', 'Motor aus bei', 'Drehzahl teilen durch', 'Reglertemperatur', 'Zellen 2', 'Strom']) assert.ok(!z.includes(n), `${m}: ${n}`); assert.ok(z.includes('Höhe') && z.includes('Vario')) }
  const e = menue(['electric'], ['batteryPct', 'rpm', 'flightTime']); for (const n of ['Akkuart', 'Gaskanal', 'Motor aus bei', 'Drehzahl teilen durch', 'Strom', 'Drehzahl', 'Verbraucht (mAh)']) assert.ok(e.includes(n), n); assert.ok(!e.includes('Höhe'))
  assert.ok(menue(['gas'], ['timeLeft', 'engineState'], {}).includes('Motor aus bei'))
})
for (const [fall, m, values, ausr = {}, mehr] of [['spaet', ['jet'], ['fuelPct', 'turbineRpm'], { turbine: 'maker:0' }], ['hand', ['electric'], ['packVoltage']], ['landung', ['glider'], ['altitude', 'flightTime']], ['landung', ['dlg'], ['launchHeight', 'flightTime'], {}, 'dlg'],
  ['gpshoehe', ['glider'], ['altitude', 'altitudeMax', 'flightTime']], ['lesefehler', ['electric'], ['altitude', 'usedPct']], ['abgebrochen', ['electric'], ['altitude']], ['karte', ['electric'], ['altitude', 'usedPct']], ['layoutwechsel', ['electric'], ['altitude'], {}, 'phase'], ['kaputt', ['electric'], ['altitude']], ['ansagen', ['electric'], ['altitude']],
  ['selten', ['electric'], ['altitude']], ['turbine', ['jet'], ['flightTime', 'flights'], { turbine: 'maker:0' }], ['turbine', ['heli', 'jet'], ['headSpeed', 'flightTime'], { turbine: 'maker:0' }], ['kopf', ['heli'], ['headSpeed']], ['zylinder', ['gas'], ['cylinder2', 'flightTime'], { cylinders: '2' }], ['kreist', ['dlg'], ['launchHeight', 'flightTime']], ['handstart', ['glider'], ['altitude', 'flightTime']], ['seglernull', ['glider'], ['altitude', 'altitudeMax', 'engineTime', 'flightTime'], { gliderKind: '2' }], ['fussweg', ['glider'], ['altitude', 'flightTime']], ['quelle', ['glider'], ['altitude', 'flightTime']], ['boe', ['glider'], ['altitude', 'flightTime']], ['duene', ['glider'], ['altitude', 'flightTime']], ['hang', ['glider'], ['altitude', 'speed', 'flightTime']],
  ['regler', ['electric'], ['batteryPct', 'usedMah', 'flightTime'], { capacity: 5000, cells: '6' }], ['ruhe', ['electric'], ['batteryPct', 'usedMah'], { capacity: 5000, cells: '6' }], ['schnitt', ['electric'], ['current', 'flightTime']], ['einheit', ['electric', 'gas'], ['usedMah', 'fuelPressure']],
  ['ausfall', ['electric'], ['batteryPct', 'usedMah', 'flightTime'], { capacity: 5000, cells: '6' }, 'electric'], ['ausfall', ['jet'], ['turbineRpm', 'engineTime'], {}, 'jet'], ['ausfall', ['glider'], ['altitude', 'flightTime'], {}, 'glider'],
  ['bec', ['glider'], ['rxBatteryPct', 'rxBattery'], { rxSupply: '2' }, 'volt'], ['bec', ['glider'], ['rxBatteryPct', 'rxBattery'], { rxSupply: '2' }, 'ohne'], ['bec', ['glider'], ['rxBatteryPct', 'rxBattery'], {}, 'direkt'],
  ['zweitank', ['jet'], ['fuelPct', 'fuelMl'], { turbine: 'maker:1', jetTank: 2000 }], ['kuehlt', ['jet'], ['engineTime', 'turbineRuns'], { turbine: 'maker:0' }], ['impulse', ['gas'], ['fuelUsed', 'engineState'], { gasTank: 1000 }],
  ['mah_landung', ['electric'], ['batteryPct', 'usedMah', 'flightTime'], { capacity: 5000, cells: '6' }], ['mah_neustart', ['electric'], ['batteryPct', 'usedMah', 'flightTime'], { capacity: 5000, cells: '6' }], ['mah_modell', ['electric'], ['batteryPct', 'usedMah', 'flightTime'], { capacity: 5000, cells: '6' }], ['schnellwechsel', ['electric'], ['batteryPct', 'usedMah', 'flightTime'], { capacity: 5000, cells: '6' }], ['rueckfrage', ['electric'], ['batteryPct', 'usedMah', 'flightTime'], { capacity: 5000, cells: '6' }],
  ['luft', ['glider', 'electric'], ['batteryPct', 'usedMah', 'altitude', 'flightTime'], { capacity: 5000, cells: '6' }, 'segler'], ['luft', ['electric'], ['batteryPct', 'usedMah', 'altitude', 'flightTime'], { capacity: 5000, cells: '6' }], ['phantom', ['glider'], ['altitude', 'flightTime']], ['dreimal', ['electric'], ['flightTime', 'current']], ['altesneu', ['electric'], ['altitude']],
  ['vspitze', ['dlg'], ['launchHeight', 'flightTime', 'launches']], ['wurfluecke', ['dlg'], ['launchHeight', 'flightTime', 'launches']], ['gaspause', ['glider'], ['releaseHeight', 'altitudeMax', 'flightTime'], { gliderKind: '2' }], ['ortslandung', ['glider'], ['altitude', 'flightTime', 'distance']],
  ['gleiten', ['electric'], ['altitude', 'energy', 'flightTime']], ['fes', ['glider', 'electric', 'jet'], ['ecuBattery', 'power', 'energy'], { turbine: 'maker:0' }]])
  test(`Härtetest bleibt behoben: ${fall} ${m} ${mehr ?? ''}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('haerte', fall, funkeLayout(m, values, ausr), ...(mehr === 'phase' ? [K.layoutLua(K.showPhase(K.addPreset({ ...K.newProject('Mit Leiste'), models: m }, '', 'altitude').project, true))] : mehr ? [mehr] : [])), 'gut') })
for (const [name, m, ausr, umfaenge] of [['elektro', ['electric'], {}, ['praxis', 'kurz']], ['segler', ['glider', 'electric'], {}, ['praxis']], ['heli', ['heli'], {}, ['praxis']], ['dlg', ['dlg', 'electric'], {}, ['praxis', 'kurz']], ['hybrid', ['electric', 'gas'], {}, ['praxis']]]) for (const umfang of umfaenge)
  test(`Neuer Akku oder derselbe: ${name}, ${umfang}`, { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('akku', funkeLayout(m, ['usedMah', 'batteryPct', 'flightTime', 'altitude'], { ...ausr, capacity: 5000, cells: '6' }), name, '1', umfang), 'gut') })
test('Neuer Akku oder derselbe: kalte und alte Akkus, weiterlaufender Zähler', { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('erholung', funkeLayout(['electric'], ['usedMah', 'batteryPct', 'flightTime', 'altitude'], { capacity: 5000, cells: '6' })), 'gut') })
test('Härtetest bleibt behoben: maxspaet mit Flugliste', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  let p = K.addPreset({ ...K.newProject('T'), models: ['electric'] }, '', 'speed').project
  p = K.addPreset(p, p.pages[0].id, 'flights', { topic: 'state', view: 'list', stats: [] }).project
  p = { ...p, pages: p.pages.map((s) => ({ ...s, tiles: s.tiles.map((t) => (t.view === 'list' ? { ...t, cols: [{ value: 'speed', stat: 'max' }] } : { ...t, stats: ['max'] })) })) }
  assert.equal(funke('haerte', 'maxspaet', K.layoutLua(p)), 'gut')
})
/** Seite, die mit einer Darstellung so voll ist, wie es das Programm zulässt */
function volleSeite(view, phase, id, top = 0) {
  let b = phase ? K.showPhase(K.newProject('T'), true) : K.newProject('T')
  if (top) b = { ...b, screen: { ...K.screenOf(b), top, alarmSpan: { x: 0, w: 6 } } }   // oben Platz geschaffen, schmale Alarmleiste
  const werte = id ? [K.valueDef(id)] : K.VALUES.filter((v) => K.viewsFor(v).includes(view)), modell = werte[0].models?.[0] ?? 'electric'
  const p = { ...b, models: [modell], equipment: { cells: '12', cylinders: '5', band: '24+900', batteries: '3' } }, schirm = K.screenOf(p), zelle = K.screenLayout(schirm).cell?.h, tiles = []
  const frei = (x, y, w, h) => x + w <= 24 && y + h <= 12 && K.isFree({ tiles }, { x, y, w, h }, undefined, schirm)
  for (let y = K.firstRow(schirm); y < 12; y++) for (let x = 0; x < 24; x++) {
    const v = werte[tiles.length % werte.length], t = { id: `k${tiles.length}`, value: v.id, view, ...(K.hasStats(v.id, view) ? { stats: ['min', 'max', 'avg'] } : {}) }, [w, h] = K.minSize(t, zelle)
    if (frei(x, y, w, h)) tiles.push({ ...t, x, y, w, h })
  }
  return { ...p, pages: [{ ...p.pages[0], tiles }], header: ['current', 'cellVoltage', 'usedMah', 'altitude'].map((source) => ({ source, bar: true })) }
}
test('Rechengrenze: auch die vollste Seite zeichnet die Funke, und die Auslastung im Programm stimmt', { skip: !LUA && 'Lua 5.4 fehlt' }, () => {
  const sichten = ['number', 'status', 'bar', 'column', 'ring', 'curve', 'cylinders', 'battery', 'segments', 'cells', 'tank', 'link', 'button', 'list']
  const seiten = sichten.flatMap((v) => [[false, 0], [true, 0], [false, 1], [false, 3], [false, 5], [false, 8]].map(([phase, top]) => volleSeite(v, phase, v === 'cylinders' ? 'cylinderMax' : undefined, top)))
  const befehle = funke('grenzen', 'seiten', ...seiten.map((p) => K.layoutLua(p))).split(' ').map(Number)
  if (process.env.ZAHLEN) console.log(seiten.map((p, i) => `${sichten[Math.floor(i / 6)]} ${i % 6}: ${p.pages[0].tiles.length} Kacheln, ${befehle[i]} Befehle, Anzeige ${K.pageLoad(p.pages[0], K.screenOf(p)).percent} %`).join('\n'))
  seiten.forEach((p, i) => {
    const was = `${sichten[Math.floor(i / 6)]} Fall ${i % 6}, ${p.pages[0].tiles.length} Kacheln`, soll = K.pageLoad(p.pages[0], K.screenOf(p)).percent, ist = befehle[i] / K.INSTRUCTION_LIMIT * 100
    assert.ok(ist < 80, `${was}: ${befehle[i]} Befehle`); assert.ok(soll >= ist - 4 && soll <= ist + 20, `${was}: Anzeige ${soll} %, gemessen ${ist.toFixed(0)} %`)
  })
})
test('Ethos hält das Schreiben an: keine Fehlermeldung, die Datei stimmt', { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('schreiben', funkeLayout(['electric'], ['current', 'usedMah'])), 'gut') })
test('Ethos hält das Einlesen an beliebiger Stelle an: kein Flug, keine Einstellung geht verloren', { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('anhalten', funkeLayout(['electric'], ['current', 'usedMah'])), 'gut') })
test('Rechengrenze: Menü, Sichern und Lesen mit 100 Layouts und 6 vollen Widgets', { skip: !LUA && 'Lua 5.4 fehlt' }, () => { assert.equal(funke('grenzen', 'menue', funkeLayout(['electric', 'gas'], alleWerte('gas'), { cylinders: '5' })), 'gut') })
