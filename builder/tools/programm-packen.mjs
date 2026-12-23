// Packt das gebaute Programm als EXE oder DMG: node tools/programm-packen.mjs --mac | --win
// Eigener Packordner mit schlankem package.json: Angular steckt schon in dist/app, die Pakete aus node_modules gehören nicht noch einmal ins Programm.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const hier = fileURLToPath(new URL('..', import.meta.url)), ordner = `${hier}dist-programm/packen`
rmSync(ordner, { recursive: true, force: true }); mkdirSync(ordner, { recursive: true })
for (const t of ['bau', 'electron', 'dist/app', 'electron-builder.json']) cpSync(hier + t, `${ordner}/${t}`, { recursive: true })
const { name, productName, version, description, author, license, main } = JSON.parse(readFileSync(`${hier}package.json`, 'utf8'))
writeFileSync(`${ordner}/package.json`, JSON.stringify({ name, productName, version, description, author, license, main }, null, 2))
const programm = process.env.ELECTRON_BUILDER ?? 'npx', vor = process.env.ELECTRON_BUILDER ? [] : ['--yes', 'electron-builder@26.18.0']
execFileSync(programm, [...vor, '--config', 'electron-builder.json', ...process.argv.slice(2), '--publish', 'never'], { cwd: ordner, stdio: 'inherit', shell: process.platform === 'win32' })
