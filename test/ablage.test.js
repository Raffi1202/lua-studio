'use strict'
// Ablage am PC: sicher schreiben, kaputte Dateien nie überschreiben, Zusammenführen nach dem Übertragen
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const S = require('../src/studio/studio')
const { zusammenfuehren } = require('../src/oberflaeche/projekt')

const PROJEKT = { einstellungen: { a: 1 }, werte: {}, grenzen: {}, ansichten: [{ breite: 800, hoehe: 480, plaetze: [] }] }
const ordner = (t) => { const o = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-ablage-')); t.after(() => fs.rmSync(o, { recursive: true, force: true })); return o }

test('Ablage: kaputte Projektdatei bleibt als Kopie erhalten, Lesefehler gilt nicht als «neu»', (t) => {
  const a = new S.Ablage(ordner(t))
  assert.strictEqual(a.projektLesen('X18', 'jet', 'A'), null)
  assert.strictEqual(a.warKaputt('X18', 'jet', 'A'), null)
  for (const kaputt of ['{"einstellungen":{', 'null', '[]', '{"ansichten":[null]}']) {
    const p = a.projektSpeichern('X18', 'jet', 'A', PROJEKT)
    assert.deepStrictEqual(a.projektLesen('X18', 'jet', 'A'), PROJEKT)
    fs.writeFileSync(p, kaputt)
    assert.strictEqual(a.projektLesen('X18', 'jet', 'A'), null)
    assert.strictEqual(fs.readFileSync(a.warKaputt('X18', 'jet', 'A'), 'utf8'), kaputt)
  }
  // Datei da, aber nicht lesbar (hier: ein Ordner): Fehler statt Werkwerte
  fs.mkdirSync(a.pfadProjekt('X18', 'jet', 'B'), { recursive: true })
  assert.throws(() => a.projektLesen('X18', 'jet', 'B'))
})

test('Ablage: scheitert das Schreiben, bleibt die alte Projektdatei ganz', (t) => {
  const a = new S.Ablage(ordner(t))
  const p = a.projektSpeichern('X18', 'jet', 'A', PROJEKT)
  const alt = fs.writeFileSync
  fs.writeFileSync = (z, d, ...r) => { alt(z, String(d).slice(0, 5), ...r); throw new Error('ENOSPC') }
  try { assert.throws(() => a.projektSpeichern('X18', 'jet', 'A', { ...PROJEKT, einstellungen: { a: 2 } }), /ENOSPC/) } finally { fs.writeFileSync = alt }
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(p, 'utf8')), PROJEKT)
})

test('Zusammenführen: Änderungen der Funke übernehmen, neuere Eingaben behalten', () => {
  const gesendet = { einstellungen: { a: 1, b: 1, c: 1 }, grenzen: { x: { alarm: 1 } }, ansichten: [1] }
  const jetzt = { einstellungen: { a: 1, b: 9, c: 9 }, grenzen: { x: { alarm: 1 }, y: { alarm: 5 } }, ansichten: [2] }
  const ergebnis = { einstellungen: { a: 2, b: 2, c: 1 }, grenzen: { x: { alarm: 3 } }, ansichten: [1] }
  assert.deepStrictEqual(zusammenfuehren(gesendet, jetzt, ergebnis), { einstellungen: { a: 2, b: 9, c: 9 }, grenzen: { x: { alarm: 3 }, y: { alarm: 5 } }, ansichten: [2] })
})

test('Vorlagen: ähnliche Namen überschreiben sich nicht, alte Dateien bleiben lesbar', () => {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-vorlagen-'))
  try {
    const a = new S.Ablage(o), p = (n) => ({ einstellungen: { n }, werte: {}, grenzen: {}, ansichten: [] })
    fs.mkdirSync(path.join(o, 'vorlagen', 'electric'), { recursive: true })
    fs.writeFileSync(path.join(o, 'vorlagen', 'electric', 'H_he.json'), JSON.stringify(p(0)))
    a.vorlageSpeichern('electric', 'Höhe', p(1)); a.vorlageSpeichern('electric', 'Hühe', p(2)); a.vorlageSpeichern('electric', 'Test', p(3))
    a.vorlageSpeichern('electric', 'x'.repeat(70) + 'a', p(4)); a.vorlageSpeichern('electric', 'x'.repeat(70) + 'b', p(5))
    assert.deepStrictEqual(a.vorlagen('electric').length, 6)
    for (const [n, w] of [['H_he', 0], ['Höhe', 1], ['Hühe', 2], ['Test', 3], ['x'.repeat(70) + 'b', 5]]) assert.strictEqual(a.vorlageLesen('electric', n).einstellungen.n, w, n)
    a.vorlageSpeichern('electric', 'höhe', p(6)); assert.strictEqual(a.vorlagen('electric').length, 6); assert.strictEqual(a.vorlageLesen('electric', 'Höhe').einstellungen.n, 6)
  } finally { fs.rmSync(o, { recursive: true, force: true }) }
})
