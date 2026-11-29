'use strict'
// Design Hell/Dunkel (0.16.0): Studio-Farbregel der Luas in der Vorschau und Feld «design» aller Beschreibungen
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')

// hellFarbe aus lua-vorschau.js (Browser-Datei) herauslösen und hier ausführen
const quelle = fs.readFileSync(path.join(__dirname, '..', 'src', 'oberflaeche', 'lua-vorschau.js'), 'utf8')
const fn = quelle.match(/function hellFarbe\(f\) \{[\s\S]*?\n  \}/)[0]
const hellFarbe = new Function('max', 'min', 'floor', `${fn}; return hellFarbe`)(Math.max, Math.min, Math.floor)

test('Studio-Farbregel wie in den Luas (nur helles Design)', () => {
  assert.deepStrictEqual(hellFarbe([255, 255, 255]), [24, 29, 36])        // Weiss -> Text der hellen Tabelle
  assert.deepStrictEqual(hellFarbe([230, 237, 243]), [24, 29, 36])        // fast weiss
  assert.deepStrictEqual(hellFarbe([168, 212, 242]), [95, 120, 137])      // Hellblau: L 0,793 -> 0,45
  assert.deepStrictEqual(hellFarbe([245, 197, 24]), [147, 118, 14])       // Gelb: L 0,751
  assert.deepStrictEqual(hellFarbe([64, 150, 240]), [64, 150, 240])       // dunkler als 0,6: bleibt
  assert.deepStrictEqual(hellFarbe([20, 30, 60]), [20, 30, 60])
})

test('Feld «design» in allen Beschreibungen: Wie Funke / Hell / Dunkel, Werk = Wie Funke', () => {
  for (const l of ['electric', 'heli', 'jet', 'glider', 'dlg', 'gas_ecu', 'gas_carb']) {
    const b = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'luas', `${l}.json`), 'utf8'))
    const d = b.einstellungen.find((e) => e.s === 'design')
    assert.ok(d && d.art === 'w' && d.auswahl.length === 3, `${l}: design fehlt`)
    assert.deepStrictEqual(d.auswahl.map((a) => a.name.de), ['Wie Funke', 'Hell', 'Dunkel'], l)
    assert.strictEqual(d.werk, d.auswahl[0].wert, `${l}: Werk ist nicht «Wie Funke»`)
    assert.deepStrictEqual(d.auswahl.map((a) => a.wert), l === 'electric' ? [1, 2, 3] : [0, 1, 2], l)
  }
})

test('Gas: Schrift auf der gefüllten Zustandspille wie C.auf im Lua (hell weiss, dunkel R(11, 13, 16))', () => {
  // Gas zeichnet auf Grün und Rot dieselbe Schrift wie aufRot der gemeinsamen Tabelle G
  assert.match(quelle, /Z\.text\(x \+ b \/ 2, ym, t, 15, i === 0 \? G\.aufRot : fa,/)
  assert.match(quelle, /leer: \[11, 13, 16\], mark: \[255, 255, 255\], aufRot: \[11, 13, 16\]/)       // dunkel
  assert.match(quelle, /leer: \[228, 233, 239\], mark: \[24, 29, 36\], aufRot: \[255, 255, 255\]/)  // hell
})
