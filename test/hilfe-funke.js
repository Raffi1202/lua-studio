'use strict'
const path = require('path')
const O = '/scripts/studio'

// Nachgebildete Funke: Dateien im Speicher; stoer.<befehl>(pfad, n-ter Aufruf) liefert einen Fehlerstatus oder nichts
function funke(dateien = {}, stoer = {}) {
  const d = new Map(Object.entries(dateien).map(([k, v]) => [`${O}/${k}`, Buffer.from(v)])), n = {}, geladen = []
  const f = (b, p) => { n[b] = (n[b] || 0) + 1; return (stoer[b] && stoer[b](p, n[b])) || 0 }
  const ordner = () => new Set(['/', '/scripts', '/scripts/electric', ...(stoer.ohneOrdner ? [] : [O])])
  return { d, geladen, aufrufe: n,
    async dateien(p) {
      const s = f('dateien', p); if (s) return { status: s, liste: [] }
      if (!ordner().has(p)) return { status: -4, liste: [] }
      const vor = p === '/' ? '/' : `${p}/`, direkt = (x) => x.startsWith(vor) && x.length > vor.length && !x.slice(vor.length).includes('/')
      return { status: 0, liste: [...[...ordner()].filter(direkt).map((x) => ({ name: path.posix.basename(x), ordner: true, groesse: 0 })), ...[...d].filter(([k]) => direkt(k)).map(([k, v]) => ({ name: path.posix.basename(k), ordner: false, groesse: v.length }))] }
    },
    async lesen(p) { const s = f('lesen', p); return s ? { status: s } : d.has(p) ? { status: 0, daten: d.get(p) } : { status: -4 } },
    async schreiben(p, daten) { const s = f('schreiben', p); if (s) { d.set(p, daten.subarray(0, 50)); return s } d.set(p, Buffer.from(daten)); return 0 },
    async loeschen(p) { const s = f('loeschen', p); if (s) return s; return d.delete(p) ? 0 : -4 },
    async ordnerAnlegen() { stoer.ohneOrdner = false; return 0 },
    async modellLaden(p) { geladen.push(p); return 0 } }
}
module.exports = funke
