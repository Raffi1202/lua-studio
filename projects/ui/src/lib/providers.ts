import { InjectionToken, inject, makeEnvironmentProviders, provideEnvironmentInitializer, type EnvironmentProviders } from '@angular/core'
import { TranslateService, TranslateStore } from '@ngx-translate/core'
import type { ProjectStore, RadioFile, RadioPort, RadioSerial } from '@lua-studio/core'
import { LUA_STUDIO_TRANSLATIONS } from './translations'

/** Verbindung zur Funke; null, solange keine angeschlossen ist */
export const LUA_STUDIO_RADIO = new InjectionToken<RadioPort | null>('LUA_STUDIO_RADIO')
/** Funke im USB-Modus «Seriell», zum Lesen und Laden; null, wenn das hier nicht geht */
export const LUA_STUDIO_SERIAL = new InjectionToken<RadioSerial | null>('LUA_STUDIO_SERIAL')
export const LUA_STUDIO_STORE = new InjectionToken<ProjectStore>('LUA_STUDIO_STORE')
/** Das Lua für die Funke (Inhalt von lua/luabuild, Pfade ab diesem Ordner), erst beim Export geladen */
export const LUA_STUDIO_RUNTIME = new InjectionToken<() => Promise<readonly RadioFile[]>>('LUA_STUDIO_RUNTIME')

/** Programm, Fassung und Betriebssystem für den Fehlerbericht */
export const LUA_STUDIO_ABOUT = new InjectionToken<() => Promise<string>>('LUA_STUDIO_ABOUT')

export interface LuaStudioOptions { readonly about?: () => Promise<string>; readonly store: () => ProjectStore; readonly runtime: () => Promise<readonly RadioFile[]>; readonly radio?: () => RadioPort | null; readonly serial?: () => RadioSerial | null }
/** Einmal in den Providern der Anwendung aufrufen. Die Texte kommen unter «LuaStudio.…» zu den vorhandenen dazu. */
export function provideLuaStudio(options: LuaStudioOptions): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: LUA_STUDIO_STORE, useFactory: options.store },
    { provide: LUA_STUDIO_RUNTIME, useValue: options.runtime },
    { provide: LUA_STUDIO_ABOUT, useValue: options.about ?? (async () => '') },
    { provide: LUA_STUDIO_RADIO, useFactory: options.radio ?? (() => null) },
    { provide: LUA_STUDIO_SERIAL, useFactory: options.serial ?? (() => null) },
    provideEnvironmentInitializer(() => {
      // ngx-translate lädt eine Sprache nur, solange für sie noch gar nichts gesetzt ist. Darum kommen die eigenen Texte erst
      // dazu, wenn die Sprachdatei der Anwendung da ist, und nach jedem Neuladen wieder.
      const translate = inject(TranslateService), store = inject(TranslateStore)
      const add = (language: string) => {
        const texts = LUA_STUDIO_TRANSLATIONS[language.split(/[-_]/)[0].toLowerCase() as 'de' | 'en']
        if (texts && store.hasTranslationFor(language) && !store.getTranslations(language)['LuaStudio']) translate.setTranslation(language, { LuaStudio: texts }, true)
      }
      translate.onTranslationChange.subscribe((e) => add(e.lang))
      translate.getLangs().forEach(add)
    }),
  ])
}
