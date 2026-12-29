import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core'
import { RADIO_FOLDER, SerialPort, installOnRadio, interruptedOnRadio, layoutId, luaChanges, luaOnRadio, projectFile, radioLayouts, radioProject, removeFromRadio, unknownOnRadio, updateLua, type Project, type RadioFault, type RadioFile, type RadioInfo, type RadioLayout, type RadioLua, type RadioModel, type RadioModelFile, type RadioPort } from '@lua-studio/core'
import { LUA_STUDIO_RADIO, LUA_STUDIO_RUNTIME, LUA_STUDIO_SERIAL } from './providers'
import { logError, logNote } from './report-log'

export interface OnRadio extends RadioLayout { /** Projekt aus der Datei auf der Funke, sobald gelesen */ readonly project: Project | null; /** Teile, die diese Fassung nicht kennt */ readonly dropped: number; /** Projektdatei liegt dabei, lässt sich hier aber nicht lesen */ readonly unread: boolean }
type Work = 'load' | 'remove' | 'eject' | 'update'
/** Was angezeigt wird; «cutRemove» bleibt stehen, auch wenn die Funke wieder da ist */
type Shown = Exclude<RadioFault, 'verify' | 'cut'> | 'cutRemove' | 'locked'
/** So lange darf eine Funke nach dem Einstecken brauchen, bis alle Laufwerke da sind */
const MOUNT_MS = 12_000
const ASK = new Error('unread')
const PLAIN: readonly string[] = ['full', 'denied']

