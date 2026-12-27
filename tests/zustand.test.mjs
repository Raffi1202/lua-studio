// Zustand der Oberfläche ohne Browser: Speichern, Löschen, Lesen der Funke
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import '@angular/compiler'
import { ErrorHandler, Injector, createEnvironmentInjector, provideZonelessChangeDetection, ɵEffectScheduler as EffectScheduler, ɵINJECTOR_SCOPE as SCOPE } from '@angular/core'
import { provideTranslateService } from '@ngx-translate/core'
import * as K from '../dist/core/fesm2022/lua-studio-core.mjs'

const KERN = new URL('../dist/core/fesm2022/lua-studio-core.mjs', import.meta.url).href
// Die Zustandsklassen gibt das Paket nicht heraus: hier werden sie zum Prüfen angehängt
registerHooks({
  resolve: (name, ort, weiter) => weiter(name === '@lua-studio/core' ? KERN : name, ort),
  load: (url, ort, weiter) => { const r = weiter(url, ort); return url.endsWith('/lua-studio-ui.mjs') ? { ...r, source: `${r.source}\nexport { StudioState, RadioState, RadioModels }` } : r },
})
globalThis.addEventListener ??= () => undefined
globalThis.removeEventListener ??= () => undefined
const U = await import('../dist/ui/fesm2022/lua-studio-ui.mjs')
const warte = (ms) => new Promise((r) => setTimeout(r, ms))
const FUNKE = { id: 'F1', name: 'X18RS', drive: 'SD' }

function funke(eigenes = {}) {
  return { find: async () => [FUNKE], list: async () => [], read: async () => new Uint8Array(), write: async () => undefined, remove: async () => undefined, eject: async () => true, models: async () => [], modelFiles: async () => [], ...eigenes }
}
function seite(t, { port = funke({ find: async () => [] }), projekte = [] } = {}) {
  const abgelegt = new Map(projekte.map((p) => [p.id, JSON.stringify(p)])), gesperrt = new Set()
  const store = {
    list: async () => [...abgelegt].map(([id, text]) => ({ id, text })),
    save: async (id, text) => { if (gesperrt.has(id)) throw new Error('voll'); abgelegt.set(id, text) },
    remove: async (id) => { if (gesperrt.has('löschen')) throw new Error('zu'); abgelegt.delete(id) },
    loadModels: async () => '{}', saveModels: async () => undefined,
  }
  const injector = createEnvironmentInjector([
    { provide: SCOPE, useValue: 'root' }, { provide: ErrorHandler, useValue: { handleError: (e) => { throw e } } },
    provideZonelessChangeDetection(), provideTranslateService({ lang: 'de' }), U.provideLuaStudio({ store: () => store }),
    { provide: U.LUA_STUDIO_STORE, useValue: store }, { provide: U.LUA_STUDIO_RADIO, useValue: port }, { provide: U.LUA_STUDIO_RUNTIME, useValue: async () => [] },
    U.StudioState, U.RadioState, U.RadioModels,
  ], Injector.NULL)
  t.after(() => injector.destroy())
  return { state: injector.get(U.StudioState), radio: injector.get(U.RadioState), models: injector.get(U.RadioModels), effekte: () => injector.get(EffectScheduler).flush(), gesperrt, store, name: (id) => JSON.parse(abgelegt.get(id)).name }
}
const umbenennen = (state, id, name) => { state.open(id); state.change((p) => ({ ...p, name })) }

