// Übernimmt die Tabellen der Sensorsuche aus dem Lua (suche.lua, bedarf.lua, kennung.lua, menue.lua) nach projects/core/src/lib/sensors.data.ts.
// So ordnet der PC die Sensoren gleich zu wie die Funke. Nach Änderungen an diesen Dateien ausführen; ein Test vergleicht den Stand.
import { execFileSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const lua = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((p) => p && existsSync(p)), hier = (p) => fileURLToPath(new URL(p, import.meta.url))
export function sensorDaten() { return `// erzeugt von tools/sensoren-erzeugen.mjs aus lua/luabuild, nicht von Hand ändern\n/* eslint-disable */\nexport const SENSOR_DATA = ${JSON.stringify(JSON.parse(execFileSync(lua, [hier('sensoren.lua'), hier('../lua/luabuild')], { encoding: 'utf8' })))} as const\n` }
if (process.argv[1] === fileURLToPath(import.meta.url)) { if (!lua) throw new Error('Lua 5.4 fehlt'); writeFileSync(hier('../projects/core/src/lib/sensors.data.ts'), sensorDaten()); console.log('Sensortabellen übernommen') }
