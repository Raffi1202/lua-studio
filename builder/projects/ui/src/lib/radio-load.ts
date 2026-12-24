import { ChangeDetectionStrategy, Component, booleanAttribute, computed, inject, input, linkedSignal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { heaviestPage, projectFile, projectMark, radioFiles, type Project } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { radioPhotos } from './load-photo'
import { LUA_BUILDER_RUNTIME } from './providers'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

/** «Auf die Funke laden» mit Fortschritt und Meldungen, in Schritt 6 und bei jedem Projekt gleich. Weitere Knöpfe stehen als Inhalt daneben. */
@Component({
  selector: 'lb-radio-load', imports: [TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: grid; gap: 8px; } p { margin: 0; } .acts { display: flex; flex-wrap: wrap; gap: 8px 12px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; } .ok { color: var(--fs-success-fg, #0E8040); font-size: 14px; } .info { background: var(--fs-info-bg, #e6f7ff); border: 1px solid var(--fs-info-border, #91caff); border-radius: 8px; padding: 12px 14px; font-size: 14px; } progress { width: 100%; max-width: 240px; vertical-align: middle; accent-color: var(--fs-brand, #2563EB); }`],
  template: `<p class="acts"><button mat-flat-button type="button" data-help="radio:load" disabledInteractive [disabled]="!!radio.busy() || !tiles() || !radio.ready()" [attr.aria-label]="named() ? (label() | translate) + ': ' + project().name : null" (click)="load()">{{ label() | translate }}</button><ng-content /></p>
    @if (mine() || cut()) {
      @if (mine() && radio.busy() === 'load') { <p class="hint" role="status">{{ 'LuaBuilder.Radio.Loading' | translate }} @if (radio.progress()) { <progress max="100" [value]="radio.progress()" [attr.aria-label]="'LuaBuilder.Radio.Loading' | translate"></progress> } @else { <progress [attr.aria-label]="'LuaBuilder.Radio.Loading' | translate"></progress> }</p> }
      @if (cut()) { <p class="err" role="alert">{{ 'LuaBuilder.OnRadio.cutLoad' | translate }}</p> }
      @if (mine() && radio.fault(); as f) { <p class="err" role="alert">{{ 'LuaBuilder.OnRadio.' + f | translate }}</p> }
      @if (done()) { <p class="ok" role="status">{{ 'LuaBuilder.Radio.' + done() | translate }}</p> }
      @if (mine() && radio.kept()) { <p class="info" role="status">{{ 'LuaBuilder.Radio.Kept' | translate }}</p> }
    }
    @if (unread()) { <p class="err" role="alert">{{ 'LuaBuilder.Radio.Unread' | translate }}</p> }
    @if (asked() && full()) { <p class="err" role="alert">{{ 'LuaBuilder.Radio.Full' | translate: { percent: percent() } }}</p> }
    @if (!tiles()) { <p class="hint">{{ 'LuaBuilder.Radio.Empty' | translate }}</p> }`,
})
export class RadioLoad {
  readonly project = input.required<Project>()
  /** In einer Liste nennt der Knopf für Vorleseprogramme auch das Projekt */
  readonly named = input(false, { transform: booleanAttribute })
  protected readonly radio = inject(RadioState)
  private readonly state = inject(BuilderState)
  private readonly runtime = inject(LUA_BUILDER_RUNTIME)
  protected readonly tiles = computed(() => this.project().pages.some((s) => s.tiles.length))
  protected readonly percent = computed(() => heaviestPage(this.project())?.percent ?? 0)
  /** Eine Seite über der Grenze von Ethos: erst beim zweiten Klick */
  protected readonly full = computed(() => this.percent() >= 100)
  protected readonly asked = linkedSignal<string, boolean>({ source: () => this.project().id, computation: () => false })
  protected readonly label = computed(() => ((this.asked() && this.full()) || this.unread() ? 'LuaBuilder.Radio.LoadAnyway' : 'LuaBuilder.Radio.Load'))
  /** Das letzte Laden galt diesem Projekt */
  protected readonly mine = computed(() => this.radio.target() === this.project().id)
  protected readonly unread = computed(() => this.radio.unread() === this.project().id)
  protected readonly cut = computed(() => this.radio.isCut(this.project()))
  /** Geladen, und ob seither etwas geändert wurde */
  protected readonly done = computed(() => { const l = this.radio.loaded(); return l && this.mine() ? (projectFile(this.project()) === l ? 'Loaded' : 'LoadedOld') : null })
  protected async load(): Promise<void> {
    const p = this.project(); if (this.radio.busy() || !this.tiles() || !this.radio.ready()) return
    if (this.full() && !this.asked() && !this.unread()) { this.asked.set(true); return }
    this.asked.set(false)
    if (await this.radio.load(p, async () => radioFiles(await this.runtime(), p, await radioPhotos(p)), (other) => this.state.keepOther(p.id, other), () => this.state.syncing(p.id, projectMark(p)))) this.state.synced(p.id, projectMark(p))
  }
}
