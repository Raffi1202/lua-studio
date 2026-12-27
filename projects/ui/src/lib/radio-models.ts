import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core'
import { SerialPort, SerialRadio, checkBeforeLoad, choiceFile, choiceOf, choose, matchSensors, modelsOnRadio, newId, readLinked, recognised, setEquipment, type KnownModel, type LinkedModel, type ModelOnRadio, type ModelSensor, type Project, type RadioFile, type RadioModelFile } from '@lua-studio/core'
import { StudioState } from './studio-state'
import { LUA_STUDIO_SERIAL, LUA_STUDIO_STORE } from './providers'
import { RadioState } from './radio-state'
import { logError, logNote } from './report-log'

interface Links { readonly current: string | null; readonly models: Readonly<Record<string, LinkedModel>>; /** «Alle Kacheln zeigen» */ readonly all?: boolean }
export type ReadFault = 'refused' | 'silent' | 'gone' | 'busy' | 'old' | 'noCard' | 'other'

/** Modelle der angeschlossenen Funke mit ihren Sensoren, nur lesend, und welches davon zu welchem Projekt gehört */
@Injectable()
export class RadioModels {
  private readonly state = inject(StudioState)
  private readonly radio = inject(RadioState)
  private readonly serial = inject(LUA_STUDIO_SERIAL, { optional: true })
  private readonly store = inject(LUA_STUDIO_STORE)
  readonly possible = this.radio.canModelFiles || !!this.serial
  /** Zuletzt gelesen; null: noch nichts */
  readonly all = signal<readonly ModelOnRadio[] | null>(null)
  readonly busy = signal<'accept' | 'reading' | null>(null)
  readonly progress = signal(0)
  readonly fault = signal<ReadFault | null>(null)
  /** Steckt eine Funke im Modus «Seriell»? */
  readonly serialHere = signal(false)
  readonly switching = signal(false)
  /** Was von selbst in die Ausrüstung kam */
  readonly filled = signal<{ readonly project: string; readonly ids: readonly string[] } | null>(null)
  private readonly links = signal<Readonly<Record<string, Links>>>({})
  private loaded = false
  readonly model = computed<LinkedModel | null>(() => { const l = this.links()[this.state.openId() ?? '']; return (l?.current && l.models[l.current]) || null })
  readonly choice = computed(() => { const m = this.model(); return m ? choiceOf(m) : {} })
  readonly sensors = computed<readonly ModelSensor[] | null>(() => this.model()?.sensors ?? null)
  readonly matches = computed(() => { const p = this.state.project(), s = this.sensors(); return p && s ? matchSensors(p, s, this.choice()) : [] })
  /** Felder, für die eine Kachel einen Sensor braucht, dieses Modell aber keinen hat */
  readonly missing = computed(() => this.matches().filter((m) => m.wanted && !m.sensor && !m.covered && !(m.byHand)))
  private watchers = 0
  private timer?: ReturnType<typeof setTimeout>
  private lastPlace: string | null = null
  constructor() {
    void this.start()
    effect(() => {
      const place = this.radio.place()
      if (!place) { if (this.lastPlace) this.lastPlace = null; return }
      if (this.watching() && place !== this.lastPlace) { this.lastPlace = place; untracked(() => void this.readDrive(place)) }
    })
    inject(DestroyRef).onDestroy(() => { clearTimeout(this.timer); this.watchers = 0 })
  }
  private async start(): Promise<void> {
    try {
      const all = JSON.parse((await this.store.loadModels?.()) ?? '{}') as Record<string, Partial<Links> | null>, out: Record<string, Links> = {}
      for (const [id, l] of Object.entries(all)) { const models = Object.fromEntries(Object.values(l?.models ?? {}).flatMap((m) => { const r = readLinked(m); return r ? [[r.key, r]] : [] })); if (Object.keys(models).length) out[id] = { current: l?.current && models[l.current] ? l.current : null, models, ...(l?.all === true ? { all: true } : {}) } }
      this.links.update((now) => ({ ...out, ...now })); this.loaded = true
    } catch (e) { logError(e, 'Ablage, Modelle der Funke') /* unlesbar: nicht überschreiben */ }
  }
  private put(id: string, l: Links): void {
    const known = new Set(this.state.projects().map((p) => p.id)); this.links.update((all) => ({ ...Object.fromEntries(Object.entries(all).filter(([k]) => known.has(k))), [id]: l }))
    if (this.loaded) this.store.saveModels?.(JSON.stringify(this.links())).catch((e: unknown) => logError(e, 'Ablage, Modelle der Funke'))
  }
  private readonly watching = signal(false)
  private shown = 0
  /** Solange ein Bereich die Modelle zeigt; die Rückgabe beendet es wieder. `read`: Modelle vom Laufwerk gleich lesen, sonst nur nach einer Funke im Modus «Seriell» schauen */
  watch(read = true): () => void {
    const stop = this.radio.watch(); if (++this.watchers === 1) void this.look(); if (read && ++this.shown === 1) this.watching.set(true)
    return () => { stop(); if (read && --this.shown === 0) this.watching.set(false); if (--this.watchers === 0) clearTimeout(this.timer) }
  }
  private async look(): Promise<void> {
    clearTimeout(this.timer); if (this.serial) { const here = await this.serial.present().catch(() => false); if (here && !this.serialHere()) this.radio.plugged(); this.serialHere.set(here) }
    if (this.watchers) this.timer = setTimeout(() => void this.look(), 2000)
  }
  private async readDrive(place: string): Promise<void> {
    if (this.busy()) return
    this.busy.set('reading'); this.progress.set(0); this.fault.set(null)
    try { const files = await this.radio.modelFiles((n) => this.progress.set(Math.round(n * 100))); if (place === this.radio.place()) { if (files) this.take(files); else this.fault.set('other') } } finally { this.busy.set(null) }
    // Während des Lesens kam das andere Laufwerk oder eine andere Funke: das Gelesene gilt nicht, nochmals von dort
    const now = this.radio.place(); if (now && now !== place) { this.lastPlace = now; await this.readDrive(now) }
  }
  /** Auf Knopfdruck: vom Laufwerk oder über «Seriell». Dort fragt die Funke zuerst auf ihrem Bildschirm. */
  async read(): Promise<void> {
    if (this.busy()) return
    const place = this.radio.place(); if (place) return this.readDrive(place)
    if (await this.connect()) { const now = this.radio.place(); if (now && now !== this.lastPlace) { this.lastPlace = now; await this.readDrive(now) } }
  }
  /** Funke im Modus «Seriell» verbinden; sie fragt zuerst auf ihrem Bildschirm. Danach gilt sie wie ein Laufwerk als angeschlossen. */
  async connect(): Promise<boolean> {
    if (this.radio.ready()) return true
    if (!this.serial || this.busy() || this.switching()) return false
    this.busy.set('accept'); this.fault.set(null); this.progress.set(0); let c: SerialRadio | null = null
    try {
      c = new SerialRadio(await this.serial.open()); await c.connect(); logNote(`Funke seriell: ${c.board} ${c.firmware}`)
      const port = await SerialPort.on(c), problem = (await port.find())[0]?.problem; if (problem) throw new Error(problem)
      this.busy.set(null); await this.radio.join(port); return this.radio.ready()
    } catch (e) {
      const m = e instanceof Error ? e.message : ''; logNote(`Funke seriell: ${m}`); c?.close()
      this.fault.set((['refused', 'silent', 'gone', 'busy', 'old', 'noCard'].includes(m) ? m : 'other') as ReadFault); return false
    } finally { this.busy.set(null) }
  }
  /** Von «Seriell» auf das Laufwerk umschalten, wenn es über «Seriell» nicht geht */
  async toDrive(): Promise<boolean> {
    if (!this.serial || this.busy() || this.switching()) return false
    this.fault.set(null); this.switching.set(true)
    try {
      if (!(await this.serial.toDrive())) return false
      // Die Laufwerke kommen erst nach ein paar Sekunden
      for (let i = 0; i < 50 && !this.radio.ready(); i++) await new Promise((r) => setTimeout(r, 500))
      return this.radio.ready()
    } finally { this.switching.set(false) }
  }
  private take(files: readonly RadioModelFile[]): void {
    const all = modelsOnRadio(files); this.all.set(all); logNote(`Funke: ${all.length} Modelle, ${all.filter((m) => !m.sensors).length} nicht lesbar`)
    // Schon verbundene Modelle nachführen. Der Name muss stimmen: «model01» gibt es auf jeder Funke.
    for (const [id, l] of Object.entries(this.links())) {
      let models = l.models
      for (const m of all) { const old = models[m.key]; if (old && m.sensors && old.name === m.name && old.path === m.path) models = { ...models, [m.key]: { ...old, sensors: m.sensors, unknown: m.unknown, at: Date.now() } } }
      if (models !== l.models) this.put(id, { ...l, models })
    }
  }
  /** Nach dem Pfad: «Extra 330» und «Extra_330» haben denselben Schlüssel */
  pick(path: string | null): void {
    const id = this.state.openId(); if (!id) return
    const l = this.links()[id] ?? { current: null, models: {} }, m = this.all()?.find((x) => x.path === path), key = m?.key ?? Object.values(l.models).find((x) => x.path === path)?.key, old = key ? l.models[key] : undefined
    if (!key) { this.put(id, { ...l, current: null }); return }
    if (!m?.sensors) { if (old) this.put(id, { ...l, current: key }); return }
    // Anderes Modell unter demselben Dateinamen: seine Wahl gilt nicht weiter
    const same = old && old.name === m.name && old.path === m.path, next: LinkedModel = { key, path: m.path, name: m.name, sensors: m.sensors, unknown: m.unknown, at: Date.now(), stamp: same ? old.stamp : newId('w'), choice: same ? old.choice : {} }
    this.put(id, { ...l, current: key, models: { ...l.models, [key]: next } }); this.fill()
  }
  choose(field: string, to: string): void { const id = this.state.openId(), l = this.links()[id ?? ''], m = this.model(); if (id && l && m) { const n = choose(m, field, to); if (n !== m) this.put(id, { ...l, models: { ...l.models, [m.key]: n } }) } }
  /** Offene Fragen zur Ausrüstung beantworten, soweit die Sensoren sie sicher beantworten */
  fill(): void {
    const p = this.state.project(), s = this.sensors(); if (!p || !s) return
    const r = recognised(p, s); if (!r.length) return
    this.state.change((q) => r.reduce((x, a) => setEquipment(x, a.id, a.value), q)); this.filled.set({ project: p.id, ids: [...(this.filled()?.project === p.id ? this.filled()!.ids : []), ...r.map((a) => a.id)] })
  }
  /** Dateien mit der Wahl der Sensoren, die mit dem Projekt auf die Funke kommen */
  files(p: Pick<Project, 'id'>): readonly RadioFile[] { return Object.values(this.links()[p.id]?.models ?? {}).flatMap((m) => choiceFile(p, m) ?? []) }
  /** Stand der Wahl, damit nach einer Änderung «nochmals laden» erscheint */
  mark(p: Pick<Project, 'id'>): string { return Object.values(this.links()[p.id]?.models ?? {}).map((m) => m.stamp + JSON.stringify(m.choice)).join() }
  /** Bibliothek nur mit dem, was dieses Modell messen kann. Ohne Modell oder ohne Sensoren alles. */
  readonly everything = computed(() => this.links()[this.state.openId() ?? '']?.all === true)
  readonly filters = computed(() => !!this.sensors()?.length && !this.everything())
  showAll(on: boolean): void { const id = this.state.openId(), l = this.links()[id ?? '']; if (id && l) { const { all: _, ...rest } = l; this.put(id, on ? { ...rest, all: true } : rest) } }
  known(id: string): KnownModel | null { const m = this.of(id); return m ? { sensors: m.sensors, choice: choiceOf(m) } : null }
  /** Fehlt etwas, ohne das die Anzeige falsch wäre? Dann erst nach der Antwort laden */
  blocked(p: Project): boolean { return checkBeforeLoad(p, this.known(p.id)).some((i) => i.block) }
  /** Modell und Sensoren eines Projekts, auch wenn es nicht offen ist */
  of(id: string): LinkedModel | null { const l = this.links()[id]; return (l?.current && l.models[l.current]) || null }
}
