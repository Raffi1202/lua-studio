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
const HELI_ALT = JSON.parse(fs.readFileSync(path.join(__dirname, 'eingefroren/heli-1.20.0.json'), 'utf8'))
const HELI_NEU = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/luas/heli.json'), 'utf8'))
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

function sauberAufDemRaster(p, res) {
  for (const x of p) {
    assert.strictEqual(x.ansichten.length, 7)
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
}

test('Presets Electric: Original, Gross, Viele Werte in allen sieben Grössen, sauber auf dem Raster', () => {
  const p = LINIE.presets('electric')
  assert.deepStrictEqual(p.map((x) => x.s), ['original', 'gross', 'viele'])
  sauberAufDemRaster(p, LINIE.reserviert('electric', { de: 'Z' }))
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

test('Versionsweiche: Linie ab Electric 0.15.0, Heli 1.21.0, Jet 0.13.0, Glider 0.11.0, Gas Engine 1.18.0 / 0.18.0 und DLG 0.7.0', () => {
  assert.strictEqual(LINIE.istLinie('electric', '0.14.1'), false)
  assert.strictEqual(LINIE.istLinie('electric', '0.15.0'), true)
  assert.strictEqual(LINIE.istLinie('electric', null), true)
  assert.strictEqual(LINIE.istLinie('heli', '1.20.0'), false)
  assert.strictEqual(LINIE.istLinie('heli', '1.21.0'), true)
  assert.deepStrictEqual(S.presets(HELI_NEU).map((x) => x.s), ['original', 'gross', 'viele'])
  assert.ok(S.presets(HELI_ALT).some((x) => x.s === 'original'), 'Heli 1.20.0: bisherige Vorlage')
  for (const [l, vor, ab] of [['jet', '0.12.1', '0.13.0'], ['glider', '0.10.1', '0.11.0']]) { assert.strictEqual(LINIE.istLinie(l, vor), false, l); assert.strictEqual(LINIE.istLinie(l, ab), true, l) }
  assert.strictEqual(LINIE.istLinie('dlg', '0.6.0'), false)
  assert.strictEqual(LINIE.istLinie('dlg', '0.7.0'), true)
  for (const [l, vor, ab] of [['gas_ecu', '1.17.0', '1.18.0'], ['gas_carb', '0.17.0', '0.18.0']]) {
    assert.strictEqual(LINIE.istLinie(l, vor), false, l)
    assert.strictEqual(LINIE.istLinie(l, ab), true, l)
    assert.deepStrictEqual(LINIE.presets(l).map((x) => x.s), ['original'], l)
    // Studio-Kern: neue Beschreibung nur «Original» der Linie, alte Beschreibung bisherige Vorlagen
    const N = JSON.parse(fs.readFileSync(path.join(__dirname, `../src/luas/${l}.json`), 'utf8'))
    const A = JSON.parse(fs.readFileSync(path.join(__dirname, `eingefroren/${l}-${vor}.json`), 'utf8'))
    assert.deepStrictEqual(S.presets(N).map((x) => x.s), ['original'], l)
    assert.deepStrictEqual(S.presets(A).map((x) => x.s), ['original', 'standard'], l)
    assert.ok(S.presets(A)[0].ansichten.find((a) => a.breite === 800).plaetze.some((q) => q.darstellung === 'zylinder'), l)
  }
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

// ---------- Heli 1.21.0 ----------
test('Presets Heli: Governor und Zähler über Spalte 1–2 wie seite1.lua, sauber auf dem Raster', () => {
  const p = LINIE.presets('heli')
  assert.deepStrictEqual(p.map((x) => x.s), ['original', 'gross', 'viele'])
  sauberAufDemRaster(p, LINIE.reserviert('heli', null))
  const v = (s) => p.find((x) => x.s === s).ansichten.find((a) => a.breite === 800)
  // seite1.lua: Ringe y 82 (196), Governor x 6 y 284 b 391 (2 Spalten), darunter der Zähler, rechts 4 Kacheln (92)
  assert.deepStrictEqual(v('original').plaetze.map((q) => [q.w, q.darstellung, ...lage(q)]), [
    ['lua:akku_proz', 'ring', 6, 82, 192, 196], ['lua:drehzahl', 'ring', 204, 82, 192, 196], ['lua:strom', 'ring', 403, 82, 192, 196],
    ['lua:reglertemp', 'ring', 601, 82, 192, 196], ['lua:governor', 'status', 6, 284, 391, 134], ['lua:fluege', 'zahl', 6, 424, 391, 50],
    ['lua:rssi', 'zahl', 403, 284, 192, 92], ['lua:bec', 'zahl', 601, 284, 192, 92], ['lua:zelle', 'zahl', 403, 382, 192, 92],
    ['lua:verbraucht', 'zahl', 601, 382, 192, 92]])
  assert.strictEqual(v('gross').plaetze.length, 8)
  assert.strictEqual(v('viele').plaetze.length, 14)
  // Studio-Ansichten von Heli zeichnen keine Zählertaste: nur Kopfleiste/Meldezeile bzw. Leiste reserviert
  assert.deepStrictEqual(HELI_NEU.reserviert.filter((r) => r.breite === 800).map(lage), [[0, 0, 800, 76]])
  // Electric bleibt, wie es war
  const e = LINIE.presets('electric')[0].ansichten.find((a) => a.breite === 800)
  assert.deepStrictEqual(lage(e.plaetze[4]), [6, 284, 192, 144])
})

test('heli.json 1.21.0: was Lua-Studio setzen darf, bleibt gleich; Gruppen wie im Funkenmenü', () => {
  const ohne = (e) => { const x = { ...e }; delete x.gruppe; return JSON.stringify(x) }
  assert.strictEqual(HELI_NEU.luaVersion, '1.21.1')
  assert.deepStrictEqual(new Set(HELI_NEU.einstellungen.map((e) => e.s)), new Set(HELI_ALT.einstellungen.map((e) => e.s)))
  for (const e of HELI_ALT.einstellungen) assert.strictEqual(ohne(HELI_NEU.einstellungen.find((x) => x.s === e.s)), ohne(e), e.s)
  assert.deepStrictEqual(HELI_NEU.werte, HELI_ALT.werte)
  assert.deepStrictEqual(HELI_NEU.standard.grenzen, HELI_ALT.standard.grenzen)
  const gruppen = [...new Set(HELI_NEU.einstellungen.map((e) => e.gruppe.de))]
  assert.deepStrictEqual(gruppen, LINIE.LUAS.heli.menue.filter((g) => g !== 'grenzen'))
  assert.deepStrictEqual(HELI_NEU.einstellungen.filter((e) => e.gruppe.de === 'Felder und Skalen').map((e) => e.s), ['rpm_max', 'a_max', 't_max'])
  // Werte der Wertegruppen gibt es alle in der Beschreibung
  const werte = new Set(HELI_NEU.werte.map((w) => w.s))
  for (const g of LINIE.LUAS.heli.gruppen) for (const w of g.werte) assert.ok(werte.has(w), w)
  // Standard = Preset «Original» (784 × 316 und 800 × 480)
  const o = LINIE.presets('heli')[0]
  assert.deepStrictEqual(HELI_NEU.standard.ansichten.map((a) => JSON.stringify(a)),
    o.ansichten.filter((a) => (a.breite === 784 && a.hoehe === 316) || (a.breite === 800 && a.hoehe === 480)).map((a) => JSON.stringify(a)))
})

test('Heli: bestehende Studio-Datei mit alter und neuer Beschreibung Byte für Byte gleich', () => {
  const F = require('../src/format/format')
  const projekt = S.neuesProjekt(HELI_ALT, { fenster: [{ breite: 784, hoehe: 316 }, { breite: 800, hoehe: 480 }] })
  projekt.einstellungen.kapaz = 5000; projekt.einstellungen.rpm_max = 2600
  projekt.grenzen['lua:reglertemp'] = { ...projekt.grenzen['lua:reglertemp'], warnung: 80 }
  const meta = (b) => ({ funke: 'X', modell: 'Test', luaVersion: '1.20.0', formate: [1, 2], immerAlarm: [], extra: [],
    werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])) })
  const alt = F.bauen(S.dateiDaten(projekt, meta(HELI_ALT))).text
  const neu = F.bauen(S.dateiDaten(projekt, meta(HELI_NEU))).text
  assert.ok(alt.length > 500)
  assert.strictEqual(neu, alt)
})

// ---------- Gas Engine ECU 1.18.0 / Carb 0.18.0: Beschreibung mit den Menügruppen ----------
for (const [lua, alt, version] of [['gas_ecu', 'gas_ecu-1.17.0', '1.18.1'], ['gas_carb', 'gas_carb-0.17.0', '0.18.1']]) {
  test(`${lua}.json ${version}: Gruppen wie das Funkenmenü, sonst unverändert; Studio-Datei Byte für Byte gleich`, () => {
    const A = JSON.parse(fs.readFileSync(path.join(__dirname, `eingefroren/${alt}.json`), 'utf8'))
    const N = JSON.parse(fs.readFileSync(path.join(__dirname, `../src/luas/${lua}.json`), 'utf8'))
    assert.strictEqual(N.luaVersion, version)
    const ohne = (e) => { const x = { ...e }; delete x.gruppe; return JSON.stringify(x) }
    assert.deepStrictEqual(new Set(N.einstellungen.map((e) => e.s)), new Set(A.einstellungen.map((e) => e.s)))
    for (const e of A.einstellungen) assert.strictEqual(ohne(N.einstellungen.find((x) => x.s === e.s)), ohne(e), e.s)
    for (const k of ['werte', 'darstellungenExtra', 'formate']) assert.deepStrictEqual(N[k], A[k], k)
    // reserviert wie bisher, dazu 640 × 360 (ansicht.lua «oben»: max(52, floor(80 × min(640/800, 360/480))) = 60)
    assert.deepStrictEqual(N.reserviert.filter((r) => r.breite !== 640), A.reserviert)
    assert.deepStrictEqual(N.reserviert.filter((r) => r.breite === 640).map((r) => [r.hoehe, ...lage(r)]), [[360, 0, 0, 640, 60]])
    // Seiten wie der Seitenzähler: 1 Motor, 2 Elektrik und 3 Flüge (Beispielseiten)
    assert.deepStrictEqual(LINIE.LUAS[lua].seiten.map((x) => x.name.de), ['Motor', 'Elektrik', 'Flüge'])
    assert.deepStrictEqual(N.standard.grenzen, A.standard.grenzen)
    // Standard = Preset «Original» der Linie (784 × 316 und 800 × 480)
    const o = LINIE.presets(lua)[0]
    assert.deepStrictEqual(N.standard.ansichten.map((x) => JSON.stringify(x)),
      o.ansichten.filter((x) => (x.breite === 784 && x.hoehe === 316) || (x.breite === 800 && x.hoehe === 480)).map((x) => JSON.stringify(x)))
    // felder.lua M.gruppen (Linie): Gruppen mit Studio-Einstellungen in dieser Reihenfolge, jede Einstellung genau in einer
    assert.deepStrictEqual([...new Set(N.einstellungen.map((e) => e.gruppe.de))], ['Motor', 'Kraftstoff', 'Akkus (Zellen- oder Spannungssensor)',
      'Motor: Grenzwerte (0 = aus)', 'Warnungen', 'Schalter', 'Felder und Skalen', 'Anzeige'])
    for (const e of N.einstellungen) assert.ok(e.gruppe.de && e.gruppe.en, e.s)
    assert.deepStrictEqual([...new Set(N.einstellungen.map((e) => e.gruppe.de))], LINIE.LUAS[lua].menue.filter((g) => g !== 'grenzen'))
    // Werte der Wertegruppen und der Presets gibt es alle in der Beschreibung
    const werte = new Set(N.werte.map((w) => w.s))
    for (const g of LINIE.LUAS[lua].gruppen) for (const w of g.werte) assert.ok(werte.has(w), w)
    for (const a of o.ansichten) for (const q of a.plaetze) assert.ok(werte.has(q.w.replace(/^lua:/, '')), `${a.breite} ${q.w}`)
    const projekt = S.neuesProjekt(A, { fenster: [{ breite: 784, hoehe: 316 }, { breite: 800, hoehe: 480 }] })
    projekt.einstellungen.tank = 1200; projekt.einstellungen.zyl_anz = 2
    const meta = (b) => ({ funke: 'X', modell: 'Test', luaVersion: A.luaVersion, formate: [1], immerAlarm: [], extra: [],
      werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])) })
    const F = require('../src/format/format')
    const a = F.bauen(S.dateiDaten(projekt, meta(A))).text
    assert.ok(a.length > 300)
    assert.strictEqual(F.bauen(S.dateiDaten(projekt, meta(N))).text, a)
  })
}