test('Gescheitertes Speichern bleibt gemeldet und wird nachgeholt', async (t) => {
  const a = K.newProject('A'), b = K.newProject('B'), s = seite(t, { projekte: [a, b] }); await s.state.start()
  s.gesperrt.add(a.id); umbenennen(s.state, a.id, 'A neu'); await warte(350); assert.equal(s.state.saveError(), true)
  umbenennen(s.state, b.id, 'B neu'); await warte(350)
  assert.equal(s.name(b.id), 'B neu'); assert.equal(s.name(a.id), 'A'); assert.equal(s.state.saveError(), true, 'A ist immer noch nicht gespeichert')
  s.gesperrt.clear(); umbenennen(s.state, b.id, 'B zwei'); await warte(350)
  assert.equal(s.name(a.id), 'A neu'); assert.equal(s.name(b.id), 'B zwei'); assert.equal(s.state.saveError(), false)
})
test('«Speichern» schreibt sofort und meldet nur gespeichert, wenn es stimmt', async (t) => {
  const a = K.newProject('A'), s = seite(t, { projekte: [a] }); await s.state.start(); umbenennen(s.state, a.id, 'A neu')
  assert.equal(await s.state.saveNow(), true); assert.equal(s.name(a.id), 'A neu'); assert.equal(s.state.project().saves, undefined, 'keine zusätzliche Fassung')
  s.gesperrt.add(a.id); umbenennen(s.state, a.id, 'A drei'); assert.equal(await s.state.saveNow(), false); assert.equal(s.state.saveError(), true)
  s.gesperrt.clear(); assert.equal(await s.state.saveNow(), true); assert.equal(s.name(a.id), 'A drei'); assert.equal(s.state.saveError(), false)
  s.state.open(null); assert.equal(await s.state.saveNow(), false)
})
test('Beim Schliessen wird auch ein zuvor gescheiterter Stand geschrieben', async (t) => {
  const a = K.newProject('A'), s = seite(t, { projekte: [a] }); await s.state.start()
  s.gesperrt.add(a.id); umbenennen(s.state, a.id, 'A neu'); await warte(350)
  s.gesperrt.clear(); s.state.flush(); await warte(20); assert.equal(s.name(a.id), 'A neu')
})
test('Scheitert das Löschen, bleibt die letzte Änderung erhalten', async (t) => {
  const a = K.newProject('A'), s = seite(t, { projekte: [a] }); await s.state.start()
  s.gesperrt.add('löschen'); umbenennen(s.state, a.id, 'A neu'); await s.state.delete(a.id)
  assert.equal(s.state.projects().length, 1); assert.equal(s.name(a.id), 'A neu'); assert.equal(s.state.saveError(), true)
})
test('Nach dem Löschen wird nachgeholt, ein gesperrtes Projekt hält die anderen nicht auf', async (t) => {
  const [a, b, c] = ['A', 'B', 'C'].map((n) => K.newProject(n)), s = seite(t, { projekte: [a, b, c] }); await s.state.start()
  s.gesperrt.add(a.id).add(c.id)
  umbenennen(s.state, a.id, 'A neu'); await warte(350); umbenennen(s.state, c.id, 'C neu'); await warte(350)
  s.gesperrt.delete(c.id); await s.state.delete(b.id)
  assert.equal(s.name(c.id), 'C neu'); assert.equal(s.name(a.id), 'A'); assert.equal(s.state.saveError(), true)
  await s.state.delete(a.id); assert.equal(s.state.saveError(), false, 'nichts mehr offen')
})
test('Scheitert ein laufendes Speichern, während das Projekt gelöscht wird, bleibt keine Meldung stehen', async (t) => {
  const a = K.newProject('A'), s = seite(t, { projekte: [a] }); await s.state.start()
  const save = s.store.save, remove = s.store.remove; s.store.save = async () => { await warte(60); throw new Error('voll') }; s.store.remove = async (id) => { await warte(120); return remove(id) }
  umbenennen(s.state, a.id, 'A neu'); await warte(270); await s.state.delete(a.id); s.store.save = save
  assert.equal(s.state.projects().length, 0); assert.equal(s.state.saveError(), false)
})
test('Ein weiterer Bereich, der die Funke zeigt, liest sie nicht nochmals ein', async (t) => {
  let gelesen = 0; const s = seite(t, { port: funke({ list: async () => { gelesen++; return [] } }) })
  const ende = [s.radio.watch()]; t.after(() => ende.forEach((f) => f())); await warte(100); const einmal = gelesen; assert.ok(einmal > 0)
  ende.push(s.radio.watch(), s.radio.watch()); await warte(2300); assert.equal(gelesen, einmal); assert.deepEqual(s.radio.layouts(), [])
})
test('Wechselt beim Lesen der Modelle das Laufwerk, wird dort nochmals gelesen', async (t) => {
  let da = FUNKE, gelesen = 0; const s = seite(t, { port: funke({ find: async () => [da], modelFiles: async () => { gelesen++; await warte(gelesen === 1 ? 2500 : 10); return [] } }) })
  const takt = setInterval(s.effekte, 20), ende = s.models.watch(true); t.after(() => { clearInterval(takt); ende() })
  await warte(300); da = { ...FUNKE, drive: 'RADIO' }; await warte(3000)
  assert.equal(gelesen, 2); assert.deepEqual(s.models.all(), []); assert.equal(s.models.busy(), null)
})
