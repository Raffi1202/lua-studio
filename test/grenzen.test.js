'use strict'
// Grenzwerte ab 0.18.1: Im Projekt und in der Studio-Datei steht nur, was der User gesetzt hat; der Rest ist die
// Werkgrenze, die im Lua wirklich gilt (Akkuart, Zellenzahl). Der Vergleich mit den Luas braucht
// LUA_STUDIO_LUAS = Ordner mit den Lua-Repos und lua5.4 (LUA_STUDIO_LUA oder Homebrew), sonst wird er übersprungen.
// LUA_STUDIO_LUAS_VOR = ebenso mit den Vorversionen aus VOR (git archive der Tags), für den Vergleich mit älteren Luas.
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const S = require('../src/studio/studio')
const F = require('../src/format/format')
const P = require('../src/oberflaeche/projekt')
const { ordnerZiel } = require('../src/studio/ziel')

const B = S.beschreibungenLaden(path.join(__dirname, '..', 'src', 'luas'))
const FENSTER = { fenster: [{ breite: 800, hoehe: 480 }, { breite: 784, hoehe: 316 }] }
const ORDNER = { electric: 'elektro-lua/src/electric', heli: 'heli-lua/src/heli', jet: 'jet-lua/src/jet', glider: 'segler-lua/src/glider', dlg: 'dlg/src/dlg', gas_ecu: 'motoren-lua/src/gas_ecu', gas_carb: 'motoren-lua/src/gas_carb' }
const LUAS = process.env.LUA_STUDIO_LUAS
const LUA = [process.env.LUA_STUDIO_LUA, '/opt/homebrew/opt/lua@5.4/bin/lua'].find((p) => p && fs.existsSync(p))
const LUAS_VOR = process.env.LUA_STUDIO_LUAS_VOR
const VOR = { electric: '0.15.0', heli: '1.21.0', jet: '0.13.0', glider: '0.11.0', dlg: '0.7.0', gas_ecu: '1.18.0', gas_carb: '0.18.0' }
const ohneVor = LUAS_VOR && LUA ? false : 'LUA_STUDIO_LUAS_VOR nicht gesetzt'
const ohne = LUAS && LUA ? false : 'LUA_STUDIO_LUAS nicht gesetzt'
const immer = (b) => b.werte.filter((w) => w.immerAlarm).map((w) => `lua:${w.s}`)
const meta = (b, version = b.luaVersion) => ({ studioVersion: '0.18.1', luaVersion: version, formate: b.formate, beschreibung: b, immerAlarm: immer(b), werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])), extra: S.extraDarstellungen(b, b.luaVersion) })
const bauen = (p, b, version) => { const g = S.bauenMitWaechter(p, meta(b, version)); assert.deepStrictEqual(g.fehler, []); return g }

// Was nach dem Lesen im Lua gilt, eine Zeile je Datei; funke/funkeNeu: dazu je eine .funke.lua bzw. .funke.neu (null = keine)
function gilt(lua, texte, funke, luas = LUAS, funkeNeu = null) {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-grenzen-'))
  try {
    const zeilen = []
    for (let i = 0; i < texte.length; i += 200) {
      const namen = texte.slice(i, i + 200).map((x, j) => { const p = path.join(o, `${i + j}.lua`); fs.writeFileSync(p, x); if (funke && funke[i + j]) fs.writeFileSync(p + '.funke', funke[i + j]); if (funkeNeu && funkeNeu[i + j]) fs.writeFileSync(p + '.funkeneu', funkeNeu[i + j]); return p })
      const r = spawnSync(LUA, [path.join(__dirname, 'luas', 'gilt.lua'), path.join(path.resolve(luas), ORDNER[lua]), lua, ...namen], { encoding: 'utf8', maxBuffer: 1e8 })
      assert.strictEqual(r.status, 0, r.stderr)
      zeilen.push(...r.stdout.trim().split('\n'))
    }
    return zeilen
  } finally { fs.rmSync(o, { recursive: true, force: true }) }
}
// Dieselben Grenzen, aber alles ausdrücklich hingeschrieben, so wie die Tabelle sie zeigt
function ausdruecklich(p, b, version) {
  const werk = P.werkGrenzen(b, p.einstellungen, p.werte), r = {}
  for (const k of new Set([...Object.keys(werk), ...Object.keys(p.grenzen)])) {
    const g = P.wirksam(p.grenzen[k], werk[k]), q = { ansage: g.ansage, vibration: g.vibration }
    if (p.grenzen[k] && p.grenzen[k].richtung) q.richtung = p.grenzen[k].richtung
    if (g.aus) q.aus = true; else for (const x of P.STUFEN) if (g[x] !== false) q[x] = g[x]
    if (!g.beiMotorAus) q.beiMotorAus = false
    r[k] = q
  }
  return F.bauen({ ...S.dateiDaten(p, meta(b, version)), grenzen: r }).text
}
const ART = { electric: ['akkuart', 5], heli: ['akkutyp', 3], jet: ['ecu_art', 4, 'ecu_zellen'], glider: ['a1_typ', 3], gas_ecu: ['a1_typ', 3], gas_carb: ['a1_typ', 3] }