test('Presets Gas Engine: nur «Original» wie Seite 1 (ansicht.lua, kompakt.lua), sauber auf dem Raster', () => {
  for (const lua of ['gas_ecu', 'gas_carb']) {
    const N = JSON.parse(fs.readFileSync(path.join(__dirname, `../src/luas/${lua}.json`), 'utf8'))
    const p = LINIE.presets(lua)
    assert.strictEqual(p.length, 1)
    // Mindestgrössen: Linie, dazu Zylinder und Tank aus der Beschreibung
    const MIN = { ...LINIE.MINDEST }
    for (const [d, x] of Object.entries(N.darstellungenExtra)) if (x.min) MIN[d] = [x.min.b, x.min.h]
    for (const a of p[0].ansichten) {
      const f = a.breite / 800
      a.plaetze.forEach((q, i) => {
        const [mb, mh] = MIN[q.darstellung]
        assert.ok(q.b >= Math.round(mb * f) && q.h >= Math.round(mh * f), `${lua} ${a.breite} Platz ${i} Mindestgrösse`)
        assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.b <= a.breite && q.y + q.h <= a.hoehe, `${lua} ${a.breite} Platz ${i} im Bild`)
        a.plaetze.forEach((o, j) => { if (j > i) assert.ok(!ueberlappt(q, o), `${lua} ${a.breite} ${i}/${j} überlappen`) })
        // Reserviert wie in der Beschreibung des Luas (ansicht.lua «oben»)
        for (const r of N.reserviert.filter((z) => z.breite === a.breite && z.hoehe === a.hoehe)) assert.ok(!ueberlappt(q, r), `${lua} ${a.breite} Platz ${i} reserviert`)
      })
    }
    assert.strictEqual(p[0].ansichten.length, 7)
    const v = p[0].ansichten.find((a) => a.breite === 800)
    assert.deepStrictEqual(v.plaetze.slice(0, 3).map((q) => [q.w, q.darstellung]), [['lua:cht_max', 'zylinder'], ['lua:rpm', 'ring'], ['lua:tank_proz', 'tank']])
    const k = p[0].ansichten.find((a) => a.breite === 784)
    assert.strictEqual(k.plaetze.length, 12)
  }
})

