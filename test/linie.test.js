'use strict'
// Tests für die einheitliche Linie (ab 0.18.0): Raster und Presets mit denselben Zahlen wie linie.lua 1.0.0,
// reservierte Flächen, Beschreibung Electric 0.15.0 und Verträglichkeit mit bestehenden Projekten.

const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')
const LINIE = require('../src/oberflaeche/linie')
const S = require('../src/studio/studio')

const ALT = JSON.parse(fs.readFileSync(path.join(__dirname, 'eingefroren/electric-0.14.1.json'), 'utf8'))
const NEU = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/luas/electric.json'), 'utf8'))
const ueberlappt = (p, q) => p.x < q.x + q.b && q.x < p.x + p.b && p.y < q.y + q.h && q.y < p.y + p.h
const lage = (p) => [p.x, p.y, p.b, p.h]

test('Raster wie Z.layout in linie.lua: Vollbild 800 × 480 und Kompakt 784 × 316', () => {
  const v = LINIE.layout(800, 480)
  assert.deepStrictEqual([v.kompakt, v.gp, v.sb, v.top, v.mh, v.y0, v.ringH, v.spB], [false, 6, 44, 50, 26, 82, 196, 192.5])
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => Math.floor(LINIE.spalte(v, i + 1))), [6, 204, 403, 601])
  const k = LINIE.layout(784, 316)
  assert.deepStrictEqual([k.kompakt, k.gp, k.kh, k.y0, k.ringH], [true, 5, 36, 41, 144])
  assert.deepStrictEqual([0, 1, 2, 3].map((i) => Math.floor(LINIE.spalte(k, i + 1))), [5, 199, 394, 589])
})

test('Reservierte Flächen: Kopfleiste und Meldezeile, Leiste, Zählertaste 6/434/192/40', () => {
  const r = LINIE.reserviert('electric', { de: 'Z', en: 'Z' })
  const je = (b, h) => r.filter((x) => x.breite === b && x.hoehe === h).map(lage)
  assert.deepStrictEqual(je(800, 480), [[0, 0, 800, 76], [6, 434, 192, 40]])
  assert.deepStrictEqual(je(784, 316), [[0, 0, 784, 36]])
  for (const [b, h] of [...LINIE.VOLLBILD, ...LINIE.KOMPAKT]) assert.strictEqual(je(b, h).length >= 1, true, `${b} × ${h}`)
  assert.deepStrictEqual(NEU.reserviert.map(lage), r.map(lage), 'electric.json nimmt dieselben Flächen')
})

test('Presets Electric: Original, Gross, Viele Werte in allen sechs Grössen, sauber auf dem Raster', () => {
  const p = LINIE.presets('electric')
  assert.deepStrictEqual(p.map((x) => x.s), ['original', 'gross', 'viele'])
  const res = LINIE.reserviert('electric', { de: 'Z' })
  for (const x of p) {
    assert.strictEqual(x.ansichten.length, 6)
    for (const a of x.ansichten) {
      assert.ok(a.plaetze.length <= 16, `${x.s} ${a.breite}: höchstens 16 Plätze`)
      const f = a.breite / 800
      a.plaetze.forEach((q, i) => {
        const [mb, mh] = LINIE.MINDEST[q.darstellung]
        assert.ok(q.b >= Math.round(mb * f) && q.h >= Math.round(mh * f), `${x.s} ${a.breite} Platz ${i} Mindestgrösse`)
        assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.b <= a.breite && q.y + q.h <= a.hoehe, `${x.s} ${a.breite} Platz ${i} im Bild`)
        a.plaetze.forEach((o, j) => { if (j > i) assert.ok(!ueberlappt(q, o), `${x.s} ${a.breite} ${i}/${j} überlappen`) })
        for (const r of res.filter((z) => z.breite === a.breite && z.hoehe === a.hoehe)) assert.ok(!ueberlappt(q, r), `${x.s} ${a.breite} Platz ${i} reserviert`)
      })
    }
  }
  // Zahlen aus den Skizzen des Konzepts (800 × 480)
  const v = (s) => p.find((x) => x.s === s).ansichten.find((a) => a.breite === 800)
  assert.deepStrictEqual(v('original').plaetze.map(lage).slice(0, 5), [[6, 82, 192, 196], [204, 82, 192, 196], [403, 82, 192, 196], [601, 82, 192, 196], [6, 284, 192, 144]])
  assert.deepStrictEqual(v('original').plaetze.slice(5).map((q) => q.y), [284, 284, 284, 382, 382, 382])
  assert.strictEqual(v('original').plaetze.length, 11)
  assert.strictEqual(v('gross').plaetze.length, 8)
  assert.deepStrictEqual(v('gross').plaetze.slice(5).map(lage), [[204, 284, 192, 144], [403, 284, 192, 144], [601, 284, 192, 144]])
  assert.strictEqual(v('viele').plaetze.length, 15)
  assert.deepStrictEqual([...new Set(v('viele').plaetze.slice(0, 8).map((q) => q.y))], [88, 186])
  // Kompakt: in allen Presets gleich
  const k = (s) => JSON.stringify(p.find((x) => x.s === s).ansichten.find((a) => a.breite === 784).plaetze)
  assert.strictEqual(k('original'), k('gross')); assert.strictEqual(k('original'), k('viele'))
})