for (const lua of Object.keys(ORDNER)) for (const version of [undefined, VOR[lua]]) test(`${lua}${version ? ' ' + version : ''}: Tabelle und Studio-Datei gelten im Lua gleich, jede Akkuart und Zellenzahl`, { skip: version ? ohneVor : ohne }, (t) => {
  const luas = version ? LUAS_VOR : LUAS
  const b = B[lua], projekte = []
  let z = 7
  const zufall = (n) => { z = (z * 1103515245 + 12345) % 2147483648; return Math.floor(z / 65536) % n }
  const [art, n, zellen] = ART[lua] || [null, 1]
  for (let a = 1; a <= n; a++) for (let c = 0; c <= (zellen ? 14 : 0); c++) for (const vib of [true, false]) {
    const p = S.neuesProjekt(b, FENSTER)
    if (art) p.einstellungen[art] = a
    if (zellen) { const e = b.einstellungen.find((x) => x.s === zellen); if (c < e.min || c > e.max) continue; p.einstellungen[zellen] = c }
    if ('vibration' in p.einstellungen) p.einstellungen.vibration = vib
    for (const s of ['a2_typ', 'a3_typ']) if (s in p.einstellungen) p.einstellungen[s] = 1 + zufall(3)
    projekte.push(p)
    // dazu eigene Angaben: Zahlen, Stufe aus, ganz aus, eingeschaltet, Haken, Wert-Anpassung
    for (let i = 0; i < 12; i++) {
      const q = JSON.parse(JSON.stringify(p)), werk0 = P.werkGrenzen(b, q.einstellungen, {})
      for (const w of b.werte) {
        const k = `lua:${w.s}`
        if (!w.grenzeRichtung || zufall(3) === 0) continue
        if (zufall(4) === 0) q.werte[k] = { faktor: [2, 0.5, 1.8][zufall(3)], versatz: [0, 3][zufall(2)] }
        const g = {}, nur = P.nurStufe(lua, k)
        const max = P.hoechst(b, q.einstellungen, q.werte, k) || (w.max || 100)
        const tief = Math.min(max, w.max || 100) * (0.5 + zufall(20) / 100), hoch = tief * 1.05
        const wert = { warnung: w.grenzeRichtung === 'unter' ? hoch : tief, alarm: w.grenzeRichtung === 'unter' ? tief : hoch }
        const f = zufall(6)
        for (const x of P.STUFEN) if (nur && nur !== x) continue; else if (f === 0 || f === 1) g[x] = Number(wert[x].toFixed(2))
        if (f === 2 && !(werk0[k] || {}).aus && !nur) g[P.STUFEN[zufall(2)]] = false
        if (f === 3) g.aus = zufall(2) === 1
        if (zufall(3) === 0) g.vibration = zufall(2) === 1
        if (zufall(3) === 0) g.ansage = false
        if (b.beiMotorAus && zufall(3) === 0 && !w.immerAlarm) g.beiMotorAus = false
        if (P.STUFEN.some((x) => P.istNull(b, q.einstellungen, q.werte, k, g[x]))) for (const x of P.STUFEN) delete g[x]   // gesperrt, eigener Test
        if (Object.keys(g).length) q.grenzen[k] = g
      }
      projekte.push(q)
    }
  }
  const ist = gilt(lua, projekte.map((p) => bauen(p, b, version).text), null, luas), soll = gilt(lua, projekte.map((p) => ausdruecklich(p, b, version)), null, luas)
  assert.strictEqual(ist.length, projekte.length)
  ist.forEach((x, i) => { assert.match(x, /zustand=(geladen|ok)/); if (x !== soll[i]) assert.fail(`${i}: ${JSON.stringify(projekte[i].grenzen)} ${JSON.stringify(projekte[i].werte)}\n${bauen(projekte[i], b).text}\nist  ${x}\nsoll ${soll[i]}`) })
  t.diagnostic(`${lua}: ${projekte.length} Projekte`)
})

