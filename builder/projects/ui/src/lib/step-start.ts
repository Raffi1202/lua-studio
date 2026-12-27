import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { MODEL_TYPES, TEMPLATES, TEMPLATE_FILE_MAX, applyTemplate, colorsOf, equipmentGroups, equipmentValue, savedAnswer, setEquipment, screenOf, suggestPage, ownTemplate, readTemplateFile, templateFile, templateFileName, templatesFor, toggleModel, useTemplate, freeName, misfits, removeMisfits, valueDef, type EquipmentQuestion, type ModelType, type OwnTemplate, type Project, type Screen } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { ModelPanel } from './model-panel'
import { PagePreview } from './page-preview'
import { PercentPanel } from './percent-panel'
import { RadioModels } from './radio-models'
import { SensorPanel } from './sensor-panel'
import { logError } from './report-log'
import { CARD_STYLES } from './styles'

/** Namen der Kacheln, die nicht zu Modellart und Ausrüstung passen */
const wrongTiles = (state: BuilderState): string => { const p = state.project(); return p ? [...new Set(misfits(p).map((t) => state.text(valueDef(t.value)!.name)))].join(', ') : '' }

@Component({
  selector: 'lb-step-model', imports: [ModelPanel, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush, styles: CARD_STYLES,
  template: `<h2>{{ 'LuaBuilder.Model.Title' | translate }}</h2><p class="hint">{{ 'LuaBuilder.Model.Hint' | translate }}</p>
  <div class="cards">@for (m of types; track m.id) {
    <button type="button" class="card word" data-help="model:type" [class.on]="has(m.id)" [attr.aria-pressed]="has(m.id)" (click)="toggle(m.id)">
      <span class="name">{{ state.text(m.name) }}</span>
    </button> }</div>
  @if (wrong(); as l) { <div class="note" role="status"><span>{{ 'LuaBuilder.Model.Misfit' | translate }} {{ l }}</span><button mat-flat-button type="button" data-help="model:misfit" (click)="state.change(drop)">{{ 'LuaBuilder.Model.MisfitDrop' | translate }}</button></div> }
  @if (models.possible) { <lb-model-panel /> }`,
})
export class StepModel {
  protected readonly state = inject(BuilderState)
  protected readonly models = inject(RadioModels)
  protected readonly wrong = computed(() => wrongTiles(this.state))
  protected readonly drop = removeMisfits
  protected readonly types = MODEL_TYPES
  protected has(m: ModelType): boolean { return this.state.project()?.models.includes(m) ?? false }
  protected toggle(m: ModelType): void { this.state.change((p) => toggleModel(p, m)) }
}

@Component({
  selector: 'lb-step-equipment', imports: [PercentPanel, SensorPanel, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush, styles: CARD_STYLES,
  template: `<h2 class="gap">{{ 'LuaBuilder.Equipment.Title' | translate }}</h2>
  @for (g of groups(); track g.id) { @if (groups().length > 1) { <h3>{{ state.text(g.name) }}</h3> } <div class="group">@for (q of g.questions; track q.id) {
    <fieldset [attr.data-help]="'eq:' + q.id" [class.compact]="q.compact"><legend>{{ state.text(q.name) }}</legend>
      @if (q.compact) { <select [attr.aria-label]="state.text(q.name)" (change)="set(q, $any($event.target).value)">@for (o of q.options; track o.value) { <option [value]="o.value" [selected]="value(q) === o.value">{{ state.text(o.name) }}</option> }</select> }
      @else if (q.options) { <div class="chips">@for (o of q.options; track o.value) { <button type="button" class="chip" [class.on]="value(q) === o.value" [attr.aria-pressed]="value(q) === o.value" (click)="set(q, o.value)">{{ state.text(o.name) }}</button> }</div> }
      @else { <label class="num"><input type="number" [attr.aria-label]="state.text(q.name)" [min]="q.min ?? 0" [max]="q.max ?? 99999" [step]="q.step ?? 1" [value]="value(q)" (change)="number(q, $event)" /> {{ q.unit }}</label> }
      @if (q.hint) { <p class="hint">{{ state.text(q.hint) }}</p> }
    </fieldset>
  }</div> }
  @if (wrong(); as l) { <div class="note" role="status"><span>{{ 'LuaBuilder.Model.Misfit' | translate }} {{ l }}</span><button mat-flat-button type="button" data-help="model:misfit" (click)="state.change(drop)">{{ 'LuaBuilder.Model.MisfitDrop' | translate }}</button></div> }
  <lb-percent /><lb-sensor-panel />`,
})
export class StepEquipment {
  protected readonly state = inject(BuilderState)
  protected readonly wrong = computed(() => wrongTiles(this.state))
  protected readonly drop = removeMisfits
  protected readonly groups = computed(() => { const p = this.state.project(); return p ? equipmentGroups(p) : [] })
  protected value(q: EquipmentQuestion): string { return String(equipmentValue(q, savedAnswer(this.state.project()?.equipment ?? {}, q.id))) }
  protected set(q: EquipmentQuestion, v: string | number): void { this.state.change((p) => setEquipment(p, q.id, v)) }
  protected number(q: EquipmentQuestion, e: Event): void {
    const el = e.target as HTMLInputElement, v = equipmentValue(q, el.value)
    el.value = String(v); this.set(q, v)
  }
}

@Component({
  selector: 'lb-step-template', imports: [PagePreview, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `.own { display: flex; flex-direction: column; gap: 6px; padding: 10px; background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); font-size: 14px; } .use { display: grid; gap: 8px; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: center; cursor: pointer; overflow-wrap: anywhere; } .acts { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 14px; } .own .acts { margin: auto 0 0; } .acts input[type=text] { width: 240px; } .file { position: relative; overflow: hidden; box-sizing: border-box; height: 32px; padding: 0 24px; line-height: 30px; font-size: 14px; font-weight: 500; color: var(--fs-brand, #2563EB); border: 1px solid var(--mat-sys-outline, #757780); border-radius: 6px; } .file input { box-sizing: border-box; font-size: 0; position: absolute; inset: 0; width: 100%; margin: 0; padding: 0; opacity: 0; cursor: pointer; } .file:focus-within { outline: 3px solid var(--fs-brand-hover, #5FA0F8); outline-offset: 2px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; }`],
  template: `<h2>{{ 'LuaBuilder.Template.Title' | translate }}</h2><p class="hint">{{ 'LuaBuilder.Template.Hint' | translate }}</p>
  @if (ask() !== undefined) { <div class="note" role="alert"><span>@for (k of lost(); track k) { {{ 'LuaBuilder.Template.' + k | translate }} }</span><button mat-flat-button type="button" (click)="apply(ask()!)">{{ 'LuaBuilder.Template.ReplaceYes' | translate }}</button><button mat-button type="button" data-first (click)="ask.set(undefined)">{{ 'LuaBuilder.No' | translate }}</button></div> }
  <div class="cards wide" data-help="template">
    <button type="button" class="card" [class.on]="chosen('')" [attr.aria-pressed]="chosen('')" (click)="choose('')"><lb-page-preview [title]="state.project()!.name" [tiles]="[]" [screen]="plain()" /><span class="name">{{ 'LuaBuilder.Template.Empty' | translate }}</span></button>
    @if (suggested(); as q) { <button type="button" class="card" data-help="template:suggest" (click)="choose(own)"><lb-page-preview [title]="state.project()!.name" [tiles]="q.pages[0].tiles" [screen]="screen(q)" [project]="q" /><span class="name">{{ 'LuaBuilder.Template.Suggest' | translate: { name: models.model()?.name } }}</span></button> }
    @for (t of templates(); track t.id) { <button type="button" class="card" [class.on]="chosen(t.id)" [attr.aria-pressed]="chosen(t.id)" (click)="choose(t.id)">@let q = with(t.id); <lb-page-preview [title]="state.project()!.name" [tiles]="q.pages[0].tiles" [screen]="screen(q)" [project]="q" /><span class="name">{{ label(t.model) }}{{ state.text(t.name) }}</span></button> }
  </div>
  @if (state.templatesUnread()) { <div class="note" role="status">{{ (state.templatesUnread() < 0 ? 'LuaBuilder.MyTemplates.UnreadAll' : 'LuaBuilder.MyTemplates.Unread') | translate }}</div> }
  @if (state.ownTemplates(); as mine) { <h3>{{ 'LuaBuilder.MyTemplates.Title' | translate }}</h3><p class="hint">{{ 'LuaBuilder.MyTemplates.Hint' | translate }}</p>
    @if (askOwn(); as o) { <div class="note" role="alert"><span>{{ 'LuaBuilder.MyTemplates.Replace' | translate: { name: o.name } }}</span><button mat-flat-button type="button" (click)="use(o)">{{ 'LuaBuilder.Template.ReplaceYes' | translate }}</button><button mat-button type="button" data-first (click)="askOwn.set(null)">{{ 'LuaBuilder.No' | translate }}</button></div> }
    <div class="acts">@if (naming()) { <input #name type="text" maxlength="40" [value]="proposal()" [attr.aria-label]="'LuaBuilder.MyTemplates.Name' | translate" (keydown.enter)="keep(name.value)" (keydown.escape)="naming.set(false)" /><button mat-flat-button type="button" (click)="keep(name.value)">{{ 'LuaBuilder.Own.Yes' | translate }}</button><button mat-button type="button" (click)="naming.set(false)">{{ 'LuaBuilder.Own.Cancel' | translate }}</button> }
      @else { <button mat-stroked-button type="button" data-help="template:save" [disabled]="!hasTiles()" (click)="startNaming()">{{ 'LuaBuilder.MyTemplates.Save' | translate }}</button> <label class="file" data-help="template:load">{{ 'LuaBuilder.MyTemplates.Load' | translate }}<input type="file" accept=".json,application/json" [attr.aria-label]="'LuaBuilder.MyTemplates.Load' | translate" (change)="load($event)" /></label> }</div>
    @if (say(); as m) { <p [class]="m.bad ? 'err' : 'hint'" [attr.role]="m.bad ? 'alert' : 'status'">{{ 'LuaBuilder.MyTemplates.' + m.key | translate: { name: m.name, count: m.count } }}</p> }
    @if (mine.length) { <div class="cards wide">@for (o of mine; track o.id) { <div class="own"><button type="button" class="use" data-help="template:mine" (click)="chooseOwn(o)"><lb-page-preview [title]="state.project()!.name" [tiles]="o.project.pages[0].tiles" [screen]="screen(o.project)" [colors]="colors(o.project)" [project]="o.project" /><span class="name">{{ o.name }}</span></button>
      @if (askDrop() === o.id) { <span role="alert">{{ 'LuaBuilder.DeleteAsk' | translate: { name: o.name } }}</span><span class="acts"><button mat-flat-button type="button" (click)="drop(o)">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="askDrop.set(null)">{{ 'LuaBuilder.No' | translate }}</button></span> }
      @else { <span class="acts"><button mat-stroked-button type="button" data-help="template:share" [attr.aria-label]="('LuaBuilder.MyTemplates.Share' | translate) + ': ' + o.name" (click)="share(o)">{{ 'LuaBuilder.MyTemplates.Share' | translate }}</button><button mat-button type="button" [attr.aria-label]="('LuaBuilder.Yes' | translate) + ': ' + o.name" (click)="askDrop.set(o.id)">{{ 'LuaBuilder.Yes' | translate }}</button></span> }</div> }</div> } }`,
})
export class StepTemplate {
  protected readonly state = inject(BuilderState)
  protected readonly models = inject(RadioModels)
  /** Aus den Sensoren des gewählten Modells zusammengestellt */
  protected readonly own = '*'
  protected readonly suggested = computed(() => { const p = this.state.project(), m = p && this.models.known(p.id); return p && m ? suggestPage({ ...p, screen: this.plain() }, m) : null })
  protected readonly ask = signal<string | undefined>(undefined)
  protected readonly templates = computed(() => templatesFor(this.state.project()?.models ?? []))
  protected readonly screen = screenOf
  protected readonly plain = computed((): Screen => ({ size: screenOf(this.state.project()).size }))
  /** Die Vorschau zeigt nur die Vorlage, ohne die eigenen Leisten des Projekts */
  private readonly shown = computed(() => { const p = { ...this.state.project()!, screen: this.plain() }; return new Map(this.templates().map((t) => [t.id, applyTemplate(p, t.id)])) })
  protected with(id: string): Project { return this.shown().get(id)! }
  protected label(model: string): string { const m = this.state.project()?.models ?? []; return m.length === 1 && m[0] !== 'free' ? '' : `${MODEL_TYPES.find((t) => t.id === model)?.name.de ?? ''} · ` }
  protected chosen(id: string): boolean { const p = this.state.project(); return (p?.template ?? '') === id && (id !== '' || !this.hasTiles()) }
  /** Was beim Einsetzen verloren geht: Kacheln der Seite 1 und die eigenen Leisten, die auf allen Seiten gelten */
  protected readonly lost = computed(() => { const p = this.state.project(), s = screenOf(p); return [...(p?.pages[0].tiles.length ? ['Replace'] : []), ...(s.phase ? ['DropPhase'] : []), ...(s.alarmSpan ? ['WideAlarm'] : [])] })
  protected choose(id: string): void { this.askOwn.set(null); if (this.lost().length) { this.ask.set(id); this.showAsk() } else this.apply(id) }
  // Eigene Vorlagen
  protected readonly colors = colorsOf
  protected readonly hasTiles = computed(() => this.state.project()?.pages.some((s) => s.tiles.length) ?? false)
  protected readonly naming = signal(false)
  protected readonly askOwn = signal<OwnTemplate | null>(null)
  protected readonly askDrop = signal<string | null>(null)
  protected readonly say = signal<{ readonly key: string; readonly bad?: boolean; readonly name?: string; readonly count?: number } | null>(null)
  private readonly name = viewChild<ElementRef<HTMLInputElement>>('name')
  private readonly injector = inject(Injector)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  /** Die Rückfrage steht über den Karten: hinrollen und den Fokus auf «Behalten» setzen */
  private showAsk(): void { afterNextRender(() => { const el = this.host.nativeElement.querySelector<HTMLElement>('.note [data-first]'); el?.focus({ preventScroll: true }); el?.closest('.note')?.scrollIntoView({ block: 'nearest' }) }, { injector: this.injector }) }
  /** Vorschlag ohne den Modellnamen: die Vorlage geht vielleicht an andere */
  protected proposal(): string { const p = this.state.project()!, t = TEMPLATES.find((x) => x.id === p.template); return t ? this.state.text(t.name) : MODEL_TYPES.filter((m) => p.models.includes(m.id)).map((m) => this.state.text(m.name)).join(' + ') || 'Layout' }
  protected startNaming(): void { this.say.set(null); this.naming.set(true); afterNextRender(() => this.name()?.nativeElement.select(), { injector: this.injector }) }
  private async add(o: OwnTemplate): Promise<boolean> { const ok = await this.state.setOwnTemplates([o, ...(this.state.ownTemplates() ?? [])]); if (!ok) this.say.set({ key: 'Full', bad: true }); return ok }
  protected async keep(name: string): Promise<void> {
    const p = this.state.project()!; this.naming.set(false)
    const o = freeName(ownTemplate(p, name.trim() || this.proposal()), this.state.ownTemplates() ?? []); if (await this.add(o)) this.say.set({ key: 'Saved', name: o.name })
  }
  protected chooseOwn(o: OwnTemplate): void { this.say.set(null); this.ask.set(undefined); if (this.answered(o)) { this.askOwn.set(o); this.showAsk() } else this.use(o) }
  /** Ginge etwas verloren? Kacheln, die Antworten zur Ausrüstung oder eine andere Modellart */
  private answered(o: OwnTemplate): boolean { const p = this.state.project()!, q = o.project; return this.hasTiles() || Object.keys(p.equipment).length > 0 || p.models.join() !== q.models.join() }
  protected use(o: OwnTemplate): void {
    this.askOwn.set(null); const next = useTemplate(this.state.project()!, o); if (!next) { this.say.set({ key: 'Pictures', bad: true }); return }
    this.state.tileId.set(null); this.state.pageId.set(null); this.state.change(() => next); this.say.set({ key: 'Used', name: o.name })
  }
  protected async drop(o: OwnTemplate): Promise<void> { this.askDrop.set(null); this.askOwn.set(null); if (!(await this.state.setOwnTemplates((this.state.ownTemplates() ?? []).filter((x) => x.id !== o.id)))) this.say.set({ key: 'Full', bad: true }) }
  protected share(o: OwnTemplate): void {
    const url = URL.createObjectURL(new Blob([templateFile(o)], { type: 'application/json' })), a = document.createElement('a')
    a.href = url; a.download = templateFileName(o); a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000)
    this.say.set({ key: o.project.photos?.length ? 'SharedPictures' : 'Shared', name: o.name })
  }
  protected async load(e: Event): Promise<void> {
    const el = e.target as HTMLInputElement, file = el.files?.[0]; if (!file) return
    this.say.set(null); let text = ''; try { if (file.size <= TEMPLATE_FILE_MAX) text = await file.text() } catch (x) { logError(x, 'Vorlage lesen') } el.value = ''
    const r = readTemplateFile(text); if (!r) { this.say.set({ key: 'BadFile', bad: true, name: file.name }); return }
    const own = freeName(r.own, this.state.ownTemplates() ?? [])
    if (await this.add(own)) this.say.set({ key: r.dropped === 1 ? 'LoadedOne' : r.dropped ? 'LoadedPart' : 'Loaded', name: own.name, count: r.dropped })
  }
  protected apply(id: string): void { this.ask.set(undefined); this.state.tileId.set(null); this.state.pageId.set(null); this.state.change((p) => { const m = id === this.own ? this.models.known(p.id) : null; return m ? (suggestPage(p, m) ?? p) : applyTemplate(p, id || null) }) }
}
