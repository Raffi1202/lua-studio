import type { ProjectStore } from '@lua-builder/core'
const PREFIX = 'lua-builder.project.', TILES = 'lua-builder.tiles', TEMPLATES = 'lua-builder.templates', MODELS = 'lua-builder.models', TIME = 'zeit:'
/** Kopie im localStorage: «@Stempel@Text». Ohne Stempel stammt sie aus einer älteren Fassung (Stempel 0). */
const split = (raw: string): [number, string] => { const m = /^@(\d+)@/.exec(raw); return m ? [Number(m[1]), raw.slice(m[0].length)] : [0, raw] }

/** Projekte und eigene Kacheln im Datenordner des Programms (IndexedDB, damit auch viele Fotos Platz haben).
 *  Jede Änderung steht zuerst kurz im localStorage: das geht ohne Warten und überlebt ein sofortiges Schliessen.
 *  Beim nächsten Start wird übernommen, was dort noch liegt und neuer ist: Nach einem Absturz kann dort eine alte Kopie stehen,
 *  weil der Browser das Löschen verzögert auf die Platte schreibt. So kommen auch Projekte aus älteren Fassungen herüber. */
export class LocalStore implements ProjectStore {
  private last = 0
  private readonly db = this.start()
  private async start(): Promise<IDBDatabase | null> {
    // Geht sie nicht gleich auf (etwa weil ein anderes Programm die Dateien kurz festhält), nochmals versuchen
    let db = await this.open()
    for (const wait of [200, 600, 1500]) { if (db) break; await new Promise((r) => setTimeout(r, wait)); db = await this.open() }
    // Zurückgestellte Uhr: neue Stempel liegen trotzdem immer über den alten
    if (db) await this.run(db, 'readonly', (s) => s.getAll(IDBKeyRange.bound(TIME, TIME + '\uffff'))).then((all) => { for (const n of all) this.last = Math.max(this.last, Number(n) || 0) }).catch(() => undefined)
    if (db) for (const k of Object.keys(localStorage).filter((x) => x.startsWith(PREFIX) || x === TILES || x === TEMPLATES || x === MODELS)) await this.take(db, k).catch(() => undefined)
    return db
  }
  private open(): Promise<IDBDatabase | null> {
    return new Promise((done) => {
      try { const r = indexedDB.open('lua-builder', 1); r.onupgradeneeded = () => r.result.createObjectStore('texts'); r.onsuccess = () => done(r.result); r.onerror = r.onblocked = () => done(null) } catch { done(null) }
    })
  }
  /** Zum Lesen: Ohne Datenbank ist unbekannt, was gespeichert ist. Das darf nicht wie eine leere Ablage aussehen, sonst überschriebe die nächste Liste die alte. */
  private async opened(): Promise<IDBDatabase> { const db = await this.db; if (!db) throw new Error('Ablage nicht erreichbar'); return db }
  private run<T>(db: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((done, fail) => { const t = db.transaction('texts', mode), r = f(t.objectStore('texts')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => fail(t.error ?? r.error) })
  }
  /** Fest ablegen und die Kopie im localStorage erst danach wegnehmen, auch eine ältere, ausser sie ist inzwischen neuer */
  private async settle(db: IDBDatabase, key: string, raw: string): Promise<void> {
    const [at, text] = split(raw)
    await this.run(db, 'readwrite', (s) => { s.put(at, TIME + key); return s.put(text, key) })
    const copy = localStorage.getItem(key); if (copy !== null && split(copy)[0] <= at) localStorage.removeItem(key)
  }
  /** Beim Start: nur eine neuere Kopie übernehmen, eine überholte (auch die eines gelöschten Projekts) wegnehmen */
  private async take(db: IDBDatabase, key: string): Promise<void> {
    const raw = localStorage.getItem(key) ?? '', at = await this.run(db, 'readonly', (s) => s.get(TIME + key))
    if (at !== undefined && split(raw)[0] <= Number(at)) { if (localStorage.getItem(key) === raw) localStorage.removeItem(key) } else await this.settle(db, key, raw)
  }
  private async put(key: string, text: string): Promise<void> {
    const raw = `@${(this.last = Math.max(this.last + 1, Date.now()))}@${text}`
    let kept = true // hat die neue Kopie keinen Platz, bleibt die ältere, bis der neue Stand fest abgelegt ist
    try { localStorage.setItem(key, raw) } catch { kept = false }
    const db = await this.db
    if (db) await this.settle(db, key, raw); else if (!kept) throw new Error('Ablage voll')
  }
  private async get(key: string): Promise<string | null> { const db = await this.opened(), raw = localStorage.getItem(key); return raw !== null ? split(raw)[1] : ((await this.run(db, 'readonly', (s) => s.get(key))) as string | undefined) ?? null }
  async list() {
    const db = await this.opened(), keys = new Set(Object.keys(localStorage))
    for (const k of await this.run(db, 'readonly', (s) => s.getAllKeys())) keys.add(String(k))
    return Promise.all([...keys].filter((k) => k.startsWith(PREFIX)).sort().reverse().map(async (k) => ({ id: k.slice(PREFIX.length), text: (await this.get(k)) ?? '' })))
  }
  save(id: string, text: string) { return this.put(PREFIX + id, text) }
  async remove(id: string) { const db = await this.db; localStorage.removeItem(PREFIX + id); if (db) await this.run(db, 'readwrite', (s) => { s.put((this.last = Math.max(this.last + 1, Date.now())), TIME + PREFIX + id); return s.delete(PREFIX + id) }) }
  loadTiles() { return this.get(TILES) }
  saveTiles(text: string) { return this.put(TILES, text) }
  loadTemplates() { return this.get(TEMPLATES) }
  saveTemplates(text: string) { return this.put(TEMPLATES, text) }
  loadModels() { return this.get(MODELS) }
  saveModels(text: string) { return this.put(MODELS, text) }
  async loadSession() { return localStorage.getItem('lua-builder.session') }
  async saveSession(text: string) { localStorage.setItem('lua-builder.session', text) }
}