// Projekte p mit Änderungen d, wie sie das Lua in .funke.lua schreibt
function senderFaelle(lua, anzahl) {
  const b = B[lua], [art, n] = ART[lua] || [null, 1], faelle = []
  let z = 11
  const zufall = (m) => { z = (z * 1103515245 + 12345) % 2147483648; return Math.floor(z / 65536) % m }
  for (let i = 0; i < anzahl; i++) {
    const p = S.neuesProjekt(b, FENSTER), d = { format: 1, einstellungen: {}, grenzen: {} }, hatVib = 'vibration' in p.einstellungen
    if (hatVib) { p.einstellungen.vibration = zufall(2) === 1; if (zufall(2)) d.einstellungen.vibration = zufall(2) === 1 }
    if (art && zufall(2)) d.einstellungen[art] = 1 + zufall(n)
    for (const w of b.werte) {
      const k = `lua:${w.s}`; if (!w.grenzeRichtung) continue
      const max = Math.min(P.hoechst(b, p.einstellungen, {}, k) || Infinity, w.max || 100), nur = P.nurStufe(lua, k)
      const stufen = (f) => { const t = Number((max * f).toFixed(2)), h = Number((max * f * 1.05).toFixed(2)), g = w.grenzeRichtung === 'unter' ? { warnung: h, alarm: t } : { warnung: t, alarm: h }; if (nur) delete g[nur === 'alarm' ? 'warnung' : 'alarm']; return g }
      if (zufall(3) === 0) { p.grenzen[k] = stufen(0.5); if (zufall(3) === 0) p.grenzen[k].vibration = zufall(2) === 1 }
      // Das Lua nennt die Vibration in .funke.lua nicht
      if (zufall(3) === 0) d.grenzen[k] = { aus: false, ...stufen(0.7) }
    }
    faelle.push({ p, d })
  }
  return faelle
}
for (const lua of Object.keys(ORDNER)) test(`${lua}: Änderungen vom Sender übernommen gelten im Lua wie vorher mit .funke.lua`, { skip: ohne }, () => {
  const b = B[lua], alt = [], neu = [], funke = []
  for (const { p, d } of senderFaelle(lua, 200)) { alt.push(bauen(p, b).text); funke.push(F.dateiText(d)); neu.push(bauen(P.funkeUebernehmen(p, d, b), b).text) }
  const ist = gilt(lua, alt, funke), soll = gilt(lua, neu)
  ist.forEach((x, i) => { if (x !== soll[i]) assert.fail(`${i}: ${alt[i]}\n${funke[i]}\n${neu[i]}\nmit .funke.lua ${x}\nübernommen      ${soll[i]}`) })
})

// Umbenennen am Sender misslungen: Was vor dem Übertragen im Lua gilt, gilt auch danach
for (const lua of Object.keys(ORDNER)) test(`${lua}: .funke.neu wie .funke.lua übertragen, beide da, kaputte und abgeschnittene`, { skip: ohne }, async () => {
  const b = B[lua], o = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-neu-')), faelle = senderFaelle(lua, 60)
  const vor = [[], [], []], nach = [[], [], []], arten = []
  try {
    const ziel = ordnerZiel('ordner', o), dn = `K.${lua}.lua`, fl = `K.${lua}.funke.lua`, fn = `K.${lua}.funke.neu`
    const lies = (n) => { const p = path.join(o, n); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null }
    const schreib = (n, x) => { const p = path.join(o, n); if (x) fs.writeFileSync(p, x); else fs.rmSync(p, { force: true }) }
    for (let i = 0; i < faelle.length; i++) {
      const { p, d } = faelle[i], art = ['nurNeu', 'beide', 'ohneHaken', 'abgeschnitten', 'format'][i % 5], ganz = F.dateiText(d)
      const text = art === 'abgeschnitten' ? ganz.slice(0, Math.floor(ganz.length * (i / faelle.length)) + 1) : art === 'format' ? ganz.replace('format', 'fremd') : ganz
      const andere = art === 'beide' ? F.dateiText(faelle[(i + 7) % faelle.length].d) : null
      const stand = [bauen(p, b).text, andere, text]
      schreib(dn, stand[0]); schreib(fl, stand[1]); schreib(fn, stand[2])
      const fu = await S.funkeStand(ziel, 'K', lua), kaputt = art === 'abgeschnitten' || art === 'format', gesichert = {}
      assert.strictEqual(fu.kaputt, kaputt, text)
      await S.uebertragen({ ziel, ablage: { sichern: (f, n, x) => { gesichert[n] = x.toString() } }, funkeName: 'X', kennung: 'K', lua, projekt: p, meta: meta(b), beschreibung: b, funkeUebernehmen: !!fu.daten && art !== 'ohneHaken', modellLaden: false })
      assert.strictEqual(lies(fn), art === 'ohneHaken' ? text : null, art); assert.strictEqual(lies(fl), null)
      assert.deepStrictEqual(gesichert, { [dn]: stand[0], ...(andere ? { [fl]: andere } : {}), [fn]: text })
      stand.forEach((x, k) => { vor[k].push(x) }); [dn, fl, fn].forEach((x, k) => { nach[k].push(lies(x)) }); arten.push(art)
    }
  } finally { fs.rmSync(o, { recursive: true, force: true }) }
  const ist = gilt(lua, nach[0], nach[1], LUAS, nach[2]), soll = gilt(lua, vor[0], vor[1], LUAS, vor[2])
  ist.forEach((x, i) => assert.strictEqual(x, soll[i], `${i} ${arten[i]}`))
  // Die .funke.neu gilt im Lua wirklich (sonst prüfte der Vergleich nichts)
  assert.ok(soll.some((x, i) => arten[i] === 'nurNeu' && x !== gilt(lua, [vor[0][i]])[0]))
})

