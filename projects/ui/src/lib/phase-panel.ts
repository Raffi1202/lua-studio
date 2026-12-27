import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, output, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { PHASES_MAX, PHASE_NAME, PHASE_VOICE_CHOICES, colorsOf, phasesOf, phasesSpoken, screenOf, setPhaseText, setPhases, type FlightPhase, type RadioModel } from '@lua-studio/core'
import { StudioState } from './studio-state'
import { PhaseSync } from './phase-sync'
import { RadioModels } from './radio-models'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

const tidy = ({ name, color, voice }: FlightPhase): FlightPhase => ({ name, ...(color ? { color } : {}), ...(voice ? { voice } : {}) })
/** Angaben zur angewählten Flugphasenleiste, aufgebaut wie bei jeder Kachel */
@Component({
  selector: 'lb-phase-panel', imports: [MatButtonModule, TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } .line { display: grid; grid-template-columns: 104px 1fr; gap: 8px; align-items: center; padding: 6px 0; font-size: 13px; } .line > span { color: var(--fs-text-secondary, #5A7292); } .row { display: flex; flex-wrap: wrap; gap: 6px; } .chip { padding: 7px 11px; font-size: 13px; } .hint { margin: 6px 0 0; } .top { display: flex; align-items: center; } h3 { border: 0; padding: 0; margin: 0 auto 0 0; } .line.tall { align-items: start; } .line.tall > span { padding-top: 8px; } .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px 10px; margin-bottom: 8px; } .phase { display: flex; gap: 6px; align-items: center; min-width: 0; } .phase input[type=color] { width: 38px; height: 30px; padding: 2px; cursor: pointer; } .phase input[type=text] { flex: 1; min-width: 0; width: 100px; padding: 6px 8px; font-size: 13px; } .phase select { flex: 0 0 116px; width: 116px; padding: 5px 4px; font-size: 13px; } .list.spoken { grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); } .models { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; } .models span { flex: 1 0 100%; color: var(--fs-text-secondary, #5A7292); } .chip + .chip { margin-left: 6px; } .models .chip { margin: 0; } .x { border: 0; background: none; font-size: 16px; cursor: pointer; color: inherit; padding: 4px 8px; }`],
  template: `@if (bar(); as f) {
      <div class="top"><h3 data-help="bar:phase">{{ 'LuaStudio.View.phase' | translate }}</h3><button mat-stroked-button type="button" data-help="bar:phase" (click)="removed.emit()">{{ 'LuaStudio.Build.Remove' | translate }}</button></div>
      <div class="line" role="group" data-help="phase:text" [attr.aria-label]="'LuaStudio.View.Text' | translate"><span>{{ 'LuaStudio.View.Text' | translate }}</span><div class="row">@for (t of texts; track t.x) { <button type="button" class="chip" [class.on]="(f.text ?? 1) === t.x" [attr.aria-pressed]="(f.text ?? 1) === t.x" (click)="text(t.x)">{{ 'LuaStudio.View.' + t.name | translate }}</button> }</div></div>
      <div class="line tall" role="group" data-help="phase:names" [attr.aria-label]="'LuaStudio.View.Phases' | translate"><span>{{ 'LuaStudio.View.Phases' | translate }}</span><div><div class="list" [class.spoken]="spoken()">
        @for (p of phases(); track $index; let i = $index) { <div class="phase"><input type="color" [attr.aria-label]="p.name + ': ' + ('LuaStudio.Alarms.Color' | translate)" [value]="p.color ?? green()" (focus)="show(i)" (input)="phase(i, { color: $any($event.target).value })" /><input #word type="text" [attr.aria-label]="('LuaStudio.View.PhaseName' | translate) + ' ' + (i + 1)" [attr.maxlength]="nameMax" [value]="p.name" (focus)="show(i)" (change)="rename(i, $event)" />@if (spoken()) { <select [attr.aria-label]="p.name + ': ' + ('LuaStudio.View.PhaseVoice' | translate)" data-help="eq:phaseCall" (focus)="show(i)" (change)="phase(i, { voice: +$any($event.target).value })">@for (g of voices(); track $index) { @if (g.name) { <optgroup [label]="g.name">@for (v of g.voices; track v.id) { <option [value]="v.id" [selected]="(p.voice ?? 0) === v.id">{{ v.name }}</option> }</optgroup> } @else { @for (v of g.voices; track v.id) { <option [value]="v.id" [selected]="(p.voice ?? 0) === v.id">{{ v.name }}</option> } } }</select> }@if (p.color) { <button type="button" class="x" [attr.aria-label]="p.name + ': ' + ('LuaStudio.Build.ResetColor' | translate)" (click)="word.focus(); phase(i, { color: undefined })">↺</button> }@if (phases().length > 1) { <button type="button" class="x" [attr.aria-label]="p.name + ': ' + ('LuaStudio.View.DropPhase' | translate)" (click)="drop(i)">×</button> }</div> }</div>
        @if (phases().length < phasesMax) { <button type="button" class="chip" (click)="add()">+ {{ 'LuaStudio.View.AddPhase' | translate }}</button> }
        @if (radio.canModels) { <button type="button" class="chip" data-help="phase:take" [disabled]="reading()" (click)="fetch()">{{ 'LuaStudio.View.TakePhases' | translate }}</button> }
        @if (choice(); as l) { <div class="models" role="group" [attr.aria-label]="'LuaStudio.View.WhichModel' | translate"><span>{{ 'LuaStudio.View.WhichModel' | translate }}</span>@for (m of l; track $index) { <button type="button" class="chip" (click)="choose(m)">{{ m.name }} <small>({{ m.phases.length }})</small></button> }</div> }
        @if (reading() && models.busy() === 'accept') { <p class="hint" role="status">{{ 'LuaStudio.Sensors.Accept' | translate }}</p> } @else if (missing() && !radio.ready() && models.fault(); as f) { <p class="hint" role="alert">{{ 'LuaStudio.Sensors.' + f | translate }}</p> } @else if (note(); as m) { <p class="hint" role="status">{{ 'LuaStudio.View.' + m.key | translate: { name: m.name, list: m.list } }}</p> }<p class="hint">{{ 'LuaStudio.View.PhaseHint' | translate }}</p></div></div>
    }`,
})
export class PhasePanel {
  private readonly state = inject(StudioState)
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector = inject(Injector)
  readonly removed = output<void>()
  protected readonly bar = computed(() => screenOf(this.state.project()).phase)
  protected readonly texts = [{ x: 0.7, name: 'Small' }, { x: 1, name: 'Middling' }, { x: 1.5, name: 'Large' }, { x: 2.2, name: 'Huge' }] as const
  protected readonly nameMax = PHASE_NAME
  protected readonly phasesMax = PHASES_MAX
  protected readonly phases = computed(() => phasesOf(this.state.project(), this.state.language()))
  /** Ansage je Phase, nur wenn die Ausrüstung Ansagen vorsieht */
  protected readonly spoken = computed(() => phasesSpoken(this.state.project()))
  protected readonly voices = computed(() => PHASE_VOICE_CHOICES.map((g) => ({ name: g.name && this.state.text(g.name), voices: g.voices.map((v) => ({ id: v.id, name: this.state.text(v.name) })) })))
  protected readonly green = computed(() => colorsOf(this.state.project()).ok)
  protected readonly radio = inject(RadioState)
  protected readonly models = inject(RadioModels)
  private readonly sync = inject(PhaseSync)
  protected readonly reading = signal(false)
  protected readonly missing = signal(false)
  protected readonly choice = computed(() => { const n = this.sync.news(); return n?.state === 'choose' ? n.all : null })
  protected readonly note = computed((): { readonly key: string; readonly name?: string; readonly list?: string } | null => {
    const n = this.sync.news(); if (this.missing() && !n) return { key: 'TakeConnect' }
    if (!n || n.state === 'choose') return null
    if (n.state === 'none') return { key: 'TakeNone' }
    const now = this.phases().map((p) => p.name.trim().toLowerCase()), same = n.names.every((x) => now.includes(x.trim().toLowerCase())) && now.length === n.names.length
    return { key: same ? 'Taken' : 'TakeDiffers', name: n.models.join(', '), list: n.names.join(', ') }
  })
  constructor() { if (this.radio.canModels) inject(DestroyRef).onDestroy(this.models.watch(false)) }
  protected async fetch(): Promise<void> {
    this.reading.set(true); if (!this.radio.ready() && this.models.serialHere()) await this.models.connect()
    this.missing.set(!(await this.sync.read())); this.reading.set(false)
    const n = this.sync.news(); if (n?.state === 'differs') this.sync.take(n.names)
  }
  protected choose(m: RadioModel): void { this.sync.choose(m) }
  protected text(x: number): void { this.state.change((p) => setPhaseText(p, x)) }
  protected phase(i: number, c: Partial<FlightPhase>): void { const list = this.phases(); this.state.change((p) => setPhases(p, list.map((x, k) => (k === i ? tidy({ ...x, ...c }) : x)))); this.show(i) }
  protected show(i: number): void { this.state.phaseShown.set(i) }
  protected rename(i: number, e: Event): void { const el = e.target as HTMLInputElement, name = el.value.trim(), same = this.phases().some((x, k) => k !== i && x.name.trim().toLowerCase() === name.toLowerCase()); if (name && !same) this.phase(i, { name }); else el.value = this.phases()[i].name }
  protected drop(i: number): void { const list = this.phases(); this.state.change((p) => setPhases(p, list.filter((_, k) => k !== i)))
    afterNextRender(() => { const l = this.host.nativeElement.querySelectorAll<HTMLInputElement>('.phase input[type=text]'); l[Math.min(i, l.length - 1)]?.focus() }, { injector: this.injector }) }
  protected add(): void { const list = this.phases(), word = this.state.text({ de: 'Phase', en: 'Mode' }); let n = list.length + 1; while (list.some((x) => x.name.toLowerCase() === `${word} ${n}`.toLowerCase())) n++; this.state.change((p) => setPhases(p, [...list, { name: `${word} ${n}` }])); this.show(list.length) }
}
