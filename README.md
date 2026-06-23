# Focus Time

A small desktop app to track focused work time with a configurable countdown
timer. Set a duration, press **Start**, and the focused time is logged when the
countdown completes (or when you press **Stop** early). It keeps a per-day
history for the last 60 days plus a permanent all-time total.

## Features

- **Configurable countdown** — set any duration (default 25 minutes).
- **Start / Stop** — Stop logs the time focused so far; finishing the countdown
  logs the full session.
- **Done alert** — when the countdown completes, a chime plays and a desktop
  notification pops up. (The chime is generated in-app, so there's no audio file
  to bundle.)
- **Today's total** and **all-time total**, shown at a glance.
- **60-day history** of per-day totals. Older days are pruned automatically, but
  the all-time total is permanent and never affected by pruning.
- Your last-used duration is remembered between launches.

## Requirements

- [Node.js](https://nodejs.org/) 18+ and npm.

## Run

```bash
npm install
npm start
```

## Test

The data layer (storage, 60-day pruning, totals) has unit tests that run without
Electron or a display:

```bash
npm test
```

## Where data is stored

Sessions are saved to `focus-data.json` in Electron's per-user data directory
(`app.getPath('userData')`):

- **Linux:** `~/.config/focus-time/focus-data.json`
- **macOS:** `~/Library/Application Support/focus-time/focus-data.json`
- **Windows:** `%APPDATA%\focus-time\focus-data.json`

The file looks like:

```json
{
  "version": 1,
  "allTimeSeconds": 123456,
  "lastDurationMin": 25,
  "days": { "2026-06-22": 3600 }
}
```

## Architecture

- `main.js` — Electron main process: creates the window and handles persistence
  over IPC. Uses secure defaults (`contextIsolation: true`, `nodeIntegration: false`).
- `preload.js` — exposes a minimal `window.focusAPI` (`getStats`, `logSession`,
  `setDuration`) to the renderer; no filesystem access leaks through.
- `store.js` — pure, testable data layer (load/save, add session, prune to 60 days).
- `src/` — the UI (`index.html`, `style.css`, `renderer.js`). The renderer holds
  the timer state machine and drives the countdown off wall-clock time.

## Optional: building installers

This repo isn't set up to produce packaged installers, but you can add
[`electron-builder`](https://www.electron.build/) as a follow-up:

```bash
npm install --save-dev electron-builder
```

…then add a `build` script and `build` config to `package.json`.
