'use strict'
// Tests für Glider 0.11.0 auf der einheitlichen Linie: Presets «Original» und «Reiner Segler» nach seite1.lua bzw. dem
// Kompakt-Raster, reservierte Flächen, Gruppen wie im Funkenmenü, Erlaubnis und Format v1 unverändert.

const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const LINIE = require('../src/oberflaeche/linie')
const S = require('../src/studio/studio')

const ALT = JSON.parse(fs.readFileSync(path.join(__dirname, 'eingefroren/glider-0.10.1.json'), 'utf8'))
const NEU = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/luas/glider.json'), 'utf8'))
const ueberlappt = (p, q) => p.x < q.x + q.b && q.x < p.x + p.b && p.y < q.y + q.h && q.y < p.y + p.h
const lage = (p) => [p.x, p.y, p.b, p.h]

// Einstellungen, die Glider 0.11.0 aus einer Studio-Datei annimmt: studio.lua einstellFelder(F) mit felder.lua 0.11.0
// (segler-lua, Commit ee6282e; jede Einstellung ausser Art "q" und GRENZFELD), Schlüssel in snake_case
const LUA_ERLAUBT = ['a1_rolle', 'a1_s', 'a1_typ', 'a2_rolle', 'a2_s', 'a2_typ', 'a3_rolle', 'a3_s', 'a3_typ', 'ak_quelle', 'ans_ak', 'ans_th',
  'ansage', 'd_mot', 'design', 'end_h', 'gas_ab', 'gas_inv', 'hoehe_alle', 'k1', 'k2', 'k3', 'kap', 'kf1', 'kf2', 'kf3', 'kp1', 'kp2', 'kp3',
  'l1', 'l2', 'l3', 'min_s', 'modell', 'motor_pos', 'p_quelle', 'pause', 'ruhig_s', 'schlepp_pos', 'sink_s', 'skala', 'sperre', 'sprache',
  'start_h', 'start_seite', 'sw1_inv', 'sw1_name', 'sw2_inv', 'sw2_name', 'th_ab', 'th_ruhe', 'th_s', 'verlauf', 'verlauf_min', 'vfr_a',
  'vfr_w', 'vibration', 'warn_ansage', 'z_diff', 'zahl', 'zeit_alle']

test('Versionsweiche Glider: Linie ab 0.11.0, Presets nur Original und Reiner Segler', () => {
  assert.strictEqual(LINIE.istLinie('glider', '0.10.1'), false)
  assert.strictEqual(LINIE.istLinie('glider', '0.11.0'), true)
  assert.deepStrictEqual(LINIE.presets('glider').map((x) => x.s), ['original', 'original_segler'])
  assert.deepStrictEqual(S.presets(NEU).map((x) => x.s), ['original', 'original_segler'])
  assert.deepStrictEqual(S.presets(NEU).map((x) => x.verworfen), [[], []])
  assert.deepStrictEqual(S.presets(ALT).map((x) => x.s).slice(0, 2), ['original', 'original_segler'], 'alte Beschreibung: bisherige Vorlagen')
  assert.strictEqual(S.presets(ALT)[0].name.de, 'Original (wie das Lua)')
})

