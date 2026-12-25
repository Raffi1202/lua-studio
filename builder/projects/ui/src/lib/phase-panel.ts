import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, output, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { PHASES_MAX, PHASE_NAME, PHASE_VOICES, colorsOf, phasesOf, phasesSpoken, screenOf, setPhaseText, setPhases, takePhases, type FlightPhase, type RadioModel } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

const tidy = ({ name, color, voice }: FlightPhase): FlightPhase => ({ name, ...(color ? { color } : {}), ...(voice ? { voice } : {}) })
/** Angaben zur angewählten Flugphasenleiste, aufgebaut wie bei jeder Kachel */
@Component({
  selector: 'lb-phase-panel', imports: [MatButtonModule, TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } .line { display: grid; grid-template-columns: 104px 1fr; gap: 8px; align-items: center; padding: 6px 0; font-size: 13px; } .line > span { color: var(--fs-text-secondary, #5A7292); } .row { display: flex; flex-wrap: wrap; gap: 6px; } .chip { padding: 7px 11px; font-size: 13px; } .hint { margin: 6px 0 0; } .top { display: flex; align-items: center; } h3 { border: 0; padding: 0; margin: 0 auto 0 0; } .line.tall { align-items: start; } .line.tall > span { padding-top: 8px; } .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px 10px; margin-bottom: 8px; } .phase { display: flex; gap: 6px; align-items: center; min-width: 0; } .phase input[type=color] { width: 38px; height: 30px; padding: 2px; cursor: pointer; } .phase input[type=text] { flex: 1; min-width: 0; width: 100px; padding: 6px 8px; font-size: 13px; } .phase select { flex: 0 0 116px; width: 116px; padding: 5px 4px; font-size: 13px; } .list.spoken { grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); } .models { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; } .models span { flex: 1 0 100%; color: var(--fs-text-secondary, #5A7292); } .chip + .chip { margin-left: 6px; } .models .chip { margin: 0; } .x { border: 0; background: none; font-size: 16px; cursor: pointer; color: inherit; padding: 4px 8px; }`],
  template: `@if (bar(); as f) {
      <div class="top"><h3 data-help="bar:phase">{{ 'LuaBuilder.View.phase' | translate }}</h3><button mat-stroked-button type="button" data-help="bar:phase" (click)="removed.emit()">{{ 'LuaBuilder.Build.Remove' | translate }}</button></div>
      <div class="line" role="group" data-help="phase:text" [attr.aria-label]="'LuaBuilder.View.Text' | translate"><span>{{ 'LuaBuilder.View.Text' | translate }}</span><div class="row">@for (t of texts; track t.x) { <button type="button" class="chip" [class.on]="(f.text ?? 1) === t.x" [attr.aria-pressed]="(f.text ?? 1) === t.x" (click)="text(t.x)">{{ 'LuaBuilder.View.' + t.name | translate }}</button> }</div></div>
      <div class="line tall" role="group" data-help="phase:names" [attr.aria-label]="'LuaBuilder.View.Phases' | translate"><span>{{ 'LuaBuilder.View.Phases' | translate }}</span><div><div class="list" [class.spoken]="spoken()">
        @for (p of phases(); track $index; let i = $index) { <div class="phase"><input type="color" [attr.aria-label]="p.name + ': ' + ('LuaBuilder.Alarms.Color' | translate)" [value]="p.color ?? green()" (focus)="show(i)" (input)="phase(i, { color: $any($event.target).value })" /><input #word type="text" [attr.aria-label]="('LuaBuilder.View.PhaseName' | translate) + ' ' + (i + 1)" [attr.maxlength]="nameMax" [value]="p.name" (focus)="show(i)" (change)="rename(i, $event)" />@if (spoken()) { <select [attr.aria-label]="p.name + ': ' + ('LuaBuilder.View.PhaseVoice' | translate)" data-help="eq:phaseCall" (focus)="show(i)" (change)="phase(i, { voice: +$any($event.target).value })">@for (v of voices(); track $index) { <option [value]="$index" [selected]="(p.voice ?? 0) === $index">{{ v }}</option> }</select> }@if (p.color) { <button type="button" class="x" [attr.aria-label]="p.name + ': ' + ('LuaBuilder.Build.ResetColor' | translate)" (click)="word.focus(); phase(i, { color: undefined })">↺</button> }@if (phases().length > 1) { <button type="button" class="x" [attr.aria-label]="p.name + ': ' + ('LuaBuilder.View.DropPhase' | translate)" (click)="drop(i)">×</button> }</div> }</div>
        @if (phases().length < phasesMax) { <button type="button" class="chip" (click)="add()">+ {{ 'LuaBuilder.View.AddPhase' | translate }}</button> }
        @if (radio.canModels) { <button type="button" class="chip" data-help="phase:take" [disabled]="reading()" (click)="fetch()">{{ 'LuaBuilder.View.TakePhases' | translate }}</button> }
        @if (models(); as l) { <div class="models" role="group" [attr.aria-label]="'LuaBuilder.View.WhichModel' | translate"><span>{{ 'LuaBuilder.View.WhichModel' | translate }}</span>@for (m of l; track $index) { <button type="button" class="chip" (click)="take(m)">{{ m.name }} <small>({{ m.phases.length }})</small></button> }</div> }
        @if (said(); as m) { <p class="hint" role="status">{{ 'LuaBuilder.View.' + m.key | translate: { name: m.name, count: m.count } }}</p> }<p class="hint">{{ 'LuaBuilder.View.PhaseHint' | translate }}</p></div></div>
    }`,
})
export class PhasePanel {
  private readonly state = inject(BuilderState)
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
  protected readonly voices = computed(() => PHASE_VOICES.map((v) => this.state.text(v)))
  protected readonly green = computed(() => colorsOf(this.state.project()).ok)
  protected readonly radio = inject(RadioState)
  protected readonly reading = signal(false)
  /** Zur Wahl stehende Modelle der Funke */
  protected readonly models = signal<readonly RadioModel[] | null>(null)
  protected readonly said = signal<{ readonly key: 'TakeConnect' | 'TakeNone' | 'Taken'; readonly name?: string; readonly count?: number } | null>(null)
  constructor() { if (this.radio.canModels) inject(DestroyRef).onDestroy(this.radio.watch()) }
  protected async fetch(): Promise<void> {
    this.models.set(null); this.said.set(null); this.reading.set(true)
    const l = await this.radio.models(); this.reading.set(false)
    if (!l) this.said.set({ key: 'TakeConnect' }); else if (!l.length) this.said.set({ key: 'TakeNone' }); else if (l.length === 1) this.take(l[0]); else this.models.set(l)
  }
  protected take(m: RadioModel): void { this.models.set(null); this.state.change((p) => takePhases(p, m.phases, this.state.language())); this.said.set({ key: 'Taken', name: m.name, count: m.phases.length }) }
  protected text(x: number): void { this.state.change((p) => setPhaseText(p, x)) }
  protected phase(i: number, c: Partial<FlightPhase>): void { const list = this.phases(); this.state.change((p) => setPhases(p, list.map((x, k) => (k === i ? tidy({ ...x, ...c }) : x)))); this.show(i) }
  protected show(i: number): void { this.state.phaseShown.set(i) }
  protected rename(i: number, e: Event): void { const el = e.target as HTMLInputElement, name = el.value.trim(), same = this.phases().some((x, k) => k !== i && x.name.trim().toLowerCase() === name.toLowerCase()); if (name && !same) this.phase(i, { name }); else el.value = this.phases()[i].name }
  protected drop(i: number): void { const list = this.phases(); this.state.change((p) => setPhases(p, list.filter((_, k) => k !== i)))
    afterNextRender(() => { const l = this.host.nativeElement.querySelectorAll<HTMLInputElement>('.phase input[type=text]'); l[Math.min(i, l.length - 1)]?.focus() }, { injector: this.injector }) }
  protected add(): void { const list = this.phases(), word = this.state.text({ de: 'Phase', en: 'Mode' }); let n = list.length + 1; while (list.some((x) => x.name.toLowerCase() === `${word} ${n}`.toLowerCase())) n++; this.state.change((p) => setPhases(p, [...list, { name: `${word} ${n}` }])); this.show(list.length) }
}
