import type { ProjectStore } from '@lua-builder/core'
const PREFIX = 'lua-builder.project.', TILES = 'lua-builder.tiles', TEMPLATES = 'lua-builder.templates'

/** Projekte und eigene Kacheln im Datenordner des Programms (IndexedDB, damit auch viele Fotos Platz haben).
 *  Jede Änderung steht zuerst kurz im localStorage: das geht ohne Warten und überlebt ein sofortiges Schliessen.
 *  Beim nächsten Start wird übernommen, was dort noch liegt; so kommen auch Projekte aus älteren Fassungen herüber. */
export class LocalStore implements ProjectStore {
  private readonly db = this.start()
  private async start(): Promise<IDBDatabase | null> {
    const db = await new Promise<IDBDatabase | null>((done) => {
      try { const r = indexedDB.open('lua-builder', 1); r.onupgradeneeded = () => r.result.createObjectStore('texts'); r.onsuccess = () => done(r.result); r.onerror = r.onblocked = () => done(null) } catch { done(null) }
    })
    if (db) for (const k of Object.keys(localStorage).filter((x) => x.startsWith(PREFIX) || x === TILES || x === TEMPLATES)) await this.settle(db, k, localStorage.getItem(k) ?? '').catch(() => undefined)
    return db
  }
  private run<T>(db: IDBDatabase, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((done, fail) => { const t = db.transaction('texts', mode), r = f(t.objectStore('texts')); t.oncomplete = () => done(r.result); t.onerror = t.onabort = () => fail(t.error ?? r.error) })
  }
  /** Fest ablegen und die Kopie im localStorage erst danach wegnehmen, ausser sie ist inzwischen neuer */
  private async settle(db: IDBDatabase, key: string, text: string): Promise<void> { await this.run(db, 'readwrite', (s) => s.put(text, key)); if (localStorage.getItem(key) === text) localStorage.removeItem(key) }
  private async put(key: string, text: string): Promise<void> {
    let kept = true
    try { localStorage.setItem(key, text) } catch { kept = false; localStorage.removeItem(key) }
    const db = await this.db
    if (db) await this.settle(db, key, text); else if (!kept) throw new Error('Ablage voll')
  }
  private async get(key: string): Promise<string | null> { const db = await this.db; return localStorage.getItem(key) ?? (db ? ((await this.run(db, 'readonly', (s) => s.get(key))) as string | undefined) ?? null : null) }
  async list() {
    const db = await this.db, keys = new Set(Object.keys(localStorage))
    if (db) for (const k of await this.run(db, 'readonly', (s) => s.getAllKeys())) keys.add(String(k))
    return Promise.all([...keys].filter((k) => k.startsWith(PREFIX)).sort().reverse().map(async (k) => ({ id: k.slice(PREFIX.length), text: (await this.get(k)) ?? '' })))
  }
  save(id: string, text: string) { return this.put(PREFIX + id, text) }
  async remove(id: string) { const db = await this.db; localStorage.removeItem(PREFIX + id); if (db) await this.run(db, 'readwrite', (s) => s.delete(PREFIX + id)) }
  loadTiles() { return this.get(TILES) }
  saveTiles(text: string) { return this.put(TILES, text) }
  loadTemplates() { return this.get(TEMPLATES) }
  saveTemplates(text: string) { return this.put(TEMPLATES, text) }
  async loadSession() { return localStorage.getItem('lua-builder.session') }
  async saveSession(text: string) { localStorage.setItem('lua-builder.session', text) }
}
