'use strict'
// Tests für Jet 0.13.0 auf der einheitlichen Linie: Presets «Original», «Gross» und «Viele Werte» nach seite1.lua,
// reservierte Flächen (Zählertaste «Läufe» 6/434/192/40 wie Electric), Gruppen wie im Funkenmenü, Erlaubnis unverändert.

const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const LINIE = require('../src/oberflaeche/linie')
const S = require('../src/studio/studio')

// Studio-Beschreibung vor der Linie (Lua-Studio 0.17.1, Jet 0.11.0; Einstellungen gleich wie jet-lua 0.12.1)
const ALT = JSON.parse(fs.readFileSync(path.join(__dirname, 'eingefroren/jet-0.11.0.json'), 'utf8'))
const NEU = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/luas/jet.json'), 'utf8'))
const ueberlappt = (p, q) => p.x < q.x + q.b && q.x < p.x + p.b && p.y < q.y + q.h && q.y < p.y + p.h
const lage = (p) => [p.x, p.y, p.b, p.h]

// Einstellungen, die Jet annimmt: studio.lua einstellung() mit felder.lua M.studioEinstellung (jede Einstellung ausser
// Sensoren, Grenzwerte, «Alarm auch bei Turbine aus», Felder und Art "q"), Schlüssel in snake_case. Gleich für
// jet-lua 0.12.1 (Commit 3ba0aaf) und 0.13.0 (Commit d7a55a7).
const LUA_ERLAUBT = ['ansage', 'design', 'ecu_art', 'ecu_zellen', 'flug_min', 'gas_inv', 'hersteller', 'kf1', 'kf2', 'kf3', 'kp1', 'kp2', 'kp3',
  'kraft_art', 'kraft_stufen', 'lauf_ans', 'leerlauf', 'rpm_faktor', 'sg_hoehe', 'sg_kraft', 'sg_zeit', 'sport_hornet', 'sprache', 'sw1_name',
  'sw2_name', 'tank', 'ton', 'vibration', 'vs_ecu', 'warn_ansage', 'wdh']

test('Versionsweiche Jet: Linie ab 0.13.0, Presets Original, Gross, Viele Werte', () => {
  assert.strictEqual(LINIE.istLinie('jet', '0.12.1'), false)
  assert.strictEqual(LINIE.istLinie('jet', '0.13.0'), true)
  assert.deepStrictEqual(LINIE.presets('jet').map((x) => x.s), ['original', 'gross', 'viele'])
  assert.deepStrictEqual(S.presets(NEU).map((x) => x.s), ['original', 'gross', 'viele'], '«Heutiges Aussehen» und «Standard des Luas» entfallen')
  assert.deepStrictEqual(S.presets(NEU).map((x) => x.verworfen), [[], [], []])
  assert.ok(S.presets(ALT).some((x) => x.s === 'original'), 'alte Beschreibung: bisherige Vorlage «Original»')
  assert.ok(!S.presets(ALT).some((x) => x.s === 'gross'), 'alte Beschreibung: keine Presets der Linie')
})

test('Presets Jet: sieben Grössen, sauber auf dem Raster, Mindestgrössen, nichts auf reservierten Flächen', () => {
  const res = NEU.reserviert
  for (const x of LINIE.presets('jet')) {
    assert.deepStrictEqual(x.ansichten.map((a) => `${a.breite}x${a.hoehe}`), ['784x316', '800x480', '640x360', '480x320', '630x258', '472x210', '480x272'])
    for (const a of x.ansichten) {
      const f = a.breite / 800
      a.plaetze.forEach((q, i) => {
        const [mb, mh] = LINIE.MINDEST[q.darstellung]
        assert.ok(q.b >= Math.round(mb * f) && q.h >= Math.round(mh * f), `${x.s} ${a.breite} Platz ${i} Mindestgrösse`)
        assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.b <= a.breite && q.y + q.h <= a.hoehe, `${x.s} ${a.breite} Platz ${i} im Bild`)
        a.plaetze.forEach((o, j) => { if (j > i) assert.ok(!ueberlappt(q, o), `${x.s} ${a.breite} ${i}/${j} überlappen`) })
        for (const r of res.filter((z) => z.breite === a.breite && z.hoehe === a.hoehe)) assert.ok(!ueberlappt(q, r), `${x.s} ${a.breite} Platz ${i} reserviert`)
        const def = NEU.werte.find((w) => `lua:${w.s}` === q.w)
        assert.ok(def && def.darstellungen.includes(q.darstellung), `${x.s} ${a.breite} ${q.w} als ${q.darstellung}`)
      })
    }
  }
})

test('Jet Vollbild 800 × 480 wie seite1.lua: Ringe, STATUS 192 breit, Zählertaste reserviert, sechs Kacheln', () => {
  const o = LINIE.presets('jet')[0]
  const v = o.ansichten.find((a) => a.breite === 800)
  assert.deepStrictEqual(v.plaetze.map(lage), [[6, 82, 192, 196], [204, 82, 192, 196], [403, 82, 192, 196], [601, 82, 192, 196],
    [6, 284, 192, 144], [204, 284, 192, 92], [403, 284, 192, 92], [601, 284, 192, 92], [204, 382, 192, 92], [403, 382, 192, 92], [601, 382, 192, 92]])
  assert.deepStrictEqual(v.plaetze.map((q) => q.w), ['lua:drehzahl', 'lua:egt', 'lua:kraftstoff_proz', 'lua:ecu_akku', 'lua:status',
    'lua:fluss', 'lua:pumpe', 'lua:schub', 'lua:hoehe', 'lua:speed', 'lua:empfang'])
  assert.strictEqual(v.plaetze[4].darstellung, 'status')
  // Kompakt 784 × 316: vier Ringe, STATUS als erstes Feld, Läufe als letztes
  const k = o.ansichten.find((a) => a.breite === 784)
  assert.deepStrictEqual(k.plaetze.slice(0, 4).map(lage), [[5, 41, 189, 144], [199, 41, 189, 144], [394, 41, 189, 144], [589, 41, 189, 144]])
  assert.deepStrictEqual(k.plaetze.map((q) => q.w), ['lua:drehzahl', 'lua:egt', 'lua:kraftstoff_proz', 'lua:ecu_akku', 'lua:status', 'lua:fluss',
    'lua:pumpe', 'lua:schub', 'lua:hoehe', 'lua:speed', 'lua:empfang', 'lua:laeufe'])
  assert.strictEqual(k.plaetze[4].darstellung, 'status')
})

