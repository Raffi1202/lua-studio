import { ChangeDetectionStrategy, Component, ErrorHandler, inject, provideZonelessChangeDetection, signal } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { RouterOutlet, provideRouter, withHashLocation } from '@angular/router'
import { TranslateService, provideTranslateService } from '@ngx-translate/core'
import { logError, provideLuaStudio } from '@lua-studio/ui'
import type { RadioPort } from '@lua-studio/core'
import { LocalStore } from './local-store'
import { webSerial } from './web-serial'
import { Update } from './update'

/** Eigenes Programm: dünne Hülle, die Lua Studio genauso einbindet wie später die Suite */
@Component({
  selector: 'app-root', imports: [RouterOutlet, Update], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: flex; height: 100vh; overflow: hidden; } aside { width: 200px; flex: none; background: var(--fs-sidebar-bg); color: #fff; padding: 18px 12px; box-sizing: border-box; font-family: Roboto, sans-serif; display: flex; flex-direction: column; } b { font-size: 21px; } .fresh { margin-top: 10px; font-size: 13px; line-height: 1.5; color: #c6d0e2; } .fresh button { display: block; padding: 2px 0; font: 500 13px Roboto, sans-serif; text-align: left; border: 0; background: none; color: #fff; text-decoration: underline; cursor: pointer; } .foot { margin-top: auto; display: grid; gap: 10px; } .give { font: 500 13px Roboto, sans-serif; padding: 8px; border-radius: 6px; background: #FFC439; color: #111; text-align: center; text-decoration: none; } .lang { display: flex; gap: 6px; } .lang button { flex: 1; font: 500 13px Roboto, sans-serif; padding: 7px; border: 1px solid rgba(255, 255, 255, .3); border-radius: 6px; background: none; color: #fff; cursor: pointer; } .lang .on { background: var(--fs-brand); border-color: var(--fs-brand); } main { flex: 1; min-width: 0; min-height: 0; overflow: auto; } @media (max-width: 760px) { :host { flex-direction: column; } aside { width: auto; flex-direction: row; align-items: center; column-gap: 14px; } .foot { margin: 0 0 0 auto; display: flex; align-items: center; } }`,
  template: `<aside><b>Lua Studio</b>@if (u.possible) { <div class="fresh">Version {{ u.version() }}<button type="button" (click)="u.search()">{{ u.button() }}</button><span role="status">{{ u.word() }}</span></div> }<div class="foot"><a class="give" [href]="paypal" target="_blank" rel="noopener">{{ language() === 'de' ? 'Spenden mit PayPal' : 'Donate with PayPal' }}</a><div class="lang">@for (l of ['de', 'en']; track l) { <button type="button" [class.on]="l === language()" [attr.aria-pressed]="l === language()" (click)="use(l)">{{ l === 'de' ? 'Deutsch' : 'English' }}</button> }</div></div></aside><main><app-update #u [language]="language()" /><router-outlet /></main>`,
})
class App {
  private readonly translate = inject(TranslateService)
  /** Öffnet sich im Browser (setWindowOpenHandler in electron/main.cjs) */
  protected readonly paypal = 'https://paypal.me/RaphaelHunziker'
  protected readonly language = signal(localStorage.getItem('lua-builder.language') ?? (navigator.language.startsWith('de') ? 'de' : 'en'))
  constructor() { this.use(this.language()) }
  protected use(l: string): void { this.language.set(l); localStorage.setItem('lua-builder.language', l); document.documentElement.lang = l; this.translate.use(l) }
}

bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    provideTranslateService({ fallbackLang: 'en' }),
    provideRouter([{ path: '', loadChildren: () => import('@lua-studio/ui').then((m) => m.LUA_STUDIO_ROUTES) }], withHashLocation()),
    { provide: ErrorHandler, useValue: { handleError: (e: unknown) => logError(e, 'Programm') } },
    provideLuaStudio({ about: async () => (await (globalThis as { luaStudioAbout?: () => Promise<string> }).luaStudioAbout?.()) ?? navigator.userAgent, store: () => new LocalStore(), radio: () => (globalThis as { luaStudioRadio?: RadioPort }).luaStudioRadio ?? null, serial: () => ((globalThis as { luaStudioRadio?: RadioPort }).luaStudioRadio ? webSerial() : null), runtime: async () => (await import('./laufzeit.data')).LAUFZEIT.map(([path, data]) => ({ path, data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) })) }),
  ],
}).catch((e) => console.error(e))