test('Vibration übernehmen: nur aus .funke.lua = wie allgemein, Eintrag der Studio-Datei ohne Angabe bleibt «ein»', () => {
  for (const [lua, a, c] of [['electric', 'lua:strom', 'lua:bec'], ['jet', 'lua:egt', 'lua:hoehe'], ['dlg', 'lua:altitude', 'lua:signal']]) {
    const b = B[lua], p = S.neuesProjekt(b, FENSTER), g = (k) => (b.werte.find((w) => `lua:${w.s}` === k).grenzeRichtung === 'unter' ? { warnung: 9, alarm: 8 } : { warnung: 8, alarm: 9 })
    p.einstellungen.vibration = true; p.grenzen = { [a]: g(a) }
    const r = P.funkeUebernehmen(p, { einstellungen: { vibration: false }, grenzen: { [c]: { aus: false, ...g(c) } } }, b)
    assert.strictEqual(r.grenzen[a].vibration, true, lua); assert.ok(!('vibration' in r.grenzen[c]), lua)
    const d = P.grenzenDatei(r, b); assert.strictEqual(d[a].vibration, true); assert.strictEqual(d[c].vibration, false)
  }
})

test('Akku 1 bis 3: Werkgrenze und Balkenbereich je Akkuart', { skip: false }, (t) => {
  const zeile = (b, e, i) => { const k = `lua:akku${i}_zelle`, g = P.werkGrenzen(b, e, {})[k], s = P.skala(b, e, k); return [g.warnung, g.alarm, s.min, s.max] }
  assert.deepStrictEqual([1, 2, 3].map((i) => zeile(B.glider, {}, i)), [[3.1, 2.9, 2.8, 3.6], [3.5, 3.3, 3.3, 4.2], [3.5, 3.3, 3.3, 4.2]])
  assert.deepStrictEqual(zeile(B.glider, { a2_typ: 3 }, 2), [1.15, 1.05, 1, 1.45])
  for (const b of [B.gas_ecu, B.gas_carb]) assert.deepStrictEqual([1, 2, 3].map((i) => zeile(b, { a1_typ: 2, a2_typ: 3 }, i).slice(0, 2)), [[3.1, 2.9], [1.15, 1.05], [3.5, 3.3]])
  // nur Min gesetzt: Max der Akkuart steht mit in der Datei
  assert.deepStrictEqual(P.bereich({ w: 'lua:akku1_zelle', min: 3 }, B.glider, { a1_typ: 1 }), { min: 3, max: 4.2 })
  // Gas Engine: LiFe und NiMH fest, LiPo nach «Zellenbalken leer/voll bei»
  for (const b of [B.gas_ecu, B.gas_carb]) {
    const s = (e, i) => zeile(b, e, i).slice(2)
    assert.deepStrictEqual([1, 2, 3].map((i) => s({ a1_typ: 2, a2_typ: 3, a3_typ: 1 }, i)), [[2.8, 3.6], [1, 1.45], [3, 4.2]])
    assert.deepStrictEqual([s({ a1_typ: 1, z_leer: 3.3, z_voll: 4.35 }, 1), s({ a1_typ: 2, z_leer: 3.3 }, 1), s({ z_leer: 4.4 }, 3), s({ z_leer: 0, z_voll: 0 }, 3)], [[3.3, 4.35], [2.8, 3.6], [4.4, 4.5], [0, 0.1]])
  }
  if (ohne) return t.diagnostic('ohne Vergleich mit dem Lua')
  const ps = [1, 2, 3].map((a) => {
    const p = S.neuesProjekt(B.glider, FENSTER); Object.assign(p.einstellungen, { a1_typ: a, a2_typ: a % 3 + 1, a3_typ: 4 - a })
    p.ansichten = [{ breite: 800, hoehe: 480, plaetze: [1, 2, 3].map((i) => ({ x: 8 + (i - 1) * 210, y: 60, b: 200, h: 200, w: `lua:akku${i}_zelle`, darstellung: 'ring' })) }]
    return p
  })
  gilt('glider', ps.map((p) => bauen(p, B.glider).text)).forEach((x, n) => {
    for (const i of [1, 2, 3]) { const s = P.skala(B.glider, ps[n].einstellungen, `lua:akku${i}_zelle`), m = new RegExp(`lua:akku${i}_zelle={1=([\\d.]+) 2=([\\d.]+)}`).exec(x.slice(x.indexOf('skala='))); assert.ok(m, x); assert.deepStrictEqual([Number(m[1]), Number(m[2])], [s.min, s.max]) }
  })
  for (const lua of ['gas_ecu', 'gas_carb']) {
    const gs = [{}, { a1_typ: 2, a2_typ: 3, a3_typ: 1 }, { a1_typ: 3, a2_typ: 1, a3_typ: 2, z_leer: 3.3, z_voll: 4.35 }, { a1_typ: 1, z_leer: 4.4 }, { a1_typ: 1, z_leer: 0, z_voll: 0 }].map((e) => {
      const p = S.neuesProjekt(B[lua], FENSTER); Object.assign(p.einstellungen, e)
      p.ansichten = [{ breite: 800, hoehe: 480, plaetze: [1, 2, 3].map((i) => ({ x: 8 + (i - 1) * 210, y: 60, b: 200, h: 200, w: `lua:akku${i}_zelle`, darstellung: 'ring' })) }]
      return p
    })
    const dateien = gs.map((p) => bauen(p, B[lua]))
    // ohne eigenes Min/Max steht keines in der Datei, sonst folgte der Balken der Akkuart nicht mehr
    for (const d of dateien) for (const a of d.daten.ansichten) for (const pl of a.plaetze) assert.ok(!('min' in pl) && !('max' in pl), JSON.stringify(pl))
    gilt(lua, dateien.map((d) => d.text)).forEach((x, n) => {
      for (const i of [1, 2, 3]) { const s = P.skala(B[lua], gs[n].einstellungen, `lua:akku${i}_zelle`), m = new RegExp(`lua:akku${i}_zelle={1=([\\d.]+) 2=([\\d.]+)}`).exec(x.slice(x.indexOf('skala='))); assert.ok(m, x); assert.deepStrictEqual([Number(m[1]), Number(m[2])], [s.min, s.max], `${lua} ${n} Akku ${i}`) }
    })
  }
})