// ---------- DLG 0.7.0 ----------
const DLG_ALT = JSON.parse(fs.readFileSync(path.join(__dirname, 'eingefroren/dlg-0.6.0.json'), 'utf8'))
const DLG_NEU = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/luas/dlg.json'), 'utf8'))

test('Presets DLG: «Original» und «F3K-Wettbewerb» wie seite1.lua, sauber auf dem Raster', () => {
  const p = LINIE.presets('dlg')
  assert.deepStrictEqual(p.map((x) => x.s), ['original', 'f3k'])
  // Studio-Kern: neue Beschreibung nur die Presets der Linie, alte Beschreibung die bisherigen Vorlagen
  assert.deepStrictEqual(S.presets(DLG_NEU).map((x) => x.s), ['original', 'f3k'])
  assert.ok(S.presets(DLG_ALT).some((x) => x.s === 'standard'), 'DLG 0.6.0: bisherige Vorlage')
  const werte = new Set(DLG_NEU.werte.map((w) => w.s))
  for (const x of p) {
    assert.strictEqual(x.ansichten.length, 7)
    for (const a of x.ansichten) {
      a.plaetze.forEach((q, i) => {
        assert.ok(werte.has(q.w.replace(/^lua:/, '')), `${x.s} ${a.breite} ${q.w}`)
        assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.b <= a.breite && q.y + q.h <= a.hoehe, `${x.s} ${a.breite} Platz ${i} im Bild`)
        a.plaetze.forEach((o, j) => { if (j > i) assert.ok(!ueberlappt(q, o), `${x.s} ${a.breite} ${i}/${j} überlappen`) })
        for (const r of DLG_NEU.reserviert.filter((z) => z.breite === a.breite && z.hoehe === a.hoehe)) assert.ok(!ueberlappt(q, r), `${x.s} ${a.breite} Platz ${i} reserviert`)
      })
    }
  }
  // seite1.lua 800 × 480: Phasenband 48 über die ganze Breite, darunter 3 × 2 Kacheln, Knopfreihe 40 unten
  const v = p[0].ansichten.find((a) => a.breite === 800 && a.hoehe === 480)
  assert.deepStrictEqual(v.plaetze.map((q) => [q.w, ...lage(q)]), [['lua:flight_phase', 6, 82, 788, 48],
    ['lua:flight_time', 6, 136, 258, 143], ['lua:launch_height', 270, 136, 258, 143], ['lua:vario', 534, 136, 258, 143],
    ['lua:altitude', 6, 285, 258, 143], ['lua:rx_battery', 270, 285, 258, 143], ['lua:signal', 534, 285, 258, 143]])
  // Kompakt 784 × 316: Leiste 36, Phasenband (33, als Status-Platz mindestens 39 wie studio.lua des Luas verlangt),
  // zwei Reihen mit je 4 Feldern, die zwei letzten bleiben frei
  const k = p[0].ansichten.find((a) => a.breite === 784 && a.hoehe === 316)
  assert.deepStrictEqual(k.plaetze.map(lage), [[5, 41, 774, 39], [5, 85, 189, 92], [199, 85, 189, 92], [394, 85, 189, 92],
    [589, 85, 190, 92], [5, 182, 189, 92], [199, 182, 189, 92]])
  // Mindestgrösse wie studio.lua von DLG 0.7.0 (Tabellenwert × Breite / 800, gerundet) in allen Grössen
  for (const x of p) for (const a of x.ansichten) for (const q of a.plaetze) {
    const [mb, mh] = LINIE.MINDEST[q.darstellung]
    assert.ok(q.b >= Math.round(mb * a.breite / 800) && q.h >= Math.round(mh * a.breite / 800), `${x.s} ${a.breite} ${q.w} Mindestgrösse`)
  }
  // «F3K-Wettbewerb» wie die Vorlage der Beschreibung von DLG 0.7.0
  const f = p[1].ansichten.find((a) => a.breite === 800 && a.hoehe === 480)
  assert.deepStrictEqual(f.plaetze.map((q) => q.w), ['lua:f3k_working_time', 'lua:flight_time', 'lua:launch_height', 'lua:altitude', 'lua:launches', 'lua:flight_phase'])
})

