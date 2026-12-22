'use strict'
// Zuletzt, weil das Fenster danach zu ist
module.exports = ({ js, neu, lies, schlaf, fenster, assert, test }) => {
  test('Fenster schliessen speichert die letzte Änderung', async () => {
    await neu('electric', 'Schluss')
    await js('st.projekt.einstellungen.kapaz = 4321; geaendert(); 0'); await schlaf(80)
    fenster().close(); await schlaf(400)
    assert.strictEqual(lies('Schluss.electric.json').einstellungen.kapaz, 4321)
  })
}
