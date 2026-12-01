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
- `?quality=high|standard|low` sets the render quality: rain density, fog layers and detail, moonbeams, the light buffer's resolution and the shadows. Without it the game starts at `high` and steps down while its first frames take too long (the 90th percentile of about 3 s of frame intervals above 18 ms, measured per scene after a short settle, stepping down only).
- `?debug` shows the current screen and menu state on `window.__ui` (the e2e reads it).
- `?screen=options|controls|ending` and `?age=N` start on that screen, N ticks in (for the e2e and stills only; `?grid` and `?quality` win over the stored options). Options live in `localStorage` under `ngp.options.v1`.
- `?norain` turns the rain off.

## Performance

`npm run measure` builds the game, opens a headed Chromium and plays the bridge storm and the start of the boss fight of `replays/full-run.json` (ticks 6600 to 9300, 45 s, after a 3 s warm-up) in real time through `window.lab.realtime`. It records the `requestAnimationFrame` intervals at a 1920x1080 and a 3840x2160 canvas (a 1920x1080 window at device scale factor 2) for each quality, and writes `build/measure/report.md` and `report.json`. Options such as `--sizes`, `--qualities`, `--from` and `--ticks` are listed in the header of `tools/measure.ts`.

- `npm run measure` runs on the browser's default GPU, the integrated one on a laptop with two.
- `npm run measure -- --gpu=high` starts Chromium with `--force_high_performance_gpu --use-angle=d3d11` for the dedicated GPU. The report names the GPU the run really got (`WEBGL_debug_renderer_info`). If the flag does not pick it, set the Chromium executable to High performance in the Windows graphics settings.
- Set `PLAYWRIGHT_BROWSERS_PATH` when the Playwright browsers are not in their default folder.

The automatic quality choice looks at the same intervals: it measures about 3 s of frames, steps down one level when the 90th percentile interval is over 18 ms and never steps up. It skips the first 0.5 s after a scene change and after each step (shader compiles, buffer re-creation and zone loading), counts an interval over 250 ms as 250 ms so that a scene at 3 fps still decides, and drops only pauses over 1 s (a hidden tab coming back). The budget is 18 ms of interval on every display, not a share of the refresh period: at 144 Hz a frame costing 14 ms is shown at 20.8 ms intervals and steps down, at 60 Hz it shows 16.7 ms and stays. That is intended, because the player really sees fewer than 60 frames per second in the first case. The measure tool runs it on the side and reports whether it would have stepped down (the quality stays pinned).

Measured on 2026-12-01 (Chromium 159, headed, Windows). The display runs at 144 Hz, so every interval is a multiple of 6.9 ms (6.9, 13.9, 20.8): a p95 of 13.9 means some frames took two display refreshes, and the table reads in those steps. "Over" counts intervals above 16.7 ms. Each cell is a single run on a machine that was also busy with other work, so the tails (p99) vary from run to run, and differences of 2 to 3 % in "over 16.7 ms" between cells are noise. The dedicated GPU's 4K Low row (p95 13.7 ms) is worse than its 4K Standard row (7.1 ms) and not better than High; that is unexplained (an order or thermal effect is possible) and was not investigated. The would-step-down column is the automatic choice running on the side from the start of the recorded window (after the warm-up), pinned to the quality of its row.

Intel Iris Xe (integrated):

| Canvas | Quality | p50 ms | p95 ms | p99 ms | Over 16.7 ms | Would step down |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 1920x1080 | high | 13.9 | 21.0 | 21.1 | 851 of 2821 (30 %) | to standard |
| 1920x1080 | standard | 13.9 | 14.1 | 20.9 | 102 of 3598 (2.8 %) | no |
| 1920x1080 | low | 7.0 | 14.0 | 14.2 | 2 of 4681 (0.04 %) | no |
| 3840x2160 | high | 62.3 | 97.3 | 347.3 | 754 of 794 (95 %) | to standard |
| 3840x2160 | standard | 41.7 | 104.3 | 1096.9 | 956 of 1050 (91 %) | to low |
| 3840x2160 | low | 34.7 | 97.1 | 430.5 | 1100 of 1317 (84 %) | no (already low) |

NVIDIA GeForce RTX 3050 Laptop GPU (dedicated, `--gpu=high`):

| Canvas | Quality | p50 ms | p95 ms | p99 ms | Over 16.7 ms | Would step down |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| 1920x1080 | high | 7.0 | 13.9 | 48.6 | 138 of 5479 (2.5 %) | no |
| 1920x1080 | standard | 6.9 | 13.8 | 41.6 | 118 of 5586 (2.1 %) | no |
| 1920x1080 | low | 6.9 | 7.3 | 22.9 | 123 of 5723 (2.1 %) | no |
| 3840x2160 | high | 6.9 | 12.3 | 28.0 | 149 of 5622 (2.7 %) | no |
| 3840x2160 | standard | 6.9 | 7.1 | 7.1 | 0 of 6482 | no |
| 3840x2160 | low | 6.9 | 13.7 | 20.8 | 137 of 5959 (2.3 %) | no |

Targets: p95 of 16.7 ms or less at 1080p Standard on the integrated GPU (14.1 ms, met) and at a 4K canvas on High on the dedicated GPU (12.3 ms, met). Known gaps: 1080p High on the integrated GPU misses (p95 21.0 ms, 30 % of frames over), which is what the automatic step-down to Standard is for; a 4K canvas on the integrated GPU is out of reach at every quality (fill-rate bound, 35 ms at Low). The dedicated GPU's p99 shows occasional stalls of 20 to 50 ms in the dedicated GPU runs.
