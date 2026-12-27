'use strict'
// Einzige Verbindung der Oberfläche nach aussen: die Funke. Geprüft wird jeder Aufruf im Hauptprogramm (funke.cjs).
const { contextBridge, ipcRenderer } = require('electron')
const rufe = async (was, ...args) => { const r = await ipcRenderer.invoke('funke', was, ...args); if (r.fehler) throw new Error(r.fehler); return r.wert }
let nr = 0
contextBridge.exposeInMainWorld('luaBuilderAbout', () => ipcRenderer.invoke('programm'))
contextBridge.exposeInMainWorld('luaBuilderRadio', {
  find: () => rufe('find'), list: (id, ordner) => rufe('list', id, ordner), read: (id, datei) => rufe('read', id, datei),
  remove: (id, dateien) => rufe('remove', id, dateien), eject: (id) => rufe('eject', id), diagnose: (id) => rufe('diagnose', id), models: (id) => rufe('models', id), modelFiles: (id) => rufe('modelFiles', id),
  write: async (id, dateien, stand) => {
    const kanal = `funke-stand-${++nr}`, hoere = (_e, x) => stand?.(x); ipcRenderer.on(kanal, hoere)
    try { return await rufe('write', id, dateien, kanal) } finally { ipcRenderer.removeListener(kanal, hoere) }
  },
})
