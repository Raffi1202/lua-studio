import type { ProjectStore } from '@lua-builder/core'
const PREFIX = 'lua-builder.project.'
/** Projekte im Datenordner des Programms */
export class LocalStore implements ProjectStore {
  async list() { return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).sort().reverse().map((k) => ({ id: k.slice(PREFIX.length), text: localStorage.getItem(k) ?? '' })) }
  async save(id: string, text: string) { localStorage.setItem(PREFIX + id, text) }
  async loadSession() { return localStorage.getItem('lua-builder.session') }
  async saveSession(text: string) { localStorage.setItem('lua-builder.session', text) }
  async loadTiles() { return localStorage.getItem('lua-builder.tiles') }
  async saveTiles(text: string) { localStorage.setItem('lua-builder.tiles', text) }
  async remove(id: string) { localStorage.removeItem(PREFIX + id) }
}
