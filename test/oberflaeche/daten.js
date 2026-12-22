'use strict'
// Speichern, Modellwechsel, Übertragen: nie Daten verlieren oder mischen
module.exports = ({ js, befehl, neu, oeffne, lies, schlaf, stoer, ziel, D, UD, fenster, fs, path, assert, test }) => {
  const setze = (kapaz) => js(`st.projekt.einstellungen.kapaz = ${kapaz}; geaendert(); 0`)
  const kapaz = (n) => lies(`${n}.electric.json`).einstellungen.kapaz

  test('letzte Änderung bleibt beim Modellwechsel und beim Schliessen', async () => {
    await neu('electric', 'Alpha'); await neu('electric', 'Gamma')
    await oeffne('Alpha'); await setze(1111); await schlaf(100); await oeffne('Gamma'); await schlaf(300)
    assert.strictEqual(kapaz('Alpha'), 1111)
    // Zeitgeber löst genau beim Öffnen aus: Gamma darf nie die Werte von Alpha bekommen
    for (let i = 0; i < 12; i++) {
      await oeffne('Alpha'); await setze(2000 + i)
      await js(`new Promise((r) => setTimeout(() => modellOeffnen(st.modelle.concat(st.vorbereitete).find((m) => m.kennung === 'Gamma')).then(() => r(0)), ${394 + i}))`)
      await schlaf(450)
      assert.strictEqual(kapaz('Alpha'), 2000 + i); assert.strictEqual(kapaz('Gamma'), 4500)
    }
    // zwei Modelle schnell nacheinander angeklickt: das letzte gilt, Name und Projekt passen zusammen
    await js(`(() => { const m = (k) => st.modelle.concat(st.vorbereitete).find((x) => x.kennung === k); modellOeffnen(m('Alpha')); return modellOeffnen(m('Gamma')) })().then(() => 0)`); await schlaf(200)
    assert.deepStrictEqual(await js('[st.m.kennung, st.projekt.einstellungen.kapaz]'), ['Gamma', 4500])
  })

  test('Übertragen: Modellwechsel und Änderungen währenddessen', async () => {
    await neu('electric', 'Eins'); await neu('electric', 'Zwei')
    const o = ziel('ziel-daten')
    await oeffne('Eins'); await setze(7777); await befehl('ordner', { pfad: o }); await js('schrittSetzen(4); 0'); await schlaf(300)
    stoer.ms = 900
    await js(`$('uebertragenKnopf').click(); 0`); await schlaf(400)
    await oeffne('Zwei'); await schlaf(1200)
    assert.deepStrictEqual(await js('[st.m.kennung, st.projekt.einstellungen.kapaz]'), ['Zwei', 4500])
    // Änderung während des Übertragens bleibt
    await oeffne('Eins'); await js('schrittSetzen(4); 0'); await schlaf(300)
    await js(`$('uebertragenKnopf').click(); 0`); await schlaf(300); await setze(8888); await schlaf(1500)
    assert.strictEqual(await js('st.projekt.einstellungen.kapaz'), 8888); assert.strictEqual(kapaz('Eins'), 8888)
  })

  test('kaputte Projektdatei: beiseitelegen, melden, Modell bleibt in der Liste', async () => {
    await neu('electric', 'Kaputt'); await setze(1234); await neu('electric', 'Daneben')
    const p = path.join(D, 'Kaputt.electric.json'), roh = fs.readFileSync(p, 'utf8')
    assert.ok(!fs.existsSync(p + '.neu'), 'keine Nebendatei übrig')
    fs.writeFileSync(p, roh.slice(0, 300))
    await js(`(async () => { st.vorbereitete = await api.studio('vorbereitete') })()`)
    const beiseite = fs.readdirSync(D).filter((n) => n.startsWith('Kaputt.electric.json.kaputt-'))
    assert.strictEqual(beiseite.length, 1); assert.strictEqual(fs.readFileSync(path.join(D, beiseite[0]), 'utf8'), roh.slice(0, 300))
    assert.ok(await js(`st.vorbereitete.some((m) => m.kennung === 'Kaputt')`))
    await js(`modellOeffnen(st.vorbereitete.find((m) => m.kennung === 'Kaputt')).then(() => 0)`); await schlaf(500)
    assert.strictEqual(await js(`$('meldezeile').textContent`), await js(`t('projektKaputt')`))
  })

  test('Speichern am PC misslingt: melden, Modell bleibt offen, neuer Versuch', async () => {
    await neu('electric', 'Voll'); await neu('electric', 'Frei'); await oeffne('Voll'); await schlaf(500)
    const zeile = () => js(`$('meldezeile').textContent`), T = (k) => js(`t('${k}')`)
    fs.chmodSync(D, 0o555)
    try {
      await setze(5555); await schlaf(700)
      assert.strictEqual(await zeile(), await T('speichernFehler')); assert.strictEqual(kapaz('Voll'), 4500)
      await oeffne('Frei'); assert.deepStrictEqual(await js('[st.m.kennung, st.projekt.einstellungen.kapaz]'), ['Voll', 5555])
      await setze(5556)   // weitere Änderung ersetzt den offenen Plan
    } finally { fs.chmodSync(D, 0o755) }
    await schlaf(700); assert.strictEqual(kapaz('Voll'), 5556); assert.strictEqual(await zeile(), await T('wiederGespeichert'))
    // ohne weitere Eingabe: neuer Versuch von selbst
    fs.chmodSync(D, 0o555)
    try { await setze(5557); await schlaf(700) } finally { fs.chmodSync(D, 0o755) }
    assert.strictEqual(kapaz('Voll'), 5556); await schlaf(5000); assert.strictEqual(kapaz('Voll'), 5557)
    await oeffne('Frei'); assert.strictEqual(await js('st.m.kennung'), 'Frei')
  })

  test('Modell mit offenem Speicherfehler gelöscht: Meldung weg', async () => {
    await neu('electric', 'Bleibt'); await neu('electric', 'Weg'); await schlaf(500)
    const p = path.join(D, 'Weg.electric.json')
    fs.renameSync(p, p + '.x'); fs.mkdirSync(p)   // nur diese Datei klemmt
    await setze(5555); await schlaf(700)
    assert.strictEqual(await js(`$('meldezeile').textContent`), await js(`t('speichernFehler')`))
    fs.rmdirSync(p); fs.renameSync(p + '.x', p)
    await js(`vorbereitetLoeschen(st.m).then(() => 0)`); await schlaf(300)
    assert.strictEqual(await js(`$('meldezeile').textContent`), ''); assert.strictEqual(await js('!!speicherPlan'), false)
  })

  test('Verlauf eines gelöschten Modells gilt nicht für ein neues mit gleichem Namen', async () => {
    await neu('electric', 'Wieder'); await setze(1234); await schlaf(500)
    await js(`vorbereitetLoeschen(st.vorbereitete.find((m) => m.kennung === 'Wieder')).then(() => 0)`); await schlaf(500)
    assert.ok(!fs.existsSync(path.join(D, 'Wieder.electric.json')))
    await neu('electric', 'Wieder')
    await js('rueckgaengig(); wiederholen(); 0')
    assert.strictEqual(await js('st.projekt.einstellungen.kapaz'), 4500)
  })
}
