/** Anschluss an die Funke. Die Suite liefert hier ihre eigene Verbindung, das eigene Programm die über USB. */
export interface RadioInfo { readonly board: string; readonly firmware: string; readonly width: number; readonly height: number }
export interface RadioSensor { readonly name: string; readonly unit: string; readonly appId?: number }
export interface RadioPort {
  connect(): Promise<RadioInfo>
  disconnect(): Promise<void>
  sensors(): Promise<readonly RadioSensor[]>
  list(folder: string): Promise<readonly string[]>
  read(path: string): Promise<Uint8Array>
  write(path: string, data: Uint8Array, progress?: (part: number) => void): Promise<void>
  remove(path: string): Promise<void>
}
/** Ablage der Projekte. Inhalt ist die Projektdatei als JSON-Text. */
export interface ProjectStore {
  list(): Promise<readonly { readonly id: string; readonly text: string }[]>
  save(id: string, text: string): Promise<void>
  remove(id: string): Promise<void>
  /** Wo zuletzt gearbeitet wurde (Projekt, Schritt, Seite); darf fehlen */
  loadSession?(): Promise<string | null>
  saveSession?(text: string): Promise<void>
  /** Eigene Kacheln für alle Projekte; fehlen die beiden, gibt es die Gruppe «Meine» nicht */
  loadTiles?(): Promise<string | null>
  saveTiles?(text: string): Promise<void>
}
/** Eigener Ordner auf der Funke, getrennt von Lua-Studio (dort «/scripts/studio») */
export const RADIO_FOLDER = '/scripts/luabuilder'
