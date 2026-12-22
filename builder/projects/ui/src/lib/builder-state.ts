import { Injectable, computed, effect, inject, signal } from '@angular/core'
import { toSignal } from '@angular/core/rxjs-interop'
import { TranslateService } from '@ngx-translate/core'
import { map, startWith } from 'rxjs'
import { heaviestPage, newProject, pageLoad, readProject, type Language, type LocalText, type Project } from '@lua-builder/core'
import { LUA_BUILDER_STORE } from './providers'

export const STEPS = ['model', 'equipment', 'template', 'build', 'alarms', 'radio'] as const
export type Step = (typeof STEPS)[number]

/** Zustand der Seite: offenes Projekt, Schritt, Auswahl. Speichert jede Änderung nach kurzer Pause. */
@Injectable()
export class BuilderState {
  private readonly store = inject(LUA_BUILDER_STORE)
  private readonly translate = inject(TranslateService)
  readonly language = toSignal(this.translate.onLangChange.pipe(map((e) => e.lang), startWith(this.translate.getCurrentLang()), map((l): Language => (String(l ?? 'en').toLowerCase().startsWith('de') ? 'de' : 'en'))), { requireSync: true })

  readonly projects = signal<readonly Project[]>([])
  readonly openId = signal<string | null>(null)
  readonly step = signal<Step>('model')
  readonly pageId = signal<string | null>(null)
  readonly tileId = signal<string | null>(null)
  readonly saveError = signal(false)
  readonly dropped = signal(0)
  readonly unreadable = signal(0)

  readonly project = computed(() => this.projects().find((p) => p.id === this.openId()) ?? null)
  readonly page = computed(() => { const p = this.project(); return p ? p.pages.find((s) => s.id === this.pageId()) ?? p.pages[0] : null })
  readonly tile = computed(() => this.page()?.tiles.find((t) => t.id === this.tileId()) ?? null)
  readonly load = computed(() => { const s = this.page(); return s ? pageLoad(s) : null })
  readonly heaviest = computed(() => { const p = this.project(); return p ? heaviestPage(p) : null })

  private readonly waiting = new Map<string, ReturnType<typeof setTimeout>>()

  private readonly ready = signal(false)
  constructor() {
    effect(() => {
      const text = JSON.stringify({ project: this.openId(), step: this.step(), page: this.pageId() })
      if (this.ready()) this.store.saveSession?.(text).catch(() => undefined)
    })
  }

  text(t: LocalText): string { return t[this.language()] }

  async start(): Promise<void> {
    try {
      const list = await this.store.list()
      let dropped = 0
      const projects = list.flatMap((e) => { try { const r = readProject(JSON.parse(e.text)); if (r) { dropped += r.dropped; return [{ ...r.project, id: e.id }] } } catch { /* unlesbar: bleibt in der Ablage unberührt */ } return [] })
      this.projects.set(projects)
      this.dropped.set(dropped)
      this.unreadable.set(list.length - projects.length)
    } catch { this.saveError.set(true) }
    await this.resume()
    this.ready.set(true)
  }
  /** Dort weitermachen, wo zuletzt gearbeitet wurde */
  private async resume(): Promise<void> {
    try {
      const s = JSON.parse((await this.store.loadSession?.()) ?? 'null') as { project?: string; step?: Step; page?: string } | null
      const p = this.projects().find((x) => x.id === s?.project)
      if (!s || !p || this.openId()) return
      this.open(p.id)
      if (s.step && STEPS.includes(s.step)) this.step.set(s.step)
      if (p.pages.some((x) => x.id === s.page)) this.pageId.set(s.page!)
    } catch { /* ohne gültige Angabe beginnt es bei der Projektliste */ }
  }
  create(): void {
    const p = newProject(this.translate.instant('LuaBuilder.Untitled'))
    this.projects.update((l) => [p, ...l])
    this.open(p.id)
    this.save(p)
  }
  open(id: string | null): void { this.openId.set(id); this.step.set('model'); this.pageId.set(null); this.tileId.set(null) }
  async delete(id: string): Promise<void> {
    clearTimeout(this.waiting.get(id)); this.waiting.delete(id)
    try { await this.store.remove(id) } catch { this.saveError.set(true); return }
    if (this.openId() === id) this.open(null)
    this.projects.update((l) => l.filter((p) => p.id !== id))
  }
  change(f: (p: Project) => Project): void {
    const old = this.project(); if (!old) return
    const p = f(old); if (p === old) return
    this.projects.update((l) => l.map((x) => (x.id === p.id ? p : x)))
    this.save(p)
  }
  private save(p: Project): void {
    clearTimeout(this.waiting.get(p.id))
    this.waiting.set(p.id, setTimeout(() => void this.write(p), 250))
  }
  private async write(p: Project): Promise<void> {
    this.waiting.delete(p.id)
    try { await this.store.save(p.id, JSON.stringify(p)); this.saveError.set(false) } catch { this.saveError.set(true) }
  }
  /** Beim Verlassen der Seite: ausstehende Änderungen sofort schreiben */
  flush(): void {
    for (const [id, timer] of this.waiting) { clearTimeout(timer); const p = this.projects().find((x) => x.id === id); if (p) void this.write(p) }
  }
}
