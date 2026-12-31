// Übernimmt die Statustexte der Turbinen-ECUs aus lua/luabuild/status.lua, damit Simulation und Funke dieselben zeigen.
import { readFileSync, writeFileSync } from 'node:fs'
const hier = (p) => new URL(`../${p}`, import.meta.url), lua = readFileSync(hier('lua/luabuild/status.lua'), 'utf8')
const tabellen = lua.slice(lua.indexOf('local T = {'), lua.indexOf('return function')).split(/^ {2}\{ -- \d+ /m).slice(1)
const zeilen = tabellen.map((t) => [...t.matchAll(/\[(-?\d+)\] = \{ "([^"]*)", "([^"]*)", (\d)(?:, (\d))? \}/g)].map(([, code, de, en, gruppe, ansage]) => `[${code}, ${JSON.stringify(de)}, ${JSON.stringify(en)}, ${gruppe}${ansage ? `, ${ansage}` : ''}]`))
if (zeilen.length !== 8 || zeilen.flat().length !== [...lua.matchAll(/\[-?\d+\] = \{/g)].length) throw new Error('status.lua nicht vollständig gelesen')
writeFileSync(hier('projects/core/src/lib/turbine.data.ts'), `// erzeugt von tools/turbinentexte-erzeugen.mjs
/** Je Tabelle von status.lua: Statuscode, deutsch, englisch, Gruppe (1 aus, 2 Start, 3 läuft, 4 Störung), Ansage */
export const ECU_TEXTS: readonly (readonly (readonly [number, string, string, number, number?])[])[] = [
${zeilen.map((z) => `  [${z.join(', ')}],`).join('\n')}
]
`)
