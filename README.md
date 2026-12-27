# Lua Studio V2

Program for Windows and Mac: build your own telemetry displays for FrSky radios with Ethos. 🇩🇪 [Deutsch](README.de.md)

| Folder | Content |
|---|---|
| `projects/core` | catalogue, project, alarms, drawing (TypeScript only) |
| `projects/ui` | pages and assistant as an Angular library, can be built into the FrSky Suite |
| `projects/app`, `electron` | the program itself |
| `lua/luabuild` | the Lua for the radio |
| `tests` | tests for program and Lua |
| `tools` | scripts that create catalogue, help pictures and EXE/DMG |
| `docs` | [structure](docs/Aufbau.md), decisions, load test (German) |

| Task | Command |
|---|---|
| Set up | `npm install` |
| Build | `npm run bauen` |
| Test | `npm test` (after building, needs Lua 5.4) |
| Start | `npm start` |
| EXE and DMG | Actions › Bauen › Run workflow |
