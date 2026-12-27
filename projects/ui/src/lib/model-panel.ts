import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { StudioState } from './studio-state'
import { RadioModels } from './radio-models'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

/** Schritt 1: das Modell auf der Funke wählen. Es geht auch ohne. */
@Component({
  selector: 'lb-model-panel', imports: [TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `.row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; } select { width: auto; min-width: 240px; max-width: 100%; } .hint { margin: 0 0 10px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; margin: 8px 0 0; } progress { width: 160px; accent-color: var(--fs-brand, #2563EB); } .count { font-size: 14px; color: var(--fs-text-secondary, #5A7292); }`],
  template: `<h3>{{ 'LuaStudio.Sensors.Model' | translate }}</h3>
  @if (!here() && !models.model()) { <p class="hint">{{ 'LuaStudio.Sensors.Plug' | translate }}</p> }
  <div class="row" data-help="model:radio">
    @if (models.busy() === 'accept') { <span role="status">{{ 'LuaStudio.Sensors.Accept' | translate }}</span> }
    @else if (models.busy() === 'reading') { <span role="status">{{ 'LuaStudio.Sensors.Reading' | translate }} <progress max="100" [attr.value]="models.progress() || null" [attr.aria-label]="'LuaStudio.Sensors.Reading' | translate"></progress></span> }
    @else {
      @if (list(); as l) { <select [attr.aria-label]="'LuaStudio.Sensors.Model' | translate" (change)="models.pick($any($event.target).value || null)">
        <option value="" [selected]="!models.model()">{{ 'LuaStudio.Sensors.NoModel' | translate }}</option>
        @for (m of l; track m.path) { <option [value]="m.path" [disabled]="!m.ok" [selected]="models.model()?.path === m.path">{{ m.name }}{{ m.ok ? '' : ' (' + ('LuaStudio.Sensors.' + (m.old ? 'OldFormat' : 'Unreadable') | translate) + ')' }}</option> }
      </select> }
      @if (models.model(); as m) { <span class="count">{{ 'LuaStudio.Sensors.Count' | translate: { count: m.sensors.length } }}, {{ 'LuaStudio.Sensors.At' | translate: { time: time(m.at) } }}</span> }
      @if (here() && models.all() && !list()) { <span>{{ 'LuaStudio.Sensors.Nothing' | translate }}</span> }
      @if (here()) { <button mat-stroked-button type="button" data-help="model:read" (click)="models.read()">{{ (models.all() ? 'LuaStudio.Sensors.Again' : 'LuaStudio.Sensors.Read') | translate }}</button> }
    }
  </div>
  @if (models.fault(); as f) { <p class="err" role="alert">{{ 'LuaStudio.Sensors.' + f | translate }}</p> }`,
})
export class ModelPanel {
  protected readonly state = inject(StudioState)
  protected readonly models = inject(RadioModels)
  private readonly radio = inject(RadioState)
  protected readonly here = computed(() => this.radio.ready() || this.models.serialHere())
  /** Die gelesenen Modelle; ohne Funke wenigstens das schon gewählte */
  protected readonly list = computed(() => {
    const m = this.models.model(), read = (this.models.all() ?? []).map((x) => ({ key: x.key, name: x.name, path: x.path, ok: !!x.sensors, old: x.old })), all = m && !read.some((x) => x.path === m.path) ? [{ key: m.key, name: m.name, path: m.path, ok: true, old: false }, ...read] : read
    // Zwei Modelle mit gleichem Namen: der Dateiname sagt, welches
    return all.length ? all.map((x) => (all.some((y) => y !== x && y.name === x.name) ? { ...x, name: `${x.name} · ${x.path}` } : x)) : null
  })
  protected time(at: number): string { return new Date(at).toLocaleString(this.state.language() === 'de' ? 'de-CH' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' }) }
  constructor() { inject(DestroyRef).onDestroy(this.models.watch()) }
}