test('neues Projekt und Presets: kein Min/Max bei Akku 1 bis 3 in der Datei', () => {
  for (const b of [B.gas_ecu, B.gas_carb, B.glider]) {
    for (const a of [...bauen(S.neuesProjekt(b, FENSTER), b).daten.ansichten, ...(b.vorlagen || []).flatMap((v) => v.ansichten || [])]) {
      for (const pl of a.plaetze) if (/^lua:akku\d_zelle$/.test(pl.w)) assert.ok(!('min' in pl) && !('max' in pl), `${b.lua} ${JSON.stringify(pl)}`)
    }
  }
})

test('Vorschau: Grenze, die im Lua 0 oder weniger ergibt, ist nicht wirksam; Heli und Glider überwachen sie', () => {
  const g = { warnung: 0, alarm: 5 }
  assert.deepStrictEqual(P.nullAus(B.gas_ecu, {}, {}, 'lua:tank_proz', g), { warnung: false, alarm: 5 })
  assert.deepStrictEqual(P.nullAus(B.gas_carb, {}, { 'lua:cht_max': { faktor: 1.8, versatz: 32 } }, 'lua:cht_max', { warnung: 32, alarm: 33 }), { warnung: false, alarm: 33 })
  assert.deepStrictEqual(P.nullAus(B.electric, {}, {}, 'lua:akku_proz', g), { warnung: false, alarm: 5 })
  for (const b of [B.heli, B.glider]) assert.deepStrictEqual(P.nullAus(b, {}, {}, 'lua:akku_proz', g), g)
})

