/** Text in beiden Sprachen */
export interface LocalText { readonly de: string; readonly en: string }
export type Language = 'de' | 'en'

export type ModelType = 'electric' | 'heli' | 'jet' | 'glider' | 'dlg' | 'gas' | 'free'
export type ViewKind = 'number' | 'ring' | 'bar' | 'column' | 'curve' | 'status' | 'cylinders' | 'battery' | 'segments' | 'cells' | 'tank' | 'link' | 'photo' | 'button' | 'list'

export interface ValueState { readonly value: number; readonly name: LocalText; readonly color: string }
export interface ValueLimits { readonly below: boolean; readonly warn: number | null; readonly alarm: number | null; readonly vibration: boolean }

/** Ein Messwert, einheitlich über alle Modellarten. `legacy` nennt den Namen im jeweiligen heutigen Lua. */
export interface ValueDef {
  readonly id: string
  readonly name: LocalText
  readonly unit: string
  readonly decimals: number
  readonly sample: number
  readonly models: readonly string[]
  readonly receiver: boolean
  readonly ranges: Readonly<Record<string, readonly number[]>>
  readonly limits: Readonly<Record<string, ValueLimits>>
  readonly legacy: Readonly<Record<string, string>>
  readonly states?: readonly ValueState[]
  readonly time?: boolean
  /** Kurs in Grad, dazu die Himmelsrichtung */
  readonly compass?: boolean
  /** Fester Ethos-Sensor, wenn es keinen Namen in einem heutigen Lua gibt */
  readonly sensor?: { readonly appId: number; readonly subId: number }
  /** Wert des Senders selbst, Name der Ethos-Konstante in CATEGORY_SYSTEM */
  readonly system?: string
  /** Abweichungen einzelner Modellarten; aufgelöst mit `forModels` */
  readonly variants?: Readonly<Record<string, { readonly states?: readonly ValueState[]; readonly decimals?: number }>>
}

export interface EquipmentOption { readonly value: string; readonly name: LocalText }
export interface EquipmentQuestion {
  readonly id: string
  readonly name: LocalText
  readonly kind: string
  readonly initial: string | number
  readonly options?: readonly EquipmentOption[]
  readonly min?: number
  readonly max?: number
  readonly step?: number
  readonly unit?: string
  /** Kurzer Hinweis unter der Frage */
  readonly hint?: LocalText
  /** Als Auswahlliste statt als Knöpfe zeigen */
  readonly compact?: boolean
  /** Nur fragen, wenn eine andere Frage einen dieser Werte hat: [Frage, Wert, …] */
  readonly when?: readonly string[]
  readonly legacy: Readonly<Record<string, string>>
}

