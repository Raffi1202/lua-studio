// Ethos hält den wakeup nach 50 ms an einer beliebigen Stelle an: Kein Flug und keine Einstellung darf dabei verloren gehen
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import * as K from '../dist/core/fesm2022/lua-builder-core.mjs'

const LUA = [process.env.LUA, '/opt/homebrew/opt/lua@5.4/bin/lua', '/usr/bin/lua5.4', '/usr/local/bin/lua'].find((p) => p && existsSync(p))
const ort = (x) => fileURLToPath(new URL(x, import.meta.url)), starte = promisify(execFile)
const layout = () => K.layoutLua(['usedMah', 'current', 'flightTime'].reduce((q, v) => { const r = K.addPreset(q, q.pages.at(-1).id, v); return r.project ?? r }, K.addTile({ ...K.newProject('T'), models: ['electric'] }, null, 'flights', 'list').project))
const FAELLE = [['w2', 'ein zweites Widget schreibt'], ['w2nur', 'ein zweites Widget zählt einen Flug'], ['w2schreibe', 'das zweite Widget sichert in write'], ['loeschen', 'ein Flug wird gelöscht'],
  ['wechselW2', 'das Modell wechselt'], ['lang', 'der Halt dauert über 5 s'], ['defekt', 'die Karte klemmt'], ['aus', 'die Funke geht aus'], ['rest', 'eine alte Zwischendatei liegt noch da'], ['doppelt', 'zwei Widgets stehen im Schreiben'], ['ruhe', 'die Karte ist langsam: danach ist Ruhe'], ['gross', 'die Flugliste ist gross']]
test('Ethos hält den wakeup an: nichts geht verloren', { skip: !LUA && 'Lua 5.4 fehlt', concurrency: 4 }, async (t) => {
  await Promise.all(FAELLE.map(([fall, was]) => t.test(`und ${was}`, async () => { assert.equal((await starte(LUA, [ort('./lua/schreibhalt.lua'), ort('../lua/luabuild'), layout(), fall])).stdout.trim(), 'gut') })))
})
