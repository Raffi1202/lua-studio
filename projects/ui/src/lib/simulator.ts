import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output, signal } from '@angular/core'
import { CdkTrapFocus } from '@angular/cdk/a11y'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe, TranslateService } from '@ngx-translate/core'
import { DISPLAYS, ecuExample, ecuNow, ecuTexts, hasTurbine, crowded, missingStats, fontsOf, phasesOf, forProject, placeOf, sampleOf, alarmRule, cellCount, cellSlots, colorsOf, cylinderCount, drawBars, drawTile, formatValue, forModels, headerOf, partsOf, photoOf, screenLayout, screenOf, simAlarms, simValue, unitText, valueDef, type BarsNow, type EcuNow, type SimAlarm, type Stat, tileHelp } from '@lua-studio/core'
import { LUA_STUDIO_RUNTIME } from './providers'
import { StudioState } from './studio-state'
import { ScreenBars } from './screen-bars'
import { TileView, type LiveValue } from './tile-view'
import { CARD_STYLES } from './styles'

const STEP = 0.25, HISTORY = 120, /** s: so lange steht jede von zwei Meldungen in der Alarmleiste, wie in alarm.lua */ SWITCH = 3
/** Abschaltung in der Alarmleiste, wie in alarm.lua */
const faultText = (reason: string) => `Turbine  ${reason}`