test('dlg.json 0.7.0: was Lua-Studio setzen darf, bleibt gleich; Gruppen wie im Funkenmenü', () => {
  const ohne = (e) => { const x = { ...e }; delete x.gruppe; return JSON.stringify(x) }
  assert.strictEqual(DLG_NEU.luaVersion, '0.7.1')
  assert.deepStrictEqual(new Set(DLG_NEU.einstellungen.map((e) => e.s)), new Set(DLG_ALT.einstellungen.map((e) => e.s)))
  assert.strictEqual(DLG_NEU.einstellungen.length, 35)
  for (const e of DLG_ALT.einstellungen) assert.strictEqual(ohne(DLG_NEU.einstellungen.find((x) => x.s === e.s)), ohne(e), e.s)
  // neue Einstellungen des Luas (Zellen des Empfängerakkus, 900 MHz) sind keine Studio-Einstellungen
  for (const s of ['rxZellen', 'lq900']) assert.ok(!DLG_NEU.einstellungen.some((e) => e.s === s), s)
  assert.deepStrictEqual(DLG_NEU.standard.grenzen, DLG_ALT.standard.grenzen)
  for (const e of DLG_NEU.einstellungen) assert.ok(e.gruppe.de && e.gruppe.en, e.s)
  assert.deepStrictEqual([...new Set(DLG_NEU.einstellungen.map((e) => e.gruppe.de))], LINIE.LUAS.dlg.menue.filter((g) => g !== 'grenzen'))
  const werte = new Set(DLG_NEU.werte.map((w) => w.s))
  for (const g of LINIE.LUAS.dlg.gruppen) for (const w of g.werte) assert.ok(werte.has(w), w)
  // Standard = Preset «Original» (800 × 480 und 784 × 316)
  const o = LINIE.presets('dlg')[0]
  for (const a of DLG_NEU.standard.ansichten) {
    assert.deepStrictEqual(JSON.stringify(a), JSON.stringify(o.ansichten.find((x) => x.breite === a.breite && x.hoehe === a.hoehe)), `${a.breite}`)
  }
  assert.strictEqual(DLG_NEU.standard.ansichten.length, 2)
})

