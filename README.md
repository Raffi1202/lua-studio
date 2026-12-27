# Lua Studio V2

**English** · [Deutsch](README.de.md)

This project is open source and free. If you like it, you can support it with a donation:

<a href="https://paypal.me/RaphaelHunziker"><img src=".github/paypal-donate.png" alt="Donate with PayPal" width="200"></a>

> **Download for Windows and Mac:** [latest release](https://github.com/Raffi1202/lua-studio-v2/releases/latest) · all versions: [CHANGELOG.md](CHANGELOG.md)

Program for Windows and Mac: build your own telemetry displays for FrSky radios with Ethos and load them onto the radio by USB. One Lua widget for all model types: Electric, Heli, Jet, Glider, DLG and Gas Engine.

![Display on the radio, 800 × 480 (Ethos simulator)](projects/ui/hilfe/en/radio-live.webp)

![Step 4: arrange the tiles](projects/ui/hilfe/en/app-build.webp)

![Step 5: warnings and alarms](projects/ui/hilfe/en/app-alarms.webp)

- **Tiles:** place, resize and colour them freely, several pages, own pictures, light or dark.
- **Templates:** ready-made pages, also made from the sensors of your model.
- **Alarms:** up to five warnings and one alarm per value, each with colour, sound, speech and vibration.
- **Flight modes:** taken from the radio and announced by voice in German or English.
- **Simulation:** see pages and alarms on the PC for every display size before loading.
- **Radio:** load, edit and delete layouts by USB, or save a ZIP file for the FrSky Suite.

## Quick start

1. Download the file for your computer from the [latest release](https://github.com/Raffi1202/lua-studio-v2/releases/latest): `Windows.zip`, `mac-arm64.dmg` (Mac with Apple chip) or `mac-x64.dmg` (Mac with Intel). Unpack the ZIP file, or open the DMG and drag the program to Applications. Then start it. It is not signed: on Windows choose “Run anyway”, on Mac “Open anyway”.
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
| Source code: structure and building | [docs/Aufbau.md](docs/Aufbau.md) (German) |
| Bugs and wishes | GitHub › Issues › New issue |

## Related projects

| Project | What it does |
|---|---|
| [Electric](https://github.com/Raffi1202/electric-lua) | Ethos widget for electric planes |
| [Heli](https://github.com/Raffi1202/heli-lua) | Ethos widget for helicopters with telemetry |
| [Jet](https://github.com/Raffi1202/jet-lua) | Ethos widget for turbines |
| [Glider](https://github.com/Raffi1202/glider-lua) | Ethos widget for gliders |
| [DLG](https://github.com/Raffi1202/dlg-lua) | Ethos widget for discus launch gliders |
| [Gas Engine ECU / Carb](https://github.com/Raffi1202/gas-engine-lua) | Ethos widgets for gas engines |

## License

GPL-3.0, see [LICENSE](LICENSE).