/** Das fertige Lua zum Anschauen: laufende Beispielwerte, blättern, Alarme und Flugphasen, alle Displaygrössen */
@Component({
  selector: 'lb-simulator', imports: [TileView, ScreenBars, TranslatePipe, MatButtonModule, CdkTrapFocus], changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'closed.emit()', '(document:keydown)': 'key($event)' },
  styles: [CARD_STYLES, `
    :host { position: fixed; inset: 0; z-index: 900; overflow: auto; background: rgba(15, 22, 36, .82); display: grid; grid-template-columns: minmax(0, 1fr); place-items: start center; padding: 24px; box-sizing: border-box; }
    .box { background: var(--fs-bg-app, #f4f7fa); border-radius: 10px; padding: 16px; width: min(1000px, 100%); box-sizing: border-box; outline: none; } .top, .bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .top { margin-bottom: 12px; } .top h2 { margin: 0; } .push { margin-left: auto; } .bar { margin-top: 10px; font-size: 14px; }
    .hold { overflow: auto; } .display { position: relative; margin: 0 auto; overflow: hidden; border-radius: 6px; box-shadow: 0 0 0 8px #20262e; margin-block: 8px; } .area { position: absolute; left: 0; right: 0; } .area lb-tile { position: absolute; padding: 3px; box-sizing: border-box; }
    .sel { width: auto; } .hint { margin: 10px 0 0; } .warn { color: var(--fs-warning-fg, #C97700); font-size: 14px; margin: 10px 0 0; } .fine { color: var(--fs-success-fg, #0E8040); font-size: 14px; margin: 10px 0 0; } .chip { padding: 8px 12px; } label { display: flex; align-items: center; gap: 6px; } .chip:disabled { opacity: .45; cursor: default; }`],
  template: `<div class="box" cdkTrapFocus cdkTrapFocusAutoCapture role="dialog" aria-modal="true" [attr.aria-label]="'LuaStudio.Sim.Title' | translate">
    <div class="top"><h2>{{ 'LuaStudio.Sim.Title' | translate }}: {{ project().name }}</h2><button mat-flat-button type="button" class="push" (click)="closed.emit()">{{ 'LuaStudio.Sim.Close' | translate }}</button></div>
    <div class="hold"><div class="display" [style.width]="real() ? layout().w + 'px' : 'calc(100% - 16px)'" [style.aspect-ratio]="layout().w / layout().h" [style.background-color]="colors().background">
      <lb-screen-bars [layout]="layout()" [title]="project().name" [colors]="colors()" [now]="now()" [page]="index() + 1" [live]="live()" />
      <div class="area" [style.top.%]="layout().area.y / layout().h * 100" [style.height.%]="layout().area.h / layout().h * 100">@for (t of page().tiles; track t.id) { @let b = place(layout(), t);
        <lb-tile [attr.data-help]="help(t.value, t.view)" [fonts]="layout().fonts" [value]="t.value" [view]="t.view" [w]="b.w" [h]="b.h" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [color]="t.color" [photo]="photoOf(project(), t)" [whole]="!!t.whole" [crop]="t.crop" [clear]="!!t.clear" [title]="t.title" [aligned]="t" [hideMark]="!!t.hideMark || !!project().hideMarks" [rows]="t.rows" [off]="t.off" [cols]="t.cols" [back]="index() > 0" [live]="live().get(t.value)" [others]="live()"
          [style.left.%]="b.left" [style.top.%]="b.top" [style.width.%]="b.width" [style.height.%]="b.height" /> }</div>
    </div></div>
    <div class="bar"><button type="button" class="chip" data-help="sim:page" [attr.aria-label]="'LuaStudio.Sim.Prev' | translate" [disabled]="project().pages.length < 2" (click)="turn(-1)">◀</button><b>{{ 'LuaStudio.Build.Page' | translate }} {{ index() + 1 }} / {{ project().pages.length }}</b><button type="button" class="chip" data-help="sim:page" [attr.aria-label]="'LuaStudio.Sim.Next' | translate" [disabled]="project().pages.length < 2" (click)="turn(1)">▶</button>
      <button type="button" class="chip" data-help="sim:run" (click)="running.set(!running())">{{ (running() ? 'LuaStudio.Sim.Pause' : 'LuaStudio.Sim.Run') | translate }}</button><button type="button" class="chip" data-help="sim:run" (click)="restart()">{{ 'LuaStudio.Sim.Restart' | translate }}</button>
      @if (screen().phase || values().includes('flightPhase')) { <button type="button" class="chip" data-help="sim:phase" (click)="nextPhase()">{{ 'LuaStudio.Sim.Phase' | translate }}</button> }</div>
    <div class="bar">@if (alarms().length) { <label data-help="sim:alarm">{{ 'LuaStudio.Sim.Alarm' | translate }} <select class="sel" (change)="fire($any($event.target).value)"><option value="">{{ 'LuaStudio.Sim.None' | translate }}</option>@for (a of alarms(); track $index) { <option [value]="$index">{{ name(a) }} · {{ (a.level === 'warn' ? 'LuaStudio.Alarms.More' : 'LuaStudio.Alarms.Alarm') | translate }} {{ limit(a) }}</option> }</select></label> } @else { <span>{{ 'LuaStudio.Sim.NoAlarms' | translate }}</span> }
        @if (kinds(); as k) { <span>{{ 'LuaStudio.Sim.Also' | translate }}: @for (x of k; track x; let last = $last) { {{ 'LuaStudio.' + x | translate }}{{ last ? '' : ', ' }} }</span> }
      <label class="push" data-help="sim:display">{{ 'LuaStudio.Sim.Display' | translate }} <select class="sel" (change)="displayId.set($any($event.target).value)">@for (d of displays(); track d.id) { <option [value]="d.id" [selected]="d.id === display().id">{{ size(d.id) }} · {{ d.radios }}</option> }</select></label>
      <label data-help="sim:real"><input type="checkbox" [checked]="real()" (change)="real.set($any($event.target).checked)" /> {{ 'LuaStudio.Sim.Real' | translate }}</label>@if (ecu()?.text) { <label data-help="sim:voice"><input type="checkbox" [checked]="voice()" (change)="listen($any($event.target).checked)" /> {{ 'LuaStudio.Sim.Voice' | translate }}</label> }</div>
    @if (tiny().length) { <p class="warn" role="status">{{ (tiny().length === 1 ? 'LuaStudio.Sim.TinyOne' : 'LuaStudio.Sim.Tiny') | translate: { count: tiny().length, names: tiny().join(', ') } }}</p> } @else { <p class="fine">{{ 'LuaStudio.Sim.Good' | translate }}</p> }
    @if (example(); as name) { <p class="hint">{{ (project().models.includes('jet') ? 'LuaStudio.Sim.Ecu' : 'LuaStudio.Sim.EcuAuto') | translate: { name } }}</p> }
    <p class="hint">{{ 'LuaStudio.Sim.Hint' | translate }}</p></div>`,
})
export class Simulator {
  protected readonly state = inject(StudioState)
  private readonly translate = inject(TranslateService)
  readonly closed = output<void>()
  protected readonly help = tileHelp
  protected readonly place = placeOf
  protected readonly photoOf = photoOf
  protected readonly project = computed(() => this.state.project()!)
  private readonly turbine = computed(() => hasTurbine(this.project(), this.values()))
  /** Ohne gewählte ECU sind die Statustexte nur ein Beispiel */
  protected readonly example = computed(() => (this.turbine() ? ecuExample(this.project()) : null))
  protected readonly screen = computed(() => screenOf(this.project()))
  protected readonly colors = computed(() => colorsOf(this.project()))
  protected readonly index = signal(Math.max(0, this.state.project()!.pages.findIndex((s) => s.id === this.state.page()?.id)))
  protected readonly page = computed(() => this.project().pages[Math.min(this.index(), this.project().pages.length - 1)])
  protected readonly running = signal(true)
  protected readonly real = signal(false)
  protected readonly phase = signal(0)
  protected readonly trigger = signal<SimAlarm | null>(null)
  protected readonly displayId = signal(DISPLAYS[0].id)
  protected readonly displays = computed(() => DISPLAYS.filter((d) => d[this.screen().size]))
  protected readonly display = computed(() => this.displays().find((d) => d.id === this.displayId()) ?? this.displays()[0])
  protected readonly layout = computed(() => screenLayout(this.screen(), this.display()[this.screen().size], fontsOf(this.display().fonts)))
  protected readonly alarms = computed(() => simAlarms(this.project()))
  protected readonly values = computed(() => [...new Set([...this.project().pages.flatMap((s) => s.tiles.flatMap((t) => [t.value, ...partsOf(this.project(), t.value, t.view)])), ...this.alarms().map((a) => a.value), ...headerOf(this.project()).flatMap((f) => (f ? [f.source] : []))])])
  private time = 0
  /** Zustand der Turbine, null ohne Turbine */
  protected readonly ecu = signal<EcuNow | null>(null)
  protected readonly voice = signal(true)
  private readonly clock = signal(0)
  /** Abschaltung, die gerade in der Leiste steht: vor jeder Warnung, mit einem Alarm im Wechsel. Der Grund bleibt, bis die Turbine wieder startet. */
  private readonly fault = computed(() => { const f = this.ecu()?.fault; return f && (this.trigger()?.level !== 'alarm' || Math.floor(this.clock() / SWITCH) % 2 === 0) ? f : null })
  private readonly sums = new Map<string, { min: number; max: number; sum: number; n: number }>()
  private readonly past = new Map<string, number[]>()
  /** Zeit je Flugphase, wie auf der Funke; nur die erste beginnt beim Beispielwert */
  private readonly phaseTimes = new Map<number, number>()
  protected readonly live = signal<ReadonlyMap<string, LiveValue>>(new Map())

