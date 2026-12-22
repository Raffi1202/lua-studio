<img src="bau/logo/lua-studio-logo.svg" alt="Lua-Studio logo" width="96" align="right">

# Lua V2

Private test copy of Lua-Studio 0.18.1 (state 22.12.2026), fully separate from it. Goal: the look and the technology of the FrSky Suite (Electron, Angular, TypeScript, Angular Material), so it can be built into the Suite.

🇬🇧 English · 🇩🇪 [Deutsch](README.de.md) · Documentation: [Wiki (English)](wiki/Home.md#english)

This project is open source and free. If you like it, you can support it with a donation:

<a href="https://paypal.me/RaphaelHunziker"><img src=".github/paypal-donate.png" alt="Donate with PayPal" width="200"></a>

> **Stable release.**

A program for Mac and Windows that belongs to our FrSky Ethos Lua widgets (Electric, Heli, Jet, Glider, Gas Engine, DLG). Principle: **the PC thinks, the radio displays.**

**Radio live:** your FrSky radio's display appears on the computer and you operate the radio with mouse and keyboard, over USB in the radio's serial mode. **Models:** set up boxes, limits and settings of the Luas per model on the PC and transfer them to the radio – or prepare a model without the radio and export it to the SD card.

![Lua-Studio step 3 «Adjust» with the preview of the Electric widget (full screen)](docs/bilder/Studio%20live%20EN.png)

*Models view with a prepared model, no radio connected.*


> **Renamed 21 Nov 2026:** Elektro → Electric, Segler → Glider, Motoren ECU/Vergaser → Gas Engine ECU/Carb, Heli RF → Heli. Lua-Studio 0.5.0 moves your projects on the PC to the new names and recognises old studio files on the radio.

## Radios

FrSky radios with Ethos 26.2 or newer and a colour display (radios X18RS/X20S/X20PRO, X14, X18/Twin X Lite and X10/X12S), on Mac and Windows.

## Quick start

1. Download from the latest release: `…-mac-arm64.dmg` (Mac with Apple silicon), `…-mac-x64.dmg` (Mac with Intel) or `…-win-x64.exe` (Windows).
2. Install or start it. The programs are not signed: Mac «Open anyway», Windows «Run anyway» (manual chapter 3).
3. Switch on the radio, connect it by USB, choose **Serial** on the radio.
4. In the studio choose the radio (●) and click **Connect**.
5. **Allow** remote control on the radio. The display appears in the studio.

**Manual:** [Wiki](wiki/Home.md#english) · [English (PDF)](docs/Lua-Studio%20-%20Manual.pdf) · [Deutsch (PDF)](docs/Lua-Studio%20-%20Anleitung.pdf) ·
**Report a problem:** in the app Help › Error log › «Save for support (ZIP)», attach the ZIP to an issue.

## Four steps (from 0.18.0)

1. **Model:** choose a model of the radio or a prepared one, or create a new one.
2. **Preset:** choose a preset by its picture.
3. **Adjust:** swap values (drag a value onto another place, or click a place and pick its value from the list), set limits and settings.
4. **To the radio:** write the studio file to the radio or save it to an SD card.

The free layout editor (placing, decoration, templates, size guard) is under Help → **Advanced**.

## Tutorial, undo, update notice (from 0.13.0)

- **Tutorial:** a guided tour with 4 steps on the first start and via Help → Tutorial (see the [wiki](wiki/en/Tutorial.md)).
- **Undo / redo:** every layout change, buttons ↶ ↷, Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z or Ctrl+Y.
- **New version notice:** on start Lua-Studio asks the public GitHub API at most once a day for newer releases and shows a bar with a link to the release page. No download, no installation, no personal data sent (only the normal request to api.github.com). Off via Help → Check for updates.

## One layout for all models (from 0.14.0)

Transfer or «Save as file» with «All models (default)»: the file `Standard.<lua>.lua` is used by the Lua for every model without its own studio file (needs a new version of the Lua). Changes on the radio stay per model.

## Supported Luas

| Lua | Studio support |
|---|---|
| [Electric](https://github.com/Raffi1202/electric-lua) 0.15.1 | format 2, «also when motor off» |
| [Heli](https://github.com/Raffi1202/heli-lua) 1.21.1 | format 2, «also when motor off» |
| [Jet](https://github.com/Raffi1202/jet-lua) 0.13.1 | format 2, «also when motor off» |
| [Glider](https://github.com/Raffi1202/glider-lua) 0.11.1 | format 1, «also when motor off» |
| [Gas Engine ECU / Carb](https://github.com/Raffi1202/gas-engine-lua) 1.18.1 / 0.18.1 | format 1, «also when motor off» |
| [DLG](https://github.com/Raffi1202/dlg-lua) 0.7.1 (discus launch glider) | format 2, FLIGHT page only; no motor switch |

Luas with format 2 also get decoration and templates; for format 1 the studio writes the file without them. Symbols and bold units are **removed from 0.11.0**: old projects load without them (one-time note), old symbol images on the radio are offered for deletion.

## Known limitations

- **Frame rate:** about 25 frames per second (radio answers in about 5–20 ms).
- The programs are not signed (no certificates from Apple or Microsoft).
- «Models» only writes to the radio folder `scripts/studio` (old files are backed up on the PC) and needs a Lua with studio support.

## License

GPL-3.0-or-later, see [LICENSE](LICENSE).

## Related projects

| Project | What it does |
|---|---|
| [Electric](https://github.com/Raffi1202/electric-lua) | Ethos widget for electric models |
| [Heli](https://github.com/Raffi1202/heli-lua) | Ethos widget for helicopters with telemetry (any flybarless system) |
| [Jet](https://github.com/Raffi1202/jet-lua) | Ethos widget for turbines (several ECU brands) |
| [Glider](https://github.com/Raffi1202/glider-lua) | Ethos widget for gliders (vario, thermals) |
| [DLG](https://github.com/Raffi1202/dlg-lua) | Ethos widget for discus launch gliders (launch height, F3K) |
| [Gas Engine ECU / Carb](https://github.com/Raffi1202/gas-engine-lua) | Ethos widgets for gas engines |
