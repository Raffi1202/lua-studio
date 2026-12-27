# Lua Studio V2

Programm für Windows und Mac: eigene Telemetrie-Anzeigen für FrSky-Sender mit Ethos zusammenstellen. 🇬🇧 [English](README.md)

| Ordner | Inhalt |
|---|---|
| `projects/core` | Katalog, Projekt, Alarme, Zeichnung (reines TypeScript) |
| `projects/ui` | Seiten und Assistent als Angular-Bibliothek, einbaubar in die FrSky Suite |
| `projects/app`, `electron` | das Programm selbst |
| `lua/luabuild` | das Lua für die Funke |
| `tests` | Tests für Programm und Lua |
| `tools` | Skripte für Katalog, Hilfebilder und EXE/DMG |
| `docs` | [Aufbau](docs/Aufbau.md), Entscheide, Belastungstest |

| Aufgabe | Befehl |
|---|---|
| Einrichten | `npm install` |
| Bauen | `npm run bauen` |
| Testen | `npm test` (nach dem Bauen, braucht Lua 5.4) |
| Starten | `npm start` |
| EXE und DMG | Actions › Bauen › Run workflow |
