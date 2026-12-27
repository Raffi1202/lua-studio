import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'
import { equipmentQuestions, equipmentValue, fieldsMadeByLua, savedAnswer, unknownMeanings, sensorKey, type ModelSensor, type SensorMatch } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { RadioModels } from './radio-models'
import { CARD_STYLES } from './styles'

/** Schritt 2: welcher Sensor zu welchem Wert gehört. Ohne eigene Wahl sucht ihn das Lua auf der Funke selbst. */
@Component({
  selector: 'lb-sensor-panel', imports: [TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `.list { display: grid; grid-template-columns: minmax(130px, auto) minmax(200px, 420px) 1fr; gap: 6px 14px; align-items: center; font-size: 14px; margin-bottom: 12px; } .list > :nth-child(3n) { color: var(--fs-text-secondary, #5A7292); font-size: 13px; } .none { color: var(--fs-error-fg, #DC2626) !important; } .unknown { border-collapse: collapse; font-size: 14px; margin-bottom: 14px; } .unknown th, .unknown td { text-align: left; padding: 5px 16px 5px 0; border-bottom: 1px solid var(--fs-border-subtle, #e5e9ef); vertical-align: top; } .unknown th { font-weight: 600; } details { margin: 0 0 14px; font-size: 14px; } summary { cursor: pointer; margin-bottom: 8px; color: var(--fs-text-secondary, #5A7292); } @media (max-width: 700px) { .list { grid-template-columns: 1fr; } .list > :nth-child(3n):empty { display: none; } }`],
  template: `@if (models.model(); as m) { <h3>{{ 'LuaBuilder.Sensors.Title' | translate: { name: m.name } }}</h3>
    @if (filled(); as f) { <p class="hint" role="status">{{ 'LuaBuilder.Sensors.Filled' | translate }} {{ f }}</p> }
    @if (!m.sensors.length) { <p class="hint" role="status">{{ 'LuaBuilder.Sensors.Empty' | translate }}</p> }
    @else if (main().length) { <div class="list" data-help="sensors:list">@for (r of main(); track r.field) { <label [attr.for]="'s-' + r.field">{{ state.text(r.name) }}</label>
      <select [id]="'s-' + r.field" (change)="models.choose(r.field, $any($event.target).value)"><option value="auto" [selected]="!r.byHand">{{ auto(r) }}</option><option value="-" [selected]="models.choice()[r.field] === '-'">{{ 'LuaBuilder.Sensors.None' | translate }}</option>@for (s of options(r); track s.key) { <option [value]="s.key" [selected]="models.choice()[r.field] === s.key">{{ s.name }}</option> }</select>
      <span [class.none]="lacks(r)">{{ say(r) | translate: { count: r.others.length + 1 } }}</span> }</div> }
    @else { <p class="hint">{{ 'LuaBuilder.Sensors.NoTiles' | translate }}</p> }
    @if (m.sensors.length && extra().length) { <details data-help="sensors:extra"><summary>{{ 'LuaBuilder.Sensors.Extra' | translate }}</summary><div class="list">@for (r of extra(); track r.field) { <label [attr.for]="'s-' + r.field">{{ state.text(r.name) }}</label>
      <select [id]="'s-' + r.field" (change)="models.choose(r.field, $any($event.target).value)"><option value="auto" [selected]="!r.byHand">{{ auto(r) }}</option><option value="-" [selected]="models.choice()[r.field] === '-'">{{ 'LuaBuilder.Sensors.None' | translate }}</option>@for (s of options(r); track s.key) { <option [value]="s.key" [selected]="models.choice()[r.field] === s.key">{{ s.name }}</option> }</select><span></span> }</div></details> }
    @if (unknown(); as l) { @if (l.length) { <h3>{{ 'LuaBuilder.Sensors.Unknown' | translate }}</h3><p class="hint">{{ 'LuaBuilder.Sensors.UnknownHint' | translate }}</p><table class="unknown" data-help="sensors:unknown"><thead><tr><th>{{ 'LuaBuilder.Sensors.Number' | translate }}</th><th>ID</th><th>{{ 'LuaBuilder.Alarms.Value' | translate }}</th><th>{{ 'LuaBuilder.Sensors.Maybe' | translate }}</th></tr></thead><tbody>@for (u of l; track u.nr + u.id) { <tr><td>{{ u.nr }}</td><td>{{ u.id }}</td><td>{{ u.value }}</td><td>{{ u.maybe }}</td></tr> }</tbody></table> } } }`,
})
export class SensorPanel {
  protected readonly state = inject(BuilderState)
  protected readonly models = inject(RadioModels)
  private readonly translate = inject(TranslateService)
  protected readonly main = computed(() => this.models.matches().filter((m) => (m.wanted && !m.covered) || (m.byHand && m.wanted)))
  protected readonly extra = computed(() => this.models.matches().filter((m) => !this.main().includes(m)))
  /** Alle Sensoren des Modells zur Auswahl; bei gleichem Namen mit der Physical ID */
  private readonly named = computed(() => { const l = this.models.sensors() ?? [], twice = new Set(l.map((s) => s.name).filter((n, i, all) => all.indexOf(n) !== i)); return l.map((s) => ({ key: sensorKey(s), s, name: twice.has(s.name) ? this.withId(s) : s.name })) })
  private withId(s: ModelSensor): string { return s.appId ? `${s.name} · ID ${s.physId.toString(16).toUpperCase().padStart(2, '0')}` : s.name }
  protected options(r: SensorMatch) { const now = this.models.choice()[r.field], l = this.named(); return now && now !== '-' && !l.some((x) => x.key === now) ? [{ key: now, name: this.translate.instant('LuaBuilder.Sensors.Gone') as string }, ...l] : l }
  protected auto(r: SensorMatch): string { this.state.language(); const s = !r.byHand && r.sensor ? this.named().find((x) => x.s === r.sensor)?.name : ''; return (this.translate.instant('LuaBuilder.Sensors.Auto') as string) + (s ? `: ${s}` : '') }
  private readonly made = computed(() => { const p = this.state.project(); return p ? fieldsMadeByLua(p) : new Set<string>() })
  /** Mitgehörte Sensoren, die Ethos nicht kennt, mit den Geräten, zu denen die Nummer passt */
  protected readonly unknown = computed(() => (this.models.model()?.unknown ?? []).map((u) => ({ nr: '0x' + u.appId.toString(16).toUpperCase(), id: u.physId.toString(16).toUpperCase().padStart(2, '0'), value: u.value, maybe: unknownMeanings(u.appId).map((m) => `${m.device}: ${this.state.text(m.text)}`).join(' / ') || '–' })))
  protected lacks(r: SensorMatch): boolean { return !r.sensor && !this.made().has(r.field) && this.models.choice()[r.field] !== '-' }
  protected say(r: SensorMatch): string { const c = this.models.choice()[r.field]; return 'LuaBuilder.Sensors.' + (c && c !== '-' && !r.sensor ? 'GoneHint' : this.lacks(r) ? 'Missing' : !r.sensor && c !== '-' ? 'Made' : !r.byHand && r.others.length ? 'Several' : 'Fits') }
  protected readonly filled = computed(() => { const f = this.models.filled(), p = this.state.project(); if (!f || !p || f.project !== p.id) return ''; return equipmentQuestions(p).filter((q) => f.ids.includes(q.id)).map((q) => { const v = String(equipmentValue(q, savedAnswer(p.equipment, q.id))), o = q.options?.find((x) => x.value === v); return `${this.state.text(q.name)}: ${o ? this.state.text(o.name) : v}` }).join(', ') })
  constructor() {
    inject(DestroyRef).onDestroy(this.models.watch())
    // Die Modellart kann erst nach dem Modell gewählt worden sein: dann gibt es die Fragen erst jetzt
    effect(() => { this.models.model(); untracked(() => this.models.fill()) })
  }
}