test('jet.json 0.13.0: reserviert nach der Linie, Zählertaste 6/434/192/40, standard wie Preset «Original»', () => {
  assert.strictEqual(NEU.luaVersion, '0.13.0')
  const je = (b, h) => NEU.reserviert.filter((x) => x.breite === b && x.hoehe === h).map(lage)
  assert.deepStrictEqual(je(800, 480), [[0, 0, 800, 76], [6, 434, 192, 40]])
  assert.deepStrictEqual(je(784, 316), [[0, 0, 784, 36]])
  assert.deepStrictEqual(NEU.reserviert.map(lage), LINIE.reserviert('jet', LINIE.LUAS.jet.zaehler).map(lage))
  const o = LINIE.presets('jet')[0]
  assert.deepStrictEqual(NEU.standard.ansichten, o.ansichten.slice(0, 2).map((a) => ({ breite: a.breite, hoehe: a.hoehe, plaetze: a.plaetze })))
  assert.deepStrictEqual(NEU.vorlagen, [])
})

test('jet.json 0.13.0: was Lua-Studio setzen darf, bleibt Schlüssel für Schlüssel gleich; Gruppen wie im Funkenmenü', () => {
  const ohne = (e) => { const x = { ...e }; delete x.gruppe; return JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k]])) }
  assert.deepStrictEqual(NEU.einstellungen.map((e) => e.s), ALT.einstellungen.map((e) => e.s))
  assert.strictEqual(NEU.einstellungen.length, 25)
  for (const e of ALT.einstellungen) assert.strictEqual(ohne(NEU.einstellungen.find((x) => x.s === e.s)), ohne(e), e.s)
  for (const e of NEU.einstellungen) assert.ok(LUA_ERLAUBT.includes(e.s), `${e.s} nimmt Jet 0.13.0 an`)
  // Werte: die bisherigen 18 unverändert, dazu Empfang 2 und Empfängerakku 2 (seit Jet 0.12.0 im Lua)
  for (const w of ALT.werte) assert.deepStrictEqual(NEU.werte.find((x) => x.s === w.s), w, w.s)
  assert.deepStrictEqual(NEU.werte.map((w) => w.s).filter((s) => !ALT.werte.some((w) => w.s === s)), ['empfang_2', 'rx_akku_2'])
  for (const k of Object.keys(ALT.standard.grenzen)) assert.deepStrictEqual(NEU.standard.grenzen[k], ALT.standard.grenzen[k], k)
  for (const k of ['lua', 'beiMotorAus', 'formate']) assert.deepStrictEqual(NEU[k], ALT[k], k)
  const gruppen = [...new Set(NEU.einstellungen.map((e) => e.gruppe.de))]
  // Reihenfolge im Reiter nach «menue» (Funkenmenü); in der Datei bleibt die Reihenfolge der Einstellungen wie bisher
  assert.deepStrictEqual(gruppen.slice().sort(), LINIE.LUAS.jet.menue.filter((x) => x !== 'grenzen').slice().sort())
  assert.deepStrictEqual(NEU.einstellungen.filter((e) => e.gruppe.de === 'Warnungen').map((e) => e.s), ['ansage', 'warn_ansage', 'wdh', 'ton', 'vibration'])
  assert.ok(NEU.einstellungen.every((e) => e.gruppe.en), 'jede Gruppe auch englisch')
  // jeder Wert in genau einer Gruppe der Liste «Wert wählen»
  const inGruppen = LINIE.LUAS.jet.gruppen.flatMap((g) => g.werte)
  assert.deepStrictEqual(inGruppen.slice().sort(), NEU.werte.map((w) => w.s).sort())
})

test('Jet: bestehendes Projekt, Studio-Datei (Format v1) mit alter und neuer Beschreibung Byte für Byte gleich', () => {
  const F = require('../src/format/format')
  const projekt = S.neuesProjekt(ALT, { fenster: [{ breite: 784, hoehe: 316 }, { breite: 800, hoehe: 480 }] })
  projekt.einstellungen.tank = 2500; projekt.einstellungen.ansage = false; projekt.einstellungen.wdh = 20
  projekt.grenzen['lua:egt'] = { ...projekt.grenzen['lua:egt'], warnung: 700, alarm: 740 }
  const meta = (b) => ({ funke: 'X', modell: 'Test', luaVersion: '0.11.0', formate: [1], immerAlarm: [], extra: [],
    werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])) })
  const alt = F.bauen(S.dateiDaten(projekt, meta(ALT))).text
  const neu = F.bauen(S.dateiDaten(projekt, meta(NEU))).text
  assert.ok(alt.length > 500)
  assert.strictEqual(neu, alt)
  assert.match(alt, /tank/)
})
