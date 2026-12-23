import { CdkTrapFocus } from '@angular/cdk/a11y'
import { ChangeDetectionStrategy, Component, ElementRef, afterNextRender, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { HELP, presetOf, searchHelp } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { TileView } from './tile-view'
import { CARD_STYLES } from './styles'

/** Wiki im Programm: dieselben Texte wie beim langen Draufbleiben, nach Kapiteln und mit Suche */
@Component({
  selector: 'lb-help-panel', imports: [CdkTrapFocus, MatButtonModule, TranslatePipe, TileView], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()' },
  styles: [CARD_STYLES, `
    :host { position: fixed; inset: 0; z-index: 950; background: rgba(15, 22, 36, .82); display: flex; justify-content: center; padding: 24px; box-sizing: border-box; }
    .box { display: flex; flex-direction: column; background: var(--fs-bg-app, #f4f7fa); border-radius: 10px; padding: 16px; width: min(1000px, 100%); height: 100%; box-sizing: border-box; outline: none; }
    .top { display: flex; gap: 10px; align-items: center; margin-bottom: 12px; } .top h2 { margin: 0; } .top input { width: 260px; margin-left: auto; min-width: 0; }
    .body { display: grid; grid-template-columns: 220px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 18px; flex: 1; min-height: 0; } nav, .text { overflow: auto; } nav { display: flex; flex-direction: column; gap: 2px; padding: 3px; }
    nav button { flex: none; font: inherit; font-size: 14px; text-align: left; padding: 8px 10px; border: 0; border-radius: 6px; background: none; color: inherit; cursor: pointer; } nav button:hover { background: var(--fs-primary-soft, #EDF1F7); } nav .on, nav .on:hover { background: var(--fs-brand, #2563EB); color: #fff; }
    .text { background: var(--fs-bg-card, #fff); border-radius: 8px; padding: 16px 20px; outline: none; } h3 { border: 0; padding: 0; margin: 0 0 6px; font-size: 17px; } h3 + article { border-top: 0; } article + h3 { margin-top: 26px; }
    article { display: flex; gap: 16px; align-items: flex-start; padding: 12px 0; border-top: 1px solid var(--fs-border-subtle, #f0f0f0); } article div { flex: 1; min-width: 0; } h4 { margin: 0 0 2px; font-size: 15px; font-weight: 600; } p { margin: 0; line-height: 1.5; max-width: 66ch; } lb-tile { flex: none; width: 133px; height: 87px; padding: 4px; border-radius: 6px; } .hint { margin: 0; }
    @media (max-width: 760px) { :host { padding: 8px; } .body { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); } nav { flex-direction: row; } nav button { white-space: nowrap; } }`],
  template: `<div class="box" cdkTrapFocus cdkTrapFocusAutoCapture role="dialog" aria-modal="true" [attr.aria-label]="'LuaBuilder.Help.Title' | translate">
    <div class="top"><h2>{{ 'LuaBuilder.Help.Title' | translate }}</h2><input type="search" [value]="search()" [placeholder]="'LuaBuilder.Help.Search' | translate" [attr.aria-label]="'LuaBuilder.Help.Search' | translate" (input)="find($any($event.target).value)" /><button mat-flat-button type="button" (click)="closed.emit()">{{ 'LuaBuilder.Sim.Close' | translate }}</button></div>
    <div class="body"><nav [attr.aria-label]="'LuaBuilder.Help.Chapters' | translate">@for (c of chapters; track c.id) { <button type="button" [class.on]="!searching() && c.id === chapter()" [attr.aria-current]="!searching() && c.id === chapter() ? 'true' : null" (click)="open(c.id)">{{ state.text(c.name) }}</button> }</nav>
      <div #text class="text" tabindex="0">@for (c of shown(); track c.id) { <h3>{{ state.text(c.name) }}</h3>@for (e of c.entries; track e.id) { <article>
          <div><h4>{{ state.text(e.title) }}</h4><p>{{ state.text(e.text) }}</p></div>@if (e.value; as v) { <lb-tile [style.background]="'#0f1624'" [value]="v" [view]="preset(v).view" [stats]="preset(v).stats" [w]="190" [h]="124" /> }</article> } }
        @empty { <p class="hint" role="status">{{ 'LuaBuilder.Build.NoHit' | translate }}</p> }</div></div></div>`,
})
export class HelpPanel {
  protected readonly state = inject(BuilderState)
  /** Kapitel, das zuerst offen ist */
  readonly start = input('start')
  readonly closed = output<void>()
  protected readonly chapters = HELP
  protected readonly preset = presetOf
  protected readonly chapter = linkedSignal(() => this.start())
  protected readonly search = signal('')
  protected readonly searching = computed(() => !!this.search().trim())
  protected readonly shown = computed(() => (this.searching() ? searchHelp(this.search(), this.state.language()) : HELP.filter((c) => c.id === this.chapter())))
  private readonly text = viewChild.required<ElementRef<HTMLElement>>('text')
  private readonly host: HTMLElement = inject(ElementRef).nativeElement
  constructor() { afterNextRender(() => this.host.querySelector('nav .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })) }   // im kleinen Fenster liegt das Kapitel sonst ausserhalb
  protected find(s: string): void { this.search.set(s); this.text().nativeElement.scrollTop = 0 }
  protected open(id: string): void { this.search.set(''); this.chapter.set(id); this.text().nativeElement.scrollTop = 0 }
}