  protected readonly now = computed(() => {
    const a = this.trigger(), l = this.state.language(), v = a && valueDef(a.value), x = a && this.live().get(a.value)?.x
    const alarm = a && v && x !== undefined && x !== null ? { level: a.level, color: this.step()?.color, text: this.message(a, x) } : null, phases = phasesOf(this.project(), l)
    const fault = this.fault(), stopped = fault ? { level: 'alarm' as const, text: faultText(fault.text[l]) } : null
    return { alarm: stopped ?? alarm, phase: phases[this.phase() % phases.length].name }
  })
  private message(a: SimAlarm, x: number): string { const v = forProject(valueDef(a.value)!, this.project()), l = this.state.language(); return `${v.name[l]}  ${formatValue(forModels(v, this.project().models), x, l)} ${v.time ? '' : unitText(v, l)}`.trim() }
  private readonly step = computed(() => { const a = this.trigger(), r = a && alarmRule(this.project(), a.value); return !a || !r ? null : a.level === 'alarm' ? r.alarm : r.warns.find((s) => s.at === a.at) ?? null })
  protected readonly kinds = computed(() => {
    if (this.fault()) return ['Alarms.Sound', 'Alarms.Speech', 'Alarms.Vibration']
    const r = this.step(); if (!r) return null
    const k = [r.sound ? 'Alarms.Sound' : '', r.speech ? 'Alarms.Speech' : '', r.vibration ? 'Alarms.Vibration' : ''].filter(Boolean)
    return k.length ? k : ['Sim.Silent']
  })
  /** Kacheln der Seite, auf denen auf dem gewählten Display nicht alles Platz hat */
  protected readonly tiny = computed(() => {
    const p = this.project(), L = this.layout(), l = this.state.language(), named = (k: string) => this.translate.instant('LuaStudio.' + k) as string
    const drawn = (now: BarsNow) => drawBars(L, { title: p.name, language: l, colors: this.colors(), fields: headerOf(p), models: p.models, equipment: p.equipment, page: this.index() + 1, pages: p.pages.length, phases: phasesOf(p, l), now })
    const small = (now: BarsNow, bar?: { readonly y: number; readonly h: number }) => crowded(drawn(now).filter((i) => i.t === 'text' && (bar ? i.y > bar.y && i.y < bar.y + bar.h : i.y < L.header.h)), L.w, L.h)
    const bars = [...(small({}) ? [named('Header.Title')] : []), ...(this.alarms().some((a) => small({ alarm: { level: a.level, text: this.message(a, a.at) } }, L.alarm)) || (this.turbine() && ecuTexts(p).some((x) => x.group === 4 && small({ alarm: { level: 'alarm', text: faultText(x.text[l]) } }, L.alarm))) ? [named('View.alarm')] : []), ...(L.phase && phasesOf(p, l).some((x) => small({ phase: x.name }, L.phase)) ? [named('View.phase')] : [])]
    return [...bars, ...this.page().tiles.flatMap((t) => { const def = valueDef(t.value), v = def && forProject(def, p), b = placeOf(L, t); if (!v) return []; const look = (x: number) => ({ fonts: L.fonts, value: v, view: t.view, w: b.w, h: b.h, x, models: p.models, language: l, hideTitle: t.hideTitle, title: t.title, stats: t.stats, rows: t.rows, off: t.off, cells: cellCount(p, v.id), slots: cellSlots(p, v.id), cylinders: cylinderCount(p), parts: partsOf(p, v.id, t.view).map((id) => ({ id, x: sampleOf(p, valueDef(id)!) })) })
      // Bei Zuständen zählt jeder Text, sonst der Beispielwert; dazu Min/Max/Ø, die wegfallen
      const texts = v.id === 'turbineState' ? ecuTexts(p) : []
      const long = texts.filter((x) => crowded(drawTile({ ...look(x.group), text: x.text[l] }), b.w, b.h)).map((x) => x.text[l]).sort((x, y) => y.length - x.length)[0]
      if (long) return [`${t.title || v.name[l]} («${long}»)`]
      return (!texts.length && (v.states?.map((s) => s.value) ?? [sampleOf(p, v)]).some((x) => crowded(drawTile(look(x)), b.w, b.h))) || missingStats(look(sampleOf(p, v))).length ? [t.title || v.name[l]] : [] })]
  })

