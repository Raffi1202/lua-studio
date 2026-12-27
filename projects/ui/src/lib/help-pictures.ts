import type { LocalText } from '@lua-studio/core'

interface Side { readonly marks: readonly (readonly number[])[]; readonly data: string }
/** Bild mit Rahmen in Prozent (links, oben, Breite, Höhe; 1 = Nummer unten rechts) und Inhalt als WebP in Base64 */
export interface HelpPictureData { readonly w: number; readonly h: number; readonly de: Side; readonly en: Side }
/** Bild zu einem Eintrag; notes[i] erklärt den Rahmen first + i */
export interface HelpFigure { readonly picture: string; readonly notes: readonly LocalText[]; readonly first: number }

const fig = (picture: string, ...notes: [string, string][]): HelpFigure => ({ picture, notes: notes.map(([de, en]) => ({ de, en })), first: 1 })
/** Ablauf über mehrere Bilder: die Rahmen zählen weiter */
const steps = (...l: HelpFigure[]): readonly HelpFigure[] => l.map((f, i) => ({ ...f, first: 1 + l.slice(0, i).reduce((n, x) => n + x.notes.length, 0) }))
const PROJECTS = fig('app-projects', ['Neues Projekt anlegen', 'Create a new project'])
const MODEL = fig('app-model', ['Name des Projekts', 'Name of the project'], ['Modellart anklicken, mehrere gehen', 'Click the model type, several are possible'], ['Dein Modell auf der Funke', 'Your model on the radio'], ['Weiter zum nächsten Schritt', 'On to the next step'])
const EQUIPMENT = fig('app-equipment', ['Angaben zu deinem Modell', 'Details of your model'], ['Öffnet dieses Wiki', 'Opens this wiki'])
const SENSORS = fig('app-sensors', ['Der Wert', 'The value'], ['Sein Sensor, «Automatisch» oder von Hand', 'Its sensor, “Automatic” or by hand'], ['Hier steht, ob etwas fehlt', 'Shows whether something is missing'])
const UNKNOWN = fig('app-unknown', ['Nummer, ID und letzter Wert', 'Number, ID and last value'], ['Geräte, zu denen die Nummer passt', 'Devices the number matches'])
const TEMPLATE = fig('app-template', ['Aus den Sensoren deines Modells', 'From the sensors of your model'], ['Fertige Seiten', 'Ready-made pages'])
const CHECK = fig('app-check', ['Rot sperrt das Laden, hier gleich eintragen', 'Red locks loading, enter it right here'], ['Hinweis, Laden geht trotzdem', 'A hint, loading still works'], ['Wird frei, sobald nichts Rotes mehr dasteht', 'Becomes active once nothing red is left'])
const BUILD = fig('app-build', ['Kacheln zum Hinzufügen', 'Tiles to add'], ['Gewählte Kachel, ziehen verschiebt sie', 'Selected tile, drag to move it'], ['Ecke ziehen ändert die Grösse', 'Drag the corner to resize'], ['Einstellungen der Kachel', 'Settings of the tile'], ['Weitere Seite', 'Another page'])
const TILE = fig('app-tile', ['Unter «Meine» speichern', 'Save under “Mine”'], ['Kachel von der Seite nehmen', 'Remove the tile from the page'], ['Darstellung wählen', 'Choose the display type'], ['Titel aus, an oder eigener Text', 'Title off, on or your own text'], ['Min, Max oder Ø klein darunter', 'Min, max or Ø small below'], ['Eigene Farbe', 'Own colour'], ['Farbiger Strich am Rand', 'Coloured stripe at the edge'])
const ALARMS = fig('app-alarms', ['Grenze', 'Limit'], ['Farbe', 'Colour'], ['Ton', 'Sound'], ['Ansage', 'Speech'], ['Vibration', 'Vibration'], ['Weitere Warnung', 'Another warning'], ['Priorität', 'Priority'])
const SIM = fig('app-sim', ['Seite wechseln', 'Switch pages'], ['Anhalten und weiterlaufen lassen', 'Pause and resume'], ['Alarm auslösen', 'Trigger an alarm'], ['Displaygrösse einer anderen Funke', 'Display size of another radio'])
const SAVE = fig('app-radio', ['Direkt auf die angeschlossene Funke', 'Straight onto the connected radio'], ['ZIP-Datei für die FrSky Suite', 'ZIP file for the FrSky Suite'], ['Hier steht, ob die Funke verbunden ist', 'Shows whether the radio is connected'], ['Vor dem Abziehen des Kabels drücken', 'Press before unplugging the cable'])
const ONRADIO = fig('app-onradio', ['Lädt dieses Projekt auf die Funke', 'Loads this project onto the radio'], ['Öffnet das Projekt von der Funke', 'Opens the project from the radio'], ['Löscht es auf der Funke, nach einer Rückfrage', 'Deletes it on the radio after asking'])
const LUAUPDATE = fig('app-luaupdate', ['Ersetzt nur das Programm auf der Funke', 'Replaces only the program on the radio'], ['Hier steht, ob etwas umgestellt wird', 'Shows whether a setting is changed'], ['Was danach anders ist', 'What is different afterwards'], ['Was behoben ist', 'What is fixed'])
const SUITE = fig('suite', ['«Lua-Bibliothek» öffnen', 'Open “Lua library”'], ['Hier klicken und die ZIP-Datei wählen', 'Click here and choose the ZIP file'])
const MENU_TOP = fig('radio-menu', ['Welches Projekt das Widget zeigt', 'Which project the widget shows'], ['Sensoren zuweisen lassen', 'Have the sensors assigned'], ['Verbrauch, Flugzeit und Min/Max neu beginnen', 'Restart used, flight time and min/max'], ['Flug nur aufzeichnen, solange dieser Schalter so steht', 'Record a flight only while this switch is in this position'])
const MENU = steps(MENU_TOP, fig('radio-menu2', ['Sensoren ansehen oder ändern', 'See or change the sensors'], ['Grenzen und Meldungen der Alarme', 'Limits and reports of the alarms'], ['Was in diesem Modell anders ist als am PC', 'What differs in this model from the PC']))
const TURBINE = fig('radio-turbine2', ['Erkannter Hersteller', 'Detected manufacturer'], ['Hersteller selbst wählen', 'Choose the manufacturer yourself'], ['Tankgrösse dieses Modells', 'Tank size of this model'], ['Rest oder Verbrauch', 'Remaining or used'])
const GAS = fig('radio-gas', ['Tankgrösse dieses Modells', 'Tank size of this model'], ['Menge je Impuls des Kraftstoffzählers', 'Amount per pulse of the fuel counter'])
const BATTERY = fig('radio-battery', ['Woraus Akku % gerechnet wird', 'What battery % is based on'], ['Zellenzahl und Kapazität', 'Cell count and capacity'], ['Schalterstellung für Motor aus', 'Switch position for motor off'], ['Kanal oder Knüppel für Gas', 'Channel or stick for throttle'], ['Einschalten, wenn «Gas %» verkehrt läuft', 'Turn on if “Throttle %” runs the wrong way'])