test('DLG: bestehende Studio-Datei mit alter und neuer Beschreibung Byte für Byte gleich', () => {
  const F = require('../src/format/format')
  const projekt = S.neuesProjekt(DLG_ALT, { fenster: [{ breite: 784, hoehe: 316 }, { breite: 800, hoehe: 480 }] })
  projekt.einstellungen.aufgabe = 3; projekt.einstellungen.ansage = false
  const meta = (b) => ({ funke: 'X', modell: 'Test', luaVersion: '0.6.0', formate: [1, 2], immerAlarm: [], extra: [],
    werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])) })
  const alt = F.bauen(S.dateiDaten(projekt, meta(DLG_ALT))).text
  const neu = F.bauen(S.dateiDaten(projekt, meta(DLG_NEU))).text
  assert.ok(alt.length > 300)
  assert.strictEqual(neu, alt)
})

test('Vorschau DLG: Versionsweiche 0.6.0 alt, ab 0.7.0 Linie mit vier Seiten', () => {
  // lua-vorschau.js ohne Browser laden (Zeichnen wird hier nicht geprüft, nur die Stile)
  const alt = { window: global.window, document: global.document }
  global.window = { LINIE }
  global.document = { createElement: () => ({ getContext: () => ({ measureText: (t) => ({ width: t.length * 7 }) }) }), createElementNS: () => ({ setAttribute () {}, appendChild () {} }) }
  try {
    delete require.cache[require.resolve('../src/oberflaeche/lua-vorschau.js')]
    require('../src/oberflaeche/lua-vorschau.js')
    const V = global.window.LUA_VORSCHAU
    assert.strictEqual(V.stil('dlg', '0.6.0').name, 'DLG 0.6.0')
    assert.strictEqual(V.stil('dlg', '0.7.0').name, 'DLG 0.7.0')
    assert.strictEqual(V.stil('dlg', '0.7.0').seiten, 4)
    assert.deepStrictEqual(V.stil('dlg', '0.7.0').texte.de.tasten, ['FLUG', 'ELEKTRIK', 'STARTS', 'F3K'])
    assert.deepStrictEqual(LINIE.LUAS.dlg.seiten.map((s) => s.name.de), ['Flug', 'Elektrik', 'Starts', 'F3K'])
  } finally { global.window = alt.window; global.document = alt.document }
})

