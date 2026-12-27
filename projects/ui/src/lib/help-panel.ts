import { CdkTrapFocus } from '@angular/cdk/a11y'
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { HELP, presetOf, searchButtons, searchHelp, type Preset, type ViewKind } from '@lua-studio/core'
import { StudioState } from './studio-state'
import { HELP_FIGURES, VIEW_SAMPLES, type HelpFigure, type HelpPictureData } from './help-pictures'
import { ReportPanel } from './report-panel'
import { TileView } from './tile-view'
import { CARD_STYLES } from './styles'

/** Wiki im Programm: dieselben Texte wie beim langen Draufbleiben, nach Kapiteln und mit Suche */
@Component({
  selector: 'lb-help-panel', imports: [CdkTrapFocus, MatButtonModule, TranslatePipe, TileView, ReportPanel], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'escape()' },
  styles: [CARD_STYLES, `
    :host { position: fixed; inset: 0; z-index: 950; background: rgba(15, 22, 36, .82); display: flex; justify-content: center; padding: 24px; box-sizing: border-box; }
    .box { display: flex; flex-direction: column; background: var(--fs-bg-app, #f4f7fa); border-radius: 10px; padding: 16px; width: min(1000px, 100%); height: 100%; box-sizing: border-box; outline: none; }
    .top { display: flex; gap: 10px; align-items: center; margin-bottom: 12px; } .top h2 { margin: 0; } .top input { width: 260px; margin-left: auto; min-width: 0; }
    .body { display: grid; grid-template-columns: 220px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); gap: 18px; flex: 1; min-height: 0; } nav, .text { overflow: auto; } nav { display: flex; flex-direction: column; gap: 2px; padding: 3px; }
    nav button { flex: none; font: inherit; font-size: 14px; text-align: left; padding: 8px 10px; border: 0; border-radius: 6px; background: none; color: inherit; cursor: pointer; } nav button:hover { background: var(--fs-primary-soft, #EDF1F7); } nav [data-report] { position: sticky; bottom: 0; background: var(--fs-bg-app, #f4f7fa); } nav .on, nav .on:hover { background: var(--fs-brand, #2563EB); color: #fff; }
    .text { background: var(--fs-bg-card, #fff); border-radius: 8px; padding: 16px 20px; outline: none; } h3 { border: 0; padding: 0; margin: 0 0 6px; font-size: 17px; } h3 + article { border-top: 0; } article + h3 { margin-top: 26px; }
    article { display: flex; gap: 16px; align-items: flex-start; padding: 12px 0; border-top: 1px solid var(--fs-border-subtle, #f0f0f0); } article div { flex: 1; min-width: 0; } h4 { margin: 0 0 2px; font-size: 15px; font-weight: 600; } p { margin: 0; line-height: 1.5; max-width: 66ch; } .how { margin: 8px 0 0; padding-left: 24px; max-width: 66ch; line-height: 1.5; } .how li { padding: 2px 0; } lb-tile { flex: none; width: 133px; height: 87px; padding: 4px; border-radius: 6px; } .hint { margin: 0; }
    .figs { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 12px; } figure { flex: 1 1 100%; margin: 0; padding: 11px 0 8px 11px; box-sizing: border-box; max-width: 720px; } figure.small { flex: 1 1 300px; max-width: 480px; } .shot { position: relative; display: block; width: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; } .shot img { display: block; width: 100%; height: auto; border-radius: 6px; box-shadow: 0 0 0 1px var(--fs-border-default, #e5e7eb); }
    .mark { position: absolute; box-sizing: border-box; border: 2px solid #F97316; border-radius: 4px; box-shadow: 0 0 0 1px rgba(255, 255, 255, .7); } .no { display: inline-block; box-sizing: border-box; min-width: 20px; height: 20px; border-radius: 10px; background: #C2410C; color: #fff; font-size: 12px; font-weight: 600; line-height: 20px; text-align: center; } .mark .no { position: absolute; left: -11px; top: -11px; } .mark.end .no { left: auto; right: -11px; top: auto; bottom: -11px; } .mark.edge .no { left: -20px; top: calc(50% - 10px); } figure:has(.edge), .zoom:has(.edge) { padding-left: 22px; }
    figcaption { margin-top: 8px; font-size: 14px; line-height: 1.5; } figcaption ol { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px 18px; } figcaption .no { margin-right: 6px; }
    .zoom { position: fixed; inset: 0; z-index: 1; display: flex; align-items: center; justify-content: center; padding: 28px; background: rgba(15, 22, 36, .92); } .zoom .shot { cursor: zoom-out; }
    @media (max-width: 760px) { :host { padding: 8px; } .body { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); } nav { flex-direction: row; } nav button { white-space: nowrap; } nav [data-report] { order: -1; } }`],
  template: `<div class="box" cdkTrapFocus cdkTrapFocusAutoCapture role="dialog" aria-modal="true" [attr.aria-label]="'LuaStudio.Help.Title' | translate">
    <div class="top"><h2>{{ 'LuaStudio.Help.Title' | translate }}</h2><input type="search" [value]="search()" [placeholder]="'LuaStudio.Help.Search' | translate" [attr.aria-label]="'LuaStudio.Help.Search' | translate" (input)="find($any($event.target).value)" /><button mat-flat-button type="button" (click)="closed.emit()">{{ 'LuaStudio.Sim.Close' | translate }}</button></div>
    <div class="body"><nav [attr.aria-label]="'LuaStudio.Help.Chapters' | translate">@for (c of chapters; track c.id) { <button type="button" [class.on]="!searching() && c.id === chapter()" [attr.aria-current]="!searching() && c.id === chapter() ? 'true' : null" (click)="open(c.id)">{{ state.text(c.name) }}</button> }<button type="button" data-report [class.on]="report()" [attr.aria-current]="report() ? 'true' : null" (click)="open('report')">{{ 'LuaStudio.Report.Title' | translate }}</button></nav>
      <div #text class="text" tabindex="0">@if (report()) { <lb-report-panel /> } @else {@for (c of shown(); track c.id) { <h3>{{ state.text(c.name) }}</h3>@for (e of c.entries; track e.id) { <article>
          <div><h4>{{ state.text(e.title) }}</h4>@let l = state.text(e.text).split('\n');<p>{{ l[0] }}</p>@if (l.length > 1) { <ol class="how">@for (x of l.slice(1); track $index) { <li>{{ x }}</li> }</ol> }@if (figures(e.id)) { <div class="figs">@for (f of figures(e.id); track f.picture) { @if (pictures()?.[f.picture]; as b) { <figure [class.small]="b.w <= 1100">
              <button type="button" class="shot" [attr.aria-label]="('LuaStudio.Help.Enlarge' | translate) + ': ' + state.text(e.title)" (click)="enlarge(f, $event)"><img [src]="source(b)" [width]="b.w" [height]="b.h" alt="" />@for (m of b[state.language()].marks; track $index) { <span class="mark" [class.edge]="m[0] < 1" [class.end]="!!m[4]" [style.left.%]="m[0]" [style.top.%]="m[1]" [style.width.%]="m[2]" [style.height.%]="m[3]"><span class="no">{{ f.first + $index }}</span></span> }</button>
              @if (f.notes.length) { <figcaption><ol>@for (n of f.notes; track $index) { <li><span class="no">{{ f.first + $index }}</span>{{ state.text(n) }}</li> }</ol></figcaption> }</figure> } }</div> }</div>@if (e.value; as v) { <lb-tile [style.background]="'#0f1624'" [value]="v" [view]="preset(v).view" [stats]="preset(v).stats" [w]="190" [h]="124" /> }@if (sample(e.id); as x) { <lb-tile [style.background]="'#0f1624'" [value]="x.value" [view]="x.view" [off]="x.off" [hideTitle]="x.view === 'button'" [w]="190" [h]="124" /> }</article> } }
        @empty { <p class="hint" role="status">{{ 'LuaStudio.Build.NoHit' | translate }}</p> } }</div></div>
    @if (zoom(); as f) { @if (pictures()?.[f.picture]; as b) { <div class="zoom" cdkTrapFocus (click)="shrink()"><button type="button" class="shot" [style.width]="'min(100%, calc((100vh - 56px) * ' + b.w / b.h + '))'" [attr.aria-label]="'LuaStudio.Help.Shrink' | translate"><img [src]="source(b)" [width]="b.w" [height]="b.h" alt="" />@for (m of b[state.language()].marks; track $index) { <span class="mark" [class.edge]="m[0] < 1" [class.end]="!!m[4]" [style.left.%]="m[0]" [style.top.%]="m[1]" [style.width.%]="m[2]" [style.height.%]="m[3]"><span class="no">{{ f.first + $index }}</span></span> }</button></div> } }</div>`,
})
export class HelpPanel {
  protected readonly state = inject(StudioState)
  /** Kapitel, das zuerst offen ist */
  readonly start = input('start')
  readonly closed = output<void>()
  protected readonly chapters = HELP
  protected readonly preset = presetOf
  protected readonly chapter = linkedSignal(() => this.start())
  protected readonly search = signal('')
  protected readonly searching = computed(() => !!this.search().trim())
  protected readonly report = computed(() => !this.searching() && this.chapter() === 'report')
  protected readonly shown = computed(() => (this.searching() ? searchHelp(this.search(), this.state.language()) : HELP.filter((c) => c.id === this.chapter())))
  /** Bilder erst beim Öffnen laden: Sie sind viel grösser als der Rest der Seite */
  protected readonly pictures = signal<Readonly<Record<string, HelpPictureData>> | null>(null)
  protected readonly zoom = signal<HelpFigure | null>(null)
  private readonly text = viewChild.required<ElementRef<HTMLElement>>('text')
  private readonly host: HTMLElement = inject(ElementRef).nativeElement
  constructor() { void import('./help-pictures.data').then((m) => this.pictures.set(m.PICTURES)); afterNextRender(() => this.host.querySelector('nav .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })) }   // im kleinen Fenster liegt das Kapitel sonst ausserhalb
  protected figures(id: string): readonly HelpFigure[] | undefined { return HELP_FIGURES[id] }
  protected source(b: HelpPictureData): string { return `data:image/webp;base64,${b[this.state.language()].data}` }
  protected sample(id: string): { value: string; view: ViewKind; off?: Preset['off'] } | null {
    const view = id.startsWith('view:') ? (id.slice(5) as ViewKind) : null, value = view && VIEW_SAMPLES[view]
    return value ? { value, view: view!, off: view === 'button' ? searchButtons('').find((b) => b.value === value)?.preset.off : undefined } : null
  }
  /** Das kleine Bild bekommt den Fokus zurück */
  private from: HTMLElement | null = null
  protected enlarge(f: HelpFigure, e: Event): void { this.from = e.currentTarget as HTMLElement; this.zoom.set(f); this.later(() => this.host.querySelector<HTMLElement>('.zoom .shot')) }
  protected shrink(): void { this.zoom.set(null); this.later(() => this.from) }
  private readonly injector = inject(Injector)
  private later(el: () => HTMLElement | null): void { afterNextRender(() => el()?.focus({ preventScroll: true }), { injector: this.injector }) }
  protected escape(): void { if (this.zoom()) this.shrink(); else this.closed.emit() }
  protected find(s: string): void { this.search.set(s); this.text().nativeElement.scrollTop = 0 }
  protected open(id: string): void { this.search.set(''); this.chapter.set(id); this.text().nativeElement.scrollTop = 0 }
}
