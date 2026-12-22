'use strict'
// Vorhandene Studio-Datei einlesen (kein eigenes Projekt am PC): Datei -> Projekt -> Datei muss gleich bleiben
const test = require('node:test')
const assert = require('node:assert')
const path = require('path')
const S = require('../src/studio/studio')
const F = require('../src/format/format')

const B = S.beschreibungenLaden(path.join(__dirname, '..', 'src', 'luas'))
const INFO = { fenster: [{ breite: 784, hoehe: 316 }, { breite: 800, hoehe: 480 }] }
const meta = (b, v) => ({ studioVersion: v, luaVersion: b.luaVersion, formate: b.formate, beschreibung: v ? b : undefined, werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])), extra: S.extraDarstellungen(b, b.luaVersion) })

test('Studio-Datei einlesen: alle Luas und Presets, eigene Grenzen, Einstellungen und Anpassungen bleiben', () => {
  for (const b of Object.values(B)) for (const preset of S.presets(b)) {
    const p = S.presetAnwenden(S.neuesProjekt(b, INFO), preset, INFO.fenster)
    const z = b.einstellungen.find((e) => e.art === 'z' && e.max > e.werk); p.einstellungen[z.s] = z.werk + (z.stellen ? 0.1 : 1)
    const w = b.werte.filter((x) => x.grenzeRichtung).map((x) => `lua:${x.s}`)
    p.werte[w[0]] = { faktor: 2, versatz: 1 }
    p.grenzen = { [w[0]]: b.standard.grenzen[w[0]].aus ? { ansage: false } : { aus: true }, [w[1]]: { vibration: false }, 'sensor:0B50:1': { richtung: 'ueber', alarm: 12 } }
    const eins = S.bauenMitWaechter(p, meta(b, '0.18.1')); assert.deepStrictEqual(eins.fehler, [])
    const q = S.projektAusDatei(F.lesen(eins.text), b, INFO)
    assert.strictEqual(S.bauenMitWaechter(q, meta(b, '0.18.1')).text, eins.text, `${b.lua} ${preset.s}`)
    assert.deepStrictEqual(q.ansichten.map((a) => a.breite), [784, 800])
  }
})

test('Studio-Datei einlesen: ergänzte Stufe gilt nicht als eigene, alte Dateien ohne feste Werkgrenzen', () => {
  const b = B.electric, p = S.neuesProjekt(b, INFO)
  p.einstellungen.akkuart = 3; p.grenzen = { 'lua:zelle': { warnung: 3.1 }, 'lua:strom': { warnung: false } }
  const lies = (d) => S.projektAusDatei(F.lesen(F.dateiText(d)), b, INFO).grenzen
  assert.deepStrictEqual(lies(S.dateiDaten(p, meta(b, '0.18.1'))), p.grenzen)
  const alt = { format: 1, studio: '0.18.0', einstellungen: { akkuart: 3 }, grenzen: { ...b.standard.grenzen, 'lua:strom': { richtung: 'ueber', warnung: 45, alarm: 55, vibration: false } }, ansichten: [] }
  assert.deepStrictEqual(lies(alt), { 'lua:strom': { warnung: 45, alarm: 55 } })
  // Ansicht fehlt in der Datei: leer, nicht die Vorlage
  assert.ok(S.projektAusDatei(alt, b, INFO).ansichten.every((a) => a.plaetze.length === 0))
  assert.throws(() => S.projektAusDatei({ format: 9 }, b, INFO))
})