// ---------- Ältere Lua-Version auf der Funke: Galerie wie mit Lua-Studio 0.17.x ----------
test('Ältere Lua-Version auf der Funke: dieselben Vorlagen wie Lua-Studio 0.17.x, auf der Linie nichts doppelt', () => {
  const lade = (p) => JSON.parse(fs.readFileSync(path.join(__dirname, p), 'utf8'))
  const s = (p) => p.map((x) => x.s)
  for (const [lua, alt, neu] of [['dlg', '0.6.0', '0.7.0'], ['heli', '1.20.0', '1.21.0'], ['jet', '0.12.1', '0.13.0'], ['electric', '0.14.1', '0.15.0'],
    ['glider', '0.10.1', '0.11.0'], ['gas_ecu', '1.17.0', '1.18.0'], ['gas_carb', '0.17.0', '0.18.0']]) {
    const N = lade(`../src/luas/${lua}.json`), V = lade(`../src/luas/vorher/${lua}.json`)
    assert.ok(LINIE.istLinie(lua, N.luaVersion) && !LINIE.istLinie(lua, V.luaVersion), lua)
    // alte Version: genau die Presets der Beschreibung von 0.17.x
    assert.deepStrictEqual(s(S.presetsFuer(N, V, alt)), s(S.presets(V)), `${lua} ${alt}`)
    // Linie bzw. vorbereitet (ohne Version): nur die Presets der Linie, jedes einmal
    for (const v of [neu, null]) {
      const p = s(S.presetsFuer(N, V, v))
      assert.deepStrictEqual(p, s(S.presets(N)), `${lua} ${v}`)
      assert.strictEqual(new Set(p).size, p.length, `${lua} ${v} doppelt`)
    }
  }
  const N = lade('../src/luas/dlg.json'), V = lade('../src/luas/vorher/dlg.json')
  assert.ok(s(S.presetsFuer(N, V, '0.6.0')).includes('f3k'), 'DLG 0.6.0: «F3K-Wettbewerb» bleibt')
  // vorher = Stand von Lua-Studio 0.17.x, gleich wie die eingefrorenen Beschreibungen der Tests
  for (const [lua, v] of [['electric', '0.14.1'], ['heli', '1.20.0'], ['jet', '0.11.0'], ['glider', '0.10.1'], ['dlg', '0.6.0'], ['gas_ecu', '1.17.0'], ['gas_carb', '0.17.0']]) {
    assert.strictEqual(fs.readFileSync(path.join(__dirname, `../src/luas/vorher/${lua}.json`), 'utf8'), fs.readFileSync(path.join(__dirname, `eingefroren/${lua}-${v}.json`), 'utf8'), lua)
  }
})