/** Angeschlossene Funke mit ihren Layouts. Gefragt wird nur, solange eine Seite sie zeigt. */
@Injectable()
export class RadioState {
  private readonly drive = inject(LUA_STUDIO_RADIO, { optional: true })
  /** Verbindung im USB-Modus «Seriell», solange sie steht */
  private readonly wired = signal<SerialPort | null>(null)
  /** Laufwerk und «Seriell» hinter einem Anschluss: Die Funke kann nur eines aufs Mal */
  readonly port: RadioPort | null = this.drive || inject(LUA_STUDIO_SERIAL, { optional: true }) ? this.both() : null
  private readonly runtime = inject(LUA_STUDIO_RUNTIME)
  private both(): RadioPort {
    const drive = this.drive, at = (id: string): RadioPort => { const w = this.wired(); if (w && w.id === id && !w.closed) return w; if (!drive) throw new Error('gone'); return drive }
    return {
      find: async () => {
        const w = this.wired(), there = (await drive?.find().catch((e: unknown) => { if (w) return []; throw e })) ?? []; if (!w) return there
        if (w.closed) { this.wired.set(null); return there }
        return [...await w.find(), ...there.filter((r) => r.id && r.id !== w.id)]
      },
      list: async (id, folder) => at(id).list(id, folder), read: async (id, path) => at(id).read(id, path), write: async (id, files, progress) => at(id).write(id, files, progress), remove: async (id, paths) => at(id).remove(id, paths),
      diagnose: async (id) => { const p = at(id); if (!p.diagnose) throw new Error('other'); return p.diagnose(id) }, models: async (id) => at(id).models?.(id) ?? [], modelFiles: async (id, progress) => at(id).modelFiles?.(id, progress) ?? [], eject: async (id) => at(id).eject(id),
    }
  }
  /** Eben verbundene Funke im Modus «Seriell» gleich zeigen */
  async join(p: SerialPort): Promise<void> { this.wired()?.close(); this.wired.set(p); this.chosen.set(p.id); await this.look() }
  /** Nach dem Trennen neu eingesteckt: die Meldung «getrennt» gilt nicht mehr */
  plugged(): void { this.ejected.set(false) }
  /** Über «Seriell» schreibt dieses Fenster selbst: es schliesst erst, wenn das fertig ist. Ging es schief, bleibt es offen und sagt es. */
  private leaving = false
  constructor() {
    const hold = (e: BeforeUnloadEvent): void => { const b = this.busy(); if (b && b !== 'eject' && (this.wired() || !e.isTrusted)) { e.preventDefault(); if (e.isTrusted) this.leaving = true } } // nur gefragt (Update): das Fenster bleibt danach offen
    addEventListener('beforeunload', hold); inject(DestroyRef).onDestroy(() => { removeEventListener('beforeunload', hold); this.wired()?.close() })
  }
  /** Kann die Anwendung überhaupt mit einer Funke sprechen? */
  readonly possible = !!this.port
  readonly radios = signal<readonly RadioInfo[]>([])
  private readonly chosen = signal<string | null>(null)
  /** Bei zwei Funken muss man wählen. Ist die gewählte weg, gilt nicht einfach die andere. */
  readonly radio = computed<RadioInfo | null>(() => { const l = this.radios(), c = this.chosen(); return l.find((r) => r.id === c) ?? (l.length === 1 && c === null ? l[0] : null) })
  readonly ready = computed(() => { const r = this.radio(); return !!r && !r.problem })
  /** Funke und Laufwerk, von dem gelesen wird: Kommt RADIO erst nach der SD-Karte, wechselt nur das Laufwerk */
  readonly place = computed(() => { const r = this.radio(); return r && !r.problem ? `${r.id} ${r.drive ?? ''}` : null })
  readonly layouts = signal<readonly OnRadio[] | null>(null)
  readonly busy = signal<Work | null>(null)
  /** Wie weit das Laden oder Aktualisieren ist, in Prozent; geht nie zurück */
  readonly progress = signal(0)
  private step(part: number): void { this.progress.update((n) => Math.max(n, Math.floor(part * 100))) }
  /** Fehler beim Laden, Löschen oder Trennen */
  readonly fault = signal<Shown | null>(null)
  /** Fehler beim Lesen der Liste */
  readonly readFault = signal<Shown | null>(null)
  /** Zuletzt geladener Stand, als Text der Projektdatei samt Wahl der Sensoren */
  readonly loaded = signal<string | null>(null)
  /** Projekt, dem das letzte Laden galt, und ob dabei ein fremder Stand der Funke aufgehoben wurde */
  readonly target = signal<string | null>(null)
  readonly kept = signal(false)
  /** Auf der Funke liegt ein Stand dieses Projekts, der sich nicht lesen lässt: erst nach Rückfrage überschreiben */
  readonly unread = signal<string | null>(null)
  /** Je Funke die Layouts, deren Laden unterbrochen wurde. Gilt, bis sie nochmals geladen oder gelöscht sind. */
  private readonly cuts = signal<ReadonlyMap<string, ReadonlySet<string>>>(new Map())
  readonly cut = computed<ReadonlySet<string>>(() => { const r = this.radio(), m = this.cuts(); return r ? m.get(r.id) ?? new Set() : new Set([...m.values()].flatMap((s) => [...s])) })
  private setCut(radio: string, f: (s: Set<string>) => void): void { const s = new Set(this.cuts().get(radio)); f(s); this.cuts.set(new Map(this.cuts()).set(radio, s)) }
  isCut(p: Pick<Project, 'id'>): boolean { return this.cut().has(layoutId(p)) || (this.target() === p.id && this.cut().has('')) }
  /** Das Lua auf der Funke, verglichen mit dem dieses Programms */
  readonly lua = signal<RadioLua | null>(null)
  /** Lua auf der Funke eben aktualisiert */
  readonly updated = signal(false)
  /** Was sich mit dem neuen Lua ändert, nur zu den Modellarten auf dieser Funke; bleibt nach dem Aktualisieren stehen */
  readonly changes = signal<ReturnType<typeof luaChanges> | null>(null)
  /** Das gemeinsame Lua ist nur halb ausgetauscht */
  readonly luaCut = computed(() => this.cut().has(''))
  /** Letzter Fehler galt dem Aktualisieren */
  readonly updating = signal(false)
  readonly ejected = signal(false)
  /** Funke steckt, ihre Laufwerke sind aber noch nicht alle bereit */
  readonly waiting = signal(false)
  private since = 0
  /** Trennen ging nicht von selbst */
  readonly byHand = signal(false)
  private watchers = 0
  private timer?: ReturnType<typeof setTimeout>
  private shown: string | null = null
  private round = 0
  private last: string | null = null
  /** Hat das Laden schon etwas geschrieben? */
  private writing = false

