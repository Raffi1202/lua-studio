# Lua Studio

[English](README.md) · **Deutsch**

Dieses Projekt ist Open Source und kostenlos. Wenn es dir gefällt, kannst du es mit einer Spende unterstützen:

<a href="https://paypal.me/RaphaelHunziker"><img src=".github/paypal-spenden.png" alt="Spenden mit PayPal" width="200"></a>

> **Download für Windows und Mac:** [neuester Release](https://github.com/Raffi1202/lua-studio/releases/latest) · alle Versionen: [CHANGELOG.md](CHANGELOG.md)

Programm für Windows und Mac: eigene Telemetrie-Anzeigen für FrSky-Funken mit Ethos zusammenstellen und per USB auf die Funke laden. Ein Lua-Widget für alle Modellarten: Electric, Heli, Jet, Glider, DLG und Gas Engine.

![Anzeige auf der Funke, 800 × 480 (Ethos-Simulator)](projects/ui/hilfe/de/radio-live.webp)

![Schritt 4: Kacheln anordnen](projects/ui/hilfe/de/app-build.webp)

![Schritt 5: Warnungen und Alarme](projects/ui/hilfe/de/app-alarms.webp)

- **Kacheln:** frei anordnen, Grösse und Farbe wählen, mehrere Seiten, eigene Bilder, hell oder dunkel.
- **Vorlagen:** fertige Seiten, auch passend zu den Sensoren deines Modells.
- **Alarme:** je Wert bis zu fünf Warnungen und ein Alarm, jeweils mit Farbe, Ton, Ansage und Vibration.
- **Flugphasen:** kommen von der Funke und werden deutsch oder englisch angesagt.
- **Simulation:** Seiten und Alarme vor dem Laden am PC ansehen, für jede Displaygrösse.
- **Funke:** Layouts per USB laden, bearbeiten und löschen, oder als ZIP-Datei für die FrSky Suite speichern.

## Schnellstart

1. Datei für deinen Computer vom [neuesten Release](https://github.com/Raffi1202/lua-studio/releases/latest) herunterladen: `win-x64.exe` (Windows), `mac-arm64.dmg` (Mac mit Apple-Chip) oder `mac-x64.dmg` (Mac mit Intel). Unter Windows die Datei einfach starten, es wird nichts installiert. Auf dem Mac die DMG öffnen und das Programm in «Programme» ziehen. Das Programm ist nicht signiert. Unter Windows «Weitere Informationen», dann «Trotzdem ausführen» wählen. Auf dem Mac einmal öffnen, dann unter Systemeinstellungen › Datenschutz & Sicherheit «Dennoch öffnen» wählen.
2. Projekt anlegen und die sechs Schritte durchgehen: Modellart, Ausrüstung, Vorlage, Bauen, Alarme, Funke.
3. Funke per USB anschliessen und auf der Funke **Seriell** wählen.
4. In Schritt 6 **Auf die Funke laden** drücken und warten, bis «Geladen» dasteht.
5. **Funke trennen** drücken, Kabel abziehen und die Funke neu starten.
6. Auf der Funke einen Bildschirm anlegen und das Widget **Lua Studio** wählen.

Die Anleitung mit Bildern steht im Programm unter **Hilfe**.

## Updates

Das Programm sucht beim Start nach einer neuen Version und zeigt, was neu ist. **Jetzt aktualisieren** lädt und prüft sie, dann startet das Programm neu. Projekte, eigene Kacheln und Vorlagen bleiben und werden vor dem ersten Start der neuen Version gesichert. Unter Windows bekommt die neue Datei einen Namen mit der neuen Nummer, die alte kommt in den Papierkorb. Verknüpfungen legst du danach neu an. Bei GitHub wird nur die Liste der Releases abgefragt, über dich und deine Modelle wird nichts gesendet.

Ist das Lua auf der Funke älter als das Programm, erscheint **Lua aktualisieren**, sobald die Funke angeschlossen ist. Layouts und Einstellungen auf der Funke bleiben.

## Unterstützte Funken

| Display | Funken |
|---|---|
| 800 × 480 | Reihen X20 und X18R/X18RS, XE, XE-S |
| 640 × 360 | Twin X14 |
| 480 × 320 | X18, Twin X Lite |

Das Laden über USB («Seriell») braucht Ethos 26 oder neuer.

## Dokumentation

| Was | Wo |
|---|---|
| Anleitung und Hilfe | im Programm unter Hilfe |
| Versionen | [CHANGELOG.md](CHANGELOG.md) |
| Quellcode: Aufbau und Bauen | [docs/Aufbau.md](docs/Aufbau.md) |
| Fehler und Wünsche | GitHub › Issues › New issue |

## Die früheren Luas

Lua Studio ersetzt die einzelnen Widgets [Electric](https://github.com/Raffi1202/electric-lua), [Heli](https://github.com/Raffi1202/heli-lua), [Jet](https://github.com/Raffi1202/jet-lua), [Glider](https://github.com/Raffi1202/glider-lua), [DLG](https://github.com/Raffi1202/dlg-lua) und [Gas Engine](https://github.com/Raffi1202/gas-engine-lua). Sie sind archiviert: weiterhin zum Herunterladen da, aber nicht mehr weiterentwickelt.

## Lizenz

GPL-3.0, siehe [LICENSE](LICENSE).
