import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, linkedSignal, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { colorsOf, removeSave, restoreState, screenOf, type Project, type ProjectSave } from '@lua-studio/core'
import { StudioState, STEPS, type Step } from './studio-state'
import { PagePreview } from './page-preview'
import { StepEquipment, StepModel, StepTemplate } from './step-start'
import { StepBuild } from './step-build'
import { StepAlarms, StepRadio } from './step-finish'
import { HelpPanel } from './help-panel'
import { HelpTip } from './help-tip'
import { RadioList } from './radio-list'
import { RadioLua } from './radio-lua'
import { RadioLoad } from './radio-load'
import { logNote } from './report-log'
import { PhaseSync } from './phase-sync'
import { RadioModels } from './radio-models'
import { RadioState } from './radio-state'
import { Simulator } from './simulator'
import { CARD_STYLES } from './styles'

/** Ganze Seite «Lua Studio»: Projektliste und Assistent. Braucht nur provideLuaStudio(…) und ngx-translate. */
@Component({
  selector: 'lb-studio-page', host: { '(document:keydown)': 'key($event)', '(beforeinput)': 'comma($event)' }, providers: [StudioState, RadioState, RadioModels, PhaseSync], changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, TranslatePipe, PagePreview, StepModel, StepEquipment, StepTemplate, StepBuild, StepAlarms, StepRadio, Simulator, HelpPanel, HelpTip, RadioList, RadioLua, RadioLoad],
  styles: [CARD_STYLES, `
    :host { display: block; padding: 20px; color: var(--fs-text-primary, #1B2844); font-family: Roboto, Helvetica, Arial, sans-serif; font-size: 15px; }
    .head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; } .head h2 { margin: 0; } h2:focus { outline: none; } .head input { font-weight: 500; font-size: 16px; width: 240px; } .push { margin-left: auto; } .right { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .steps { display: flex; gap: 6px; margin: 0 0 20px; padding: 0; list-style: none; flex-wrap: wrap; } .steps li { flex: 1; min-width: 84px; }
    .steps button { width: 100%; font: 500 14px/1.3 inherit; font-family: inherit; font-size: clamp(12px, 1.6vw, 14px); padding: 8px 2px; border: 0; border-bottom: 3px solid #d3dbe5; background: none; color: var(--fs-text-secondary, #5A7292); cursor: pointer; } .steps .past { border-color: var(--fs-success-fg, #0E8040); } .steps .now { border-color: var(--fs-brand, #2563EB); color: var(--fs-text-primary, #1B2844); }
    .foot { display: flex; justify-content: space-between; margin-top: 22px; } .ok { color: var(--fs-success-fg, #0E8040); font-size: 14px; } .saves { margin-bottom: 18px; } .saves .hint { margin: 10px 0 0; } .save { display: grid; gap: 6px; padding: 10px; background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); font-size: 14px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; } .radio { margin-top: 32px; } .project { display: flex; flex-direction: column; gap: 6px; padding: 10px; background: var(--fs-bg-card, #fff); border: 2px solid transparent; border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); font-size: 14px; } .project:hover { border-color: var(--fs-text-muted, #9AB0CA); } .open { display: grid; gap: 6px; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; overflow-wrap: anywhere; } .acts { display: flex; flex-wrap: wrap; gap: 4px 0; --mat-button-text-horizontal-padding: 7px; --mat-button-outlined-horizontal-padding: 8px; } .acts button { min-width: 0; } .ask { display: grid; gap: 8px; } .count { color: var(--fs-text-secondary, #5A7292); font-size: 13px; font-weight: 400; }`],
  template: `
  @if (state.storeError()) { <p class="err" role="alert">{{ 'LuaStudio.StoreError' | translate }}</p> }
  @if (state.saveError()) { <p class="err" role="alert">{{ 'LuaStudio.SaveError' | translate }}</p> }
  @if (state.undoFull()) { <p class="err" role="alert">{{ 'LuaStudio.UndoFull' | translate }}</p> }
  @if (state.unreadable()) { <div class="note" role="status">{{ (state.unreadable() === 1 ? 'LuaStudio.UnreadableOne' : 'LuaStudio.Unreadable') | translate: { count: state.unreadable() } }}</div> }
  @if (state.ownUnread()) { <div class="note" role="status">{{ (state.ownUnread() < 0 ? 'LuaStudio.Own.UnreadAll' : 'LuaStudio.Own.Unread') | translate }}</div> }
  @if (state.dropped()) { <div class="note" role="status">{{ (state.dropped() === 1 ? 'LuaStudio.DroppedOne' : 'LuaStudio.Dropped') | translate: { count: state.dropped() } }}</div> }
  @if (state.project(); as p) {
    <div class="head"><button mat-stroked-button type="button" data-help="project:list" (click)="state.open(null)">{{ 'LuaStudio.Projects' | translate }}</button>
      <input [value]="p.name" maxlength="40" data-help="project:name" [attr.aria-label]="'LuaStudio.ProjectName' | translate" (focus)="named = state.project()!.name" (input)="rename($event, false)" (change)="rename($event, true)" />
      <button mat-stroked-button type="button" data-help="project:undo" [disabled]="!state.canUndo()" (click)="state.undo()">{{ 'LuaStudio.Undo' | translate }}</button>
      @if (hasTiles()) { <button mat-flat-button type="button" data-help="sim:open" (click)="simulate.set(true)">{{ 'LuaStudio.Sim.Open' | translate }}</button> }
      <button mat-stroked-button type="button" data-help="project:save" (click)="store()">{{ 'LuaStudio.Saves.Save' | translate }}</button>
      @if (radio.possible && hasTiles()) { <button mat-stroked-button type="button" data-help="project:load" disabledInteractive [disabled]="waiting()" (click)="loadNow()">{{ 'LuaStudio.Radio.Load' | translate }}</button> }
      @if (kept()) { <span class="ok" role="status">{{ 'LuaStudio.Saves.Done' | translate }}</span> }
      <span class="right push">@if (p.saves?.length) { <button mat-button type="button" data-help="project:saves" [attr.aria-expanded]="showSaves()" (click)="showSaves.set(!showSaves())">{{ 'LuaStudio.Saves.List' | translate: { count: p.saves!.length } }}</button> }<button mat-button type="button" data-help="project:delete" [disabled]="loading(p)" (click)="asking(p)">{{ 'LuaStudio.DeleteProject' | translate }}</button><button mat-stroked-button type="button" data-help="project:help" (click)="help.set(true)">{{ 'LuaStudio.Help.Title' | translate }}</button></span></div>
    @if (ask() === p.id) { <div class="note" role="alert"><span>{{ 'LuaStudio.DeleteAsk' | translate: { name: p.name } }}</span><button mat-flat-button type="button" [disabled]="loading(p)" (click)="remove(p)">{{ 'LuaStudio.Yes' | translate }}</button><button mat-button type="button" data-first (click)="closed(p)">{{ 'LuaStudio.No' | translate }}</button></div> }
    @if (showSaves() && p.saves?.length) { <div class="saves" data-help="project:saves"><div class="cards wide">@for (s of p.saves; track s.id) { <div class="save"><lb-page-preview [tiles]="s.state.pages[0].tiles" [colors]="colors(s.state)" [screen]="screen(s.state)" [title]="s.state.name" [project]="s.state" /><b>{{ time(s) }}</b><span class="count">{{ s.state.pages.length }} {{ (s.state.pages.length === 1 ? 'LuaStudio.Build.Page' : 'LuaStudio.Radio.Pages') | translate }}</span><span>@if (askSave() === s.id) { <button mat-flat-button type="button" (click)="drop(s)">{{ 'LuaStudio.Saves.RemoveYes' | translate }}</button><button mat-button type="button" (click)="askSave.set(null)">{{ 'LuaStudio.No' | translate }}</button> } @else { <button mat-stroked-button type="button" (click)="restore(s)">{{ 'LuaStudio.Saves.Restore' | translate }}</button><button mat-button type="button" (click)="askSave.set(s.id)">{{ 'LuaStudio.Saves.Remove' | translate }}</button> }</span></div> }</div><p class="hint">{{ 'LuaStudio.Saves.Hint' | translate }}</p></div> }
    @if (phases.news(); as n) { @if (n.state === 'take') { <div class="note" role="status"><span>{{ 'LuaStudio.View.PhasesNew' | translate: { name: n.models.join(', '), list: n.names.join(', ') } }}</span><button mat-button type="button" (click)="phases.seen()">{{ 'LuaStudio.View.PhasesOk' | translate }}</button></div> } }
    @if (simulate()) { <lb-simulator (closed)="simulate.set(false)" /> }
    <ol class="steps" data-help="project:steps">@for (s of steps; track s; let i = $index) { <li><button type="button" [class.now]="s === state.step()" [class.past]="i < index()" [attr.aria-current]="s === state.step() ? 'step' : null" (click)="go(s)">{{ i + 1 }}. {{ 'LuaStudio.Steps.' + s | translate }}</button></li> }</ol>
    @switch (state.step()) { @case ('model') { <lb-step-model /> } @case ('equipment') { <lb-step-equipment /> } @case ('template') { <lb-step-template /> } @case ('build') { <lb-step-build /> } @case ('alarms') { <lb-step-alarms /> } @case ('radio') { <lb-step-radio /> } }
    <div class="foot"><button mat-stroked-button type="button" [disabled]="index() === 0" (click)="go(steps[index() - 1])">{{ 'LuaStudio.Back' | translate }}</button>@if (index() < steps.length - 1) { <button mat-flat-button type="button" (click)="go(steps[index() + 1])">{{ 'LuaStudio.Next' | translate }}</button> }</div>
  } @else {
    <div class="head"><h2 tabindex="-1">{{ 'LuaStudio.Projects' | translate }}</h2><button mat-stroked-button type="button" class="push" data-help="project:help" (click)="help.set(true)">{{ 'LuaStudio.Help.Title' | translate }}</button><button mat-flat-button type="button" data-help="project:new" (click)="state.create()">+ {{ 'LuaStudio.NewProject' | translate }}</button></div>
    @if (state.offerGuide()) { <div class="note" role="status"><span>{{ 'LuaStudio.Guide.Offer' | translate }}</span><button mat-flat-button type="button" (click)="state.guideSeen.set(true); help.set(true)">{{ 'LuaStudio.Guide.Open' | translate }}</button><button mat-button type="button" (click)="state.guideSeen.set(true)">{{ 'LuaStudio.Guide.No' | translate }}</button></div> }
    @if (radio.possible) { <lb-radio-lua /> }
    @if (state.projects().length) { <div class="cards wide">@for (p of state.projects(); track p.id) { <div class="project" [attr.data-card]="p.id"><button type="button" class="open" data-help="project:list" (click)="state.open(p.id)"><lb-page-preview [tiles]="p.pages[0].tiles" [colors]="colors(p)" [screen]="screen(p)" [title]="p.name" [project]="p" [source]="p" /><span class="name">{{ p.name }} <span class="count">· {{ p.pages.length }} {{ (p.pages.length === 1 ? 'LuaStudio.Build.Page' : 'LuaStudio.Radio.Pages') | translate }}</span></span></button>
      @if (ask() === p.id) { <div class="ask" role="alert"><span>{{ 'LuaStudio.DeleteAsk' | translate: { name: p.name } }}</span><span class="acts"><button mat-flat-button type="button" [disabled]="loading(p)" (click)="remove(p)">{{ 'LuaStudio.Yes' | translate }}</button><button mat-button type="button" data-first (click)="closed(p)">{{ 'LuaStudio.No' | translate }}</button></span></div> }
      @else { <span class="acts"><button mat-stroked-button type="button" [attr.aria-label]="('LuaStudio.OnRadio.Edit' | translate) + ': ' + p.name" data-help="project:list" (click)="state.edit(p.id)">{{ 'LuaStudio.OnRadio.Edit' | translate }}</button><button mat-button type="button" data-help="project:copy" [attr.aria-label]="('LuaStudio.Copy' | translate) + ': ' + p.name" (click)="state.copy(p)">{{ 'LuaStudio.Copy' | translate }}</button><button mat-button type="button" data-help="project:delete" [disabled]="loading(p)" [attr.aria-label]="('LuaStudio.OnRadio.Drop' | translate) + ': ' + p.name" (click)="asking(p)">{{ 'LuaStudio.OnRadio.Drop' | translate }}</button></span> }
      @if (radio.ready() || radio.target() === p.id || radio.isCut(p)) { <lb-radio-load [project]="p" named /> }</div> }</div> }
    @else { <p class="hint">{{ 'LuaStudio.NoProjects' | translate }}</p> }
    @if (radio.possible) { <lb-radio-list class="radio" /> }
  }
  @if (help()) { <lb-help-panel [start]="chapter()" (closed)="help.set(false)" /> }
  <lb-help-tip />`,
})
export class StudioPage {
  protected readonly state = inject(StudioState)
  protected readonly radio = inject(RadioState)
  protected readonly phases = inject(PhaseSync)
  private readonly models = inject(RadioModels)
  protected readonly steps = STEPS
  // Offene Rückfragen und Listen gehören zum Projekt und schliessen beim Wechsel
  protected readonly ask = linkedSignal<string | null, string | null>({ source: this.state.openId, computation: () => null })
  protected readonly askSave = linkedSignal<string | null, string | null>({ source: this.state.openId, computation: () => null })
  protected readonly colors = colorsOf
  protected readonly screen = screenOf
  protected readonly simulate = linkedSignal<string | null, boolean>({ source: this.state.openId, computation: () => false })
  /** Wiki, offen beim Kapitel des jetzigen Schritts */
  protected readonly help = signal(false)
  protected readonly chapter = computed(() => (this.state.project() ? ({ model: 'equipment', equipment: 'equipment', template: 'build', build: 'build', alarms: 'alarms', radio: 'radio' } as const)[this.state.step()] : 'start'))
  protected readonly hasTiles = computed(() => this.state.project()?.pages.some((s) => s.tiles.length) ?? false)
  protected readonly showSaves = linkedSignal<string | null, boolean>({ source: this.state.openId, computation: () => false })
  protected readonly kept = signal(false)
  private keptTimer?: ReturnType<typeof setTimeout>
  protected time(s: ProjectSave): string { return new Date(s.at).toLocaleString(this.state.language() === 'de' ? 'de-CH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'medium' }) }
  protected async store(): Promise<void> { clearTimeout(this.keptTimer); this.kept.set(await this.state.saveNow()); if (!this.kept()) { this.host.nativeElement.scrollIntoView(); return } // oben steht, was los ist
    this.keptTimer = setTimeout(() => this.kept.set(false), 2500) }
  protected restore(s: ProjectSave): void { this.state.change((p) => restoreState(p, s.id, Date.now())); this.state.tileId.set(null); this.showSaves.set(false) }
  protected drop(s: ProjectSave): void { this.state.change((p) => removeSave(p, s.id)) }
  constructor() {
    void this.state.start()
    // Ein Feld, in dem noch getippt wird, übernimmt seinen Wert erst beim Verlassen
    const save = () => { (document.activeElement as HTMLElement | null)?.blur?.(); this.state.flush() }, wrong = (e: ErrorEvent | PromiseRejectionEvent) => logNote('reason' in e ? `Fehler: ${String(e.reason)}` : `Fehler: ${e.message} ${e.lineno}:${e.colno}`)
    addEventListener('error', wrong); addEventListener('unhandledrejection', wrong)
    addEventListener('pagehide', save)
    inject(DestroyRef).onDestroy(() => { clearTimeout(this.keptTimer); removeEventListener('pagehide', save); removeEventListener('error', wrong); removeEventListener('unhandledrejection', wrong); save() })
  }
  /** Cmd/Ctrl+S speichert, Cmd/Ctrl+Z nimmt zurück; in einem Textfeld nimmt es wie gewohnt das Getippte zurück. Bildwahl und Regler haben kein eigenes Rückgängig. */
  protected key(e: KeyboardEvent): void {
    if (e.key.toLowerCase() === 's' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && this.state.project()) {
      e.preventDefault(); const field = document.activeElement as HTMLElement | null; field?.blur?.(); field?.focus?.() // was noch getippt wird, gilt erst nach dem Verlassen des Feldes
      void this.store(); return
    }
    if (e.key.toLowerCase() !== 'z' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || this.simulate() || this.help() || !this.state.canUndo()) return
    const el = e.target as HTMLElement | null; if (el?.closest?.('textarea, input:not([type=checkbox]):not([type=color]):not([type=radio]):not([type=file]):not([type=range])')) return
    e.preventDefault(); this.state.undo()
  }
  /** Komma gilt in Zahlenfeldern wie der Punkt: sonst wirft es der Browser je nach Region still weg, aus 19,8 würde 198 */
  protected comma(e: InputEvent): void {
    if ((e.target as HTMLInputElement).type !== 'number' || !e.data?.includes(',')) return
    e.preventDefault(); document.execCommand('insertText', false, e.data.replace(',', '.'))
  }
  protected index(): number { return STEPS.indexOf(this.state.step()) }
  /** Jeder Schritt beginnt oben, auch wenn der vorige weit gerollt war */
  protected go(s: Step): void { this.state.tileId.set(null); this.state.step.set(s); this.host.nativeElement.scrollIntoView() }
  /** Lädt über Schritt 6: dort stehen die Kontrolle davor, der Fortschritt und jede Meldung */
  protected readonly waiting = computed(() => !!this.radio.busy() || !!this.models.busy() || this.models.switching())
  protected loadNow(): void { if (this.waiting()) return; if (this.state.step() !== 'radio') this.go('radio'); this.state.loadWish.set(true) }
  /** Name vor dem Bearbeiten: Er kommt zurück, wenn das Feld leer verlassen wird */
  protected named = ''
  protected rename(e: Event, done: boolean): void { const el = e.target as HTMLInputElement, name = done ? el.value.trim() : el.value; if (name.trim()) { this.state.change((p) => ({ ...p, name })); if (done) this.named = name } else if (done) { this.state.change((p) => ({ ...p, name: this.named })); el.value = this.named } }
  /** Wird gerade auf die Funke geladen: so lange nicht löschen */
  protected loading(p: Project): boolean { return this.radio.busy() === 'load' && this.radio.target() === p.id }
  // Der Fokus bleibt in der Karte, wie bei «Auf der Funke»
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector = inject(Injector)
  private focus(f: (el: HTMLElement) => HTMLElement | null | undefined): void { afterNextRender(() => f(this.host.nativeElement)?.focus(), { injector: this.injector }) }
  protected asking(p: Project): void { this.ask.set(p.id); this.focus((el) => el.querySelector<HTMLElement>(`${this.state.openId() ? '.note' : `.project[data-card="${p.id}"]`} [data-first]`)) }
  protected closed(p: Project): void { this.ask.set(null); this.focus((el) => el.querySelector<HTMLElement>(`${this.state.openId() ? '.head' : `.project[data-card="${p.id}"]`} [data-help="project:delete"]`)) }
  protected async remove(p: Project): Promise<void> {
    if (this.loading(p)) return
    const at = this.state.projects().findIndex((x) => x.id === p.id); this.ask.set(null); await this.state.delete(p.id)
    this.focus((el) => { const all = el.querySelectorAll<HTMLElement>('.project [data-help="project:delete"]'); return all[Math.min(at, all.length - 1)] ?? el.querySelector<HTMLElement>('.head h2') })
  }
}
