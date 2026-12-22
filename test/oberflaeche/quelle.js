'use strict'
// Modelle einer Quelle (Ordner mit Info-Dateien)
module.exports = ({ js, oeffne, schlaf, ziel, info, quelle, UD, SRC, fs, path, assert, test }) => {
  const S = require(path.join(SRC, 'studio', 'studio')), F = require(path.join(SRC, 'format', 'format'))
  const b = S.beschreibungenLaden(path.join(SRC, 'luas')).electric
  const datei = (o, k, d) => fs.writeFileSync(path.join(o, `${k}.electric.lua`), typeof d === 'string' ? d : F.dateiText(d))

  test('vorhandene Studio-Datei im Ziel wird übernommen statt überschrieben', async () => {
    const o = ziel('q-uebernehmen')
    datei(o, 'Fremd', { format: 1, studio: '0.18.0', einstellungen: { kapaz: 3300 }, grenzen: { 'lua:strom': { richtung: 'ueber', warnung: 45, alarm: 55 } }, ansichten: [] })
    datei(o, 'Defekt', 'return { format = ')
    await quelle(o, [info('Fremd'), info('Defekt'), info('Leer')])
    await oeffne('Fremd'); await schlaf(600)
    assert.deepStrictEqual(await js(`[st.projekt.einstellungen.kapaz, st.projekt.grenzen['lua:strom'].alarm, st.schritt, $('meldezeile').textContent === t('dateiUebernommen')]`), [3300, 55, 3, true])
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(UD, 'Studio', 'modelle', 'X18RS', 'Fremd.electric.json'), 'utf8')).einstellungen.kapaz, 3300)
    await oeffne('Defekt'); await schlaf(600); assert.ok(await js(`$('meldezeile').textContent === t('dateiKaputt')`))
    // Projekt am PC kaputt und Datei im Ziel übernommen bzw. auch kaputt: beide Meldungen
    const pc = (k) => path.join(UD, 'Studio', 'modelle', 'X18RS', `${k}.electric.json`)
    await oeffne('Defekt'); await schlaf(500)
    fs.writeFileSync(pc('Fremd'), '{'); await oeffne('Fremd'); await schlaf(500)
    assert.ok(await js(`['projektKaputtKopie', 'dateiUebernommen'].every((k) => $('meldezeile').textContent.includes(t(k)))`))
    assert.strictEqual(await js('st.projekt.einstellungen.kapaz'), 3300)
    fs.writeFileSync(pc('Defekt'), '{'); await oeffne('Defekt'); await schlaf(500)
    assert.ok(await js(`['projektKaputt', 'dateiKaputt'].every((k) => $('meldezeile').textContent.includes(t(k)))`))
    // Ziel nicht lesbar: Modell nicht mit Werkwerten öffnen
    fs.mkdirSync(path.join(o, 'Leer.electric.lua'))
    await oeffne('Leer'); assert.strictEqual(await js('st.m.kennung'), 'Defekt')
  })
}