/** Fläche im Seitenraster (GRID.columns × GRID.rows), unabhängig von der Displaygrösse */
export interface Area { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
/** Kleine Zeile unten in der Kachel: tiefster, höchster und durchschnittlicher Wert seit dem Zurücksetzen */
export type Stat = 'min' | 'max' | 'avg'
/** Titel oder Wert in der Kachel links, in der Mitte oder rechts */
export type Align = 'left' | 'center' | 'right'
export interface Tile extends Area {
  /** true = ohne Titel; die Anzeige nutzt den Platz. Fehlt die Angabe, steht der Titel da. */
  readonly hideTitle?: boolean
  readonly stats?: readonly Stat[]
  /** true = ohne den farbigen Strich am Rand */
  readonly hideMark?: boolean
  /** Ausrichtung von Titel und Wert; ohne Angabe die der Darstellung */
  readonly titleAlign?: Align
  readonly valueAlign?: Align
  /** Eigene Farbe für Wert, Ring, Balken und Kurve (#rrggbb); Warnung und Alarm gehen vor */
  readonly color?: string
  readonly id: string
  readonly value: string
  readonly view: ViewKind
  /** Eigener Titel statt des Namens des Werts */
  readonly title?: string
  /** Kennung eines Bilds im Projekt. Bei view «photo» der Inhalt, ohne Angabe ist die Kachel leer. Kacheln mit Wert können aus
   *  einer früheren Fassung ein Hintergrundbild haben. */
  readonly photo?: string
  /** Bild ganz zeigen statt die Kachel zu füllen */
  readonly whole?: boolean
  /** Sichtbarer Ausschnitt des Bilds; ohne Angabe die Mitte, so gross wie möglich */
  readonly crop?: Crop
  /** Hintergrundbild nicht abdunkeln */
  readonly clear?: boolean
  /** Empfangsanzeige: geänderte Zeilen, Schlüssel «main» oder die Kennung des Werts */
  readonly rows?: Readonly<Record<string, RowLook>>
  /** Weggelassene Teile einer gezeichneten Anzeige (siehe tileParts) */
  readonly off?: readonly TilePart[]
  /** Flugliste: gewählte Spalten; ohne Angabe die Vorgabe der Modellart */
  readonly cols?: readonly FlightCol[]
}
/** Ausschnitt eines Bilds: `zoom` 1 = so viel wie möglich, x und y = Bildpunkt in der Mitte der Kachel (0 bis 1) */
export interface Crop { readonly zoom: number; readonly x: number; readonly y: number }
export type FlightStat = 'last' | Stat
/** Spalte der Flugliste: Wert am Ende des Flugs oder sein tiefster, höchster, mittlerer; dazu «date» und «clock» */
export interface FlightCol { readonly value: string; readonly stat: FlightStat; /** Eigener Titel */ readonly name?: string; /** Name nach der Ausrüstung, etwa «BEC»; wird nicht gespeichert */ readonly shown?: LocalText }
/** Ein Flug mit den Werten in der Reihenfolge der Spalten */
export interface FlightRow { readonly n: number; readonly v: readonly (number | string | null)[] }
export type TilePart = 'total' | 'values' | 'diff' | 'names' | 'amount' | 'value'
export type RowSide = 'none' | Stat | 'rssi'
/** Zeile der Empfangsanzeige; ohne Angabe wie vorgegeben */
export interface RowLook { readonly hide?: boolean; readonly name?: string; readonly color?: string; /** klein rechts */ readonly side?: RowSide }
/** Selbst gestaltete Kachel, in allen Projekten verfügbar */
export interface OwnTile { readonly id: string; readonly name: string; readonly look: Omit<Tile, 'id' | 'x' | 'y'>; readonly photo?: Photo }
/** Eigene Vorlage: ein ganzes Layout, in allen Projekten verfügbar */
export interface OwnTemplate { readonly id: string; readonly name: string; readonly project: Project }
/** Bild im Projekt, schon auf Displaygrösse verkleinert (JPEG, mit Durchsicht PNG) */
export interface Photo { readonly id: string; readonly name: string; readonly w: number; readonly h: number; readonly data: string }
/** Platz in der Kopfleiste: Messwert oder «name», «clock», «page» */
export interface HeaderField { readonly source: string; readonly bar?: boolean; readonly hideTitle?: boolean; /** Eigener Titel */ readonly title?: string }
export interface TemplateTile extends Area { readonly value: string; readonly view: string }
export interface PageTemplate { readonly id: string; readonly model: string; readonly name: LocalText; readonly tiles: readonly TemplateTile[] }

export interface Page { readonly id: string; readonly name: string; readonly tiles: readonly Tile[] }
/** Eine Grenze und was dabei passiert */
export interface AlarmStep {
  readonly at: number
  /** Anzeige umfärben; ohne eigene Farbe Orange bzw. Rot des ganzen Luas */
  readonly show: boolean
  readonly color?: string
  readonly sound: boolean
  readonly speech: boolean
  readonly vibration: boolean
  /** Zahl selbst gewählt: Sie bleibt, wenn sich die Vorgabe mit der Ausrüstung ändert, auch wenn sie ihr einmal gleicht */
  readonly own?: boolean
}
/** Grenzen eines Werts: mehrere Warnungen, die früheste zuerst, und ein Alarm. Jede meldet sich einzeln. */
export interface AlarmRule { readonly value: string; readonly below: boolean; readonly warns: readonly AlarmStep[]; readonly alarm: AlarmStep | null; /** So viele Sekunden muss der Wert schlecht bleiben, bis er sich meldet; ohne Angabe die Vorgabe (alarmWait) */ readonly wait?: number; /** Was bei mehreren Meldungen zuerst kommt; ohne Angabe die Vorgabe (alarmPrio) */ readonly prio?: AlarmPrio }
/** 1 hoch, 2 normal, 3 niedrig */
export type AlarmPrio = 1 | 2 | 3

/** Fenster auf der Funke: Vollbild oder kompakt. Die Alarmleiste ist immer da, die Flugphasenleiste wahlweise. */
export interface Screen { readonly size: 'normal' | 'compact'; readonly alarmSpan?: Span; readonly phase?: PhaseBar; /** Zusätzliche Rasterzeilen zwischen Alarmleiste und Zeile 0 */ readonly top?: number }
/** Flugphasenleiste: liegt auf jeder Seite an derselben Stelle im Raster. `text`: Schriftgrösse, 1 = normal */
export interface PhaseBar extends Area { readonly text?: number }
/** Flugphase mit dem Namen wie auf der Funke; ohne eigene Farbe das Grün des ganzen Luas */
/** `voice`: Ansage beim Wechsel (PHASE_VOICES); ohne Angabe nach dem Namen */
export interface FlightPhase { readonly name: string; readonly color?: string; readonly voice?: number }
/** Lage einer Leiste in Rasterspalten; ohne Angabe über die ganze Breite */
export interface Span { readonly x: number; readonly w: number }

/** Farben des ganzen Luas, je #rrggbb */
export interface Palette {
  readonly background: string
  readonly tile: string
  /** Messwert, Ring, Balken und Kurve */
  readonly value: string
  /** Zahl im Ring und Text der Zylinder */
  readonly text: string
  /** Titel, Einheit und die kleine Zeile unten */
  readonly label: string
  /** Hintergrund von Ring und Balken */
  readonly track: string
  readonly ok: string
  readonly warn: string
  readonly alarm: string
}

/** Woraus Akku % kommt: 1 automatisch, 2 Sensor, 3 Verbrauch in mAh, 4 Zellenspannung */
export type PercentFrom = 1 | 2 | 3 | 4
/** `curve`: eigene Tabelle [Volt je Zelle, %], aufsteigend; sie gilt nur für die Akkuart `type` */
export interface PercentSetup { readonly from?: PercentFrom; readonly type?: number; readonly curve?: readonly (readonly [number, number])[] }
/** Projektdatei von Lua Studio V2. Unabhängig von der Datei auf der Funke. */
export interface LostAlarm { readonly sound: boolean; readonly speech: boolean; readonly vibration: boolean }
export interface Project {
  readonly schema: 1
  readonly id: string
  readonly name: string
  readonly models: readonly ModelType[]
  readonly equipment: Readonly<Record<string, string | number>>
  readonly template: string | null
  readonly pages: readonly Page[]
  readonly alarms: readonly AlarmRule[]
  /** Fehlt die Angabe: Vollbild ohne Flugphasenleiste */
  readonly screen?: Screen
  /** Flugphasen mit Farben; fehlt die Angabe: die Beispiele */
  readonly phases?: readonly FlightPhase[]
  /** Die Namen kommen von der Funke und folgen ihr, sobald sie angeschlossen ist. Wer einen Namen ändert, hat wieder seine eigene Liste. */
  readonly phasesFromRadio?: boolean
  /** true = keine Kachel hat den farbigen Strich am Rand */
  readonly hideMarks?: boolean
  /** Kopfleiste: links, Mitte, rechts, rechts aussen. Fehlt die Angabe: Modellname und VFR */
  readonly header?: readonly (HeaderField | null)[]
  readonly photos?: readonly Photo[]
  /** Fehlt die Angabe, gelten die Standardfarben */
  readonly colors?: Palette
  /** Meldung, wenn die Telemetrie im Flug abreisst oder die ECU verstummt; fehlt die Angabe: Ton und Ansage */
  readonly lost?: LostAlarm
  /** Akku %; fehlt die Angabe: automatisch mit der Tabelle zur Akkuart */
  readonly percent?: PercentSetup
  /** Kennzahl des Stands, den dieser PC zuletzt auf die Funke geladen oder von ihr geholt hat; nach einem Unterbruch zwei, durch einen Punkt getrennt */
  readonly synced?: string
  /** Zwischenstände, der neueste zuerst */
  readonly saves?: readonly ProjectSave[]
}
/** Fotos stehen nur einmal am Projekt, nicht in jedem Zwischenstand */
export type ProjectState = Omit<Project, 'saves' | 'photos' | 'synced'>
export interface ProjectSave { readonly id: string; readonly at: number; readonly state: ProjectState }
