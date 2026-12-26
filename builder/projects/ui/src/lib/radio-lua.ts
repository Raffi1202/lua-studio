import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { BuilderState } from './builder-state'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

/** «Lua aktualisieren»: erscheint nur, wenn auf der angeschlossenen Funke ein älteres oder halb ersetztes Lua liegt, und sagt, was danach anders ist */
@Component({
  selector: 'lb-radio-lua', imports: [NgTemplateOutlet, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `.box { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 10px 16px; background: var(--fs-info-bg, #e6f7ff); border: 1px solid var(--fs-info-border, #91caff); border-radius: 8px; padding: 12px 14px; font-size: 14px; margin: 0 0 16px; } .box > div { flex: 1 1 320px; display: grid; gap: 6px; } b { font-weight: 500; } .top { font-size: 15px; } .small { color: var(--fs-text-secondary, #5A7292); font-size: 13px; font-weight: 400; } ul { margin: 0; padding-left: 20px; display: grid; gap: 3px; } .err { color: var(--fs-error-fg, #DC2626); } .ok { color: var(--fs-success-fg, #0E8040); } progress { width: 100%; max-width: 240px; vertical-align: middle; accent-color: var(--fs-brand, #2563EB); }`],
  template: `@if (radio.updating() && radio.fault(); as f) { <div class="box"><span class="err" role="alert">{{ 'LuaBuilder.OnRadio.' + f | translate }}</span></div> }
  @if (radio.busy() === 'update') { <div class="box" role="status"><div><span>{{ 'LuaBuilder.OnRadio.LuaBusy' | translate }}</span> @if (radio.progress()) { <progress max="100" [value]="radio.progress()" [attr.aria-label]="'LuaBuilder.OnRadio.LuaBusy' | translate"></progress> } @else { <progress [attr.aria-label]="'LuaBuilder.OnRadio.LuaBusy' | translate"></progress> }</div></div> }
  @else if (radio.luaCut() || old()) { <div class="box" data-help="radio:lua"><div>
      @if (radio.luaCut()) { <span class="err" role="alert">{{ 'LuaBuilder.OnRadio.LuaCut' | translate }}</span> @if (radio.lua()?.state === 'newer') { <span role="status">{{ 'LuaBuilder.OnRadio.LuaCutNewer' | translate: { there: radio.lua()!.version, mine: radio.lua()!.mine } }}</span> } }
      @else { <b class="top" role="status">{{ 'LuaBuilder.OnRadio.' + (sameNumber() ? 'LuaOther' : 'LuaTitle') | translate }}@if (known()) { <span class="small"> · {{ 'LuaBuilder.OnRadio.LuaVersions' | translate: { from: radio.lua()!.version, to: radio.lua()!.mine } }}</span> }</b><span>{{ 'LuaBuilder.OnRadio.LuaOld' | translate }}</span>
        @if (!known() && !sameNumber()) { <span>{{ 'LuaBuilder.OnRadio.LuaUnknown' | translate }}</span> } @else if (!radio.changes()?.resets?.length) { <span>{{ 'LuaBuilder.OnRadio.LuaKeeps' | translate }}</span> }
        <ng-container [ngTemplateOutlet]="list" /> }</div>
    <button mat-flat-button type="button" [disabled]="!!radio.busy() || !radio.ready()" (click)="radio.update()">{{ 'LuaBuilder.OnRadio.LuaUpdate' | translate }}</button></div> }
  @else if (radio.updated()) { <div class="box"><div><span class="ok" role="status">{{ 'LuaBuilder.OnRadio.LuaDone' | translate }}</span><ng-container [ngTemplateOutlet]="list" /></div></div> }
  @else if (radio.ready() && radio.lua()?.state === 'newer') { <div class="box"><span role="status">{{ 'LuaBuilder.OnRadio.LuaNewer' | translate }}</span></div> }
  <ng-template #list>@if (radio.changes(); as c) { @for (g of groups; track g.key) { @if (c[g.key].length) { <b [class.err]="g.key === 'resets'" [attr.role]="g.key === 'resets' ? 'alert' : null">{{ 'LuaBuilder.OnRadio.' + g.text | translate }}</b><ul>@for (x of c[g.key]; track x) { <li>{{ x.text[state.language()] }}</li> }</ul> } } }</ng-template>`,
})
export class RadioLua {
  protected readonly radio = inject(RadioState)
  protected readonly state = inject(BuilderState)
  protected readonly groups = [{ key: 'resets', text: 'LuaResets' }, { key: 'changed', text: 'LuaChanged' }, { key: 'fixed', text: 'LuaFixed' }] as const
  protected readonly old = computed(() => this.radio.ready() && this.radio.lua()?.state === 'old')
  /** Gleiche Nummer, anderer Inhalt: welches älter ist, weiss niemand */
  protected readonly sameNumber = computed(() => { const l = this.radio.lua(); return !!l && l.version === l.mine })
  /** Ältere Nummer, nicht nur anderer Inhalt */
  protected readonly known = computed(() => { const l = this.radio.lua(); return !!l && l.version !== '0' && l.version !== l.mine })
}
