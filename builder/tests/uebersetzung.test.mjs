// Einbau in eine Anwendung, die ihre Sprachdateien wie die Suite nachlädt: beide Texte müssen da sein
import test from 'node:test'
import assert from 'node:assert/strict'
import '@angular/compiler'
import { createEnvironmentInjector, Injector } from '@angular/core'
import { TranslateLoader, TranslateService, provideTranslateService } from '@ngx-translate/core'
import { delay, of } from 'rxjs'
import { registerHooks } from 'node:module'

// «@lua-builder/core» zeigt wie in einer echten Anwendung auf das gebaute Paket
registerHooks({ resolve: (name, k, weiter) => weiter(name === '@lua-builder/core' ? new URL('../dist/core/fesm2022/lua-builder-core.mjs', import.meta.url).href : name, k) })
const { provideLuaBuilder } = await import('../dist/ui/fesm2022/lua-builder-ui.mjs')

const warte = () => new Promise((r) => setTimeout(r, 40))
class Lader { getTranslation(l) { return of({ Menu: { Home: { de: 'Start', en: 'Home', fr: 'Accueil' }[l] } }).pipe(delay(10)) } }
for (const spaet of [false, true]) test(`Suite-Texte und Lua Studio V2 nebeneinander (${spaet ? 'später eingehängt' : 'von Anfang an'})`, async () => {
  const suite = [provideTranslateService({ lang: 'en', fallbackLang: 'en', loader: { provide: TranslateLoader, useClass: Lader } })], builder = provideLuaBuilder({ store: () => null })
  const i = createEnvironmentInjector(spaet ? suite : [...suite, builder], Injector.NULL), t = i.get(TranslateService)
  await warte(); if (spaet) createEnvironmentInjector([builder], i)
  assert.equal(t.instant('Menu.Home'), 'Home'); assert.equal(t.instant('LuaBuilder.Back'), 'Back')
  t.use('de'); await warte(); assert.equal(t.instant('Menu.Home'), 'Start'); assert.equal(t.instant('LuaBuilder.Back'), 'Zurück')
  t.use('fr'); await warte(); assert.equal(t.instant('Menu.Home'), 'Accueil'); assert.equal(t.instant('LuaBuilder.Back'), 'Back')
  t.reloadLang('de'); await warte(); t.use('de'); assert.equal(t.instant('LuaBuilder.Back'), 'Zurück')
})
