import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { TranslatePipe } from '@ngx-translate/core'
import { COLOR_KEYS, COLOR_SETS, colorSetOf, colorsOf, setColor, type ColorSet, type Palette } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

/** Farben des ganzen Luas: fertige Sätze und jede Farbe einzeln */
@Component({
  selector: 'lb-color-panel', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `
    :host { display: block; background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); padding: 12px; margin-top: 12px; }
    h3 { border: 0; padding: 0; margin: 0 0 8px; } .sets { display: flex; flex-wrap: wrap; gap: 6px; }
    .set { display: flex; align-items: center; gap: 7px; padding: 6px 10px; font-size: 13px; } .dots { display: flex; border-radius: 4px; overflow: hidden; border: 1px solid rgba(128, 128, 128, .5); } .dots i { width: 11px; height: 18px; }
    .own { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--fs-border-subtle, #f0f0f0); }
    label { display: flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; } input[type=color] { width: 38px; height: 28px; flex: none; padding: 2px; cursor: pointer; }
    .custom { align-self: center; font-size: 13px; color: var(--fs-text-secondary, #5A7292); }`],
  template: `<h3>{{ 'LuaBuilder.Colors.Title' | translate }}</h3>
  <div class="sets">@for (s of sets; track s.id) { <button type="button" class="chip set" [class.on]="s.id === chosen()?.id" [attr.aria-pressed]="s.id === chosen()?.id" (click)="use(s)"><span class="dots" aria-hidden="true"><i [style.background]="s.colors.background"></i><i [style.background]="s.colors.tile"></i><i [style.background]="s.colors.value"></i><i [style.background]="s.colors.ok"></i></span>{{ state.text(s.name) }}</button> }
    @if (!chosen()) { <span class="custom">{{ 'LuaBuilder.Colors.Own' | translate }}</span> }</div>
  <div class="own">@for (k of keys; track k) { <label><input type="color" [value]="colors()[k]" (input)="set(k, $any($event.target).value)" />{{ 'LuaBuilder.Colors.' + k | translate }}</label> }</div>`,
})
export class ColorPanel {
  protected readonly state = inject(BuilderState)
  protected readonly sets = COLOR_SETS
  protected readonly keys = COLOR_KEYS
  protected readonly colors = computed(() => colorsOf(this.state.project()))
  protected readonly chosen = computed(() => colorSetOf(this.colors()))
  protected use(s: ColorSet): void { this.state.change((p) => ({ ...p, colors: s.colors })) }
  protected set(k: keyof Palette, v: string): void { this.state.change((p) => setColor(p, k, v)) }
}
