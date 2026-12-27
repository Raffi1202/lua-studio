import type { RadioFile } from './export'

/**
 * Anschluss an die Funke. Das eigene Programm liest und schreibt über das USB-Laufwerk, die Suite kann hier ihre eigene
 * Verbindung einsetzen. Alle Pfade gelten ab dem Ordner «scripts». Fehler: `Error` mit einem RadioFault als `message`.
 */
export interface RadioInfo {
  readonly id: string
  /** Bezeichnung wie «X18RS»; leer, wenn unbekannt */
  readonly name: string
  /** Name des Laufwerks, zum Unterscheiden zweier Funken */
  readonly drive?: string
  /** «twice»: zwei Karten mit derselben Kennung stecken; «noCard»: die Funke will ihre Skripte auf der SD-Karte, es steckt aber keine drin; «denied»: das Betriebssystem erlaubt den Zugriff nicht */
  readonly problem?: 'noCard' | 'twice' | 'denied'
}
/** «cut»: beim Tauschen der Dateien unterbrochen, alte und neue Teile sind gemischt */
export type RadioFault = 'gone' | 'cut' | 'full' | 'denied' | 'verify' | 'other'
/** `list` nennt auch Reste eines abgebrochenen Ladens, sie enden auf «.neu» */
export interface RadioEntry { readonly name: string; readonly size: number }
/** Angaben zur Funke für den Fehlerbericht */
export interface RadioDiagnosis {
  /** Fassung der Einstellungen der Funke, wie sie Ethos schreibt */
  readonly settings: string
  readonly onCard: boolean
  /** Freier Platz in Bytes */
  readonly free: number | null
  /** Textdateien des Luas: «fehler.txt» und je Modell die Einstellungen mit den zugewiesenen Sensoren */
  readonly texts: readonly { readonly name: string; readonly text: string }[]
}
/** Modell auf der Funke, das das Widget «Lua Studio V2» schon einmal offen hatte */
export interface RadioModel { readonly name: string; readonly phases: readonly string[]; /** Kennung des Layouts, das dieses Modell zeigt; leer, wenn keins */ readonly layout?: string }
/** Modelldatei von Ethos: Pfad ab dem Ordner «models», etwa «MOTOR/Extra.bin» */
export interface RadioModelFile { readonly path: string; /** zuletzt geändert, in ms; fehlt, wenn unbekannt */ readonly time?: number; readonly data: Uint8Array }
export interface RadioPort {
  /** Angeschlossene Funken; wird regelmässig gefragt und muss schnell antworten */
  find(): Promise<readonly RadioInfo[]>
  /** Dateien eines Ordners; leer, wenn es ihn nicht gibt */
  list(radio: string, folder: string): Promise<readonly RadioEntry[]>
  read(radio: string, path: string): Promise<Uint8Array>
  /**
   * In der gegebenen Reihenfolge ersetzen und nachlesen. Am Laufwerk liegen zuerst alle neben den alten und werden dann getauscht.
   * Bricht es dazwischen ab, bleibt eine Datei auf «.neu» liegen: daran erkennt `interruptedOnRadio` gemischte Teile.
   */
  write(radio: string, files: readonly RadioFile[], progress?: (part: number) => void): Promise<void>
  remove(radio: string, paths: readonly string[]): Promise<void>
  /** Nur lesend, für den Fehlerbericht; darf fehlen */
  diagnose?(radio: string): Promise<RadioDiagnosis>
  /** Modelle mit den Namen ihrer Flugphasen, nur lesend; darf fehlen */
  models?(radio: string): Promise<readonly RadioModel[]>
  /** Modelldateien von Ethos, nur lesend; darf fehlen */
  modelFiles?(radio: string, progress?: (part: number) => void): Promise<readonly RadioModelFile[]>
  /** Verbindung sauber lösen; false, wenn das nur von Hand geht */
  eject(radio: string): Promise<boolean>
}
/** Offene serielle Verbindung zur Funke. Die Uhr kommt mit, weil der Kern selbst keine hat. */
export interface SerialChannel {
  write(data: Uint8Array): Promise<void>
  /** `end` kommt einmal, wenn die Verbindung weg ist */
  listen(data: (bytes: Uint8Array) => void, end: () => void): void
  close(): void
  later(ms: number, f: () => void): () => void
}
/** Funke im USB-Modus «Seriell», darf fehlen */
export interface RadioSerial {
  /** Steckt eine Funke im Modus «Seriell»? Öffnet nichts und fragt nichts */
  present(): Promise<boolean>
  open(): Promise<SerialChannel>
  /** Die Funke auf «Ethos Suite» (Laufwerk) umschalten; false, wenn das nicht ging */
  toDrive(): Promise<boolean>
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
  /** Eigene Vorlagen; fehlen die beiden, gibt es «Meine Vorlagen» nicht */
  loadTemplates?(): Promise<string | null>
  saveTemplates?(text: string): Promise<void>
  /** Modelle der Funke je Projekt mit den am PC gewählten Sensoren; bleiben auf diesem PC. Fehlen die beiden, gilt die Wahl nur bis zum Schliessen */
  loadModels?(): Promise<string | null>
  saveModels?(text: string): Promise<void>
}
