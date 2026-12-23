// Packt das gebaute Programm als EXE oder DMG: node tools/programm-packen.mjs --mac | --win
// Eigener Packordner mit schlankem package.json: Angular steckt schon in dist/app, die Pakete aus node_modules gehören nicht noch einmal ins Programm.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const hier = fileURLToPath(new URL('..', import.meta.url)), ordner = `${hier}dist-programm/packen`
rmSync(ordner, { recursive: true, force: true }); mkdirSync(ordner, { recursive: true })
for (const t of ['bau', 'electron', 'dist/app', 'electron-builder.json']) cpSync(hier + t, `${ordner}/${t}`, { recursive: true })
const { name, productName, version, description, author, license, main, dependencies } = JSON.parse(readFileSync(`${hier}package.json`, 'utf8'))
// Lizenzen: die eigene und die der eingebauten Bibliotheken
cpSync(`${hier}../LICENSE`, `${ordner}/LICENSE`)
const lizenz = (paket) => { const o = `${hier}node_modules/${paket}/`, datei = readdirSync(o).find((f) => /^licen[cs]e/i.test(f)); return `${paket} ${JSON.parse(readFileSync(`${o}package.json`, 'utf8')).version}\n\n${datei ? readFileSync(o + datei, 'utf8').trim() : JSON.parse(readFileSync(`${o}package.json`, 'utf8')).license}\n` }
writeFileSync(`${ordner}/Lizenzen.txt`, Object.keys(dependencies).map(lizenz).join(`\n${'-'.repeat(60)}\n\n`))
writeFileSync(`${ordner}/package.json`, JSON.stringify({ name, productName, version, description, author, license, main }, null, 2))
const programm = process.env.ELECTRON_BUILDER ?? 'npx', vor = process.env.ELECTRON_BUILDER ? [] : ['--yes', 'electron-builder@26.18.0']
execFileSync(programm, [...vor, '--config', 'electron-builder.json', ...process.argv.slice(2), '--publish', 'never'], { cwd: ordner, stdio: 'inherit', shell: process.platform === 'win32' })
