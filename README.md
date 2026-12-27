# Lua Studio V2

**English** · [Deutsch](README.de.md)

This project is open source and free. If you like it, you can support it with a donation:

<a href="https://paypal.me/RaphaelHunziker"><img src=".github/paypal-donate.png" alt="Donate with PayPal" width="200"></a>

Program for Windows and Mac: build your own telemetry displays for FrSky radios with Ethos and load them onto the radio by USB. One Lua widget for all model types: Electric, Heli, Jet, Glider, DLG and Gas Engine.

| Build | Simulate |
|---|---|
| ![Step 4: tiles on the page](projects/ui/hilfe/en/app-build.webp) | ![Simulation with sample values](projects/ui/hilfe/en/app-sim.webp) |

- **Tiles:** place, resize and colour them freely, several pages, own pictures, light or dark.
- **Templates:** ready-made pages, also made from the sensors of your model.
- **Alarms:** up to five warnings and one alarm per value, each with colour, sound, speech and vibration.
- **Flight modes:** taken from the radio and announced by voice in German or English.
- **Simulation:** see pages and alarms on the PC for every display size before loading.
- **Radio:** load, edit and delete layouts by USB, or save a ZIP file for the FrSky Suite.

## Quick start

1. Unpack the ZIP file and start the program. It is not signed: on Windows choose “Run anyway”, on Mac “Open anyway”.
2. Create a project and go through the six steps: model type, equipment, template, build, alarms, radio.
3. Connect the radio by USB and choose **Serial** on it.
4. In step 6 press **Load onto the radio** and wait until “Loaded” appears.
5. Press **Disconnect radio**, unplug the cable and restart the radio.
6. On the radio add a screen and choose the widget **Lua Studio V2**.

The guide with pictures is in the program under **Help**.

## Supported radios

| Display | Radios |
|---|---|
| 800 × 480 | X20 and X18R/X18RS series |
| 640 × 360 | Twin X14 |
| 480 × 320 | X18, Twin X Lite |
| 480 × 272 | X10, X12S (with Ethos) |

## Documentation

| What | Where |
|---|---|
| Guide and help | in the program under Help |
| Versions | [CHANGELOG.md](CHANGELOG.md) |
| Structure and FrSky Suite | [docs/Aufbau.md](docs/Aufbau.md) (German) |
| Bugs and wishes | GitHub › Issues › New issue |

## Source code

| Folder | Content |
|---|---|
| `projects/core` | catalogue, project, alarms, drawing (TypeScript only) |
| `projects/ui` | pages and assistant as an Angular library, can be built into the FrSky Suite |
| `projects/app`, `electron` | the program itself |
| `lua/luabuild` | the Lua for the radio |
| `tests` | tests for program and Lua |
| `tools`, `bau` | scripts and icons for building and packing |

| Task | Command |
|---|---|
| Set up | `npm install` |
| Build | `npm run bauen` |
| Test | `npm test` (after building, needs Lua 5.4) |
| Start | `npm start` |
| EXE and DMG | Actions › Bauen › Run workflow |

## License

GPL-3.0, see [LICENSE](LICENSE).
