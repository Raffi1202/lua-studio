'use strict'
// Zuletzt, weil das Fenster danach zu ist
module.exports = ({ js, neu, lies, schlaf, stoer, fenster, D, SRC, fs, path, assert, test }) => {
  test('Fenster schliessen, Speichern misslingt: Rückfrage, Fenster bleibt offen oder schliesst', async () => {
    const de = require(path.join(SRC, 'sprachen', 'de.json'))
    await neu('electric', 'Halt'); await js('st.projekt.einstellungen.kapaz = 1717; 0'); fs.chmodSync(D, 0o555)
    try {
      await js('geaendert(); 0'); stoer.wahl = 0; stoer.dialoge.length = 0; fenster().close(); await schlaf(500)
      assert.strictEqual(stoer.dialoge.length, 1); assert.strictEqual(stoer.dialoge[0].message, de.schliessenOhneSpeichern)
      assert.ok(!fenster().isDestroyed()); assert.strictEqual(await js(`$('meldezeile').textContent`), de.speichernFehler)
    } finally { fs.chmodSync(D, 0o755) }
    await schlaf(5000); assert.strictEqual(lies('Halt.electric.json').einstellungen.kapaz, 1717)
    // «Trotzdem»: Seite geht weg (hier neu laden statt schliessen, das Fenster braucht der nächste Test)
    fs.chmodSync(D, 0o555)
    try { await js('st.projekt.einstellungen.kapaz = 1818; geaendert(); 0'); stoer.wahl = 1; fenster().webContents.reload(); await schlaf(2000) } finally { fs.chmodSync(D, 0o755); stoer.wahl = 0 }
    assert.strictEqual(stoer.dialoge.length, 2); assert.ok(!(await js('st.m'))); assert.strictEqual(lies('Halt.electric.json').einstellungen.kapaz, 1717)
  })

  test('Fenster schliessen speichert die letzte Änderung', async () => {
    await neu('electric', 'Schluss')
    await js('st.projekt.einstellungen.kapaz = 4321; geaendert(); 0'); await schlaf(80)
    const n = stoer.dialoge.length; fenster().close()
    for (let i = 0; i < 30 && !fenster().isDestroyed(); i++) await schlaf(100)
    assert.strictEqual(stoer.dialoge.length, n)
    assert.strictEqual(lies('Schluss.electric.json').einstellungen.kapaz, 4321); assert.ok(fenster().isDestroyed())
  })
}
