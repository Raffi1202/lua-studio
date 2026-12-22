import { InjectionToken, inject, makeEnvironmentProviders, provideEnvironmentInitializer, type EnvironmentProviders } from '@angular/core'
import { TranslateService } from '@ngx-translate/core'
import type { ProjectStore, RadioPort } from '@lua-builder/core'
import { LUA_BUILDER_TRANSLATIONS } from './translations'

/** Verbindung zur Funke; null, solange keine angeschlossen ist */
export const LUA_BUILDER_RADIO = new InjectionToken<RadioPort | null>('LUA_BUILDER_RADIO')
export const LUA_BUILDER_STORE = new InjectionToken<ProjectStore>('LUA_BUILDER_STORE')

export interface LuaBuilderOptions { readonly store: () => ProjectStore; readonly radio?: () => RadioPort | null }
/** Einmal in den Providern der Anwendung aufrufen. Die Texte kommen unter «LuaBuilder.…» zu den vorhandenen dazu. */
export function provideLuaBuilder(options: LuaBuilderOptions): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: LUA_BUILDER_STORE, useFactory: options.store },
    { provide: LUA_BUILDER_RADIO, useFactory: options.radio ?? (() => null) },
    provideEnvironmentInitializer(() => {
      const translate = inject(TranslateService)
      for (const [language, texts] of Object.entries(LUA_BUILDER_TRANSLATIONS)) translate.setTranslation(language, { LuaBuilder: texts }, true)
    }),
  ])
}