test('Presets Glider: sieben Grössen, sauber auf dem Raster, Mindestgrössen, nichts auf reservierten Flächen', () => {
  const res = NEU.reserviert
  for (const x of LINIE.presets('glider')) {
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

test('Glider Vollbild 800 × 480 wie seite1.lua: Kacheln 38/31/31 %, Verlauf, Leiste unten', () => {
  const [o, seg] = LINIE.presets('glider')
  const v = o.ansichten.find((a) => a.breite === 800)
  assert.deepStrictEqual(v.plaetze.map(lage), [[6, 82, 294, 196], [306, 82, 240, 196], [553, 82, 240, 196], [6, 284, 788, 132],
    [6, 422, 258, 52], [270, 422, 258, 52], [535, 422, 258, 52]])
  assert.deepStrictEqual(v.plaetze.map((q) => q.w), ['lua:vario', 'lua:hoehe', 'lua:flugzeit', 'lua:vario', 'lua:empf_u', 'lua:antrieb_proz', 'lua:empfang'])
  assert.deepStrictEqual(v.plaetze.map((q) => q.darstellung), ['zahl', 'zahl', 'zahl', 'kurve', 'zahl', 'zahl', 'zahl'])
  // Reiner Segler: Leiste ohne Antrieb (wie das Lua ohne Antriebsakku), Kompakt dritter Ring Empfang
  const vs = seg.ansichten.find((a) => a.breite === 800)
  assert.deepStrictEqual(vs.plaetze.slice(4).map((q) => [q.w, ...lage(q)]), [['lua:empf_u', 6, 422, 391, 52], ['lua:empfang', 403, 422, 391, 52]])
  const ks = seg.ansichten.find((a) => a.breite === 784)
  assert.deepStrictEqual(ks.plaetze.slice(0, 4).map((q) => q.w), ['lua:vario', 'lua:hoehe', 'lua:empfang', 'lua:empf_u'])
  // Kompakt 784 × 316 nach dem Raster der Linie: Ringe y 41 / 144 hoch, Felder 58 hoch, Feld 1 als Zahl
  const k = o.ansichten.find((a) => a.breite === 784)
  assert.deepStrictEqual(k.plaetze.slice(0, 4).map(lage), [[5, 41, 189, 144], [199, 41, 189, 144], [394, 41, 189, 144], [589, 41, 189, 144]])
  assert.deepStrictEqual([...new Set(k.plaetze.slice(4).map((q) => q.y))], [190, 253])
  assert.ok(k.plaetze.slice(4).every((q) => q.darstellung === 'zahl' && q.h === 58))
  assert.deepStrictEqual(k.plaetze.map((q) => q.w), ['lua:vario', 'lua:hoehe', 'lua:antrieb_proz', 'lua:empf_u', 'lua:phase_zeit', 'lua:ausklinkhoehe',
    'lua:hoehe_max', 'lua:vario_mittel', 'lua:speed', 'lua:strom', 'lua:verbrauch', 'lua:thermik_gewinn'])
  // Electric bleibt unverändert: Feld 1 im Kompaktfenster als Balken
  assert.strictEqual(LINIE.presets('electric')[0].ansichten[0].plaetze[4].darstellung, 'balken_w')
})

test('glider.json 0.11.0: reserviert nach der Linie, standard wie Preset «Original»', () => {
  assert.strictEqual(NEU.luaVersion, '0.11.0')
  const je = (b, h) => NEU.reserviert.filter((x) => x.breite === b && x.hoehe === h).map(lage)
  assert.deepStrictEqual(je(800, 480), [[0, 0, 800, 76]])
  assert.deepStrictEqual(je(480, 320), [[0, 0, 480, 45]])
  assert.deepStrictEqual(je(480, 272), [[0, 0, 480, 42]])
  assert.deepStrictEqual(je(784, 316), [[0, 0, 784, 36]])
  assert.deepStrictEqual(NEU.reserviert.filter((x) => !(x.breite === 480 && x.hoehe === 272)).map(lage), LINIE.reserviert('glider').map(lage))
  const o = LINIE.presets('glider')[0]
  assert.deepStrictEqual(NEU.standard.ansichten, o.ansichten.slice(0, 2).map((a) => ({ breite: a.breite, hoehe: a.hoehe, plaetze: a.plaetze })))
})

test('glider.json 0.11.0: was Lua-Studio setzen darf, bleibt Schlüssel für Schlüssel gleich; Gruppen wie im Funkenmenü', () => {
  const ohne = (e) => { const x = { ...e }; delete x.gruppe; return JSON.stringify(Object.keys(x).sort().map((k) => [k, x[k]])) }
  assert.deepStrictEqual(NEU.einstellungen.map((e) => e.s), ALT.einstellungen.map((e) => e.s))
  assert.strictEqual(NEU.einstellungen.length, 49)
  for (const e of ALT.einstellungen) assert.strictEqual(ohne(NEU.einstellungen.find((x) => x.s === e.s)), ohne(e), e.s)
  for (const e of NEU.einstellungen) assert.ok(LUA_ERLAUBT.includes(e.s), `${e.s} nimmt Glider 0.11.0 an`)
  assert.deepStrictEqual(NEU.werte, ALT.werte)
  assert.strictEqual(NEU.werte.length, 28)
  assert.deepStrictEqual(NEU.standard.grenzen, ALT.standard.grenzen)
  for (const k of ['lua', 'beiMotorAus', 'formate', 'hinweis']) assert.deepStrictEqual(NEU[k], ALT[k], k)
  const gruppen = [...new Set(NEU.einstellungen.map((e) => e.gruppe.de))]
  assert.deepStrictEqual(gruppen.slice().sort(), LINIE.LUAS.glider.menue.filter((x) => x !== 'grenzen').slice().sort())
  assert.deepStrictEqual(NEU.einstellungen.filter((e) => e.gruppe.de === 'Grenzwerte (0 = aus)').map((e) => e.s), ['vfr_w', 'vfr_a'])
  assert.deepStrictEqual(NEU.einstellungen.filter((e) => e.gruppe.de === 'Warnungen').map((e) => e.s), ['ansage', 'warn_ansage', 'zahl', 'vibration', 'pause', 'sperre'])
  assert.ok(NEU.einstellungen.every((e) => e.gruppe.en), 'jede Gruppe auch englisch')
})

test('Glider: bestehendes Projekt, Studio-Datei (Format v1) mit alter und neuer Beschreibung Byte für Byte gleich', () => {
  const F = require('../src/format/format')
  const projekt = S.neuesProjekt(ALT, { fenster: [{ breite: 784, hoehe: 316 }, { breite: 800, hoehe: 480 }] })
  projekt.einstellungen.kap = 2200; projekt.einstellungen.ansage = false; projekt.einstellungen.th_ab = 1.5
  projekt.grenzen['lua:hoehe'] = { ...projekt.grenzen['lua:hoehe'], warnung: 250, alarm: 300 }
  const meta = (b) => ({ funke: 'X', modell: 'Test', luaVersion: '0.10.1', formate: [1], immerAlarm: [], extra: [],
    werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])) })
  const alt = F.bauen(S.dateiDaten(projekt, meta(ALT))).text
  const neu = F.bauen(S.dateiDaten(projekt, meta(NEU))).text
  assert.ok(alt.length > 500)
  assert.strictEqual(neu, alt)
  assert.match(alt, /kap/)
})