/** Bilder je Eintrag des Wikis */
export const HELP_FIGURES: Readonly<Record<string, readonly HelpFigure[]>> = {
  'start:1': steps(fig('radio-model2', ['Auf der zweiten Seite «Telemetrie» öffnen', 'Open “Telemetry” on the second page']), fig('radio-telemetry', ['Die drei Punkte antippen', 'Tap the three dots']), fig('radio-discover', ['«Sensoren suchen» wählen', 'Choose “Discover new sensors”'])),
  'start:2': steps(PROJECTS, MODEL, SENSORS),
  'start:3': steps(TEMPLATE, BUILD),
  'start:4': [ALARMS],
  'start:5': [SIM],
  'start:6': steps(CHECK, SAVE, fig('radio-plus', ['«+» legt einen neuen Bildschirm an', '“+” creates a new screen']), fig('radio-widget', ['«Widget» antippen und «Lua Studio V2» wählen', 'Tap “Widget” and choose “Lua Studio V2”'])),
  'start:7': [fig('radio-live')],
  'start:8': [MENU_TOP],
  'start:9': MENU,
  'eq:band': [EQUIPMENT], 'template': [TEMPLATE], 'template:suggest': [TEMPLATE], 'build:fit': [BUILD], 'sensors:list': [SENSORS], 'sensors:unknown': [UNKNOWN], 'radio:before': [CHECK], 'model:radio': [MODEL],
  'build:library': [BUILD],
  'tile:own': [TILE],
  'build:settings': [fig('app-settings', ['Öffnet die Einstellungen', 'Opens the settings'], ['Anzeige, Kopfleiste oder Farben', 'Display, top bar or colours'], ['Vollbild oder kleineres Feld', 'Full screen or smaller field'], ['Breite der Alarmleiste', 'Width of the alarm bar'], ['Striche aller Kacheln', 'Stripes of all tiles'])],
  'bar:header': [fig('app-header', ['Kopfleiste antippen', 'Click the top bar'], ['Für jeden Platz einen Wert wählen', 'Choose a value for each place'])],
  'bar:phase': [fig('app-phase', ['Ziehen verschiebt sie, an den Rändern ändert sich die Grösse', 'Drag to move it, drag the edges to resize'], ['Textgrösse', 'Text size'], ['Name und Farbe jeder Flugphase', 'Name and colour of each flight mode'])],
  'colors': [fig('app-colors', ['Fertige Farbsätze', 'Ready-made colour sets'], ['Jede Farbe einzeln', 'Each colour individually'])],
  'project:new': [PROJECTS], 'project:name': [MODEL], 'model:type': [MODEL], 'eq:batteryType': [EQUIPMENT],
  'alarm:limit': [ALARMS], 'alarm:prio': [ALARMS], 'sim:open': [SIM],
  'radio:load': [SAVE], 'radio:lua': [LUAUPDATE], 'radio:list': [ONRADIO], 'radio:edit': [ONRADIO], 'radio:install': [SUITE],
  'radio:widget': steps(
    fig('radio-model', ['Im Modell unten auf dieses Symbol tippen', 'In the model tap this symbol at the bottom']),
    fig('radio-plus', ['«+» legt einen neuen Bildschirm an', '“+” creates a new screen']),
    fig('radio-layout', ['«Vollbild» wählen', 'Choose “Full screen”']),
    fig('radio-field', ['Ins leere Feld tippen', 'Tap the empty field']),
    fig('radio-widget', ['«Widget» antippen und «Lua Studio V2» wählen', 'Tap “Widget” and choose “Lua Studio V2”']),
  ),
  'radio:layout': [MENU_TOP],
  'radio:sensors': steps(
    fig('radio-model2', ['Auf der zweiten Seite «Telemetrie» öffnen', 'Open “Telemetry” on the second page']),
    fig('radio-telemetry', ['Die drei Punkte antippen', 'Tap the three dots']),
    fig('radio-discover', ['«Sensoren suchen» wählen', 'Choose “Discover new sensors”']),
    fig('radio-find', ['Danach im Widget-Menü «Suchen» drücken', 'Then press “Search” in the widget menu']),
  ),
  'radio:check': [fig('radio-live')],
  'menu:layout': [MENU_TOP], 'menu:record': [MENU_TOP], 'menu:alarms': [{ ...MENU[1], first: 1 }],
  'menu:sensors': [fig('radio-sensors', ['Antippen und den Sensor wählen', 'Tap to choose the sensor'])],
  'menu:maker': [TURBINE], 'menu:pulse': [GAS], 'menu:battery': [BATTERY],
  'sens:turbine': [fig('radio-turbine', ['Antippen und den Sensor wählen', 'Tap to choose the sensor'])],
}

/** Kapitel «Darstellungen»: ein Wert, an dem die Darstellung zu sehen ist */
export const VIEW_SAMPLES: Readonly<Record<string, string>> = { number: 'current', ring: 'cellVoltage', bar: 'usedMah', column: 'usedMah', curve: 'altitude', status: 'turbineState', battery: 'batteryPct', segments: 'batteryPct', cells: 'packVoltage', cylinders: 'cylinderMax', tank: 'fuelPct', link: 'signalPct', button: 'usedMah' }
