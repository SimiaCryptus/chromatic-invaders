# Chromatic Invaders

> **Orbit a glowing planet to fend off descending invader shells as live OKLab colors, adaptive Tartlet music, orbital curveball physics, destroyable gravitational deflectors, and a rotating 1st-person sky transform every wave.**

## Quick Start (Local Development)

Requires **Node.js 20+**.

```bash
./setup
./serve
```

Open **http://localhost:8080** in your browser.

## Project Map

```text
├── index.html          # Main HUD shell, <canvas>, <tartlet-player> & modals
├── style.css           # 100dvh layout & --cognotik-safe-* clearance
├── src/
│   ├── engine/         # Pure polar kinematics, gravitational deflectors, collision & loop
│   ├── game/           # Formations, 10-stage campaign, powerups & GameState
│   ├── color/          # OKLab math, ChromaticGraph & site theme sync
│   ├── audio/          # Batched Tartlet soundtrack manager & procedural Web Audio SFX
│   ├── render/         # Orbital top-down, 1st-person rotating sky & Classic renderers
│   └── main.js         # Entrypoint wiring controls, HUD & URL settings
├── audio/              # Adaptive Tartlet soundtrack (.tartlet)
├── tests/              # Fast unit tests (*.test.js) & Playwright specs (*.spec.js)
├── theme.themecad.js   # ThemeCAD 11-palette specification
├── COGNOTIK.md         # Player-facing arcade guide
└── setup / serve / build / test / check
```

## Scripts

| Command   | npm             | What it does                                            |
| :-------- | :-------------- | :------------------------------------------------------ |
| `./setup` | `npm run setup` | Checks Node version and installs dev dependencies       |
| `./serve` | `npm run serve` | Starts local dev server at `http://localhost:8080`      |
| `./test`  | `npm test`      | Runs fast unit tests (`./test --coverage` for coverage) |
| `./build` | `npm run build` | Builds standalone static bundle in `dist/`              |
| `./check` | `npm run check` | Runs format, lint, theme/audio checks, tests, and build |

Licensed under the [Apache License 2.0](LICENSE).

