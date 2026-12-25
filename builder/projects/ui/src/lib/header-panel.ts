import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { TranslatePipe } from '@ngx-translate/core'
import { forProject, HEADER_EXTRAS, HEADER_PLACES, canBar, headerOf, libraryGroups, setHeader, hasHeaderTitle, HEADER_TITLE, valueDef, type HeaderField } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

/** Kopfleiste belegen: vier Plätze, je Modellname, Uhrzeit, Seite oder ein Messwert als Zahl oder Balken */
@Component({
  selector: 'lb-header-panel', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } .line { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 6px; font-size: 14px; } .line label { display: flex; align-items: center; gap: 8px; } .line label span { width: 96px; } select { width: 180px; } .chip { padding: 7px 11px; font-size: 13px; } .word { margin-left: 8px; font-size: 13px; color: var(--fs-text-secondary, #5A7292); } .words { width: 92px; padding: 6px 8px; font-size: 13px; }`],
  template: `
    <div data-help="bar:header">@for (p of places; track p; let i = $index) { @let f = fields()[i];
      <div class="line"><label><span>{{ 'LuaBuilder.Header.' + p | translate }}</span><select (change)="choose(i, $any($event.target).value)">
        <option value="" [selected]="!f">{{ 'LuaBuilder.Header.None' | translate }}</option>
        <optgroup [label]="'LuaBuilder.Header.General' | translate">@for (e of extras; track e.id) { <option [value]="e.id" [selected]="f?.source === e.id">{{ state.text(e.name) }}</option> }<option value="radioVoltage" [selected]="f?.source === 'radioVoltage'">{{ radio() }}</option></optgroup>
        @if (f && other(f.source); as v) { <option [value]="v.id" selected>{{ state.text(v.name) }} ({{ 'LuaBuilder.Header.Other' | translate }})</option> }
        @for (g of groups(); track g.id) { <optgroup [label]="state.text(g.name)">@for (v of g.values; track v.id) { <option [value]="v.id" [selected]="f?.source === v.id">{{ state.text(v.name) }}</option> }</optgroup> }
      </select></label>
      @if (f && bar(f.source)) { <button type="button" class="chip" [class.on]="!f.bar" [attr.aria-pressed]="!f.bar" (click)="set(i, { bar: false })">{{ 'LuaBuilder.Header.Number' | translate }}</button><button type="button" class="chip" [class.on]="f.bar" [attr.aria-pressed]="!!f.bar" (click)="set(i, { bar: true })">{{ 'LuaBuilder.Header.Bar' | translate }}</button> }
      @if (f && titled(f.source)) { <span class="word">{{ 'LuaBuilder.Build.ShowTitle' | translate }}</span><button type="button" class="chip" [class.on]="f.hideTitle" [attr.aria-pressed]="!!f.hideTitle" (click)="set(i, { hideTitle: true })">{{ 'LuaBuilder.View.Off' | translate }}</button><button type="button" class="chip" [class.on]="!f.hideTitle" [attr.aria-pressed]="!f.hideTitle" (click)="set(i, { hideTitle: false })">{{ 'LuaBuilder.View.On' | translate }}</button>@if (!f.hideTitle) { <input class="words" [value]="f.title ?? ''" [placeholder]="name(f.source)" [attr.maxlength]="titleMax" [attr.aria-label]="('LuaBuilder.Header.' + p | translate) + ': ' + ('LuaBuilder.Build.OwnTitle' | translate)" (input)="set(i, { title: $any($event.target).value })" /> } }</div> }</div>`,
})
export class HeaderPanel {
  protected readonly state = inject(BuilderState)
  protected readonly places = HEADER_PLACES
  protected readonly extras = HEADER_EXTRAS
  protected readonly bar = canBar
  protected readonly titled = hasHeaderTitle
  protected readonly titleMax = HEADER_TITLE
  protected name(id: string): string { const n = HEADER_EXTRAS.find((e) => e.id === id)?.name ?? this.def(id)?.name; return n ? this.state.text(n) : '' }
  protected readonly fields = computed(() => headerOf(this.state.project()))
  protected readonly radio = computed(() => this.state.text(valueDef('radioVoltage')!.name))
  /** Jeder Wert nur einmal, auch wenn ihn mehrere Modellarten kennen */
  protected readonly groups = computed(() => {
    const p = this.state.project(), seen = new Set(['radioVoltage', 'position'])
    return libraryGroups(p?.models ?? [], p?.equipment).map((g) => ({ ...g, values: g.values.filter((v) => !seen.has(v.id) && !!seen.add(v.id)) })).filter((g) => g.values.length)
  })
  /** Belegter Wert, den die Ausrüstung gerade nicht anbietet, z. B. nach einem Wechsel des Funkbands */
  protected other(id: string) { return id === 'radioVoltage' || this.groups().some((g) => g.values.some((v) => v.id === id)) ? undefined : this.def(id) }
  private def(id: string) { const v = valueDef(id); return v && forProject(v, this.state.project()) }
  protected choose(i: number, source: string): void { this.set(i, source ? { source, bar: false, title: undefined } : null) }
  protected set(i: number, change: Partial<HeaderField> | null): void { this.state.change((p) => setHeader(p, i, change)) }
}
