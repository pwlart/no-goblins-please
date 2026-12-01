# No Goblins Please - first-level prototype

A browser prototype (TypeScript, Vite, WebGL2) of the first level. See `docs/design.md` for the design.

Needs Node 22 and a browser with WebGL2.

```
npm install
npm run dev
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server with hot reload. |
| `npm run build` | Builds the multi-file game into `dist/`. |
| `npm run build:single` | Builds the whole game into one HTML file, `dist-single/no-goblins-please-first-level.html`. |
| `npm run typecheck` | Runs the TypeScript compiler without writing files. |
| `npm test` | Runs the unit tests (Vitest). |
| `npm run e2e` | Builds both variants, then runs the browser tests (Playwright: Chromium, Firefox, WebKit). Install the browsers first with `npx playwright install chromium firefox webkit`. |
| `npm run bot -- <level> [seed]` | Runs the planner bot on `levels/<level>.txt` and stores its replay (`tools/run-bot.ts`). `npm run bot -- level1 --out replays/full-run.json` and `npm run bot -- level1 --from-checkpoint --out replays/boss-only.json` regenerate the golden replays. |

## Opening the single file

`npm run build:single` writes `dist-single/no-goblins-please-first-level.html`. It contains all code and levels, so you can double-click it or open it in a browser through a `file://` address. No server is needed.

## Address switches

Add these to the address, for example `index.html?level=test-room&grid=640`.

- `?lab` starts lab mode: no real-time loop, and the tests drive the simulation through `window.lab`.
- `?level=<name>` loads `levels/<name>.txt` (default `level1`, in lab mode `test-room`).
- `?grid=640` uses a 640x360 pixel grid instead of the default 320x180.
- `?quality=high|standard|low` sets the render quality: rain density, fog layers and detail, moonbeams, the light buffer's resolution and the shadows. Without it the game starts at `high` and steps down while its first frames take too long (the 95th percentile of 120 frames above 16.7 ms).
- `?debug` shows the current screen and menu state on `window.__ui` (the e2e reads it).
- `?screen=options|controls|ending` and `?age=N` start on that screen, N ticks in (for the e2e and stills only; `?grid` and `?quality` win over the stored options). Options live in `localStorage` under `ngp.options.v1`.
- `?norain` turns the rain off.
