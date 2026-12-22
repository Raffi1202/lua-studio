'use strict'
// Rechnen mit Projekten, ohne Oberfläche: läuft im Hauptprozess (require) und in der Oberfläche (window.PROJEKT).
;(function () {
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const kopie = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)))

  // Nach dem Übertragen: Das Ergebnis enthält die Änderungen der Funke, «jetzt» vielleicht neuere Eingaben des Users.
  // Je Feld gilt das Ergebnis nur dort, wo es vom gesendeten Stand abweicht und der User seither nichts geändert hat.
  function zusammenfuehren(gesendet, jetzt, ergebnis) {
    const r = kopie(jetzt)
    for (const teil of ['einstellungen', 'grenzen']) {
      const g = gesendet[teil] || {}, j = jetzt[teil] || {}, e = ergebnis[teil] || {}
      r[teil] = r[teil] || {}
      for (const k of new Set([...Object.keys(g), ...Object.keys(e)])) {
        if (gleich(g[k], e[k]) || !gleich(g[k], j[k])) continue
        if (e[k] === undefined) delete r[teil][k]; else r[teil][k] = kopie(e[k])
      }
    }
    return r
  }

  const PROJEKT = { zusammenfuehren }
  if (typeof module !== 'undefined' && module.exports) module.exports = PROJEKT
  else window.PROJEKT = PROJEKT
})()
