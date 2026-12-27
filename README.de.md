# Lua Studio V2

[English](README.md) · **Deutsch**

Dieses Projekt ist Open Source und kostenlos. Wenn es dir gefällt, kannst du es mit einer Spende unterstützen:

<a href="https://paypal.me/RaphaelHunziker"><img src=".github/paypal-spenden.png" alt="Spenden mit PayPal" width="200"></a>

Programm für Windows und Mac: eigene Telemetrie-Anzeigen für FrSky-Funken mit Ethos zusammenstellen und per USB auf die Funke laden. Ein Lua-Widget für alle Modellarten: Electric, Heli, Jet, Glider, DLG und Gas Engine.

| Bauen | Simulieren |
|---|---|
| ![Schritt 4: Kacheln auf der Seite](projects/ui/hilfe/de/app-build.webp) | ![Simulation mit Beispielwerten](projects/ui/hilfe/de/app-sim.webp) |

- **Kacheln:** frei anordnen, Grösse und Farbe wählen, mehrere Seiten, eigene Bilder, hell oder dunkel.
- **Vorlagen:** fertige Seiten, auch passend zu den Sensoren deines Modells.
- **Alarme:** je Wert bis zu fünf Warnungen und ein Alarm, jeweils mit Farbe, Ton, Ansage und Vibration.
- **Flugphasen:** kommen von der Funke und werden deutsch oder englisch angesagt.
- **Simulation:** Seiten und Alarme vor dem Laden am PC ansehen, für jede Displaygrösse.
- **Funke:** Layouts per USB laden, bearbeiten und löschen, oder als ZIP-Datei für die FrSky Suite speichern.

## Schnellstart

1. ZIP-Datei entpacken und das Programm starten. Es ist nicht signiert: unter Windows «Trotzdem ausführen», auf dem Mac «Dennoch öffnen» wählen.
2. Projekt anlegen und die sechs Schritte durchgehen: Modellart, Ausrüstung, Vorlage, Bauen, Alarme, Funke.
3. Funke per USB anschliessen und auf der Funke **Seriell** wählen.
4. In Schritt 6 **Auf die Funke laden** drücken und warten, bis «Geladen» dasteht.
5. **Funke trennen** drücken, Kabel abziehen und die Funke neu starten.
6. Auf der Funke einen Bildschirm anlegen und das Widget **Lua Studio V2** wählen.

Die Anleitung mit Bildern steht im Programm unter **Hilfe**.

## Unterstützte Funken

| Display | Funken |
|---|---|
| 800 × 480 | Reihen X20 und X18R/X18RS |
| 640 × 360 | Twin X14 |
| 480 × 320 | X18, Twin X Lite |
| 480 × 272 | X10, X12S (mit Ethos) |

## Dokumentation

| Was | Wo |
|---|---|
| Anleitung und Hilfe | im Programm unter Hilfe |
| Versionen | [CHANGELOG.md](CHANGELOG.md) |
| Aufbau und FrSky Suite | [docs/Aufbau.md](docs/Aufbau.md) |
| Fehler und Wünsche | GitHub › Issues › New issue |

## Quellcode

| Ordner | Inhalt |
|---|---|
| `projects/core` | Katalog, Projekt, Alarme, Zeichnung (reines TypeScript) |
| `projects/ui` | Seiten und Assistent als Angular-Bibliothek, einbaubar in die FrSky Suite |
| `projects/app`, `electron` | das Programm selbst |
| `lua/luabuild` | das Lua für die Funke |
| `tests` | Tests für Programm und Lua |
| `tools`, `bau` | Skripte und Symbole zum Bauen und Packen |

| Aufgabe | Befehl |
|---|---|
| Einrichten | `npm install` |
| Bauen | `npm run bauen` |
| Testen | `npm test` (nach dem Bauen, braucht Lua 5.4) |
| Starten | `npm start` |
| EXE und DMG | Actions › Bauen › Run workflow |

## Lizenz

GPL-3.0, siehe [LICENSE](LICENSE).
