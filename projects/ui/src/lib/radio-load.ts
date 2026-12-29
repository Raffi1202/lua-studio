import { ChangeDetectionStrategy, Component, booleanAttribute, DestroyRef, ElementRef, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { heaviestPage, projectFile, projectMark, radioFiles, type Project } from '@lua-studio/core'
import { StudioState } from './studio-state'
import { radioPhotos } from './load-photo'
import { LUA_STUDIO_RUNTIME } from './providers'
import { RadioModels } from './radio-models'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

/** «Auf die Funke laden» mit Fortschritt und Meldungen, in Schritt 6 und bei jedem Projekt gleich. Weitere Knöpfe stehen als Inhalt daneben. */
@Component({
  selector: 'lb-radio-load', imports: [TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: grid; gap: 8px; } p { margin: 0; } .acts { display: flex; flex-wrap: wrap; gap: 8px 12px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; } .ok { color: var(--fs-success-fg, #0E8040); font-size: 14px; } .info { background: var(--fs-info-bg, #e6f7ff); border: 1px solid var(--fs-info-border, #91caff); border-radius: 8px; padding: 12px 14px; font-size: 14px; } .bar { display: flex; align-items: center; gap: 10px; } .bar span { min-width: 44px; font-variant-numeric: tabular-nums; } progress { flex: 1; min-width: 0; max-width: 480px; height: 12px; accent-color: var(--fs-brand, #2563EB); }`],
  template: `<p class="acts"><button mat-flat-button type="button" data-help="radio:load" disabledInteractive [disabled]="!!radio.busy() || models.switching() || !!models.busy() || !tiles() || blocked() || !here()" [attr.aria-label]="named() ? (label() | translate) + ': ' + project().name : null" (click)="load()">{{ label() | translate }}</button><ng-content /></p>
    @if (!here() && !named() && tiles() && !blocked() && !asking() && !radio.busy() && !done() && !failed() && !stuck()) { <p class="hint" role="status">{{ 'LuaStudio.Radio.Plug' | translate }}</p> }
    @if (models.busy() === 'accept' && asking()) { <p class="info" role="status">{{ 'LuaStudio.Sensors.Accept' | translate }}</p> }
    @if (failed() && !asking() && !radio.ready() && models.fault(); as f) { <p class="err" role="alert">{{ 'LuaStudio.Sensors.' + f | translate }}</p> @if (models.serialHere() && f !== 'busy' && f !== 'noCard') { <p class="acts"><button mat-stroked-button type="button" data-help="radio:drive" (click)="load(true)">{{ 'LuaStudio.Radio.ByDrive' | translate }}</button></p> } }
    @if (models.switching() && asking()) { <p class="hint" role="status">{{ 'LuaStudio.Radio.Switching' | translate }}</p> }
    @if (stuck() && !radio.ready()) { <p class="err" role="alert">{{ 'LuaStudio.Radio.Stuck' | translate }}</p> }
    @if (mine() || cut()) {
      @if (mine() && radio.busy() === 'load') { <p class="hint" role="status">{{ 'LuaStudio.Radio.Loading' | translate }} <span class="bar"><progress max="100" [value]="radio.progress()" [attr.aria-label]="'LuaStudio.Radio.Loading' | translate"></progress><span aria-hidden="true">{{ radio.progress() }} %</span></span></p> }
      @if (cut()) { <p class="err" role="alert">{{ 'LuaStudio.OnRadio.cutLoad' | translate }}</p> }
      @if (mine() && radio.fault(); as f) { <p class="err" role="alert">{{ 'LuaStudio.OnRadio.' + f | translate }}</p> }
      @if (done()) { <p class="ok" role="status">{{ 'LuaStudio.Radio.' + done() | translate }}</p> }
      @if (mine() && radio.kept()) { <p class="info" role="status">{{ 'LuaStudio.Radio.Kept' | translate }}</p> }
    }
    @if (unread()) { <p class="err" role="alert">{{ 'LuaStudio.Radio.Unread' | translate }}</p> }
    @if (asked() && full()) { <p class="err" role="alert">{{ 'LuaStudio.Radio.Full' | translate: { percent: percent() } }}</p> }
    @if (!tiles()) { <p class="hint">{{ 'LuaStudio.Radio.Empty' | translate }}</p> }
    @else if (blocked()) { <p class="err">{{ (named() ? 'LuaStudio.Check.LockedHere' : 'LuaStudio.Check.Locked') | translate }}</p> }`,
})
export class RadioLoad {
  readonly project = input.required<Project>()
  /** In einer Liste nennt der Knopf für Vorleseprogramme auch das Projekt */
  readonly named = input(false, { transform: booleanAttribute })
  protected readonly radio = inject(RadioState)
  protected readonly models = inject(RadioModels)
  private readonly state = inject(StudioState)
  private readonly runtime = inject(LUA_STUDIO_RUNTIME)
  /** Angeschlossen, als Laufwerk oder im Modus «Seriell» */
  protected readonly here = computed(() => this.radio.ready() || this.models.serialHere())
  protected readonly tiles = computed(() => this.project().pages.some((s) => s.tiles.length))
  protected readonly blocked = computed(() => this.models.blocked(this.project()))
  protected readonly percent = computed(() => heaviestPage(this.project())?.percent ?? 0)
  /** Eine Seite über der Grenze von Ethos: erst beim zweiten Klick */
  protected readonly full = computed(() => this.percent() >= 100)
  protected readonly asked = linkedSignal<string, boolean>({ source: () => this.project().id, computation: () => false })
  protected readonly label = computed(() => ((this.asked() && this.full()) || this.unread() ? 'LuaStudio.Radio.LoadAnyway' : 'LuaStudio.Radio.Load'))
  /** Das letzte Laden galt diesem Projekt */
  protected readonly mine = computed(() => this.radio.target() === this.project().id)
  protected readonly unread = computed(() => this.radio.unread() === this.project().id)
  protected readonly cut = computed(() => this.radio.isCut(this.project()))
  /** Geladen, und ob seither etwas geändert wurde */
  protected readonly done = computed(() => { const l = this.radio.loaded(); return l && this.mine() && !this.cut() ? (this.mark(this.project()) === l ? 'Loaded' : 'LoadedOld') : null })
  /** Dieser Knopf verbindet oder schaltet um; `failed`: Verbinden ging nicht, `stuck`: Umschalten ging nicht */
  protected readonly asking = signal(false)
  protected readonly stuck = signal(false)
  protected readonly failed = signal(false)
  private mark(p: Project): string { return projectFile(p) + this.models.mark(p) }
  constructor() {
    const end = inject(DestroyRef), host = inject<ElementRef<HTMLElement>>(ElementRef); end.onDestroy(this.models.watch(false))
    // Knopf oben neben «Speichern»: bis die Funke gefunden ist, vergeht nach dem Wechsel zu Schritt 6 ein Moment
    let timer: ReturnType<typeof setTimeout> | undefined; const stop = () => { clearTimeout(timer); timer = undefined; this.state.loadWish.set(false) }, late = () => { if (this.models.switching() || this.models.busy()) timer = setTimeout(late, 1000); else stop() }
    effect(() => {
      if (this.named() || !this.state.loadWish()) return
      const here = this.here(), wait = this.models.switching() || this.models.busy(); untracked(() => { if (!timer) { host.nativeElement.scrollIntoView({ block: 'center' }); timer = setTimeout(late, 3000) } if (!here && this.tiles() && !this.blocked()) return; if (wait) return; stop(); void this.load() })
    })
    end.onDestroy(() => { if (timer) stop() })
  }
  protected async load(drive = false): Promise<void> {
    // Der graue Knopf nimmt Klicks an, damit sein Hinweis erscheint
    const p = this.project(); if (!this.here() || this.radio.busy() || this.models.switching() || this.models.busy() || !this.tiles() || this.blocked()) return
    if (this.full() && !this.asked() && !this.unread()) { this.asked.set(true); return }
    this.asked.set(false); this.stuck.set(false); this.failed.set(false)
    // Im Modus «Seriell» zuerst verbinden; geht das nicht, bleibt der Weg über das Laufwerk
    if (!this.radio.ready()) { this.asking.set(true); try { if (drive) { if (!(await this.models.toDrive())) { this.stuck.set(true); return } } else if (!(await this.models.connect())) { this.failed.set(true); return } } finally { this.asking.set(false) } }
    if (await this.radio.load(p, async () => [...radioFiles(await this.runtime(), p, await radioPhotos(p)), ...this.models.files(p)], (other) => this.state.keepOther(p.id, other), () => this.state.syncing(p.id, projectMark(p)), this.mark(p))) this.state.synced(p.id, projectMark(p))
  }
}
