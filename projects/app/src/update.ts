import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core'

interface Found { readonly version: string; readonly texte: readonly { readonly version: string; readonly text: string }[]; readonly groesse: number; /** Das Programm kann sich an seinem Ort selbst ersetzen */ readonly selbst: boolean }
interface Port { version(): Promise<{ readonly version: string; /** Fassung davor, wenn dies der erste Start der neuen ist */ readonly vorher: string | null; readonly gesichert: boolean }>; find(): Promise<Found | null>; fetch(progress: (part: number) => void): Promise<void>; install(): Promise<void>; stop(): Promise<void>; page(): Promise<void> }
type Phase = 'none' | 'search' | 'latest' | 'offline' | 'limit' | 'found' | 'load' | 'ready' | 'failed'
const TEXT = {
  de: {
    search: 'Nach Updates suchen', searching: 'Suche …', latest: 'Du hast die neueste Version.', offline: 'Keine Verbindung zu GitHub. Prüfe das Internet.', new: 'Neue Version', have: 'Du hast', what: 'Was ist neu?', less: 'Zuklappen', update: 'Jetzt aktualisieren', later: 'Später', page: 'Download-Seite öffnen',
    safe: 'Deine Projekte, eigenen Kacheln und Vorlagen bleiben. Vor dem ersten Start der neuen Version werden sie zusätzlich gesichert. Auf der Funke ändert sich nichts.', manual: 'Das Programm kann sich hier nicht selbst ersetzen. Lade die neue Version von der Download-Seite und ersetze die alte. Deine Projekte bleiben.',
    loading: 'Wird geladen', check: 'Wird geprüft …', ready: 'Bereit. Das Programm schliesst sich und startet neu. Unter Windows kann das bis zu einer Minute dauern.', starts: 'Startet neu …', restart: 'Neu starten', done: 'Aktualisiert auf Version', kept: 'Deine Projekte wurden vorher gesichert und sind unverändert.', close: 'Schliessen',
    unsaved: 'Die Projekte sind unverändert. Die zusätzliche Sicherung hat nicht geklappt, vielleicht ist die Festplatte voll.', limit: 'GitHub antwortet gerade nicht. Versuche es später nochmals.', stop: 'Abbrechen',
    damaged: 'Die geladene Datei ist beschädigt. Es wurde nichts geändert.', radio: 'Es wird gerade auf die Funke geladen. Warte, bis das fertig ist.', other: 'Das Update hat nicht geklappt. Es wurde nichts geändert.', again: 'Nochmals versuchen',
  },
  en: {
    search: 'Check for updates', searching: 'Checking …', latest: 'You have the latest version.', offline: 'No connection to GitHub. Check your internet.', new: 'New version', have: 'You have', what: 'What is new?', less: 'Close list', update: 'Update now', later: 'Later', page: 'Open download page',
    safe: 'Your projects, own tiles and templates stay. They are also backed up before the new version starts for the first time. Nothing changes on the radio.', manual: 'The program cannot replace itself here. Download the new version from the download page and replace the old one. Your projects stay.',
    loading: 'Downloading', check: 'Checking the file …', ready: 'Ready. The program closes and starts again. On Windows this can take up to a minute.', starts: 'Restarting …', restart: 'Restart', done: 'Updated to version', kept: 'Your projects were backed up first and are unchanged.', close: 'Close',
    unsaved: 'Your projects are unchanged. The extra backup did not work, the disk may be full.', limit: 'GitHub is not answering right now. Try again later.', stop: 'Cancel',
    damaged: 'The downloaded file is damaged. Nothing was changed.', radio: 'A layout is being loaded onto the radio. Wait until that is finished.', other: 'The update did not work. Nothing was changed.', again: 'Try again',
  },
} as const

