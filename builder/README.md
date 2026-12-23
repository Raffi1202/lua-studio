# Lua Builder

Baukasten für eigene Ethos-Anzeigen. Eigenes Programm und zugleich einbaubare Seite für die FrSky Suite (Angular 20.3, Material 20.2, ngx-translate 17).

| Paket | Inhalt |
|---|---|
| `@lua-builder/core` | Katalog, Projekt, Alarme, Auslastung, Zeichnung. Reines TypeScript, keine Abhängigkeiten |
| `@lua-builder/ui` | Seite und Assistent als Angular-Bibliothek |
| `projects/app`, `electron/` | eigenes Programm, dünne Hülle um die beiden Pakete |

## Was es kann

| Bereich | Inhalt |
|---|---|
| Kacheln | verschieben, Grösse, Darstellung, Titel (auch eigener), Min/Max/Ø, eigene Farbe, Strich am Rand; nach Thema geordnet, dazu eine leere Kachel für ein Bild |
| Meine | gestaltete Kachel speichern und in allen Projekten wieder einsetzen |
| Kopfleiste | vier Plätze: Modellname, Uhrzeit, Seite, Senderakku oder ein Messwert, als Zahl oder Balken |
| Fenster | Normal oder Kompakt |
| Farben | fertige Sätze oder jede Farbe frei |
| Zwischenstände | bis 20 je Projekt, zurückholen |
| Empfang | je Zeile: zeigen, Name, Farbe, rechts klein nichts, Min oder RSSI |
| Alarmleiste | immer da, immer oben; Breite wählbar, der Platz daneben ist für Kacheln frei |
| Flugphasenleiste | wie jede Kachel aus der Auswahl einsetzen und entfernen; im Raster überallhin verschiebbar, auf vollen Seiten machen die Kacheln Platz; Breite, Höhe, Textgrösse, Farbe je Flugphase |
| Anzeigen aus den bestehenden Luas | Akku liegend/stehend/in Segmenten, Zellen, Tank, Zylinder, Empfang je Funkband |
| Alarme | je Wert bis 5 Warnungen und ein Alarm, jede Grenze mit eigener Farbe, Ton, Ansage, Vibration |
| Simulation | laufende Beispielwerte, Alarme, Flugphasen, alle Displaygrössen |

| Fotos und Ablage | |
|---|---|
| Eingabe | JPG, PNG und was der Browser sonst lesen kann, kein SVG |
| Gespeichert | auf Displaygrösse verkleinert, JPEG, mit Durchsicht PNG |
| Grenze | rund 1 MB je Bild, rund 2,2 MB je Projekt |
| Nicht mehr benutzte | bleiben auswählbar, bis ein neues Bild den Platz braucht; dann mit Hinweis entfernt |
| Ort | eigenes Programm: Datenordner «Lua Builder» (IndexedDB); in der Suite die Ablage der Suite |

## Starten

```
npm install
npm run bauen
npm test
npm start
```

## In die Suite einhängen

```ts
// Provider der Anwendung
provideLuaBuilder({ store: () => new MyProjectStore(), radio: () => myRadioPort })

// Route
{ path: 'lua-builder', loadChildren: () => import('@lua-builder/ui').then((m) => m.LUA_BUILDER_ROUTES) }
```

`ProjectStore` und `RadioPort` sind die einzigen Anschlüsse nach aussen (`projects/core/src/lib/ports.ts`). `loadTiles`/`saveTiles` sind freiwillig; ohne sie fehlt die Gruppe «Meine». Texte liegen unter `LuaBuilder.…`, Farben kommen aus den `--fs-…`-Variablen.
