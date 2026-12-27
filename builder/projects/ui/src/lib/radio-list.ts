import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, linkedSignal, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { colorsOf, layoutId, sameProject, screenOf, type Project } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { PagePreview } from './page-preview'
import { RadioModels } from './radio-models'
import { RadioState, type OnRadio } from './radio-state'
import { CARD_STYLES } from './styles'

interface Item { readonly on: OnRadio; readonly local: Project | null; readonly show: Project | null; readonly reading: boolean; readonly differs: boolean }

/** «Auf der Funke»: die Layouts der angeschlossenen Funke, in Schritt 6 und bei den Projekten gleich */
@Component({
  selector: 'lb-radio-list', imports: [TranslatePipe, MatButtonModule, PagePreview], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } h2:focus { outline: none; } .bar { display: flex; align-items: center; gap: 6px 12px; flex-wrap: wrap; margin-bottom: 10px; min-height: 40px; } .bar h2 { margin: 0; } .bar .push { margin-left: auto; } .ok { color: var(--fs-success-fg, #0E8040); font-size: 14px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; margin: 0 0 12px; } .info { background: var(--fs-info-bg, #e6f7ff); border: 1px solid var(--fs-info-border, #91caff); border-radius: 8px; padding: 12px 14px; font-size: 14px; margin: 0 0 14px; } .info p { margin: 0 0 10px; }
    .on { display: flex; flex-direction: column; gap: 6px; padding: 10px; background: var(--fs-bg-card, #fff); border: 2px solid transparent; border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); font-size: 14px; } .on.mine { border-color: var(--fs-brand, #2563EB); } .on b { font-weight: 500; overflow-wrap: anywhere; } .small { color: var(--fs-text-secondary, #5A7292); font-size: 13px; } .blank { display: grid; place-items: center; aspect-ratio: 5 / 3; padding: 0 16px; text-align: center; border: 1px dashed var(--fs-border, #d9d9d9); border-radius: 6px; } .acts { display: flex; flex-wrap: wrap; gap: 4px 0; margin-top: auto; --mat-button-text-horizontal-padding: 7px; --mat-button-outlined-horizontal-padding: 8px; } .acts button { min-width: 0; } .acts button + button[mat-stroked-button] { margin-left: 6px; } .ask { display: grid; gap: 8px; }`],
  template: `<div class="bar" data-help="radio:list"><h2 tabindex="-1">{{ 'LuaBuilder.OnRadio.Title' | translate }}</h2>
    @if (radio.ready()) { <span class="ok" role="status">{{ 'LuaBuilder.OnRadio.Connected' | translate: { name: name() } }}</span><button mat-stroked-button type="button" class="push" data-help="radio:eject" [disabled]="!!radio.busy()" (click)="radio.eject()">{{ 'LuaBuilder.OnRadio.Eject' | translate }}</button> }</div>
  @if (radio.radios().length > 1 || (radio.radios().length && !radio.radio())) { <fieldset><legend>{{ 'LuaBuilder.OnRadio.Which' | translate }}</legend><div class="chips">@for (r of radio.radios(); track r.id) { <button type="button" class="chip" [class.on]="r.id === radio.radio()?.id" [attr.aria-pressed]="r.id === radio.radio()?.id" (click)="radio.choose(r.id)">{{ r.name || ('LuaBuilder.OnRadio.Radio' | translate) }}{{ r.drive ? ' (' + r.drive + ')' : '' }}</button> }</div></fieldset> }
  @if (radio.byHand()) { <p class="info" role="status">{{ 'LuaBuilder.OnRadio.ByHand' | translate }}</p> }
  @if (fault(); as f) { <p class="err" role="alert">{{ 'LuaBuilder.OnRadio.' + f | translate }}</p> }
  @if (cut()) { <p class="err" role="alert">{{ 'LuaBuilder.OnRadio.cutLoad' | translate }}</p> }
  @if (radio.readFault(); as f) { @if (f !== fault()) { <p class="err" role="alert">{{ 'LuaBuilder.OnRadio.' + f | translate }}</p> } }
  @if (!radio.byHand() && radio.radio()?.problem; as x) { <p class="err" role="alert">{{ 'LuaBuilder.OnRadio.' + x | translate }}</p> }
  @if (radio.ejected()) { <p class="info" role="status">{{ 'LuaBuilder.OnRadio.Ejected' | translate }}</p> }
  @else if (radio.waiting()) { <p class="info" role="status">{{ 'LuaBuilder.OnRadio.Waiting' | translate }}</p> }
  @else if (!radio.radios().length && models.serialHere()) { <div class="info"><p role="status">{{ (asking() && models.busy() === 'accept' ? 'LuaBuilder.Sensors.Accept' : 'LuaBuilder.OnRadio.Serial') | translate }}</p><button mat-stroked-button type="button" data-help="radio:join" [disabled]="!!models.busy() || models.switching()" (click)="connect()">{{ 'LuaBuilder.OnRadio.Join' | translate }}</button></div> @if (asking() && !models.busy() && models.fault(); as f) { <p class="err" role="alert">{{ 'LuaBuilder.Sensors.' + f | translate }}</p> } }
  @else if (!radio.radios().length) { <p class="info" role="status">{{ 'LuaBuilder.OnRadio.Connect' | translate }}</p> }
  @if (radio.ready()) {
    @if (items(); as list) {
      @if (list.length) { <div class="cards wide">@for (i of list; track i.on.id) { <div class="on" [attr.data-card]="i.on.id" [class.mine]="i.local && i.local.id === state.openId()">
        @if (i.show; as p) { <lb-page-preview [tiles]="p.pages[0].tiles" [colors]="colors(p)" [screen]="screen(p)" [title]="p.name" [project]="p" [source]="p" /> } @else { <div class="blank small">{{ (i.reading ? 'LuaBuilder.OnRadio.Reading' : i.on.unread ? 'LuaBuilder.OnRadio.Unread' : 'LuaBuilder.OnRadio.Old') | translate }}</div> }
        <b>{{ i.show?.name ?? i.on.name }}</b>
        @if (radio.cut().has(i.on.id)) { <span class="err">{{ 'LuaBuilder.OnRadio.Half' | translate }}</span> }
        @if (i.local && !i.reading && !i.on.project) { <span class="small">{{ (i.on.unread ? 'LuaBuilder.OnRadio.UnreadLocal' : 'LuaBuilder.OnRadio.OldLocal') | translate }}</span> }
        @if (i.on.dropped) { <span class="small">{{ 'LuaBuilder.OnRadio.Newer' | translate }}</span> }
        @if (i.differs) { <span class="small">{{ 'LuaBuilder.OnRadio.Differs' | translate }}</span> }
        @if (drop() === i.on.id) { <div class="ask" role="alert"><span>{{ 'LuaBuilder.OnRadio.DropAsk' | translate }} {{ (i.differs ? 'LuaBuilder.OnRadio.DropDiffers' : i.local ? 'LuaBuilder.OnRadio.DropKept' : 'LuaBuilder.OnRadio.DropLast') | translate }}</span><span class="acts"><button mat-flat-button type="button" [disabled]="!!radio.busy()" (click)="remove(i)">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" data-first (click)="closed(i, 'drop')">{{ 'LuaBuilder.No' | translate }}</button></span></div> }
        @else if (pick() === i.on.id) { <div class="ask" role="alert"><span>{{ 'LuaBuilder.OnRadio.Pick' | translate }}</span><span class="acts"><button mat-stroked-button type="button" data-first (click)="take(i)">{{ 'LuaBuilder.OnRadio.FromRadio' | translate }}</button><button mat-stroked-button type="button" (click)="openLocal(i)">{{ 'LuaBuilder.OnRadio.FromPc' | translate }}</button><button mat-button type="button" (click)="closed(i, 'edit')">{{ 'LuaBuilder.OnRadio.Cancel' | translate }}</button></span><span class="small">{{ 'LuaBuilder.OnRadio.PickHint' | translate }}</span></div> }
        @else { <span class="acts">@if (i.show) { <button mat-stroked-button type="button" data-help="radio:edit" [disabled]="!!radio.busy()" [attr.aria-label]="('LuaBuilder.OnRadio.Edit' | translate) + ': ' + i.show.name" (click)="edit(i)">{{ 'LuaBuilder.OnRadio.Edit' | translate }}</button><button mat-button type="button" data-help="project:copy" [attr.aria-label]="('LuaBuilder.Copy' | translate) + ': ' + i.show.name" (click)="state.copy(i.show)">{{ 'LuaBuilder.Copy' | translate }}</button> }<button mat-button type="button" data-help="radio:drop" [disabled]="!!radio.busy()" [attr.aria-label]="('LuaBuilder.OnRadio.Drop' | translate) + ': ' + (i.show?.name ?? i.on.name)" (click)="ask(i)">{{ 'LuaBuilder.OnRadio.Drop' | translate }}</button></span> }
      </div> }</div> } @else { <p class="hint">{{ 'LuaBuilder.OnRadio.None' | translate }}</p> }
    } @else if (!radio.readFault()) { <p class="hint" role="status">{{ 'LuaBuilder.OnRadio.Reading' | translate }}</p> }
  }`,
})
export class RadioList {
  protected readonly state = inject(BuilderState)
  protected readonly radio = inject(RadioState)
  protected readonly models = inject(RadioModels)
  /** Von hier aus verbunden: Rückfrage und Fehler stehen dann auch hier */
  protected readonly asking = signal(false)
  protected async connect(): Promise<void> { this.asking.set(true); if (await this.models.connect()) this.asking.set(false) }
  protected readonly colors = colorsOf
  protected readonly screen = screenOf
  // Offene Fragen gelten nur für die Funke, zu der sie gestellt wurden
  private readonly which = () => this.radio.radio()?.id ?? null
  protected readonly drop = linkedSignal<string | null, string | null>({ source: this.which, computation: () => null })
  protected readonly pick = linkedSignal<string | null, string | null>({ source: this.which, computation: () => null })
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector = inject(Injector)
  private focus(i: Item, what: string): void { afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-card="${i.on.id}"] ${what}`)?.focus(), { injector: this.injector }) }
  protected closed(i: Item, what: 'drop' | 'edit'): void { this.drop.set(null); this.pick.set(null); this.focus(i, `[data-help="radio:${what}"]`) }
  protected readonly name = computed(() => { const n = this.radio.radio()?.name; return n || this.state.radioWord() })
  /** Zu jedem Layout das Projekt von der Funke und das vom PC; ältere Layouts ohne Projekt erscheinen, wenn es hier noch eines gibt */
  protected readonly items = computed(() => this.radio.layouts()?.map((on): Item => {
    const local = this.state.projects().find((p) => layoutId(p) === on.id) ?? null
    const reading = on.editable && !on.project
    return { on, local, reading, show: reading ? null : on.project ?? local, differs: !!on.project && !!local && !sameProject(on.project, local) }
  }))
  /** Fehler beim Laden stehen beim Projekt selbst; hier nur, wenn es gerade nicht zu sehen ist */
  protected readonly fault = computed(() => { const t = this.radio.target(), o = this.state.openId(); return this.radio.updating() || t && (o ? o === t : this.state.projects().some((p) => p.id === t)) ? null : this.radio.fault() })
  /** Unterbrochenes Laden, das bei keinem sichtbaren Projekt steht */
  protected readonly cut = computed(() => { const c = this.radio.cut(), o = this.state.openId(), seen = this.state.projects().filter((p) => !o || p.id === o); return [...c].some((x) => x) && !seen.some((p) => this.radio.isCut(p)) })
  constructor() { inject(DestroyRef).onDestroy(this.models.watch(false)) }
  protected ask(i: Item): void { this.pick.set(null); this.drop.set(i.on.id); this.focus(i, '[data-first]') }
  protected async remove(i: Item): Promise<void> {
    const at = this.items()?.findIndex((x) => x.on.id === i.on.id) ?? 0; await this.radio.remove(i.on.id); this.drop.set(null)
    // Der Fokus geht zum nächsten Layout, sonst zur Überschrift
    afterNextRender(() => { const all = this.host.nativeElement.querySelectorAll<HTMLElement>('[data-card] [data-help="radio:drop"]'); (all[Math.min(at, all.length - 1)] ?? this.host.nativeElement.querySelector<HTMLElement>('h2'))?.focus() }, { injector: this.injector })
  }
  protected edit(i: Item): void { this.drop.set(null); if (i.differs) { this.pick.set(i.on.id); this.focus(i, '[data-first]') } else if (i.local) this.openLocal(i); else this.take(i) }
  protected openLocal(i: Item): void { this.state.edit(i.local!.id) }
  protected take(i: Item): void { this.state.take(i.on.project!, i.on.dropped) }
}
