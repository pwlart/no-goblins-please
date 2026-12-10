# No Goblins Please - first-level prototype

[Play the published first level](https://www.pwl.art/no-goblins-please/play/) · [Run this checkout](#how-to-play) · [Compare the playable prototypes](../README.md)

A browser prototype of the first level of a small gothic action platformer in the spirit of the old arcade classics: a hero in a linen shirt, armour that is one pickup away, and a spear that sticks in walls. The level has six parts (graveyard gate, cloister ruins with a hidden niche and more hidden places, shrine checkpoint, cliff path, storm bridge, boss arena) and a boss, the Bell Warden. It is made with TypeScript, Vite and WebGL2, with its own synthesizer for sound and music and no runtime dependencies. The design is in [docs/design.md](docs/design.md), the build plan in [docs/plan.md](docs/plan.md).

The title screen shows the version from [package.json](package.json). Sprites sit on a 320×180 pixel grid (or 640×360), with light, shadows, fog, rain and post-processing drawn on top. [Release history](CHANGELOG.md)

| | |
| --- | --- |
| ![Title screen](docs/stills/title.png) **Title** | ![Cloister ruins](docs/stills/cloister.png) **Cloister ruins** |
| ![Storm bridge](docs/stills/bridge.png) **Storm bridge** | ![Boss fight](docs/stills/boss-fight.png) **Boss fight** |

## How to play

Needs a browser with WebGL2 (a current Chrome, Edge, Firefox or Safari). Development needs Node 22.

- **Single file:** `npm run build:single` writes `dist-single/no-goblins-please-first-level.html`. It contains all code, levels and art. Double-click it or open it through a `file://` address. No server is needed.
- **Development server:** `npm install`, then `npm run dev`.

### Controls

| Action | Keyboard | Gamepad (standard mapping) |
| --- | --- | --- |
| Move, climb ladders, crouch | Arrow keys or A, D, W, S | D-pad or left stick |
| Jump | Z or Space | A |
| Throw the spear or the weapon in hand | X or J | B or X |
| Jump and throw together | C, or press Jump and Throw together | A + B or A + X |
| Swap weapon | K | Y (button 3) |
| Toss the rubber chicken as a lure (once found) | Up + X or J | Up + B or X |
| Pause | Esc or P | Start |
| Fullscreen | F | |

Keep a direction held and tap C to throw on take-off. This gives keyboards that miss three keys held together a two-key alternative.

In the menus the arrows select, Jump confirms and Pause goes back. The first key press, click or touch also unlocks the audio.

One hit breaks the armour, the next one in the shirt costs a life. A second armour pickup adds a layer (up to two, shown as two shields); with two layers a pickup gives 500 points, and a respawn gives one layer. The shrine is the checkpoint.

### Weapons

The hero carries two slots: the active weapon and a spare, which starts empty. You start with the spear. A new kind becomes the active weapon and the old active weapon becomes the spare, so a third kind pushes the old spare out (without swaps, the oldest weapon, the spear too). Picking up the spare's kind swaps them, and picking up the active kind gives 100 points. Swap (K, or Y on the gamepad) trades the two, except while the hero is hurt or dead or the spare is empty. The HUD shows the spare, dimmed, after the active weapon. With fixed jumps, left and right in the air turn the hero without changing the arc, and throws go the way he faces.

| Weapon | Behaviour |
| --- | --- |
| Spear | Thrown straight. It sticks in walls for a moment and you can stand on it (the hidden niche needs this). |
| Knives | A fan of three (straight, slightly up, slightly down) with a short range of about 84 px. One fan counts once towards the limit of two throws and hits each enemy, and the boss, at most once. |
| Sickle | Flies diagonally up and forward, comes back along the same line like a boomerang, and the hero catches it. It pierces and hits each enemy once per way. |
| Fire flask | Drops steeply when thrown from a jump. The fire spreads from 24 px to 48 px and no longer counts towards the limit of throws. |

### The lure

Once the hero has found a rubber chicken, Up + Throw tosses it as a lure instead of a weapon. It bounces and comes to rest, and the hero picks it up again by walking over it after a short delay. Nearby Censers, Bellbats and Spire Fiends keep looking at it, Hollows walk towards it, and the Bell Warden stares at it once per fight. It does no damage. Down + Throw stays the crouching weapon throw, and at a ladder's centre Up still grabs the ladder.

### Nods

The level and its backdrop hold small references to things the authors like. Some react to the hero. They change no rule. Look around; nothing marks them.

### Enemies that changed in 1.1

- **Bellbat:** drops with a squeak when it wakes (about a third of a second), down to the hero's chest height, then swoops on, and each swing dips through that height again about once a second. Bellbats summoned in the boss fight are unchanged.
- **Spire Fiend:** the wind-up before a dive is 0.6 s, and after each dive it is dazed for 1 s on the spot, so it cannot move or dodge.

### Hidden places

Thirteen optional places hide in the level. The main route never needs one and never forces the hero into one; the bot beats the level without them. The level does not mark them on any map. What they hold: relics, coins, armour, chests, a golden spear (a fifth weapon that pierces up to three enemies and stays stuck twice as long), a key, a second rubber chicken and a few shortcuts, behind a few guardians and traps that show themselves after the first time.

A death keeps what the hero has discovered and taken (relics, chickens, the key, opened doors and chests, broken walls and the found places) and gives points for relics and chests only once. Everything else, including enemies, armour, weapon and coin pickups and traps, returns to its state at the checkpoint; floors and ledges that broke before the checkpoint stay broken.

### The ending

The ending shows the run: time, score, relics, hidden places and rubber chickens found. The credits thank the rubber chicken.

### Options

The options screen (from the title or the pause menu) stores its values in `localStorage` under `ngp.options.v1`:

- **Grid:** 320x180 or 640x360 (reloads the page).
- **Jump:** a fixed jump arc, or air control.
- **Quality:** automatic, high, standard or low.
- **Music style:** Own (our scores) or MAM (the repository owner's two pieces for the level; the title, boss and jingles stay our own tracks, and a missing file falls back to our own).
- **Music and sound volume:** 0 to 10.

### Address switches

Add these to the address, for example `index.html?level=test-room&grid=640`. Switches marked lab or debug are for development, tests and stills; the game never sets them.

| Switch | Effect | Use |
| --- | --- | --- |
| `?grid=640` | 640x360 pixel grid instead of the option (any other value gives 320x180). The address wins over the stored option. | player |
| `?quality=high`, `standard` or `low` | Pins the render quality: rain density, fog layers and detail, moonbeams, the light buffer's resolution and the shadows. The address wins over the option. Without it, and with the option on automatic, the game starts at `high` and steps down one level, per scene and never up, when the 90th percentile of about 3 s of frame intervals is above 18 ms. | player |
| `?mute` | No audio at all. | player |
| `?norain` | Turns the rain off. | player |
| `?level=<name>` | Loads `levels/<name>.txt` (default `level1`; with `?lab`, `test-room`). | lab or debug |
| `?greybox` | Draws plain coloured boxes instead of the art, tiles and decoration. | lab or debug |
| `?lab` | Lab mode: no real-time loop and no audio; the tests drive the simulation through `window.lab`. | lab or debug |
| `?nopost` | In lab mode, skips the post-processing chain. | lab or debug |
| `?god` | Testing helper: the hero cannot be hurt (no damage, no lives or score lost); a fall into a pit puts him back on the last safe ground. A red `GOD` marks the corner, with the hero's tile (`X col Y row`, the design's map coordinates on level 1) beside it for bug reports. For playtesting only. | lab or debug |
| `?debug` | Exposes the screen and menu state on `window.__ui` and the audio state on `window.__audio` (the e2e reads them). | lab or debug |
| `?screen=options`, `controls`, `pause` or `ending` | Starts on that screen (implies `?debug`). | lab or debug |
| `?summary=ticks,score,relics,found,chickens[,chicken]` | With `?screen=ending`, the run it shows (ticks, score, relics, hidden places found, rubber chickens; the optional sixth value, 0 or 1, says whether the first chicken was found; missing, it follows the count). | lab or debug |
| `?age=N` | With `?screen=`, starts N ticks into that screen. | lab or debug |

## How to test

All commands run in this folder.

| What | Command |
| --- | --- |
| Type check | `npm run typecheck` |
| Unit tests (simulation, bot, golden replays, render, audio, asset table) | `npm test` |
| Browser tests in Chromium, Firefox and WebKit (builds both variants first) | `npm run e2e`; install the browsers first with `npx playwright install chromium firefox webkit` |
| Bot: play a level and store its replay | `npm run bot -- level1 --out replays/full-run.json`, and from the shrine `npm run bot -- level1 --from-checkpoint --out replays/boss-only.json` |
| Look: stills of every zone, the boss and the eggs at 1080p and 4K in both grids, into `build/look/` | `npm run look` (options in the header of `tools/look.ts`) |
| Measure: frame times of the golden replay, into `build/measure/` | `npm run measure` (see Performance below) |
| Wav: render a sound recipe or the music to WAV files | `npm run wav -- audio-src/sfx/jump.json build/jump.wav`, `npm run wav -- --music build/music` |
| Single file | `npm run build:single` |

On a machine where the Playwright browsers are not in their default folder, set `PLAYWRIGHT_BROWSERS_PATH`. The simulation is deterministic: the golden replays run as unit tests in Node, and `e2e/golden.spec.ts` plays the full run in Chromium, Firefox and WebKit, checks the same state hashes as Node, the win and no console error. The workflow `.github/workflows/first-level.yml` runs type check, unit tests and both builds on Windows, macOS and Linux, and the browser tests (three browsers, software WebGL) on Linux only.

## Architecture

- `src/sim/`: the whole game as a pure, deterministic simulation: integer sub-pixel positions (256 per pixel), a seeded random generator, a fixed 60 ticks per second, no DOM and no clock.
- `src/replay/` and `src/bot/`: input replays with a state hash every 60 ticks, and the planner bot that plays the level.
- `src/render/`: the WebGL2 renderer. It reads the simulation and never writes it: sprites, parallax, tiles and decoration, light and soft shadows, fog, weather, particles and the post chain (bloom, grading, vignette, grain, shake).
- `src/audio/`: a synthesizer that runs in the browser and in Node, the sound recipes, ambience, music scores and the mixer. The music renders in a worker while the title shows.
- `src/app/`: the loop with interpolation, input, screen flow, options and lab mode. `src/main.ts` wires everything together.
- `levels/*.txt`: levels as text grids with entities, zones and checkpoints.
- `assets/`: converted pixel art. `art-src/`: prompts, raw images and converters. `audio-src/`: sound recipes.
- `tools/`: the bot, look, measure and wav scripts. `tests/` and `e2e/`: unit and browser tests.
- The simulation never reads the renderer, the audio or the clock.

## Known gaps

Everything the run knew about and left open.

- **640 grid at odd multiples of 320.** At sizes such as 1600x900 the 640x360 grid shows a smaller part of the world. Crisp whole-number scaling wins over equal view size.
- **Performance on the integrated GPU.** At 1080p on High and at any 4K canvas the Intel Iris Xe misses 60 fps. The automatic quality steps down (and only down); a 4K canvas stays out of reach even at Low. The dedicated GPU meets its target. The table in the Performance section was measured once, on one laptop that was busy with other work, so it carries noise.
- **Audio.** Browsers start audio only after a key, click or touch, so a player who uses only a gamepad hears nothing until one of those. Nobody has tuned the music, sound and ambience levels by ear, and the sounds are recipes of our own synthesizer, not final recordings. The music needs a few seconds to render at start-up.
- **Platforms.** The 1.0.0 prototype report covered Chromium, Firefox and WebKit through Playwright on Windows. The candidate has its own record of local checks, CI and physical playtests. [Current test status](../../docs/playtest-plan.md#test-the-browser-candidate)
- **No recovery from a lost WebGL context.** If the browser drops the GPU context, the game stays dead until the page is reloaded. A browser without WebGL2 shows a one-line message. Other start-up failures (a missing asset, a shader error) leave "LOADING" on screen or show the WebGL2 message.
- **Stage 2 level (version 1.1.0-alpha.2).** All art for the new things (chests, traps, chains, ledges, statue, window, fireflies, pickups, mimic, guardian, thief) is drawn in code and is placeholder quality; the image pipeline is unused. Hidden rooms are covered by stone until found; once found, some of them show the open sky backdrop inside. Nobody has played the places yet: which are found first, and where players have to guess, is the question of the playtest.
- **Art.** 17 of the 40 allowed image generations were used (`art-src/generations.md`). Whatever the images do not cover is drawn in code: tiles, decoration, sky, weather and the fallback sprites. The item icons (knives, chicken) and the sickle animation are crude. Every image is a placeholder, and the team has not chosen final art. Per the cut list there are no videos, only stills.
- **Easter eggs.** They are deliberately subtle and easy to miss; the marching creatures show only in the storm zones, for about 10 s of each 40 s lap.
- **Level and bot details.** The bot farms enemy spawners. A few Hollows rise behind take-off edges. The Bell Warden's weak spot in the art sits a few pixels off the simulation's hit band; hits are judged by height, and the band contains the art's core.
- **Gameplay against the design.** The HUD shows the score but no run time (the ending shows it). Hollows rise at one speed everywhere and do not climb over the bridge railing. Nobody has played the level yet: the bot needs about 2:51, so the 3 to 5 minutes for a player are an estimate.
- **Tests.** Browser tests check rules on read-back pixels (positions, colours, edges), not stored reference images.
- **Look (from the visual review).** A fresh reviewer compared the stills with the two favourite concepts (moonlit monastery, storm bridge). The polish round added a moon with a halo, a lightning bolt and wet highlights on the bridge, crimson ivy and banners, backed title menus and a cooler hero under torches; the polish was checked by its implementer and the controller, not by a second fresh reviewer. The camera now frames the boss arena from the intro on. Still open:
  - The storm bridge has no sea, waterfalls or lit distant castles, so it stays short of the storm-bridge concept. The lightning bolt is drawn in the sky layer, so towers and chains partly hide it.
  - The moon is greyer than the concept's near-white moon, and its colour still drifts slightly between zones.
  - There is no foreground silhouette layer. The monastery's lower half is one brick pattern under ivy, banners and a haze, and the ivy reads as crimson-magenta bushes at 1080p.
  - `npm run look` renders 4K stills through software WebGL here and is slow; after the polish only the 1080p stills were rendered again.

## Performance

The numbers below were measured on 1 December 2026 with the 1.0 golden replay and a window from tick 6600, before the final look polish (moon, lightning bolt, ivy and banners), the boss-arena camera and stage 1 of version 1.1 (the new weapons, the enemy changes and a new golden replay), so the frame times may differ now. The dedicated-GPU table is the second of two runs; the first, on a busy machine, had p95 27.7 ms at 1080p Standard and Low and 13.9 ms at 4K High.

`npm run measure` builds the game, opens a headed Chromium and plays the bridge storm and the start of the boss fight of `replays/full-run.json` (a 45 s window from tick 6380, just before the bridge, after a 3 s warm-up) in real time through `window.lab.realtime`. It records the `requestAnimationFrame` intervals at a 1920x1080 and a 3840x2160 canvas (a 1920x1080 window at device scale factor 2) for each quality, and writes `build/measure/report.md` and `report.json`. Options such as `--sizes`, `--qualities`, `--from` and `--ticks` are listed in the header of `tools/measure.ts`.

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