// ---------- Beispielseiten wie die Simulatorbilder der Luas ----------
test('Beispielseiten: Heli Seite 3 eigen, Carb mit Min. Zelle, Jet rot und 93 %', () => {
  const alt = { window: global.window, document: global.document }
  global.window = { LINIE }
  global.document = { createElement: () => ({ getContext: () => ({ measureText: (t) => ({ width: t.length * 7 }) }) }), createElementNS: () => ({ setAttribute () {}, appendChild () {} }) }
  try {
    delete require.cache[require.resolve('../src/oberflaeche/lua-vorschau.js')]
    require('../src/oberflaeche/lua-vorschau.js')
    const V = global.window.LUA_VORSCHAU
    const k = (lua) => { const st = V.stil(lua, null); return { st, T: st.texte.de, zahl: (x, d) => Number(x).toFixed(d).replace('.', ',') } }
    // Heli: eigene Seite 3 wie «Heli - Sim 800x480 20 Flugliste» (acht Werte in vier Zeilen, «14 gesamt»)
    const h = k('heli'), J = h.st.regeln.seite3Daten(h)
    assert.strictEqual(J.zeilen, 4)
    assert.strictEqual(J.rechtsOben, '14 gesamt')
    assert.deepStrictEqual(J.D.map((d) => d[0]), ['Dauer', 'Verbrauch', 'Max. Drehzahl', 'Max. Strom', 'Max. Reglertemp.', 'Min. Zelle', 'Min. BEC', 'Akku am Ende'])
    assert.deepStrictEqual(J.kopf, ['Nr', 'Dauer', 'mAh', 'Max °C'])
    // Carb: neunter Wert «Min. Zelle» (Simulatorbild Carb 07), ECU «Min. ECU-Akku»
    const c = k('gas_carb'), e = k('gas_ecu')
    assert.deepStrictEqual(c.st.regeln.seite3Daten(c).D.at(-1), ['Min. Zelle', '3,84 V'])
    assert.strictEqual(c.st.regeln.seite3Daten(c).D.length, 9)
    assert.strictEqual(e.st.regeln.seite3Daten(e).D.at(-1)[0], 'Min. ECU-Akku')
    // Jet: «Temperatur zu tief» und «Abschaltung» mit eigener Farbe
    const j = k('jet'), JJ = j.st.regeln.seite3Daten(j)
    assert.ok(JJ.D.find((d) => d[1] === 'Temperatur zu tief')[2])
    assert.ok(JJ.e.find((r) => r[3] === 'Abschaltung')[5])
  } finally { global.window = alt.window; global.document = alt.document }
})

test('Beschreibungen: keine Pixelzahlen in sichtbaren Texten (Name, Hinweis, Beschreibung)', () => {
  const dir = path.join(__dirname, '../src/luas')
  const sichtbar = []
  const lauf = (o, schluessel) => {
    if (typeof o === 'string') { if (['name', 'hinweis', 'beschreibung', 'text', 'titel'].includes(schluessel)) sichtbar.push(o); return }
    if (o && typeof o === 'object') for (const [s, w] of Object.entries(o)) lauf(w, ['de', 'en'].includes(s) ? schluessel : s)
  }
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    sichtbar.length = 0
    lauf(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), '')
    for (const t of sichtbar) assert.ok(!/\d{3} ?[×x] ?\d{3}/.test(t), `${f}: ${t.slice(0, 80)}`)
  }
})