test('ältere Luas (Glider vor 0.11.1, Gas vor 1.18.1/0.18.1): Grenzen und Balkenbereich der Akkuart stehen in der Datei', (t) => {
  for (const [lua, v] of [['glider', '0.11.0'], ['gas_ecu', '1.18.0'], ['gas_carb', '0.18.0']]) {
    const b = B[lua], projekt = (e, g = {}) => { const p = S.neuesProjekt(b, FENSTER); Object.assign(p.einstellungen, e); p.grenzen = g
      p.ansichten = [{ breite: 800, hoehe: 480, plaetze: [1, 2, 3].map((i) => ({ x: 8 + (i - 1) * 210, y: 60, b: 200, h: 200, w: `lua:akku${i}_zelle`, darstellung: 'ring' })) }]; return p }
    const p = projekt({ a1_typ: 2, a2_typ: 3, a3_typ: 1 }), d = bauen(p, b, v).daten
    assert.deepStrictEqual([1, 2, 3].map((i) => d.grenzen[`lua:akku${i}_zelle`]), [{ warnung: 3.1, alarm: 2.9 }, { warnung: 1.15, alarm: 1.05 }, { warnung: 3.5, alarm: 3.3 }])
    assert.deepStrictEqual(d.ansichten[0].plaetze.slice(0, 2).map((x) => [x.min, x.max]), [[2.8, 3.6], [1, 1.45]])
    assert.deepStrictEqual(Object.keys(bauen(p, b).daten.grenzen), [], 'ab der neuen Version nichts')
    // Zurücklesen: keine eigenen Grenzen, kein eigenes Min/Max
    const q = S.projektAusDatei(F.lesen(bauen(p, b, v).text), b, FENSTER)
    assert.deepStrictEqual(q.grenzen, {}); for (const x of q.ansichten[0].plaetze) assert.ok(!('min' in x) && !('max' in x), JSON.stringify(x))
    // eigene Angaben gehen vor und bleiben
    const e = projekt({ a1_typ: 2, a2_typ: 3, a3_typ: 1 }, { 'lua:akku1_zelle': { ansage: false }, 'lua:akku2_zelle': { aus: true }, 'lua:akku3_zelle': { warnung: 3.7, alarm: false } })
    e.ansichten[0].plaetze[2].min = 3.1; e.ansichten[0].plaetze[2].max = 4
    const de = bauen(e, b, v).daten
    assert.deepStrictEqual(de.grenzen, { 'lua:akku1_zelle': { warnung: 3.1, alarm: 2.9, ansage: false }, 'lua:akku2_zelle': { aus: true }, 'lua:akku3_zelle': { warnung: 3.7 } })
    const qe = S.projektAusDatei(F.lesen(bauen(e, b, v).text), b, FENSTER)
    assert.deepStrictEqual(qe.grenzen, e.grenzen); assert.deepStrictEqual([qe.ansichten[0].plaetze[2].min, qe.ansichten[0].plaetze[2].max], [3.1, 4])
    if (ohneVor) { t.diagnostic(ohneVor); continue }
    const arten = [1, 2, 3].map((a) => projekt({ a1_typ: a, a2_typ: a % 3 + 1, a3_typ: 4 - a }))
    gilt(lua, arten.map((x) => bauen(x, b, v).text), null, LUAS_VOR).forEach((x, n) => {
      for (const i of [1, 2, 3]) {
        const k = `lua:akku${i}_zelle`, w = P.werkGrenzen(b, arten[n].einstellungen, {})[k], s = P.skala(b, arten[n].einstellungen, k)
        const z = (f) => Number(new RegExp(`[{ ]z${i}${f}=(\\d+)`).exec(x)[1]), m = new RegExp(`${k}={1=([\\d.]+) 2=([\\d.]+)}`).exec(x.slice(x.indexOf('skala=')))
        assert.deepStrictEqual([z('Warn') / 100, z('Alarm') / 100, Number(m[1]), Number(m[2])], [w.warnung, w.alarm, s.min, s.max], `${lua} ${v} ${n} Akku ${i}`)
      }
    })
  }
})

test('Grenze, die im Lua 0 oder weniger ergibt: gesperrt; darüber gilt sie im Lua, wie sie da steht', (t) => {
  for (const b of Object.values(B)) {
    const L = b.lua, faelle = []
    for (const w of b.werte.filter((x) => x.grenzeRichtung && !x.immerAlarm)) {
      const k = `lua:${w.s}`, x = P.nurStufe(L, k) || 'alarm', p = (g, a) => { const q = S.neuesProjekt(b, FENSTER); q.grenzen[k] = { [x]: g, ...(P.nurStufe(L, k) ? {} : { warnung: false }) }; if (a) q.werte[k] = a; return q }
      const sperre = (q) => S.bauenMitWaechter(q, meta(b)).fehler
      const frei = ['heli', 'glider'].includes(L)
      for (const [g, a] of [[0], [-5], [0.0001], [30, { faktor: 1.8, versatz: 32 }]]) assert.deepStrictEqual(sperre(p(g, a)), frei ? [] : [`grenzeNull|${k}`], `${L} ${k} ${g}`)
      const aus = p(0); aus.grenzen[k].aus = true; assert.deepStrictEqual(sperre(aus), [])
      if (frei) continue
      const werk = P.werkGrenzen(b, {}, {})[k], h = P.hoechst(b, {}, {}, k)
      faelle.push([k, p((werk && werk[x]) || h / 2), p(((werk && werk[x]) || h / 2) * 1.1)])
      // kleinste Grenze: genau an der Schwelle des Luas (Teiler)
      const q = p(1); let s = 1; while (s > 0.001 && !P.istNull(b, q.einstellungen, {}, k, s / 10)) s /= 10
      if (ohne) continue
      const roh = (y) => S.bauenMitWaechter(p(y), meta(b)).text, z = gilt(L, [bauen(p(s), b).text, bauen(p(s * 4), b).text, roh(s / 10), roh(-5)])
      assert.notStrictEqual(z[0], z[1], `${L} ${k}: ${s} und ${s * 4} wären im Lua gleich`); assert.strictEqual(z[2], z[3], `${L} ${k}: ${s / 10} gilt im Lua doch`)
    }
    if (ohne) { t.diagnostic(ohne); continue }
    if (faelle.length) { const z = gilt(L, faelle.flatMap(([, a, c]) => [bauen(a, b).text, bauen(c, b).text])); faelle.forEach(([k], i) => assert.notStrictEqual(z[2 * i], z[2 * i + 1], `${L} ${k}`)) }
    // Heli und Glider: Grenze 0 und darunter gilt im angezeigten Wert, wie die Tabelle sie zeigt
    if (L === 'glider') { const p = S.neuesProjekt(b, FENSTER); p.grenzen['lua:hoehe'] = { warnung: -5, alarm: 0 }; assert.match(gilt(L, [bauen(p, b).text])[0], /mon={[^}]*lua:hoehe={1=ueber 2=-5 3=0 /) }
    if (L === 'heli') { const p = S.neuesProjekt(b, FENSTER); p.grenzen['lua:reglertemp'] = { warnung: -5, alarm: 0 }; assert.match(gilt(L, [bauen(p, b).text])[0], /g=0 [^}]*o=-5/) }
  }
})