  constructor() {
    this.tick()
    const timer = setInterval(() => { if (this.running()) this.tick() }, STEP * 1000)
    inject(DestroyRef).onDestroy(() => { clearInterval(timer); this.gone = true; this.hush() })
  }
  private tick(): void {
    this.time += STEP; this.clock.set(this.time)
    const p = this.project(), out = new Map<string, LiveValue>(), phase = this.phase() % phasesOf(p, this.state.language()).length, inPhase = (this.phaseTimes.get(phase) ?? 0) + STEP
    this.phaseTimes.set(phase, inPhase)
    const ecu = this.turbine() ? ecuNow(p, this.time) : null; this.ecu.set(ecu)
    if (ecu?.fault && ecu.fault.id !== this.said) { this.said = ecu.fault.id; void this.say(ecu.fault.voice) }
    for (const id of this.values()) {
      const def = valueDef(id); if (!def) continue
      const v = forProject(def, p), x = id === 'flightPhase' ? (this.phase() % v.states!.length) + 1 : id === 'phaseTime' ? simValue(phase ? { ...v, sample: 0 } : v, p, inPhase, this.trigger()) : simValue(v, p, this.time, this.trigger()), s = this.sums.get(id) ?? { min: x, max: x, sum: 0, n: 0 }
      const next = { min: Math.min(s.min, x), max: Math.max(s.max, x), sum: s.sum + x, n: s.n + 1 }, history = [...(this.past.get(id) ?? []), x].slice(-HISTORY)
      this.sums.set(id, next); this.past.set(id, history)
      out.set(id, { x, text: id === 'turbineState' ? ecu?.text?.[this.state.language()] : undefined, history, measured: { min: next.min, max: next.max, avg: next.sum / next.n } satisfies Record<Stat, number> })
    }
    this.live.set(out)
  }
  /** Abschaltung, die schon angesagt ist */
  private said = -1
  private gone = false
  private sound: { readonly audio: HTMLAudioElement; readonly url: string } | null = null
  private readonly runtime = inject(LUA_STUDIO_RUNTIME)
  /** Dieselbe Sprachdatei wie auf der Funke */
  private async say(name: string): Promise<void> {
    if (!this.voice()) return
    try {
      const path = `audio/${this.state.language()}/${name}.wav`, file = (await this.runtime()).find((f) => f.path === path)
      if (!file || this.gone || !this.voice()) return
      const url = URL.createObjectURL(new Blob([file.data as BlobPart], { type: 'audio/wav' })), audio = new Audio(url)
      this.hush(); this.sound = { audio, url }
      await audio.play()
    } catch { /* ohne Tonausgabe bleibt die Leiste */ }
  }
  private hush(): void { if (this.sound) { this.sound.audio.pause(); URL.revokeObjectURL(this.sound.url) } this.sound = null }
  protected listen(on: boolean): void { this.voice.set(on); if (!on) this.hush() }
  /** Auch bei Pause sofort zeigen: ein Schritt weiter */
  protected fire(index: string): void { this.trigger.set(index === '' ? null : this.alarms()[+index]); this.tick() }
  protected nextPhase(): void { this.phase.set(this.phase() + 1); this.tick() }
  protected restart(): void { this.time = 0; this.said = -1; this.hush(); this.sums.clear(); this.past.clear(); this.phaseTimes.clear(); this.phase.set(0); this.tick() }
  protected turn(d: number): void { const n = this.project().pages.length; this.index.set((this.index() + d + n) % n) }
  protected key(e: KeyboardEvent): void {
    if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); this.turn(1) } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); this.turn(-1) }
  }
  protected name(a: SimAlarm): string { const v = valueDef(a.value); return v ? this.state.text(forProject(v, this.project()).name) : a.value }
  protected limit(a: SimAlarm): string { const v = valueDef(a.value), l = this.state.language(); return v ? `${formatValue(forModels(v, this.project().models), a.at, l)}${v.time ? '' : ' ' + unitText(v, l)}` : '' }
  protected size(id: string): string { const s = DISPLAYS.find((d) => d.id === id)?.[this.screen().size]; return s ? `${s[0]} × ${s[1]}` : id }
}
