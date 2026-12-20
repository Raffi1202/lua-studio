'use strict'
// Design Hell/Dunkel (0.16.0): Studio-Farbregel der Luas in der Vorschau und Feld «design» aller Beschreibungen
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const path = require('path')

// hellFarbe aus lua-vorschau.js (Browser-Datei) herauslösen und hier ausführen
const quelle = fs.readFileSync(path.join(__dirname, '..', 'src', 'oberflaeche', 'lua-vorschau.js'), 'utf8')
const fn = quelle.match(/function hellFarbe\(f, ersatz\) \{[\s\S]*?\n  \}/)[0]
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

test('Gas: fast weisse Studio-Farbe wird im Hellen zum Haupttext R(90, 85, 90) (Gas 1.17.0), sonst R(24, 29, 36)', () => {
  assert.deepStrictEqual(hellFarbe([255, 255, 255], [90, 85, 90]), [90, 85, 90])
  assert.deepStrictEqual(hellFarbe([255, 255, 255]), [24, 29, 36])
  assert.match(quelle, /hellText: \[90, 85, 90\]/)
})

// Farben wie Ethos 26.2: Sollwerte aus «lcd.themeColor» im Simulator X18RS 26.2.0 (Messung vom 30.11.2026) und aus der
// Tabelle in zeichnen.lua der Luas (Electric 0.14.0, Glider 0.10.1): Seite, Kachel, Rand, Haupttext, Nebentext, Akzent
test('Vorschau: Farbtabellen wie Ethos 26.2, dunkel und hell', () => {
  const zeile = (name) => quelle.match(new RegExp(`const ${name} = \\{[\\s\\S]*?\\n  \\}`))[0]
  const d = zeile('ETHOS_D'), h = zeile('ETHOS_H')
  for (const t of ['bg: [16, 16, 16]', 'panel: [24, 32, 41]', 'rand: [65, 76, 82]', 'text: [255, 255, 255]', 'dim: [180, 178, 180]', 'akzent: [255, 178, 57]', 'leer: [41, 48, 57]', 'aufRot: [0, 0, 0]']) assert.ok(d.includes(t), `dunkel ${t}`)
  for (const t of ['bg: [238, 238, 246]', 'panel: [213, 214, 213]', 'rand: [164, 161, 164]', 'text: [90, 85, 90]', 'dim: [115, 117, 115]', 'akzent: [238, 93, 0]', 'leer: [205, 202, 205]', 'aufRot: [255, 255, 255]',
    'sGruen: [22, 101, 52]', 'sOrange: [154, 52, 18]', 'sRot: [153, 27, 27]']) assert.ok(h.includes(t), `hell ${t}`)
  for (const q of [d, h]) for (const t of ['gruen: [139, 194, 24]', 'orange: [238, 93, 0]', 'rot: [230, 32, 24]', 'grau: [148, 145, 148]']) assert.ok(q.includes(t), t)
})

// Kopfleiste: Werkseinstellung je Lua (kp1..kp3 / kf1..kf3 in felder.lua bzw. K.KOPF_WERK bei Heli):
// Electric 1,3,0 | 1,5,0 · Jet 1,4,0 | 1,6,5 · Heli 1,4,3 | 1,5,0 · Glider 1,2,3 | 1,7,0 · DLG 1,2,0 | 1,10,0 · Gas 1,3,0 | 1,7,0
test('Vorschau: Kopfleiste in der Werkseinstellung jedes Luas', () => {
  const kopf = (lua) => quelle.match(new RegExp(`\\n    ${lua}: \\(T[^\\n]*\\n[^\\n]*`))[0]
  assert.match(kopf('electric'), /seiten: 2, pillen: \[pOk\(T, 112\), \{ t: T\.scharf, f: 'akzent', voll: true \}\], felder: \[VFR, 'akku'\]/)
  assert.match(kopf('jet'), /pillen: \[pOk\(T, 112\), \{ t: T\.scharf, f: 'gruen', voll: true \}\], felder: \[VFR, 'balken', 'akku'\]/)
  assert.match(kopf('heli'), /pillen: \[pOk\(T, 112\), \{ t: T\.gov, f: 'gruen', voll: false \}, \{ t: T\.scharf, f: 'akzent', voll: true \}\], felder: \[VFR, 'akku'\]/)
  assert.match(kopf('glider'), /seiten: 3, pillen: \[pOk\(T, 112\), pPhase\(T\), \{ t: W < 560 \? T\.motorAusK : T\.motorAus, f: 'gruen', voll: false \}\], felder: \[VFR, \['', k\.zeit \|\| '4:26'\]\]/)
  assert.match(kopf('dlg'), /pillen: \[pOk\(T, 112\), pPhase\(T\)\], felder: \[VFR, \['#', '5'\]\]/)
  // Gas ab der Linie: unter 560 breit die Kurzform wie kopf.lua (L.klein, motorLaeuftK); der alte Stil hat kein motorK
  assert.match(kopf('gas'), /pillen: \[pOk\(T, 112\), \{ t: W < 560 && T\.motorK \? T\.motorK : T\.motor, f: 'akzent', voll: true \}\], felder: \[VFR, \['', k\.zeit \|\| '4:26'\]\]/)
  // Masse aus kopf.lua: Leiste 44, Pille max(22, 28 s), Seitenzähler 10 s vom Rand, Felder nie links von 42 % (klein 50 %)
  assert.match(quelle, /const sb = floor\(44 \* s\), mitte = sb \/ 2/)
  assert.match(quelle, /const ph = max\(22, floor\(28 \* s\)\), py = floor\(\(sb - ph\) \/ 2\), gr = ph \* 0\.92 \/ \(1\.25 \* s\)/)
  assert.match(quelle, /const grenze = W \* \(klein \? 0\.5 : 0\.42\)/)
})