  /** Beginnt zu fragen; die Rückgabe beendet es wieder */
  watch(): () => void {
    if (!this.port) return () => undefined
    if (++this.watchers === 1) { this.shown = null; void this.look() }
    return () => { if (--this.watchers === 0) { clearTimeout(this.timer); this.round++ } }
  }
  choose(id: string): void { if (this.busy()) return; this.chosen.set(id); this.fault.set(null); void this.sync() }
  private async look(): Promise<void> {
    clearTimeout(this.timer)
    if (!this.busy()) {
      const all = await this.port!.find().catch(() => null)
      if (all && !this.busy()) {
        // Nach dem Einstecken kommt die SD-Karte ein paar Sekunden nach dem internen Speicher: so lange keinen Fehler melden
        const late = all.some((r) => r.problem === 'noCard' || r.problem === 'denied'); if (!late) this.since = 0; else this.since ||= Date.now()
        const wait = late && Date.now() - this.since < MOUNT_MS, found = wait ? all.filter((r) => !r.problem) : all; this.waiting.set(wait)
        if (JSON.stringify(found) !== JSON.stringify(this.radios())) { this.radios.set(found); logNote(`Funke: ${found.map((r) => [r.name || '?', r.drive, r.problem].filter(Boolean).join(' ')).join(' | ') || 'keine'}`) }
        if (found.length) this.ejected.set(false); else { this.byHand.set(false); this.chosen.set(null) }
        void this.sync()
      }
    }
    clearTimeout(this.timer)
    if (this.watchers) this.timer = setTimeout(() => void this.look(), 2000)
  }
  /** Andere Funke oder anderes Laufwerk als zuletzt gezeigt: Liste neu lesen */
  private async sync(): Promise<void> {
    const id = this.ready() ? this.radio()!.id : null, place = this.place()
    // Meldungen gelten, solange dieselbe Funke steckt; neu angesteckt sind alte Fehler erledigt
    if (place !== this.last) { this.last = place; this.changes.set(null); this.loaded.set(null); this.updated.set(false); this.unread.set(null); if (id && this.fault() !== 'cutRemove') this.fault.set(null) }
    if (place === this.shown) return
    this.shown = place; this.round++; this.layouts.set(null); this.lua.set(null); this.readFault.set(null)
    if (id) await this.read(id)
  }
  /** `fresh`: dieses Layout wurde eben geladen, sein Projekt neu lesen */
  private async read(id: string, fresh?: string): Promise<void> {
    const round = ++this.round, before = new Map((this.layouts() ?? []).filter((l) => l.id !== fresh).map((l) => [l.id + l.mark, l]))
    try {
      const list = await radioLayouts(this.port!, id); if (round !== this.round) return
      const known = (l: RadioLayout) => before.get(l.id + l.mark)
      this.layouts.set(list.map((l) => known(l) ?? { ...l, project: null, dropped: 0, unread: l.file && !l.editable })); this.readFault.set(null)
      const cut = await interruptedOnRadio(this.port!, id); if (round !== this.round) return
      // Was auf der Karte liegt, gilt: ohne Reste ist nichts gemischt
      this.setCut(id, (s) => { s.clear(); cut.forEach((x) => s.add(x)) })
      const lua = await luaOnRadio(this.port!, id, await this.runtime()).catch((e: unknown) => { if (this.text(e) === 'gone') throw e; return null }); if (round !== this.round) return
      this.lua.set(lua); if (lua?.state === 'old') this.changes.set(luaChanges(lua.version, lua.mine, null))
      for (const l of list) if (l.editable && !known(l)?.project) {
        const r = await radioProject(this.port!, id, l); if (round !== this.round) return
        this.layouts.update((all) => (all ?? []).map((x) => (x.id === l.id ? { ...x, project: r?.project ?? null, dropped: r?.dropped ?? 0, editable: !!r, unread: !r } : x)))
      }
      // Von einem Layout ohne Projekt ist die Modellart nicht bekannt: dann gilt alles
      const all = this.layouts() ?? [], typed = all.length > 0 && all.every((l) => l.project)
      if (lua?.state === 'old') this.changes.set(luaChanges(lua.version, lua.mine, typed ? [...new Set(all.flatMap((l) => l.project!.models))] : null))
    } catch (e) { if (round === this.round) { this.shown = null; const m = this.text(e); this.readFault.set(m === 'gone' || PLAIN.includes(m) ? (m as Shown) : 'other') } }
  }
  readonly canModels = !!this.port?.models
  readonly canModelFiles = !!this.port?.modelFiles
  /** Modelldateien von Ethos, nur lesend; null: keine Funke bereit oder nicht lesbar */
  async modelFiles(progress?: (part: number) => void): Promise<readonly RadioModelFile[] | null> { const r = this.radio(); return r && this.ready() ? this.port!.modelFiles!(r.id, progress).catch((e: unknown) => { this.text(e); return null }) : null }
  /** Modelle auf der Funke mit ihren Flugphasen, nur lesend; null: keine Funke bereit oder nicht lesbar */
  async models(): Promise<readonly RadioModel[] | null> { const r = this.radio(); return r && this.ready() ? this.port!.models!(r.id).catch((e: unknown) => { this.text(e); return null }) : null }
  private text(e: unknown): string { const m = e instanceof Error ? e.message : ''; if (m !== 'gone' && m !== 'cut' && !PLAIN.includes(m)) logError(e, 'Funke'); return m }
  private async run(work: Work, f: (id: string) => Promise<void>): Promise<boolean> {
    const r = this.radio(); if (!this.ready() || !r || this.busy()) return false
    this.busy.set(work); this.fault.set(null); this.byHand.set(false); this.progress.set(0); this.loaded.set(null); this.updated.set(false); this.updating.set(work === 'update'); this.target.set(null); this.kept.set(false); this.unread.set(null); this.writing = false; this.round++
    let good = false; try { await f(r.id); good = true; logNote(`Funke, ${work}: gut`); return true } catch (e) {
      const id = this.target(); if (e === ASK) { this.unread.set(id); return false }
      const m = this.text(e), broke = m === 'gone' || m === 'cut'; logNote(`Funke, ${work}: ${m || 'other'}${this.writing ? ', beim Schreiben' : ''}`)
      if (broke && work === 'update' && this.writing) this.setCut(r.id, (s) => s.add(''))
      else if (broke && work === 'load' && id && this.writing) this.setCut(r.id, (s) => s.add(layoutId({ id })))
      else this.fault.set(m === 'denied' && work !== 'eject' ? 'locked' : PLAIN.includes(m) ? (m as Shown) : broke && work === 'remove' ? 'cutRemove' : m === 'gone' && (work === 'load' || work === 'update') ? 'gone' : 'other')
      return false
    } finally { this.busy.set(null); if (this.leaving) { this.leaving = false; if (good) close() } }
  }
  /**
   * Projekt laden. Liegt auf der Funke ein Stand, den dieser PC nicht kennt, bekommt ihn `keep`, bevor er überschrieben wird.
   * Lässt er sich nicht lesen, wird mit `unread` zuerst gefragt; `sure` ist die Antwort darauf. `begun` läuft, bevor das erste Mal geschrieben wird. Rückgabe: ist es drauf?
   */
  async load(project: Project, files: () => Promise<readonly RadioFile[]>, keep: (other: Project) => Promise<void>, begun: () => void, mark = projectFile(project)): Promise<boolean> {
    let id = '', replaced = false; const sure = this.unread() === project.id
    const ok = await this.run('load', async (radio) => {
      this.target.set(project.id); let data = await files(); const other = await unknownOnRadio(this.port!, radio, project); if (other === 'unread') { if (!sure) throw ASK } else if (other) { await keep(other); this.kept.set(true) }
      // Ein neueres Lua auf der Funke bleibt, es zeigt auch dieses Layout
      const lua = await luaOnRadio(this.port!, radio, await this.runtime()); replaced = lua?.state === 'old'
      if (!this.luaCut() && lua?.state === 'newer') data = data.filter((f) => f.path.startsWith(`${RADIO_FOLDER}/layouts/`) || f.path.startsWith(`${RADIO_FOLDER}/wahl/`))
      await installOnRadio(this.port!, radio, project, data, (n, writing) => { if (writing && !this.writing) { this.writing = true; begun() } this.step(n) }); id = radio
    })
    if (ok) { this.loaded.set(mark); this.setCut(id, (s) => { s.delete(''); s.delete(layoutId(project)) }); this.updated.set(replaced) }
    if (this.ready()) await this.read(this.radio()!.id, id ? layoutId(project) : undefined)
    return ok
  }
  /** Nur das Lua auf der Funke ersetzen; Layouts, Einstellungen, Sensoren und Flüge bleiben */
  async update(): Promise<void> {
    let id = ''
    const ok = await this.run('update', async (radio) => { await updateLua(this.port!, radio, await this.runtime(), (n, writing) => { this.writing ||= writing; this.step(n) }); id = radio })
    if (ok) { this.setCut(id, (s) => s.delete('')); this.updated.set(true) }
    if (this.ready()) await this.read(this.radio()!.id)
  }
  async remove(id: string): Promise<void> {
    await this.run('remove', async (radio) => { await removeFromRadio(this.port!, radio, id); this.setCut(radio, (s) => s.delete(id)) })
    if (this.ready()) await this.read(this.radio()!.id)
  }
  async eject(): Promise<void> {
    let clean = false
    if (await this.run('eject', async (id) => { clean = await this.port!.eject(id) })) { if (clean) { this.radios.set([]); this.chosen.set(null); this.ejected.set(true); await this.sync() } else this.byHand.set(true) }
  }
}
