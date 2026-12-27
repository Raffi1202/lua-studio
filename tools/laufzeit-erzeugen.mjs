// Packt das Lua für die Funke (lua/luabuild samt Ansagen) in projects/app/src/laufzeit.data.ts, damit das Programm es exportieren kann.
// Die Datei wird bei jedem Bauen neu erzeugt und liegt nicht im Repo.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const ordner = fileURLToPath(new URL('../lua/luabuild', import.meta.url)), ziel = fileURLToPath(new URL('../projects/app/src/laufzeit.data.ts', import.meta.url))
const dateien = readdirSync(ordner, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(lua|wav)$/.test(f.name)).map((f) => join(f.parentPath, f.name)).sort()
const pfad = (f) => f.slice(ordner.length + 1).replaceAll('\\', '/')
for (const f of dateien) if (!/^[A-Za-z0-9_./-]+$/.test(pfad(f))) throw new Error('Dateiname nicht erlaubt: ' + f)
writeFileSync(ziel, `// erzeugt von tools/laufzeit-erzeugen.mjs\nexport const LAUFZEIT: readonly (readonly [string, string])[] = [\n${dateien.map((f) => `  [${JSON.stringify(pfad(f))}, '${readFileSync(f).toString('base64')}'],`).join('\n')}\n]\n`)
console.log(`${dateien.length} Dateien für die Funke eingepackt`)