test('Electric: Zusatzzeile, Bereich und Farbe gehören zum Wert (wandern beim Tauschen mit)', () => {
  const o = LINIE.presets('electric')[0].ansichten.find((a) => a.breite === 800)
  const strom = o.plaetze.find((q) => q.w === 'lua:strom')
  assert.deepStrictEqual([strom.zusatz, strom.min, strom.max, strom.farbe], ['max', 0, 120, undefined])
  const akku = o.plaetze.find((q) => q.w === 'lua:akku_proz')
  assert.deepStrictEqual(akku.farbe, [139, 194, 24])
})

test('Versionsweiche: Linie erst ab Electric 0.15.0, andere Luas noch nicht', () => {
  assert.strictEqual(LINIE.istLinie('electric', '0.14.1'), false)
  assert.strictEqual(LINIE.istLinie('electric', '0.15.0'), true)
  assert.strictEqual(LINIE.istLinie('electric', null), true)
  for (const l of ['heli', 'jet', 'glider', 'dlg', 'gas_ecu', 'gas_carb']) { assert.strictEqual(LINIE.istLinie(l, '9.9.9'), false); assert.strictEqual(LINIE.presets(l), null) }
  // Studio-Kern: Presets aus der Linie, «Standard des Luas» entfällt
  assert.deepStrictEqual(S.presets(NEU).map((x) => x.s), ['original', 'gross', 'viele'])
  assert.ok(S.presets(ALT).some((x) => x.s === 'original'), 'alte Beschreibung: bisherige Vorlage')
})

test('electric.json 0.15.0: was Lua-Studio setzen darf, bleibt gleich; Gruppen wie im Funkenmenü', () => {
  const ohne = (e) => { const x = { ...e }; delete x.gruppe; return JSON.stringify(x) }
  assert.deepStrictEqual(new Set(NEU.einstellungen.map((e) => e.s)), new Set(ALT.einstellungen.map((e) => e.s)))
  assert.strictEqual(NEU.einstellungen.length, 31)
  for (const e of ALT.einstellungen) assert.strictEqual(ohne(NEU.einstellungen.find((x) => x.s === e.s)), ohne(e), e.s)
  assert.deepStrictEqual(NEU.werte, ALT.werte)
  assert.strictEqual(NEU.werte.length, 30)
  assert.deepStrictEqual(NEU.standard.grenzen, ALT.standard.grenzen)
  const gruppen = [...new Set(NEU.einstellungen.map((e) => e.gruppe.de))]
  assert.deepStrictEqual(gruppen, ['Akku', 'Flug', 'Warnungen', 'Schalter', 'Ansagen', 'Anzeige'])
  assert.deepStrictEqual(NEU.einstellungen.filter((e) => e.gruppe.de === 'Warnungen').map((e) => e.s), ['ansage', 'warn_ansage', 'wdh', 'ton', 'vibration'])
  assert.deepStrictEqual(LINIE.LUAS.electric.menue, ['Akku', 'Flug', 'grenzen', 'Warnungen', 'Schalter', 'Ansagen', 'Anzeige'])
  // jede Gruppe des Menüs (ausser der Grenzwert-Tabelle) gibt es in der Beschreibung
  for (const g of LINIE.LUAS.electric.menue.filter((x) => x !== 'grenzen')) assert.ok(gruppen.includes(g), g)
})

test('Bestehendes Projekt: Studio-Datei mit alter und neuer Beschreibung Byte für Byte gleich', () => {
  const F = require('../src/format/format')
  // Projekt wie mit Lua-Studio 0.17 angelegt (alte Anordnung, eigene Einstellungen und Grenzen)
  const projekt = S.neuesProjekt(ALT, { fenster: [{ breite: 784, hoehe: 316 }, { breite: 800, hoehe: 480 }] })
  projekt.einstellungen.kapaz = 5000; projekt.einstellungen.ansage = false
  projekt.grenzen['lua:strom'] = { ...projekt.grenzen['lua:strom'], warnung: 90 }
  const meta = (b) => ({ funke: 'X', modell: 'Test', luaVersion: '0.14.1', formate: [1, 2], immerAlarm: [], extra: [],
    werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])) })
  const alt = F.bauen(S.dateiDaten(projekt, meta(ALT))).text
  const neu = F.bauen(S.dateiDaten(projekt, meta(NEU))).text
  assert.ok(alt.length > 500)
  assert.strictEqual(neu, alt)
})
