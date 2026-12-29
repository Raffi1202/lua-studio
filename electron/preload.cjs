'use strict'
// Einzige Verbindungen der Oberfläche nach aussen: die Funke und die Suche nach einer neuen Fassung. Geprüft wird jeder Aufruf im Hauptprogramm.
const { contextBridge, ipcRenderer } = require('electron')
const rufe = async (was, ...args) => { const r = await ipcRenderer.invoke('funke', was, ...args); if (r.fehler) throw new Error(r.fehler); return r.wert }
let nr = 0
contextBridge.exposeInMainWorld('luaStudioAbout', () => ipcRenderer.invoke('programm'))
contextBridge.exposeInMainWorld('luaStudioRadio', {
  find: () => rufe('find'), list: (id, ordner) => rufe('list', id, ordner), read: (id, datei) => rufe('read', id, datei),
  remove: (id, dateien) => rufe('remove', id, dateien), eject: (id) => rufe('eject', id), diagnose: (id) => rufe('diagnose', id), models: (id) => rufe('models', id), modelFiles: (id) => rufe('modelFiles', id),
  write: async (id, dateien, stand) => {
    const kanal = `funke-stand-${++nr}`, hoere = (_e, x) => stand?.(x); ipcRenderer.on(kanal, hoere)
    try { return await rufe('write', id, dateien, kanal) } finally { ipcRenderer.removeListener(kanal, hoere) }
  },
})
const update = async (was) => { const r = await ipcRenderer.invoke('update', was); if (r.fehler) throw new Error(r.fehler); return r.wert }
contextBridge.exposeInMainWorld('luaStudioUpdate', {
  version: () => update('fassung'), find: () => update('suche'), page: () => update('seite'), install: () => update('tausche'), stop: () => update('halt'),
  fetch: async (stand) => { const hoere = (_e, x) => stand(x); ipcRenderer.on('update-stand', hoere); try { await update('hole') } finally { ipcRenderer.removeListener('update-stand', hoere) } },
})
