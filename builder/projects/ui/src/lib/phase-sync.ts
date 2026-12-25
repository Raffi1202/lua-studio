import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core'
import { layoutId, matchPhases, takePhases, usesPhases, type PhaseMatch, type RadioModel } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { RadioState } from './radio-state'

export interface PhaseNews extends PhaseMatch { readonly project: string; /** alle Modelle der Funke, zum Auswählen */ readonly all: readonly RadioModel[] }
/** Erkennt die Flugphasen des Modells, sobald die Funke steckt: einmal je Anstecken und Projekt, nur lesend */
@Injectable()
export class PhaseSync {
  private readonly state = inject(BuilderState)
  private readonly radio = inject(RadioState)
  /** Projekt, das Flugphasen braucht */
  private readonly wanted = computed(() => { const p = this.state.project(); return p && usesPhases(p) ? p.id : null })
  private readonly found = signal<PhaseNews | null>(null)
  readonly news = computed(() => { const n = this.found(); return n && n.project === this.state.openId() ? n : null })
  private readonly done = new Set<string>()
  private last: string | null = null
  constructor() {
    if (!this.radio.canModels) return
    effect((stop) => { if (this.wanted()) stop(untracked(() => this.radio.watch())) })
    effect(() => {
      const r = this.radio.ready() ? this.radio.radio()!.id : null, id = this.wanted()
      if (!r) { this.last = null; this.done.clear(); this.found.set(null); return }
      if (r !== this.last) { this.last = r; this.done.clear(); this.found.set(null) }
      if (id && !this.done.has(id)) { this.done.add(id); untracked(() => void this.read(id)) }
    })
  }
  /** Nochmals lesen, etwa auf Knopfdruck; false: keine Funke bereit */
  async read(id = this.state.openId(), again = true): Promise<boolean> {
    const radio = this.radio.radio()?.id, all = await this.radio.models(), p = this.state.project()
    // Lesefehler, etwa gleich nach dem Anstecken: nach 3 s einmal von selbst nochmals
    if (!all) { if (id) this.done.delete(id); if (id && again && radio) setTimeout(() => { if (this.radio.radio()?.id === radio && this.wanted() === id && !this.done.has(id)) { this.done.add(id); void this.read(id, false) } }, 3000); return false }
    // Inzwischen ein anderes Projekt oder eine andere Funke: später nochmals lesen
    if (!p || p.id !== id || radio !== this.radio.radio()?.id) { if (id) this.done.delete(id); return true }
    const m = matchPhases(p, layoutId(p), all); this.found.set({ ...m, project: p.id, all })
    if (m.state === 'take') this.take(m.names)
    return true
  }
  take(names: readonly string[]): void { this.state.change((p) => takePhases(p, names, this.state.language())) }
  /** Meldung gelesen */
  seen(): void { this.found.update((n) => n && { ...n, state: 'same' }) }
  choose(m: RadioModel): void { this.take(m.phases); this.found.update((n) => n && { ...n, state: 'take', names: m.phases, models: [m.name] }) }
}