/** Text eines Releases in einer Sprache als Zeilen: zuerst Englisch, nach «Deutsch» die deutschen Punkte (Aufbau von CHANGELOG.md) */
export function notes(text: string, language: 'de' | 'en'): string[] {
  const [en, de] = text.replace(/\r/g, '').split(/^\s*(?:\*\*|#+\s*)Deutsch(?:\*\*)?\s*$/m), lines = (s: string) => s.split('\n').map((z) => z.replace(/^\s*[-*]\s+/, '').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim()).filter((z) => z && !/^#/.test(z))
  return lines(language === 'de' && de?.trim() ? de : en)
}

/** Neue Fassung: Hinweis oben, laden, neu starten. Nur im eigenen Programm, in der Suite aktualisiert die Suite. */
@Component({
  selector: 'app-update', changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `:host { display: block; font-family: Roboto, sans-serif; font-size: 15px; color: var(--fs-text-primary); } .box { margin: 16px 20px 0; padding: 14px 16px; border: 1px solid var(--fs-brand); border-left-width: 6px; border-radius: 8px; background: #fff; display: grid; gap: 10px; } .good { border-color: #0E8040; } b { font-size: 17px; } p { margin: 0; line-height: 1.45; } .acts { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } button { font: 500 14px Roboto, sans-serif; padding: 9px 16px; border-radius: 6px; border: 1px solid var(--fs-border); background: #fff; color: var(--fs-brand); cursor: pointer; } .main { background: var(--fs-brand); border-color: var(--fs-brand); color: #fff; } .old { color: var(--fs-text-secondary); font-size: 14px; } ul { margin: 0; padding-left: 20px; line-height: 1.5; } .list { max-height: 40vh; overflow: auto; } .list h4 { margin: 8px 0 4px; } progress { width: 100%; max-width: 480px; height: 12px; accent-color: var(--fs-brand); } .err { color: #DC2626; }`,
  template: `
    @if (before() !== null) { <div class="box good" role="status"><b>{{ t().done }} {{ version() }}</b><p>{{ saved() ? t().kept : t().unsaved }}</p><p class="acts"><button type="button" (click)="before.set(null)">{{ t().close }}</button></p></div> }
    @if (shown() && found(); as f) { <div class="box" role="status">
      <span><b>{{ t().new }}: {{ f.version }}</b><span class="old"> · {{ t().have }} {{ version() }}</span></span>
      @if (list()) { <div class="list">@for (v of f.texte; track v.version) { @if (f.texte.length > 1) { <h4>{{ v.version }}</h4> } <ul>@for (z of lines(v.text); track $index) { <li>{{ z }}</li> }</ul> }</div> }
      @switch (phase()) {
        @case ('load') { <p>{{ part() < 1 ? t().loading + ' ' + percent() + ' %' : t().check }}</p><progress max="1" [value]="part()" [attr.aria-label]="t().loading"></progress> }
        @case ('ready') { <p>{{ t().ready }}</p> }
        @default { <p>{{ f.selbst ? t().safe : t().manual }}</p> }
      }
      @if (fault(); as e) { <p class="err" role="alert">{{ e === 'damaged' || e === 'radio' || e === 'offline' || e === 'limit' ? t()[e] : t().other }}</p> }
      <p class="acts">
        @if (phase() === 'ready') { <button type="button" class="main" [disabled]="going()" (click)="restart()">{{ going() ? t().starts : t().restart }}</button> @if (fault() && fault() !== 'radio') { <button type="button" (click)="page()">{{ t().page }}</button> } }
        @else if (phase() !== 'load') { @if (f.selbst) { <button type="button" class="main" (click)="load()">{{ fault() ? t().again : t().update }}</button> } @if (!f.selbst || fault()) { <button type="button" [class.main]="!f.selbst" (click)="page()">{{ t().page }}</button> } }
        <button type="button" [attr.aria-expanded]="list()" (click)="list.set(!list())">{{ list() ? t().less : t().what }}</button>
        @if (phase() !== 'load') { <button type="button" (click)="shown.set(false)">{{ t().later }}</button> } @else if (part() < 1) { <button type="button" (click)="stop()">{{ t().stop }}</button> }
      </p></div> }`,
})
export class Update {
  readonly language = input.required<string>()
  private readonly port = (globalThis as { luaStudioUpdate?: Port }).luaStudioUpdate ?? null
  protected readonly t = computed(() => TEXT[this.lang()])
  private readonly lang = computed<'de' | 'en'>(() => (this.language() === 'de' ? 'de' : 'en'))
  readonly possible = !!this.port
  readonly version = signal('')
  protected readonly before = signal<string | null>(null)
  protected readonly saved = signal(true)
  protected readonly going = signal(false)
  protected readonly found = signal<Found | null>(null)
  protected readonly shown = signal(false)
  protected readonly list = signal(true)
  protected readonly part = signal(0)
  protected readonly percent = computed(() => Math.floor(this.part() * 100))
  protected readonly phase = signal<Phase>('none')
  protected readonly fault = signal<string | null>(null)
  /** Text neben dem Suchknopf in der Seitenleiste */
  readonly word = computed(() => { const p = this.phase(); return p === 'search' ? this.t().searching : p === 'latest' || p === 'offline' || p === 'limit' ? this.t()[p] : '' })
  readonly button = computed(() => this.t().search)
  constructor() { void this.port?.version().then((v) => { this.version.set(v.version); this.saved.set(v.gesichert); this.before.set(v.vorher) }).catch(() => undefined); void this.search(true) }
  protected lines(text: string): string[] { return notes(text, this.lang()) }
  /** Jemand hat selbst gesucht und erwartet eine Antwort */
  private asked = false
  /** quiet: beim Start; das Ergebnis steht unter der Versionsnummer, nur bei einem Fehler bleibt es still, ausser jemand drückt inzwischen selbst */
  async search(quiet = false): Promise<void> {
    this.asked = !quiet
    if (!this.port || ['search', 'load', 'ready'].includes(this.phase())) { this.shown.set(!!this.found()); return }
    this.phase.set('search'); this.fault.set(null)
    try { const f = await this.port.find(); if (this.phase() !== 'search') return; this.found.set(f); this.shown.set(!!f); this.phase.set(f ? 'found' : 'latest') } catch (e) { if (this.phase() === 'search') this.phase.set(!this.asked ? 'none' : /limit$/.test((e as Error).message) ? 'limit' : 'offline') }
  }
  protected async load(): Promise<void> {
    if (!this.port) return
    this.phase.set('load'); this.part.set(0); this.fault.set(null)
    try { await this.port.fetch((x) => this.part.set(x)); this.phase.set('ready') } catch (e) { this.fail(e) }
  }
  protected async restart(): Promise<void> {
    this.fault.set(null)
    // Wie beim Schliessen des Fensters: wer gerade auf die Funke schreibt, sagt hier nein
    if (!dispatchEvent(new Event('beforeunload', { cancelable: true }))) { this.fault.set('radio'); return }
    this.going.set(true); try { await this.port?.install() } catch (e) { this.going.set(false); this.fail(e, 'ready') } }
  protected stop(): void { void this.port?.stop() }
  protected page(): void { void this.port?.page() }
  private fail(e: unknown, back: Phase = 'failed'): void {
    if (/stopped$/.test((e as Error).message)) { this.phase.set('found'); return }
    this.fault.set(/(damaged|radio|offline|limit)$/.exec((e as Error).message)?.[1] ?? 'other'); this.phase.set(back) }
}
