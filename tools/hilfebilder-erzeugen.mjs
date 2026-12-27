// Packt die Bilder des Wikis (projects/ui/hilfe) mit ihren Rahmen in projects/ui/src/lib/help-pictures.data.ts. So braucht die Bibliothek keine eigenen Dateien im Host.
// Die Datei wird bei jedem Bauen neu erzeugt und liegt nicht im Repo.
import { readFileSync, writeFileSync } from 'node:fs'
const ordner = new URL('../projects/ui/hilfe/', import.meta.url), liste = JSON.parse(readFileSync(new URL('bilder.json', ordner), 'utf8'))
const zeilen = Object.entries(liste).map(([name, b]) => `  ${JSON.stringify(name)}: { w: ${b.w}, h: ${b.h}, ${['de', 'en'].map((l) => `${l}: { marks: ${JSON.stringify(b[l])}, data: '${readFileSync(new URL(`${l}/${name}.webp`, ordner)).toString('base64')}' }`).join(', ')} },`)
writeFileSync(new URL('../projects/ui/src/lib/help-pictures.data.ts', import.meta.url), `// erzeugt von tools/hilfebilder-erzeugen.mjs\nimport type { HelpPictureData } from './help-pictures'\n\nexport const PICTURES: Readonly<Record<string, HelpPictureData>> = {\n${zeilen.join('\n')}\n}\n`)
console.log(`${zeilen.length} Bilder je Sprache für das Wiki eingepackt`)
