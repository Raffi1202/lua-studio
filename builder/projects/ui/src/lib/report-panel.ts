import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { compareRuntime, interruptedOnRadio, radioLayouts, reportFiles, reportName, reportText, zip, type ReportInput } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { LUA_BUILDER_ABOUT, LUA_BUILDER_RADIO, LUA_BUILDER_RUNTIME } from './providers'
import { logError, logLines } from './report-log'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

/** «Fehlerbericht» im Hilfefenster: sammelt, was zum Finden eines Fehlers nötig ist, und speichert es als Datei */
@Component({
  selector: 'lb-report-panel', imports: [MatButtonModule, TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: grid; gap: 14px; max-width: 640px; } h3, p { margin: 0; } h3 { font-size: 17px; border: 0; padding: 0; } label { display: grid; gap: 4px; font-size: 14px; font-weight: 500; } textarea { font: inherit; font-weight: 400; padding: 8px 10px; border: 1px solid var(--fs-border, #d9d9d9); border-radius: 6px; resize: vertical; } select { max-width: 320px; } pre { margin: 0; max-height: 320px; overflow: auto; padding: 10px; border-radius: 6px; background: var(--fs-bg-app, #f4f7fa); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; } .ok { color: var(--fs-success-fg, #0E8040); font-size: 14px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; } .acts { display: flex; flex-wrap: wrap; gap: 8px 12px; }`],
  template: `<h3>{{ 'LuaBuilder.Report.Title' | translate }}</h3>
    <p class="hint">{{ 'LuaBuilder.Report.Hint' | translate }}</p>
    <label>{{ 'LuaBuilder.Report.Said' | translate }}<textarea rows="4" maxlength="3000" [value]="said()" [placeholder]="'LuaBuilder.Report.SaidHint' | translate" (input)="said.set($any($event.target).value); show.set(null)"></textarea></label>
    @if (state.projects().length) { <label>{{ 'LuaBuilder.Report.Project' | translate }}<select [value]="project()" (change)="state.reportProject.set($any($event.target).value); show.set(null)"><option value="">{{ 'LuaBuilder.Report.NoProject' | translate }}</option>@for (p of state.projects(); track p.id) { <option [value]="p.id" [selected]="p.id === project()">{{ p.name }}</option> }</select></label> }
    @if (radio.possible) { @if (radio.ready()) { <p class="ok" role="status">{{ 'LuaBuilder.OnRadio.Connected' | translate: { name: radio.radio()?.name || state.radioWord() } }}. {{ 'LuaBuilder.Report.With' | translate }}</p> } @else { <p class="hint" role="status">{{ 'LuaBuilder.Report.Connect' | translate }}</p> } }
    <p class="acts"><button mat-flat-button type="button" disabledInteractive [disabled]="working()" (click)="save()">{{ 'LuaBuilder.Report.Save' | translate }}</button><button mat-stroked-button type="button" disabledInteractive [disabled]="working()" [attr.aria-expanded]="show() !== null" (click)="look()">{{ (show() === null ? 'LuaBuilder.Report.Show' : 'LuaBuilder.Report.Hide') | translate }}</button></p>
    @if (busy()) { <p class="hint" role="status">{{ 'LuaBuilder.Report.Busy' | translate }}</p> }
    @if (saved()) { <p class="ok" role="status">{{ 'LuaBuilder.Report.Saved' | translate }}</p> }
    @if (failed()) { <p class="err" role="alert">{{ 'LuaBuilder.Radio.Failed' | translate }}</p> }
    @if (show(); as text) { <pre tabindex="0">{{ text }}</pre> }`,
})
export class ReportPanel {
  protected readonly state = inject(BuilderState)
  protected readonly radio = inject(RadioState)
  private readonly port = inject(LUA_BUILDER_RADIO, { optional: true })
  private readonly runtime = inject(LUA_BUILDER_RUNTIME)
  private readonly about = inject(LUA_BUILDER_ABOUT, { optional: true })
  protected readonly said = this.state.reportSaid
  /** Von Hand gewählt, sonst das offene oder das erste */
  protected readonly project = computed(() => { const c = this.state.reportProject(), l = this.state.projects(); return c === '' || l.some((p) => p.id === c) ? c! : this.state.openId() ?? l[0]?.id ?? '' })
  protected readonly busy = signal(false)
  /** Während auf die Funke geschrieben wird, liest der Bericht nicht dazwischen */
  protected readonly working = computed(() => this.busy() || !!this.radio.busy())
  protected readonly saved = signal(false)
  protected readonly failed = signal(false)
  protected readonly show = signal<string | null>(null)
  constructor() { inject(DestroyRef).onDestroy(this.radio.watch()) }
  private async collect(): Promise<ReportInput> {
    const r = this.radio.radio(), id = this.radio.ready() ? r!.id : null, port = this.port
    // Was sich an der Funke nicht lesen lässt, verhindert den Bericht nicht
    const ask = async <T>(where: string, f: () => Promise<T>, or: T): Promise<T> => { try { return await f() } catch (e) { logError(e, `Bericht, ${where}`); return or } }
    const about = await ask('Programm', async () => (await this.about?.()) ?? '', '')
    const diagnosis = id && port?.diagnose ? await ask('Funke', () => port.diagnose!(id), null) : null
    const files = id && port ? await ask('Dateien', async () => compareRuntime(port, id, await this.runtime()), null) : null
    const interrupted = id && port ? await ask('Reste', () => interruptedOnRadio(port, id), []) : []
    const layouts = this.radio.layouts() ?? (id && port ? await ask('Layouts', () => radioLayouts(port, id), []) : [])
    return {
      at: new Date(), language: this.state.language(), about: [about, navigator.language, `${innerWidth} × ${innerHeight}`].filter(Boolean).join(', '), said: this.said(),
      radios: this.radio.radios().map(({ id: _, ...x }) => x), diagnosis, files, interrupted, layouts,
      project: this.state.projects().find((p) => p.id === this.project()) ?? null, projects: this.state.projects().length, log: logLines(),
    }
  }
  private async run(f: (r: ReportInput) => void): Promise<void> {
    if (this.working()) return
    this.busy.set(true); this.failed.set(false); this.saved.set(false)
    try { f(await this.collect()) } catch (e) { logError(e, 'Bericht'); this.failed.set(true) } finally { this.busy.set(false) }
  }
  protected look(): void { if (this.show() !== null) this.show.set(null); else void this.run((r) => this.show.set(reportText(r))) }
  protected save(): void {
    void this.run((r) => {
      const url = URL.createObjectURL(new Blob([zip(reportFiles(r)) as BlobPart], { type: 'application/zip' })), a = document.createElement('a')
      a.href = url; a.download = reportName(r.at, r.language); a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000); this.saved.set(true)
    })
  }
}
