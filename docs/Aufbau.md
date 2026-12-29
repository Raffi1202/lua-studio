# Aufbau von Lua Studio

Baukasten für eigene Ethos-Anzeigen. Eigenes Programm und zugleich einbaubare Seite für die FrSky Suite (Angular 20.3, Material 20.2, ngx-translate 17).

| Paket | Inhalt |
|---|---|
| `@lua-studio/core` | Katalog, Projekt, Alarme, Auslastung, Zeichnung. Reines TypeScript, keine Abhängigkeiten |
| `@lua-studio/ui` | Seite und Assistent als Angular-Bibliothek |
| `projects/app`, `electron/` | eigenes Programm, dünne Hülle um die beiden Pakete; `electron/funke.cjs` liest und schreibt die Funke über das USB-Laufwerk, `electron/update.cjs` holt neue Fassungen von GitHub |
| `lua/luabuild` | das Lua für die Funke, für alle Projekte gleich; die Gestaltung liegt je Projekt als Datei in `layouts/` |
| `tools`, `bau` | Skripte und Symbole zum Bauen und Packen |

## Was es kann

| Bereich | Inhalt |
|---|---|
| Kacheln | verschieben, Grösse, Darstellung, Titel (auch eigener), Min/Max/Ø, eigene Farbe, Strich am Rand; nach Thema geordnet, dazu eine leere Kachel für ein Bild |
| Meine | gestaltete Kachel speichern und in allen Projekten wieder einsetzen |
| Kopfleiste | vier Plätze: Modellname, Uhrzeit, Seite, Senderakku oder ein Messwert, als Zahl oder Balken |
| Fenster | Normal oder Kompakt |
| Farben | fertige Sätze oder jede Farbe frei |
| Ältere Fassungen | bis 20 je Projekt, zurückholen |
| Empfang | je Zeile: zeigen, Name, Farbe, rechts klein nichts, Min oder RSSI |
| Alarmleiste | immer da, immer oben; Breite wählbar, der Platz daneben ist für Kacheln frei |
| Flugphasenleiste | wie jede Kachel aus der Auswahl einsetzen und entfernen; im Raster überallhin verschiebbar, auf vollen Seiten machen die Kacheln Platz; Breite, Höhe, Textgrösse, Farbe je Flugphase |
| Anzeigen aus den bestehenden Luas | Akku liegend/stehend/in Segmenten, Zellen, Tank, Zylinder, Empfang je Funkband |
| Alarme | je Wert bis 5 Warnungen und ein Alarm, jede Grenze mit eigener Farbe, Ton, Ansage, Vibration |
| Simulation | laufende Beispielwerte, Alarme, Flugphasen, alle Displaygrössen, mit den Schriftmassen der Funken |
| Fehlerbericht | in der Hilfe: Beschreibung, Projekt ohne Bilder, Angaben der Funke, Sensoren und Fehler des Luas (`luabuild/fehler.txt`) als ZIP, nur lokal gespeichert |
| Funke | direkt per USB im Modus «Seriell»; der Modus «Ethos Suite» (Laufwerk) geht weiterhin und dient als Ausweg, wenn «Seriell» nicht klappt: Layouts ansehen, laden, bearbeiten, löschen, trennen; das Projekt liegt als `layouts/lb-….json` dabei |
| Export | ZIP für die FrSky Suite (Lua-Bibliothek, lokale ZIP), samt zugeschnittener Fotos |

| Fotos und Ablage | |
|---|---|
| Eingabe | JPG, PNG und was der Browser sonst lesen kann, kein SVG |
| Gespeichert | auf Displaygrösse verkleinert, JPEG, mit Durchsicht PNG |
| Grenze | rund 1 MB je Bild, rund 2,2 MB je Projekt |
| Nicht mehr benutzte | bleiben auswählbar, bis ein neues Bild den Platz braucht; dann mit Hinweis entfernt |
| Ort | eigenes Programm: Datenordner «Lua Builder» (IndexedDB); in der Suite die Ablage der Suite |

## Auf der Funke

| Bereich | Inhalt |
|---|---|
| Widget | «Lua Studio» (`luabld`), Vollbild ohne Rand oder kompakt mit Leisten, deutsch und englisch |
| Werte | Elektro-Antrieb, Zellen, Verbrauch, Empfang, Höhe, Vario, Flugzeit; Werte ohne Daten zeigen «--», der Export nennt sie |
| Sensoren | werden beim ersten Start gesucht, im Widget-Menü änderbar |
| Alarme | je Wert die schwerste erreichte Grenze; Warnung einmal, Alarm alle 10 s |
| Seiten | wischen, Drehrad oder PAGE (kurz vor, lang zurück; nach der letzten Seite weiter zum nächsten Bildschirm) |
| Mehrere Projekte | jedes hat seine Datei; Auswahl im Widget-Menü unter «Layout» |
| Auslastung | Befehle je Bild, gemessen; Grenze von Ethos 20'000 |

## Starten

```
npm install
npm run bauen
npm start
```

EXE und DMG baut GitHub: Actions › Bauen › Run workflow.

## Neue Fassung veröffentlichen

Das Programm liest die Releases dieses Repos. Damit es sich selbst aktualisieren kann, braucht jeder Release:

| Was | Wie |
|---|---|
| Tag | `v1.2.3`, gleich wie `package.json`; keine Vorabversion und kein Entwurf |
| Text | der Abschnitt aus `CHANGELOG.md`: englische Punkte, die Zeile `**Deutsch**`, deutsche Punkte |
| Dateien | `Lua-Studio-1.2.3-win-x64.exe`, `Lua-Studio-1.2.3-mac-arm64.dmg`, `Lua-Studio-1.2.3-mac-x64.dmg`, nicht gepackt |

Die Prüfsumme kommt von GitHub. Vor dem ersten Start einer anderen Fassung kopiert das Programm Projekte und Einstellungen in den Datenordner unter `Sicherungen`, die letzten drei bleiben.

## In die Suite einhängen

```ts
// Provider der Anwendung
provideLuaStudio({ store: () => new MyProjectStore(), runtime: () => myLuabuildFiles(), radio: () => myRadioPort })

// Route
{ path: 'lua-studio', loadChildren: () => import('@lua-studio/ui').then((m) => m.LUA_STUDIO_ROUTES) }
```

`ProjectStore`, `RadioPort` und `runtime` (Dateien aus `lua/luabuild`) sind die einzigen Anschlüsse nach aussen (`projects/core/src/lib/ports.ts`). `loadTiles`/`saveTiles` sind freiwillig; ohne sie fehlt die Gruppe «Meine». Texte liegen unter `LuaStudio.…`, Farben kommen aus den `--fs-…`-Variablen.
