import { Injectable, computed, effect, inject, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslateService } from '@ngx-translate/core'
import { map, startWith } from 'rxjs'
import { NAME_MAX, changedContent, copyProject, keepOther, projectMark, heaviestPage, newId, newProject, pageLoad, readOwnTemplates, readOwnTiles, readProject, replaceProject, screenLayout, screenOf, undoTo, type Language, type LocalText, type OwnTemplate, type OwnTile, type Project } from '@lua-studio/core'
import { LUA_STUDIO_STORE } from './providers'
import { logError, logNote } from './report-log'

export const STEPS = ['model', 'equipment', 'template', 'build', 'alarms', 'radio'] as const
export type Step = (typeof STEPS)[number]
interface Place { readonly step: Step; readonly page: string | null }

/** So viele Schritte lassen sich zurücknehmen */
const UNDO_MAX = 50
/** Stellen, an denen sich zwei Stände unterscheiden; null, wenn etwas dazukam oder wegfiel */
function changedAt(a: unknown, b: unknown, path: string): string | null {
  if (a === b) return ''
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || path.endsWith('.crop')) return path + ';'
  if (Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== (b as unknown[]).length)) return null
  let out = ''
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = changedAt((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`); if (x === null) return null; out += x }
  return out
}

/** Zustand der Seite: offenes Projekt, Schritt, Auswahl. Speichert jede Änderung nach kurzer Pause. */
@Injectable()
export class StudioState {
  private readonly store = inject(LUA_STUDIO_STORE)
  private readonly translate = inject(TranslateService)
  readonly language = toSignal(this.translate.onLangChange.pipe(map((e) => e.lang), startWith(this.translate.getCurrentLang()), map((l): Language => (String(l ?? 'en').toLowerCase().startsWith('de') ? 'de' : 'en'))), { requireSync: true })

  readonly projects = signal<readonly Project[]>([])
  readonly openId = signal<string | null>(null)
  readonly step = signal<Step>('model')
  /** «Auf die Funke laden» oben gedrückt: Schritt 6 lädt, sobald er da ist (radio-load.ts) */
  readonly loadWish = signal(false)
  readonly pageId = signal<string | null>(null)
  readonly tileId = signal<string | null>(null)
  /** Welche Flugphase der Editor in der Leiste zeigt: die zuletzt bearbeitete */
  readonly phaseShown = signal(1)
  readonly saveError = signal(false)
  /** Die Ablage liess sich beim Start nicht lesen: Die Projekte sind noch da, werden aber nicht gezeigt */
  readonly storeError = signal(false)
  /** Text und Projekt im Fehlerbericht: bleiben, auch wenn die Hilfe zwischendurch zu ist */
  readonly reportSaid = signal('')
  readonly reportProject = signal<string | null>(null)
  readonly dropped = signal(0)
  readonly unreadable = signal(0)
  /** Unlesbare Einträge der Ablage: Kennung und Text */
  private readonly unread = new Map<string, string>()

  /** Eigene Kacheln für alle Projekte; null, wenn die Ablage das nicht kann */
  readonly ownTiles = signal<readonly OwnTile[] | null>(null)
  /** Eigene Kacheln, die sich nicht lesen lassen; sie bleiben unverändert gespeichert */
  readonly ownUnread = signal(0)
  private ownRest: readonly unknown[] = []
  /** Speichert zuerst; schlägt das fehl, bleibt die Liste wie sie war */
  async setOwnTiles(list: readonly OwnTile[]): Promise<boolean> { try { await this.store.saveTiles!(JSON.stringify([...list, ...this.ownRest])); this.ownTiles.set(list); return true } catch (e) { logError(e, 'Ablage, eigene Kacheln'); return false } }

  /** Eigene Vorlagen; null, wenn die Ablage das nicht kann oder die Liste nicht lesbar ist */
  readonly ownTemplates = signal<readonly OwnTemplate[] | null>(null)
  readonly templatesUnread = signal(0)
  private templateRest: readonly unknown[] = []
  async setOwnTemplates(list: readonly OwnTemplate[]): Promise<boolean> { try { await this.store.saveTemplates!(JSON.stringify([...list, ...this.templateRest])); this.ownTemplates.set(list); return true } catch (e) { logError(e, 'Ablage, eigene Vorlagen'); return false } }

  readonly project = computed(() => this.projects().find((p) => p.id === this.openId()) ?? null)
  readonly page = computed(() => { const p = this.project(); return p ? p.pages.find((s) => s.id === this.pageId()) ?? p.pages[0] : null })
  readonly tile = computed(() => this.page()?.tiles.find((t) => t.id === this.tileId()) ?? null)
  readonly load = computed(() => { const s = this.page(); return s ? pageLoad(s, screenOf(this.project())) : null })
  readonly layout = computed(() => screenLayout(screenOf(this.project())))
  readonly heaviest = computed(() => { const p = this.project(); return p ? heaviestPage(p) : null })

  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>()

  private places: Record<string, Place> = {}
  private session = ''
  private readonly ready = signal(false)
  /** Die Anleitung wird einmal angeboten, solange es noch kein Projekt gibt */
  readonly guideSeen = signal(false)
  readonly offerGuide = computed(() => this.ready() && !this.storeError() && !this.projects().length && !this.unreadable() && !this.guideSeen())
  constructor() {
    effect(() => {
      const id = this.openId(), place = { step: this.step(), page: this.pageId() }
      if (!this.ready() || this.storeError()) return // sonst ginge verloren, wo zuletzt gearbeitet wurde
      if (id) this.places = { ...this.places, [id]: place }
      const known = new Set(this.projects().map((p) => p.id)), text = JSON.stringify({ project: id, places: Object.fromEntries(Object.entries(this.places).filter(([k]) => known.has(k))), ...(this.guideSeen() || known.size ? { guide: true } : {}) })
      if (text !== this.session) this.store.saveSession?.((this.session = text)).catch(() => undefined)
    })
  }

  text(t: LocalText): string { return t[this.language()] }

  async start(): Promise<void> {
    try {
      const list = await this.store.list()
      let dropped = 0
      const projects = list.flatMap((e) => { try { const r = readProject(JSON.parse(e.text)); if (r) { dropped += r.dropped; return [{ ...r.project, id: e.id }] } logNote(`Ablage, Projekt ${e.id}: kein gültiges Projekt`) } catch (x) { logError(x, `Ablage, Projekt ${e.id}`) /* unlesbar: bleibt in der Ablage unberührt */ } return [] })
      // Schon angelegt, während die Ablage noch las: bleibt
      this.projects.update((l) => [...l, ...projects.filter((p) => !l.some((x) => x.id === p.id))])
      this.dropped.set(dropped)
      this.unreadable.set(list.length - projects.length)
      for (const e of list) if (!projects.some((p) => p.id === e.id)) this.unread.set(e.id, e.text)
    } catch (e) { logError(e, 'Ablage, Liste'); this.storeError.set(true) }
    if (this.projects().length || this.unreadable()) logNote(`Start: ${this.projects().length} Projekte, ${this.unreadable()} unlesbar`)
    if (this.store.loadTiles && this.store.saveTiles) {
      // Unlesbar: Gruppe «Meine» bleibt zu, damit nichts überschrieben wird
      try { const r = readOwnTiles(JSON.parse((await this.store.loadTiles()) ?? '[]')); if (!r) throw new Error(); this.ownRest = r.rest; this.ownUnread.set(r.rest.length); this.ownTiles.set(r.tiles) } catch (e) { logError(e, 'Ablage, eigene Kacheln lesen'); this.ownUnread.set(-1) }
    }
    if (this.store.loadTemplates && this.store.saveTemplates) {
      try { const r = readOwnTemplates(JSON.parse((await this.store.loadTemplates()) ?? '[]')); if (!r) throw new Error(); this.templateRest = r.rest; this.templatesUnread.set(r.rest.length); this.ownTemplates.set(r.templates) } catch (e) { logError(e, 'Ablage, eigene Vorlagen lesen'); this.templatesUnread.set(-1) }
    }
    await this.resume()
    this.ready.set(true)
  }
  /** Dort weitermachen, wo zuletzt gearbeitet wurde */
  private async resume(): Promise<void> {
    try {
      const s = JSON.parse((await this.store.loadSession?.()) ?? 'null') as { project?: string; places?: Record<string, Place>; step?: Step; page?: string; guide?: boolean } | null
      if (s?.guide === true) this.guideSeen.set(true)
      if (s?.places && typeof s.places === 'object') this.places = { ...s.places }
      else if (s?.project && s.step) this.places = { [s.project]: { step: s.step, page: s.page ?? null } }
      const p = this.projects().find((x) => x.id === s?.project)
      if (!s || !p || this.openId()) return
      this.open(p.id)
    } catch { /* ohne gültige Angabe beginnt es bei der Projektliste */ }
  }
  create(): void {
    // Gibt es «Mein Modell» schon, wird daraus «Mein Modell 2»
    const name = this.translate.instant('LuaStudio.Untitled'), p = copyProject(newProject(name), name, this.projects().map((x) => x.name))
    this.projects.update((l) => [p, ...l])
    this.open(p.id)
    this.save(p)
  }
  /** Projekt öffnen, und zwar dort, wo zuletzt daran gearbeitet wurde */
  open(id: string | null): void {
    const place = id ? this.places[id] : undefined
    this.undoFull.set(false); this.openId.set(id); this.step.set(place && STEPS.includes(place.step) ? place.step : 'model'); this.pageId.set(place?.page ?? null); this.tileId.set(null)
  }
  /** «Bearbeiten»: gleich zum Bauen; was noch leer ist, dort, wo es stehen blieb */
  edit(id: string): void { this.open(id); if (this.project()?.pages.some((s) => s.tiles.length)) this.step.set('build') }
  /** Projekt von der Funke hier öffnen. Gibt es davon schon einen Stand, bleibt er als ältere Fassung erhalten. */
  take(p: Project, dropped = 0): void {
    const old = this.projects().find((x) => x.id === p.id), next = { ...(old ? replaceProject(old, p, Date.now()) : p), synced: projectMark(p) }
    if (old) { this.remember(old, next); this.taken.set(old, next.synced) }
    if (dropped) this.dropped.set(dropped)
    this.projects.update((l) => (old ? l.map((x) => (x.id === p.id ? next : x)) : [next, ...l]))
    this.edit(next.id); this.save(next)
  }
  /** Kopie anlegen und gleich zum Bauen öffnen */
  copy(p: Project): void {
    // Aus «Extra Kopie» wird «Extra Kopie 2», nicht «Extra Kopie Kopie»
    const word = this.translate.instant('LuaStudio.CopyWord'), base = p.name.replace(new RegExp(` ${word}( \\d+)?$`), '')
    const next = copyProject(p, `${base.slice(0, NAME_MAX - word.length - 1).trimEnd()} ${word}`, this.projects().map((x) => x.name))
    this.projects.update((l) => [next, ...l]); this.edit(next.id); this.save(next)
  }
  /** Stand der Funke, der gleich überschrieben wird, unter den älteren Fassungen aufheben */
  async keepOther(id: string, other: Project): Promise<void> {
    this.patch(id, (p) => keepOther(p, other, Date.now()))
    // Erst weiter, wenn er wirklich gespeichert ist
    const p = this.projects().find((x) => x.id === id); if (p) { clearTimeout(this.waiting.get(id)); await this.write(p) }
    if (!p || this.unsaved.has(id)) throw new Error('other')
  }
  /** Kommt gleich auf die Funke: bricht es ab, liegt dort dieser oder der vorige Stand */
  syncing(id: string, mark: string): void { this.patch(id, (p) => ({ ...p, synced: [...new Set([mark, ...(p.synced?.split('.') ?? [])])].slice(0, 2).join('.') })) }
  /** Dieser Stand ist jetzt auf der Funke */
  synced(id: string, mark: string): void { this.patch(id, (p) => ({ ...p, synced: mark })) }
  private patch(id: string, f: (p: Project) => Project): void {
    const old = this.projects().find((x) => x.id === id), next = old && f(old); if (!next || next === old) return
    this.projects.update((l) => l.map((x) => (x.id === id ? next : x))); this.save(next)
  }
  radioWord(): string { return this.translate.instant('LuaStudio.OnRadio.Radio') }
  async delete(id: string): Promise<void> {
    const pending = this.waiting.has(id); clearTimeout(this.waiting.get(id)); this.waiting.delete(id)
    const open = this.unsaved.delete(id) || pending // vor dem Löschen: sonst könnte das Nachholen es wieder anlegen
    try { await this.store.remove(id) } catch (e) {
      logError(e, 'Ablage, löschen')
      // Das Projekt bleibt: eine noch nicht gespeicherte Änderung trotzdem speichern
      const p = this.projects().find((x) => x.id === id); if (open && p) await this.write(p)
      this.saveError.set(true); return
    }
    if (this.openId() === id) this.open(null)
    this.past.update((m) => { const n = new Map(m); n.delete(id); return n })
    this.projects.update((l) => l.filter((p) => p.id !== id))
    await this.catchUp() // vielleicht ist jetzt wieder Platz
  }
  /** Frühere Stände je Projekt, der neueste zuletzt; nur bis zum Schliessen des Programms */
  private readonly past = signal<ReadonlyMap<string, readonly Project[]>>(new Map())
  readonly canUndo = computed(() => !!this.past().get(this.openId() ?? '')?.length)
  private lastStep = { key: '', at: 0 }
  /** Welche Seite bei diesem Stand offen war */
  private readonly pageAt = new WeakMap<Project, string | null>()
  /** Stände, die «Den der Funke» ersetzt hat, mit der Kennzahl des Stands der Funke */
  private readonly taken = new WeakMap<Project, string>()
  /** Merkt sich den Stand vor einer Änderung. Ziehen, Tippen und Farbe wählen ergeben zusammen einen Schritt.
      Mit «from», dem Stand beim Anfassen, zählt der ganze Zug als ein Schritt, auch mit Pausen. */
  private remember(old: Project, next: Project, from?: Project): void {
    if (!changedContent(old, next)) return
    const at = Date.now(), where = changedAt(old, next, ''), key = where && `${old.id} ${where}`, list = this.past().get(old.id) ?? []
    const goesOn = from ? list.at(-1) === from : !!key && key === this.lastStep.key && at - this.lastStep.at < 800 && list.length > 0
    this.lastStep = { key: key ?? '', at }
    if (goesOn) return
    this.pageAt.set(old, this.pageId())
    this.past.update((m) => new Map(m).set(old.id, [...list, from ?? old].slice(-UNDO_MAX)))
  }
  /** Rückgängig ging nicht: die Bilder haben zusammen keinen Platz */
  readonly undoFull = signal(false)
  undo(): void {
    this.undoFull.set(false)
    const now = this.project(); if (!now) return
    const list = [...(this.past().get(now.id) ?? [])]; let old = list.pop()
    while (old && !changedContent(old, now)) old = list.pop() // hin und her geklickt: das war keine Änderung
    this.past.update((m) => new Map(m).set(now.id, list)); this.lastStep = { key: '', at: 0 }
    if (!old) return
    const back = undoTo(now, old), mark = this.taken.get(old)
    // Der übernommene Stand der Funke ist hier wieder weg: das Laden hebt ihn auf, bevor es ihn überschreibt
    const p = back && mark && mark === now.synced ? { ...back, synced: old.synced } : back
    if (!p) { this.past.update((m) => new Map(m).set(now.id, [...list, old!])); this.undoFull.set(true); return }
    // Gibt es die gezeigte Seite nicht mehr, geht es auf der Seite davor weiter
    const shown = this.page()!, has = (id: string): boolean => p.pages.some((s) => s.id === id)
    if (!has(shown.id)) this.pageId.set(now.pages.slice(0, now.pages.indexOf(shown)).reverse().find((s) => has(s.id))?.id ?? null)
    this.tileId.set(null)
    // Die offene Seite fällt weg: zurück auf die, wo die Änderung gemacht wurde
    if (!p.pages.some((s) => s.id === this.pageId())) this.pageId.set(this.pageAt.get(old) ?? null)
    this.projects.update((l) => l.map((x) => (x.id === p.id ? p : x))); this.save(p)
  }
  change(f: (p: Project) => Project, from?: Project): void {
    const old = this.project(); if (!old) return
    const p = f(old); if (p === old) return
    this.undoFull.set(false); this.remember(old, p, from)
    this.projects.update((l) => l.map((x) => (x.id === p.id ? p : x)))
    this.save(p)
  }
  private save(p: Project): void {
    clearTimeout(this.waiting.get(p.id))
    this.waiting.set(p.id, setTimeout(() => void this.write(p), 250))
  }
  /** «Speichern»: sofort schreiben, statt kurz zu warten. Rückgabe: liegt der jetzige Stand in der Ablage? */
  async saveNow(): Promise<boolean> {
    const p = this.project(); if (!p) return false
    clearTimeout(this.waiting.get(p.id)); await this.write(p); return !this.unsaved.has(p.id)
  }
  /** Projekte, deren letzter Stand nicht gespeichert werden konnte */
  private readonly unsaved = new Set<string>()
  private async write(p: Project): Promise<void> {
    this.waiting.delete(p.id)
    if (await this.put(p)) await this.catchUp()
  }
  /** Liegen gebliebene Stände je einmal nachholen */
  private async catchUp(): Promise<void> {
    for (const id of [...this.unsaved]) {
      const p = this.projects().find((x) => x.id === id)
      if (!p) this.unsaved.delete(id) // inzwischen gelöscht
      else if (this.unsaved.has(id) && !this.waiting.has(id)) await this.put(p)
    }
    this.saveError.set(this.unsaved.size > 0)
  }
  private async put(p: Project): Promise<boolean> {
    try {
      // Unter dieser Kennung liegt ein unlesbares Projekt: es bekommt zuerst eine eigene
      const lost = this.unread.get(p.id); if (lost !== undefined) { await this.store.save(newId('p'), lost); this.unread.delete(p.id) }
      await this.store.save(p.id, JSON.stringify(p)); this.unsaved.delete(p.id)
    } catch (e) { logError(e, 'Ablage, speichern'); this.unsaved.add(p.id); this.saveError.set(true); return false }
    return true
  }
  /** Beim Verlassen der Seite: ausstehende und zuvor gescheiterte Änderungen sofort schreiben */
  flush(): void {
    for (const id of new Set([...this.waiting.keys(), ...this.unsaved])) { clearTimeout(this.waiting.get(id)); const p = this.projects().find((x) => x.id === id); if (p) void this.write(p) }
  }
}