test('Zurücklesen: «aus» samt «auch bei Motor aus» bleibt vollständig, auch wo die Grenze ab Werk aus ist', () => {
  for (const b of Object.values(B)) for (const w of b.werte.filter((x) => x.grenzeRichtung && !x.immerAlarm)) {
    const k = `lua:${w.s}`
    for (const g of [{ aus: true, beiMotorAus: false }, { aus: true }, { aus: true, ansage: false }]) {
      const p = S.neuesProjekt(b, FENSTER); p.grenzen[k] = g
      const text = bauen(p, b).text, q = S.projektAusDatei(F.lesen(text), b, FENSTER)
      assert.deepStrictEqual(q.grenzen[k], g, `${b.lua} ${k}`); assert.strictEqual(bauen(q, b).text, text)
    }
  }
})

test('Gas Engine: negativer Faktor bei einem Wert mit Grenze sperrt die Datei', () => {
  for (const b of [B.gas_ecu, B.gas_carb]) {
    const p = S.neuesProjekt(b, FENSTER); p.werte = { 'lua:cht_max': { faktor: -1 }, 'lua:cht1': { faktor: -1 } }
    assert.deepStrictEqual(S.bauenMitWaechter(p, meta(b)).fehler, ['faktorNegativ|lua:cht_max'])
  }
  const g = S.neuesProjekt(B.glider, FENSTER); g.werte = { 'lua:empfang': { faktor: -1 } }; assert.deepStrictEqual(S.bauenMitWaechter(g, meta(B.glider)).fehler, [])
})

test('neues Projekt: keine Grenzen in Projekt und Datei, Werkgrenze folgt Akkuart und Zellenzahl', () => {
  for (const b of Object.values(B)) {
    const p = S.neuesProjekt(b, FENSTER)
    assert.deepStrictEqual(p.grenzen, {})
    assert.deepStrictEqual(bauen(p, b).daten.grenzen, {}, b.lua)
  }
  const jet = (e) => { const g = P.werkGrenzen(B.jet, e, {})['lua:ecu_akku']; return [g.warnung, g.alarm] }
  assert.deepStrictEqual(jet({}), [7.4, 7])
  assert.deepStrictEqual(jet({ ecu_zellen: 3 }), [11.1, 10.5])
  assert.deepStrictEqual(jet({ ecu_art: 2, ecu_zellen: 2 }), [6.2, 6])
  // Wert-Anpassung: Werkgrenze in der angezeigten Einheit
  assert.strictEqual(P.werkGrenzen(B.electric, {}, { 'lua:reglertemp': { faktor: 1.8, versatz: 32 } })['lua:reglertemp'].alarm, 185)
})

test('eine eigene Stufe: die andere steht mit der Werkgrenze in der Datei, eingetippte Werte bleiben immer', () => {
  const p = S.neuesProjekt(B.electric, FENSTER)
  p.einstellungen.akkuart = 3
  p.grenzen = { 'lua:zelle': { warnung: 3.1 }, 'lua:strom': { alarm: false }, 'lua:akku_proz': { warnung: 30 } }
  const d = bauen(p, B.electric).daten.grenzen
  assert.deepStrictEqual(d['lua:zelle'], { warnung: 3.1, alarm: 2.8, vibration: false })
  assert.deepStrictEqual(d['lua:strom'], { warnung: 80, vibration: false })
  assert.deepStrictEqual(d['lua:akku_proz'], { warnung: 30, alarm: 20, vibration: false })
})

test('bestehende Projekte: Werkwerte raus, eigene Werte und abgeschaltete Stufen bleiben', () => {
  const alt = { einstellungen: { akkuart: 3 }, werte: {}, ansichten: [], grenzen: { ...JSON.parse(JSON.stringify(B.electric.standard.grenzen)),
    'lua:strom': { richtung: 'ueber', warnung: 45, alarm: 100, ansage: true, vibration: false },
    'lua:reglertemp': { richtung: 'ueber', alarm: 85, ansage: true, vibration: false },
    'lua:hoehe': { richtung: 'ueber', aus: true, ansage: true, vibration: false },
    'lua:lq': { richtung: 'unter', warnung: 70, alarm: 50, ansage: false, vibration: true, beiMotorAus: false },
    'sensor:0B50:1': { richtung: 'unter', alarm: 5 } } }
  const neu = P.umstellen(alt, B.electric)
  assert.deepStrictEqual(neu.grenzen, { 'lua:strom': { warnung: 45, alarm: 100 }, 'lua:reglertemp': { warnung: false, alarm: 85 }, 'lua:hoehe': { aus: true },
    'lua:lq': { ansage: false, vibration: true, beiMotorAus: false }, 'sensor:0B50:1': { richtung: 'unter', alarm: 5 } })
  assert.strictEqual(P.umstellen(neu, B.electric), neu, 'nur einmal')
  // Heli: BEC ab Werk aus. Im alten Projekt eingeschaltet, bleibt eingeschaltet
  const heli = P.umstellen({ einstellungen: {}, werte: {}, ansichten: [], grenzen: { 'lua:bec': { richtung: 'unter', warnung: 7.2, alarm: 7 }, 'lua:verbraucht': { ...B.heli.standard.grenzen['lua:verbraucht'] } } }, B.heli)
  assert.deepStrictEqual(heli.grenzen, { 'lua:bec': { aus: false } })
  assert.deepStrictEqual(P.grenzenDatei(heli, B.heli)['lua:bec'], { warnung: 7.2, alarm: 7 })
  // ganz aus mit eigenen Zahlen: bleibt aus, die Zahlen bleiben
  const aus = P.umstellen({ einstellungen: {}, werte: {}, ansichten: [], grenzen: { 'lua:bec': { aus: true, warnung: 6, alarm: 5 } } }, B.heli)
  assert.strictEqual(P.wirksam(aus.grenzen['lua:bec'], P.werkGrenzen(B.heli, {}, {})['lua:bec']).aus, true); assert.strictEqual(aus.grenzen['lua:bec'].warnung, 6)
})

test('Gas Engine: Wert auf einer Stufe, die das Lua nicht hat, kommt auf die vorhandene', () => {
  for (const b of [B.gas_ecu, B.gas_carb]) {
    const p = P.umstellen({ einstellungen: {}, werte: {}, ansichten: [], grenzen: { 'lua:restzeit': { richtung: 'unter', warnung: 5 }, 'lua:cht_diff': { richtung: 'ueber', alarm: 60 }, 'lua:akku_diff': { richtung: 'ueber', warnung: 0.2, alarm: 0.4 } } }, b)
    assert.deepStrictEqual(P.grenzenDatei(p, b), { 'lua:restzeit': { alarm: 5 }, 'lua:cht_diff': { warnung: 60 }, 'lua:akku_diff': { warnung: 0.2 } })
  }
})

test('Änderungen vom Sender: nur, was von der Werkgrenze der jetzigen Akkuart abweicht', () => {
  const p = { ...S.neuesProjekt(B.electric, FENSTER), grenzen: { 'lua:strom': { alarm: 90 } } }
  const r = P.funkeUebernehmen(p, { einstellungen: { akkuart: 3 }, grenzen: { 'lua:zelle': { aus: false, warnung: 3, alarm: 2.8 }, 'lua:strom': { aus: false, warnung: 60, alarm: 90 }, 'lua:lq': { aus: false, warnung: false, alarm: 40 }, 'lua:rssi': { aus: true } } }, B.electric)
  assert.deepStrictEqual(r.grenzen, { 'lua:strom': { warnung: 60, alarm: 90 }, 'lua:lq': { warnung: false, alarm: 40 }, 'lua:rssi': { aus: true } })
})

test('nur Min oder nur Max gesetzt: der andere Wert steht mit in der Datei', () => {
  const p = S.neuesProjekt(B.electric, FENSTER)
  p.ansichten = [{ breite: 800, hoehe: 480, plaetze: [{ x: 8, y: 60, b: 200, h: 200, w: 'lua:strom', max: 60 }, { x: 220, y: 60, b: 200, h: 200, w: 'kanal:1', min: -100 }, { x: 440, y: 60, b: 200, h: 200, w: 'lua:strom' }] }]
  const q = bauen(p, B.electric).daten.ansichten[0].plaetze
  assert.deepStrictEqual(q.map((x) => [x.min, x.max]), [[0, 60], [-100, 100], [undefined, undefined]])
})

test('kleiner Faktor bleibt genau, ohne Exponent, und das Lua liest ihn', { skip: false }, (t) => {
  for (const f of [0.00015, 0.00012, 0.0001, 0.00123456, -0.00015]) {
    const l = F.literal(f)
    assert.doesNotMatch(l, /e/i); assert.ok(Math.abs(Number(l) - f) <= Math.abs(f) * 1e-4, l)
  }
  assert.strictEqual(F.literal(3.5), '3.5000')
  if (ohne) return t.diagnostic('ohne Vergleich mit dem Lua')
  const p = S.neuesProjekt(B.electric, FENSTER)
  p.werte = { 'lua:hoehe': { faktor: 0.00015 } }; p.grenzen = { 'lua:hoehe': { warnung: 0.03, alarm: 0.06 } }
  assert.match(gilt('electric', [bauen(p, B.electric).text])[0], /hoeheA=400 .*hoeheW=200 /)
})
