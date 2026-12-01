# First Level Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first level of No Goblins Please as a browser prototype, from title screen to defeated boss, with art, light, sound and music, plus the tools that prove it works.

**Architecture:** A deterministic integer simulation in plain TypeScript (no DOM) runs at 60 ticks per second and emits events. A WebGL2 renderer draws a coarse pixel layer and composites full-resolution light and effects on top. Audio, renderer, bot, tests and lab mode only read the simulation state and its events.

**Tech Stack:** TypeScript (strict), Vite, WebGL2, Web Audio, Vitest, Playwright, tsx, Python 3 with Pillow and NumPy for asset conversion only.

**Spec:** [design.md](design.md). Read it before any task. This plan implements it.

**Rolling plan.** Milestones 1 and 2 are planned in full below. Milestones 3 to 6 build on what the greybox, art and sound work deliver. Each gets its detailed task list appended to this file when its predecessor is done, following the same rules.

## Global Constraints

- All prototype files live under `prototypes/first-level/`. The only file outside it is `.github/workflows/first-level.yml`.
- Commands run in `prototypes/first-level/` unless stated otherwise. Node 22.
- English for code, comments, docs and commit messages. No secrets, no personal data, no machine-specific paths in Git ([AGENTS.md](../../../AGENTS.md)). Stage files by name and check `git diff --cached --name-status` before each commit.
- Commit messages end with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. The local Git identity is already set.
- TypeScript `strict: true`, target ES2022, ES modules. No runtime dependencies. Dev dependencies only: `vite`, `typescript`, `vitest`, `@playwright/test`, `tsx`, `vite-plugin-singlefile`, `@types/node`.
- **Simulation rules** (everything under `src/sim/`, `src/replay/`, `src/bot/`): no DOM, no `Math.random`, no `Date`, no `performance.now`, no `Math.sin`, `Math.cos`, `Math.pow`, `Math.atan2` or other non-exact float functions. Positions and velocities are integers in sub-units: `SUB = 256` sub-units per world pixel. Use `| 0` or `Math.trunc` where division could produce fractions. Iterate arrays in index order, never over `Set` or `Map` insertion-dependent order mixed with deletion.
- 60 ticks per second. Tiles are 16×16 world pixels. Default pixel grid 320×180, option 640×360.
- The simulation never reads the renderer, the audio or the clock. The renderer never writes simulation state.
- Every task that adds state to `World` also initialises it in `createWorld` and includes it in `hashWorld`.
- Level files reach the browser through `import.meta.glob('/levels/*.txt', { query: '?raw', import: 'default', eager: true })`, so the single-file build contains them. Node code reads them with `fs`.

## Review Focus

1. **Different browsers give different results for the same replay.** A float function or an iteration-order difference slips into the simulation. Expected: identical hash sequences in Node, Chromium, Firefox and WebKit. Pinned by Task 8's cross-browser hash test.
2. **Odd screen sizes and zoom.** A 1366×768 laptop, a 1280×800 Mac window, browser zoom at 125 % (devicePixelRatio 1.25), a resized window. Expected: crisp pixels, a whole-number scale, a centred view with a dark frame, no stretching and no blur. Pinned by Task 6's layout tests.
3. **Very fast or very slow frame rates.** A 144 Hz display, a background tab that resumes after 10 seconds, a frame that takes 200 ms. Expected: game speed stays at 60 ticks per second, at most 5 ticks catch up per frame, no spiral of death and no jump through walls. Pinned by Task 7's loop test.
4. **Holding keys through state changes.** Jump held while landing, throw held down, both left and right held, a gamepad plugged in mid-game. Expected: one jump per press, one throw per press, left plus right means stand still, a new gamepad works at once. Pinned by Task 4 and Task 7 tests.
5. **Falling out of the level or into geometry.** A fall into a pit, a knockback into a wall, a spear stuck at the very top of the map. Expected: a pit kills even with armour, knockback never pushes the hero into a solid tile, out-of-bounds spears are removed. Pinned by Tasks 3, 11 and 12.

---

## Milestone 1: Skeleton and tools

### Task 1: Project skeleton

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vite.single.config.ts`, `index.html`, `src/main.ts`, `.gitignore`, `README.md`, `CHANGELOG.md`, `ASSETS.md`
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `build:single`, `typecheck`, `test`, `e2e`, `bot`. `index.html` contains `<canvas id="game">`. `src/main.ts` exports nothing and boots the game.

- [ ] **Step 1:** Create `package.json` (name `no-goblins-please-first-level`, version `0.1.0`, `"type": "module"`, `"private": true`) with scripts:
  - `dev`: `vite`
  - `build`: `vite build`
  - `build:single`: `vite build --config vite.single.config.ts`
  - `typecheck`: `tsc --noEmit`
  - `test`: `vitest run`
  - `e2e`: `playwright test`
  - `bot`: `tsx tools/run-bot.ts`

  Install the dev dependencies listed in Global Constraints. Commit the `package-lock.json`.
- [ ] **Step 2:** `vite.config.ts` uses `base: './'` and outputs to `dist/`. `vite.single.config.ts` adds `vite-plugin-singlefile` and outputs `dist-single/index.html`. A post-build step in that config renames it to `dist-single/no-goblins-please-first-level.html`.
- [ ] **Step 3:** `.gitignore` (local to the prototype) ignores `node_modules/`, `dist/`, `dist-single/`, `build/`, `test-results/`, `playwright-report/`, `*.tsbuildinfo`.
- [ ] **Step 4:** Write `tests/smoke.test.ts`: `expect(1 + 1).toBe(2)` as a harness check. Run `npm test`. Expected: 1 passed.
- [ ] **Step 5:** `src/main.ts` gets a WebGL2 context from `#game` and clears it to `#0b0e1a`. If WebGL2 is missing, it shows a plain HTML message: "This prototype needs a browser with WebGL2."
- [ ] **Step 6:** Run `npm run typecheck`, `npm run build`, `npm run build:single`. Expected: no errors, `dist/index.html` and `dist-single/no-goblins-please-first-level.html` exist.
- [ ] **Step 7:** `README.md` gets a stub (what it is, `npm install`, `npm run dev`). `CHANGELOG.md` starts with `## 0.1.0 – unreleased`. `ASSETS.md` gets the table header `| File | Source | Made by | Licence | Status |` and the line "No assets yet."
- [ ] **Step 8:** Commit: `Add the first-level prototype skeleton`.

### Task 2: Simulation core

**Files:**
- Create: `src/sim/fixed.ts`, `src/sim/rng.ts`, `src/sim/hash.ts`
- Test: `tests/sim/core.test.ts`

**Interfaces:**
- Produces:
  - `SUB = 256`, `px(n: number): number` (world pixels to sub-units, `n * SUB | 0`), `toPx(sub: number): number` (floor, `sub >> 8`)
  - `interface Rng { s: number }`, `createRng(seed: number): Rng` (seed 0 becomes 1), `nextU32(r: Rng): number` (xorshift32 with shifts 13, 17, 5, result `>>> 0`), `nextInt(r: Rng, n: number): number` (`nextU32(r) % n`)
  - `class Hasher { add(n: number): void; get(): number }`, FNV-1a 32-bit over each value's four little-endian bytes of `n | 0`

- [ ] **Step 1:** Write tests:
  - `createRng(1)` then `nextU32` returns `270369` first
  - two RNGs with seed 42 give identical 1000-value sequences
  - every value is an integer in `[0, 2^32)`
  - `nextInt(r, 6)` stays in `[0, 6)`
  - `Hasher` over `[1, 2, 3]` equals a second `Hasher` over `[1, 2, 3]` and differs from one over `[3, 2, 1]`
  - `px(1.5)` is `384`, `toPx(-1)` is `-1`
- [ ] **Step 2:** Run `npx vitest run tests/sim/core.test.ts`. Expected: FAIL, modules missing.
- [ ] **Step 3:** Implement the three files.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit: `Add fixed-point, RNG and hashing for the simulation`.

### Task 3: Level format and tile collision

**Files:**
- Create: `src/sim/level.ts`, `src/sim/physics.ts`, `levels/test-room.txt`
- Test: `tests/sim/level.test.ts`, `tests/sim/physics.test.ts`

**Interfaces:**
- Produces:
  - `T = { Empty: 0, Solid: 1, OneWay: 2, Ladder: 3 } as const`
  - `interface LevelEntity { kind: string; tx: number; ty: number }`
  - `interface Level { name: string; w: number; h: number; tiles: Uint8Array; entities: LevelEntity[]; meta: Record<string, string> }`
  - `parseLevel(text: string): Level`
  - `tileAt(level: Level, tx: number, ty: number): number`: left, right and top outside the map count as `Solid`, below the map counts as `Empty`
  - `interface Rect { x: number; y: number; w: number; h: number }` in sub-units, `x` and `y` at the top left
  - `interface Body extends Rect { vx: number; vy: number; onGround: boolean; onLadder: boolean }`
  - `moveBody(level: Level, b: Body, opts: { dropThrough: boolean; platforms: Rect[] }): { hitWall: boolean; hitCeiling: boolean; landed: boolean }`
  - `overlaps(a: Rect, b: Rect): boolean`

- [ ] **Step 1:** Define the file format in a comment at the top of `level.ts`:
  - `key: value` header lines, then a line `---`, then the grid rows. All rows have the same length.
  - Tile characters: `.` empty, `#` solid, `=` one-way platform (solid only from above), `H` ladder
  - Entity characters, stored as entities with `.` in their tile: `P` player start, `S` checkpoint, `E` level end, `h` Hollow spawner, `A` armour pickup, `k` knives, `f` fire flask, `s` sickle. Later milestones add more letters.
- [ ] **Step 2:** Write `tests/sim/level.test.ts`:
  - a 4×3 fixture parses to `w = 4`, `h = 3`, the right tile codes and a `P` entity at its position
  - rows of unequal length throw an error that names the row number
  - `tileAt` outside left, right and top returns `Solid`, below returns `Empty`
- [ ] **Step 3:** Write `tests/sim/physics.test.ts` on small inline maps:
  - a body falling onto a solid floor stops with its bottom exactly on the tile top and `landed` true in that call only
  - a body moving right into a wall stops flush with it, `hitWall` true, `vx` set to 0
  - a body jumping into a ceiling stops under it and gets `vy = 0`
  - a one-way platform holds a body falling onto it from above, lets a body pass from below, and lets it drop through when `dropThrough` is true
  - an extra platform rect in `opts.platforms` acts like a one-way platform
  - with `vx = px(15)` (just under one tile per tick) the body never tunnels through a one-tile wall
- [ ] **Step 4:** Run both test files. Expected: FAIL.
- [ ] **Step 5:** Implement `parseLevel`, `tileAt`, `overlaps` and `moveBody`. Move along X first, then along Y, each split into steps of at most 8 world pixels.
- [ ] **Step 6:** Run. Expected: PASS. Add `levels/test-room.txt`: a 40×12 room with floor, two walls, a gap, a one-way platform, a ladder and `P`.
- [ ] **Step 7:** Commit: `Add the level format and tile collision`.

### Task 4: Hero movement

**Files:**
- Create: `src/sim/input.ts`, `src/sim/tuning.ts`, `src/sim/events.ts`, `src/sim/hero.ts`, `src/sim/world.ts`
- Test: `tests/sim/hero.test.ts`

**Interfaces:**
- Consumes: Task 2 and Task 3
- Produces:
  - `A = { Left: 1, Right: 2, Up: 4, Down: 8, Jump: 16, Throw: 32, Pause: 64 } as const`
  - `interface SimOptions { jumpMode: 'fixed' | 'air' }`
  - `type SimEventType = 'jump' | 'land' | 'throw' | 'spearStick' | 'hit' | 'armourBreak' | 'death' | 'enemySpawn' | 'enemyHit' | 'enemyDie' | 'pickup' | 'checkpoint' | 'levelEnd'`; later tasks may add types
  - `interface SimEvent { type: SimEventType; x: number; y: number; data: number }`
  - `interface Hero { body: Body; facing: 1 | -1; state: 'stand' | 'walk' | 'jump' | 'fall' | 'crouch' | 'climb' | 'hurt' | 'dead'; armour: boolean; invuln: number; jumpVx: number; prevInput: number; throwCooldown: number; animTick: number }`
  - `interface World { tick: number; rng: Rng; level: Level; options: SimOptions; hero: Hero; events: SimEvent[]; lives: number; score: number; checkpoint: { tx: number; ty: number }; mode: 'play' | 'dying' | 'gameover' | 'won'; modeTimer: number }`. Later tasks add `projectiles`, `enemies`, `pickups`, `spawners`.
  - `createWorld(level: Level, seed: number, options: SimOptions): World`
  - `step(w: World, input: number): void`. It clears `w.events` first.
  - `hashWorld(w: World): number`. It covers tick, RNG state, hero body and state, lives, score, mode, and all entity arrays added later.

- [ ] **Step 1:** Put the starting values in `tuning.ts`. Later tuning changes only this file.

  | Constant | Value | Meaning |
  |---|---|---|
  | `WALK` | `320` | 1.25 px per tick |
  | `GRAVITY` | `64` | |
  | `JUMP_VY` | `-1176` | apex 39.9 px, about 36 ticks of air time, with the integration order below |
  | `MAX_FALL` | `1536` | |
  | `CLIMB` | `256` | |
  | `HERO_W` | `12` | world px |
  | `HERO_H` | `32` | world px |
  | `HERO_CROUCH_H` | `20` | world px |

  Integration order per tick: first `vy = min(vy + GRAVITY, MAX_FALL)`, then move by `vx` and `vy`. With `JUMP_VY = -1176`, the hero rises for 18 ticks to 10224 sub-units (39.9 px).
- [ ] **Step 2:** Write `tests/sim/hero.test.ts`, using `levels/test-room.txt` or inline maps:
  - standing still for 60 ticks keeps the hero in place on the floor
  - holding Right for 60 ticks moves him exactly `60 * WALK` sub-units, unless a wall blocks
  - Left plus Right held together means no movement
  - **jump apex:** pressing Jump from standing gives a highest point between 38 and 41 world px above the start, and a landing event on the floor after 34 to 38 ticks, exactly one `land` event
  - holding Jump does not start a second jump after landing. A new press is needed.
  - in `fixed` mode, a jump started while walking right keeps `vx = WALK` even if Left is held in the air
  - in `air` mode, the same input reverses direction in the air
  - Down on the ground crouches and reduces the body height to `HERO_CROUCH_H`, keeping the feet in place. Standing up under a low ceiling is refused.
  - Up while overlapping a ladder tile starts climbing. Gravity is off while climbing. Climbing off the top lands on the ledge.
  - Down while standing on a one-way platform plus Jump drops through it
  - walking off a ledge emits no `jump` event, falls, and then emits one `land` event
  - falling below the map bottom sets `mode` to `dying` and emits `death`
- [ ] **Step 3:** Run. Expected: FAIL.
- [ ] **Step 4:** Implement `hero.ts` (`updateHero(w: World, input: number): void`), `world.ts` (`createWorld`, `step`, `hashWorld`) and `events.ts` (`emit(w, type, x, y, data = 0)`). After death, `step` counts `modeTimer` down from 90 ticks. Then it respawns at the checkpoint with armour, or sets `gameover` when lives reach 0.
- [ ] **Step 5:** Run. Expected: PASS.
- [ ] **Step 6:** Commit: `Add hero movement, jumping, crouching and ladders`.

### Task 5: Replays

**Files:**
- Create: `src/replay/replay.ts`
- Test: `tests/replay/replay.test.ts`

**Interfaces:**
- Consumes: Task 4
- Produces:
  - `interface Replay { version: 1; level: string; seed: number; options: SimOptions; start?: { tx: number; ty: number; lives: number }; inputs: [number, number][] }`. `inputs` holds pairs of input bits and repeat count.
  - `encodeInputs(frames: number[]): [number, number][]`
  - `decodeInputs(rle: [number, number][]): number[]`
  - `class Recorder { constructor(level: string, seed: number, options: SimOptions); push(input: number): void; finish(): Replay }`
  - `runReplay(levelText: string, replay: Replay, opts?: { hashEvery?: number; until?: (w: World) => boolean }): { world: World; hashes: number[]; events: SimEvent[] }`. `hashEvery` defaults to 60. `events` collects all events of the run.

- [ ] **Step 1:** Write tests:
  - encode/decode round trip on a 500-frame random input array (use `createRng` for the randomness)
  - `encodeInputs([0, 0, 2, 2, 2])` equals `[[0, 2], [2, 3]]`
  - running the same replay twice gives identical `hashes`
  - changing a single input in the middle changes every later hash, but no earlier one
  - `JSON.parse(JSON.stringify(replay))` runs identically
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS.
- [ ] **Step 3:** Commit: `Add replay recording and playback`.

### Task 6: Renderer, greybox

**Files:**
- Create: `src/render/layout.ts`, `src/render/gl.ts`, `src/render/greybox.ts`
- Modify: `src/main.ts`
- Test: `tests/render/layout.test.ts`

**Interfaces:**
- Consumes: `World`, `Level`, `T`
- Produces:
  - `computeLayout(screenW: number, screenH: number, gridW: number, gridH: number): { scale: number; viewW: number; viewH: number; offX: number; offY: number }`. Inputs and outputs are in device pixels. `scale` is the largest whole number with `gridW * scale <= screenW` and `gridH * scale <= screenH`, at least 1. The view is centred.
  - `interface Renderer { grid: { w: number; h: number }; resize(cssW: number, cssH: number, dpr: number): void; beginPixels(): void; rect(x: number, y: number, w: number, h: number, rgba: number): void; endPixels(): void; present(fracX: number, fracY: number): void; readPixels(): Uint8Array }`
  - `createRenderer(canvas: HTMLCanvasElement, grid: { w: number; h: number }): Renderer`
  - `drawGreybox(r: Renderer, w: World, camX: number, camY: number): void`. The camera is in world pixels, integers.

- [ ] **Step 1:** Write `tests/render/layout.test.ts`:

  | Screen | Grid | Scale | Offset |
  |---|---|---|---|
  | 1920×1080 | 320×180 | 6 | 0, 0 |
  | 3840×2160 | 320×180 | 12 | |
  | 2560×1440 | 320×180 | 8 | |
  | 1366×768 | 320×180 | 4 | 43, 24 |
  | 1280×800 | 320×180 | 4 | 0, 40 |
  | 1920×1080 | 640×360 | 3 | |
  | 300×100 | 320×180 | 1 | |
- [ ] **Step 2:** Run. Expected: FAIL. Implement `computeLayout`. Run. Expected: PASS.
- [ ] **Step 3:** Implement `gl.ts`:
  - the pixel layer is an RGBA8 framebuffer of `grid.w + 1` by `grid.h + 1` pixels; the extra column and row allow fractional scrolling
  - `rect` batches solid quads
  - `present` draws the layer to the canvas with `NEAREST` sampling, shifted by `-frac * scale` device pixels and clipped to the layout view, on a `#05060c` background
  - the canvas backing size is `css * dpr`, rounded
- [ ] **Step 4:** `drawGreybox` colours:
  - solid `#3a3f55`
  - one-way: the top 3 px in `#6b7394`
  - ladder: rungs in `#8a6a3a`
  - hero: `#c8ccd8` with armour, `#e8d2b0` without
  - crouching makes the box shorter
- [ ] **Step 5:** `main.ts` loads `levels/test-room.txt` (with `?raw`), creates a world and draws one greybox frame. Check it by hand with `npm run dev`: crisp blocks, no blur.
- [ ] **Step 6:** Commit: `Add the WebGL2 pixel-layer renderer with integer scaling`.

### Task 7: Game loop and input devices

**Files:**
- Create: `src/app/loop.ts`, `src/app/keyboard.ts`, `src/app/gamepad.ts`, `src/app/camera.ts`
- Modify: `src/main.ts`
- Test: `tests/app/loop.test.ts`, `tests/app/input.test.ts`, `tests/app/camera.test.ts`

**Interfaces:**
- Consumes: `step`, `A`, the Renderer
- Produces:
  - `class FixedLoop { constructor(stepFn: () => void, hz = 60, maxSteps = 5); advance(elapsedMs: number): number }`. It returns the number of steps run and keeps a remainder. `alpha: number` is the interpolation factor in `[0, 1)`.
  - `keysToActions(down: ReadonlySet<string>): number`:
    - `ArrowLeft`/`KeyA` → Left
    - `ArrowRight`/`KeyD` → Right
    - `ArrowUp`/`KeyW` → Up
    - `ArrowDown`/`KeyS` → Down
    - `KeyZ`/`Space`/`KeyK` → Jump
    - `KeyX`/`KeyJ`/`ControlLeft` → Throw
    - `Escape`/`KeyP` → Pause
  - `padToActions(pad: { buttons: { pressed: boolean }[]; axes: number[] } | null): number`. Standard mapping: d-pad 12/13/14/15, left stick with dead zone 0.5, button 0 Jump, button 2 Throw, button 1 Throw, button 9 Pause.
  - `cameraFor(w: World, prev: { x: number; y: number }, viewW: number, viewH: number): { x: number; y: number }`. Horizontal follow with 48 px lookahead in the facing direction, eased at 1/8 per tick. Vertical follow only when the hero is more than 40 px from centre. Clamped to the level bounds. Values are fractional world pixels.

- [ ] **Step 1:** Write tests:
  - **loop:**
    - `advance(16.67)` at 60 Hz runs 1 step
    - `advance(1000 / 144)` three times runs 1 step in total, with `alpha` growing in between
    - `advance(10000)` runs at most 5 steps and drops the rest
  - **input:**
    - each key maps as listed
    - Left plus Right both come through; the simulation resolves them
    - `padToActions(null)` is 0
    - a stick at x = 0.4 gives nothing, at 0.6 it gives Right
  - **camera:**
    - clamped at the level's left edge at the start
    - follows towards hero + 48 when facing right
    - never shows outside the level
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS.
- [ ] **Step 3:** Wire up `main.ts`:
  - `requestAnimationFrame` feeds `FixedLoop`
  - each step merges keyboard and gamepad into one input
  - the renderer draws the greybox at the interpolated camera; `fracX`/`fracY` are the fractional camera parts
  - F toggles fullscreen through the Fullscreen API
  - `resize` runs on window resize and on `devicePixelRatio` changes
- [ ] **Step 4:** Play `npm run dev` by hand: walk, jump, crouch, climb in the test room. Commit: `Add the fixed-step game loop, keyboard and gamepad input, and the camera`.

### Task 8: Lab mode and cross-browser determinism

**Files:**
- Create: `src/app/lab.ts`, `playwright.config.ts`, `e2e/lab.spec.ts`, `e2e/helpers.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Consumes: Task 5 (`runReplay`, `Replay`), the Renderer
- Produces: with `?lab` in the address, the real-time loop stops and `window.lab` exists:
  - `step(n: number, input?: number): void`
  - `hash(): number`
  - `state(): { tick: number; mode: string; hero: { x: number; y: number; armour: boolean } ; lives: number; score: number }`
  - `loadLevel(name: string): void`
  - `loadReplay(json: string): void`, which resets the world from the replay
  - `playReplay(ticks?: number): number[]`, which returns the hashes every 60 ticks
  - `render(): void`, which draws the current state immediately
  - `pixels(): { w: number; h: number; data: number[] }`, the pixel layer

  `?level=<name>` picks a level file and `?grid=640` the fine grid. Both work in normal mode too.

- [ ] **Step 1:** `playwright.config.ts`:
  - projects `chromium`, `firefox`, `webkit`
  - a `webServer` that runs `npm run build && npx vite preview --port 4173 --strictPort`
  - `baseURL` `http://localhost:4173`
  - Chromium launch args for software WebGL in CI: `--use-gl=angle`, `--use-angle=swiftshader-webgl`, `--enable-unsafe-swiftshader`, only when `process.env.CI` is set
- [ ] **Step 2:** Write `e2e/lab.spec.ts`:
  - loading `/?lab` gives no console errors, and `window.lab` exists
  - `lab.step(120, A.Right)` then `lab.hash()` equals the hash from running the same 120 inputs through `step` in Node, imported directly from `src/sim/world.ts` inside the test
  - a recorded replay of the test room (built in the test with `Recorder`: walk, jump, crouch, climb, about 600 ticks) gives the same hash list from `lab.playReplay()` as `runReplay` in Node
  - `lab.render()` then `lab.pixels()` has the hero colour `#c8ccd8` at the hero's expected position relative to the camera
- [ ] **Step 3:** Run `npx playwright install chromium firefox webkit`, then `npm run e2e`. Expected: FAIL. Implement `lab.ts`. Run. Expected: PASS in all three browsers.
- [ ] **Step 4:** Commit: `Add lab mode and cross-browser determinism tests`.

### Task 9: CI and the single-file build check

**Files:**
- Create: `../../.github/workflows/first-level.yml` (repository root), `e2e/single-file.spec.ts`
- Modify: `README.md`

- [ ] **Step 1:** Workflow `first-level.yml`:
  - runs on `push` and `pull_request` with path filters `prototypes/first-level/**` and the workflow file itself
  - **job `test`:**
    - matrix `ubuntu-latest`, `windows-latest`, `macos-latest`
    - working directory `prototypes/first-level`
    - `actions/setup-node` with Node 22 and an npm cache keyed on the lock file
    - `npm ci`, `npm run typecheck`, `npm test`, `npm run build`, `npm run build:single`
  - **job `e2e`:**
    - `ubuntu-latest`, needs `test`
    - `npx playwright install --with-deps chromium firefox webkit`, then `npm run e2e` with `CI=1`
    - uploads `playwright-report` as an artifact on failure
- [ ] **Step 2:** Change the `webServer` command in `playwright.config.ts` to `npm run build && npm run build:single && npx vite preview --port 4173 --strictPort`, so both builds exist before any e2e test. Write `e2e/single-file.spec.ts`. It opens `dist-single/no-goblins-please-first-level.html` through a `file://` URL with `?lab`, steps 60 ticks and expects no console errors and a numeric hash. Run `npm run e2e`. Expected: PASS.
- [ ] **Step 3:** The README documents all scripts and how to open the single file.
- [ ] **Step 4:** Commit: `Add CI for Windows, macOS and Linux and a single-file build test`.

---

## Milestone 2: Greybox gameplay

### Task 10: Spear

**Files:**
- Create: `src/sim/projectiles.ts`
- Modify: `src/sim/world.ts`, `src/sim/hero.ts`, `src/sim/tuning.ts`, `src/render/greybox.ts`
- Test: `tests/sim/spear.test.ts`

**Interfaces:**
- Produces:
  - `type WeaponKind = 'spear' | 'knives' | 'flask' | 'sickle'`
  - `interface Projectile { kind: WeaponKind; body: Body; dir: 1 | -1; state: 'fly' | 'stuck' | 'burn'; timer: number; owner: 'hero' | 'enemy' }`
  - `World.projectiles: Projectile[]`, `World.weapon: WeaponKind`
  - `stuckSpearPlatforms(w: World): Rect[]`: the top 3 px of each stuck spear, 16 px wide
  - `updateProjectiles(w: World): void`
  - Tuning:
    - `SPEAR_SPEED = 1024` (4 px per tick)
    - `SPEAR_W = 16`, `SPEAR_H = 3` (world px)
    - `SPEAR_STUCK_TICKS = 120`
    - `THROW_COOLDOWN = 12`
    - `MAX_HERO_PROJECTILES = 2`

- [ ] **Step 1:** Write tests:
  - Throw while standing spawns a spear at chest height in the facing direction and emits `throw`
  - Throw while crouching spawns it at crouch height
  - Throw in the air works and does not change the jump
  - holding Throw throws only once; the next throw needs a new press and an expired cooldown
  - a third spear is refused while two are in flight or stuck
  - a spear hitting a solid tile becomes `stuck`, its tip inside the wall face by 4 px, and emits `spearStick`
  - after `SPEAR_STUCK_TICKS` it is removed
  - the hero can land on a stuck spear, but not from below, and falls when it disappears
  - a spear flying out of the level bounds is removed
  - a spear sticking at the top row of the map never leaves a platform outside the map
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Pass `stuckSpearPlatforms(w)` into `moveBody` for the hero. Run. Expected: PASS.
- [ ] **Step 3:** The greybox draws spears in `#d8c070`. Commit: `Add the spear, including stuck spears as platforms`.

### Task 11: Armour, damage, death and respawn

**Files:**
- Create: `src/sim/damage.ts`
- Modify: `src/sim/hero.ts`, `src/sim/world.ts`, `src/sim/tuning.ts`
- Test: `tests/sim/damage.test.ts`

**Interfaces:**
- Produces:
  - `hurtHero(w: World, fromX: number): void`. With armour: `armour = false`, `armourBreak` event, knockback `vx = ±384` away from `fromX` and `vy = -640`, `invuln = 90`, state `hurt` until landing. Without armour: `death`.
  - `interface Pickup { kind: 'armour' | WeaponKind; x: number; y: number; taken: boolean }` in `World.pickups`, created from the level entities `A`, `k`, `f` and `s`
  - Touching an armour pickup sets `armour = true`. Touching a weapon pickup sets `World.weapon`, even when it is worse. Both emit `pickup` with `data` = the pickup's index.
  - `World.checkpointsReached: number[]`. Touching an `S` entity sets `checkpoint` and emits `checkpoint` once.
  - Touching `E` sets `mode = 'won'` and emits `levelEnd`.

- [ ] **Step 1:** Write tests:
  - hit with armour: armour lost, knockback away from the source, no damage while `invuln > 0`, damage again afterwards
  - hit without armour leads to `dying`, then a respawn at the checkpoint with armour and one life fewer
  - the last life leads to `gameover`
  - knockback into a wall never leaves the hero overlapping a solid tile
  - a pit kills even with armour
  - a weapon pickup always replaces the weapon, also spear to flask
  - the checkpoint is set once, and a respawn uses it
  - after a respawn, the level's pickups and spawners return to their state at the checkpoint, except pickups already taken before the checkpoint
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS. Commit: `Add armour, damage, death, respawn, pickups and checkpoints`.

### Task 12: The Hollow

**Files:**
- Create: `src/sim/enemies/hollow.ts`, `src/sim/enemies/index.ts`
- Modify: `src/sim/world.ts`, `src/sim/projectiles.ts`, `src/sim/tuning.ts`, `src/render/greybox.ts`
- Test: `tests/sim/hollow.test.ts`

**Interfaces:**
- Produces:
  - `interface Enemy { kind: string; body: Body; dir: 1 | -1; state: string; timer: number; hp: number; spawner: number }` in `World.enemies`
  - `interface Spawner { kind: string; tx: number; ty: number; cooldown: number; spawned: number; alive: number }` in `World.spawners`, created from `h` entities
  - `updateEnemies(w: World): void`, which dispatches on `kind`
  - `enemyHitBy(w: World, e: Enemy, p: Projectile): void`
  - Hollow tuning:
    - `HOLLOW_RANGE = 160` world px
    - first delay 30 + `nextInt(rng, 60)` ticks
    - `HOLLOW_RISE = 40` ticks: harmless and not hittable for the first 20, hittable for the rest
    - `HOLLOW_SPEED = 128`, walking towards the hero's side at spawn time without turning
    - one hit kills, 100 score
    - at most 1 alive per spawner, 3 in total per spawner, `HOLLOW_COOLDOWN = 120`
    - despawn more than 240 px from the hero
    - walking off a ledge makes it fall; it dies below the map
  - `createWorld` builds `spawners` from the level, `hashWorld` includes `enemies` and `spawners`, and a respawn after death restores spawners to their state when the checkpoint was reached (Task 11's rule for pickups, extended to spawners)

- [ ] **Step 1:** Write tests:
  - no spawn while the hero is out of range
  - after the hero dies and respawns, spawners behind the checkpoint are back to their checkpoint state and no enemies from before the death remain
  - a spawn within the delay window once in range, with an `enemySpawn` event
  - touching a rising Hollow in the first 20 ticks does no harm, touching it afterwards calls `hurtHero`
  - a spear kills it, emits `enemyHit` and `enemyDie`, adds 100 score and removes the spear
  - the spawn limits hold
  - despawn by distance
  - two worlds with the same seed spawn identically, a different seed spawns at a different tick
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS. The greybox draws Hollows in `#6f8f6a`, rising ones at half height. Commit: `Add the Hollow enemy and spawners`.

### Task 13: Planner bot

**Files:**
- Create: `src/bot/bot.ts`, `tools/run-bot.ts`, `levels/greybox-gate.txt`
- Test: `tests/bot/bot.test.ts`

**Interfaces:**
- Consumes: `createWorld`, `step`, `World`, `Recorder`
- Produces:
  - `interface BotOptions { horizon: number; replanEvery: number; maxTicks: number }`, defaults `{ horizon: 60, replanEvery: 6, maxTicks: 60 * 60 * 6 }`
  - `runBot(levelText: string, seed: number, options: SimOptions, botOptions?: Partial<BotOptions>): { replay: Replay; result: 'won' | 'gameover' | 'timeout'; ticks: number }`
  - Macro actions: idle, walk left, walk right, jump in place, jump left, jump right, crouch, climb up, climb down, each with and without throw (throw pressed on the first tick only)
  - Planning: every `replanEvery` ticks, clone the world with `structuredClone`, simulate each macro action for `horizon` ticks, then continue it for another `horizon` with a default follow-up (walk right). Choose the best score. Score: +progress in x towards `E`, +10000 for `won`, −50000 for losing a life, −5000 for losing armour, +200 per score point gained, −1 per tick spent standing. Ties go to the earliest action in the list.
  - `tools/run-bot.ts <level> [seed]` prints result and time, and writes `replays/<level>-bot.json`
- [ ] **Step 1:** Build `levels/greybox-gate.txt`:
  - about 60 tiles long and 14 high
  - a floor with two gaps of 2 tiles
  - one 2-tile step up and one one-way platform
  - a ladder to a ledge, three Hollow spawners, a knives pickup
  - an `S` checkpoint at about two thirds, `E` at the end
- [ ] **Step 2:** Write tests:
  - `runBot` on `greybox-gate.txt` with seed 1 returns `won` within `maxTicks` without losing a life
  - running it twice gives byte-identical replay JSON
  - `runReplay` of the produced replay ends in `mode === 'won'` with the same tick count
- [ ] **Step 3:** Run. Expected: FAIL. Implement. Run. Expected: PASS. If the bot gets stuck on a specific obstacle, prefer improving the score or macro set over adding level hints. If hints are unavoidable, add an entity letter `b` (bot waypoint) that the scoring uses instead of `E` while it lies ahead.
- [ ] **Step 4:** Run `npm run bot -- greybox-gate`. Commit the produced `replays/greybox-gate-bot.json` with the code: `Add the planner bot and the greybox gate level`.

### Task 14: Pixel font, HUD and the greybox game flow

**Files:**
- Create: `src/render/font.ts`, `src/render/hud.ts`, `src/app/flow.ts`
- Modify: `src/main.ts`, `src/render/greybox.ts`
- Test: `tests/render/font.test.ts`, `tests/app/flow.test.ts`

**Interfaces:**
- Produces:
  - `FONT`: our own 5×7 pixel font for `A–Z`, `a–z`, `0–9` and ``.,:;!?'"-+/()>_%#``, defined as 7 strings of 5 characters per glyph
  - `drawText(r: Renderer, text: string, x: number, y: number, rgba: number): void`
  - `textWidth(text: string): number`: 6 px per glyph minus 1
  - `drawHud(r: Renderer, w: World): void`: top left shows the armour icon (filled or empty) and the weapon name; top right shows lives as small icons and the score as 6 digits
  - `continueGame(w: World): void` in `src/sim/world.ts`: sets lives to 3, `mode` to `play`, and respawns at the checkpoint with armour. This is what "Just one more try" calls.
  - `type Screen = 'title' | 'play' | 'pause' | 'gameover' | 'ending'`, `nextScreen(screen: Screen, w: World | null, pressed: number): Screen`, a pure transition function: title → play on Jump or Throw; play ↔ pause on Pause; play → gameover when `w.mode === 'gameover'`; play → ending on `won`; gameover → play ("Just one more try"); ending → title
- [ ] **Step 1:** Write tests:
  - **font:**
    - every listed character has 7 rows of 5 characters, using only `#` and `.`
    - `textWidth('ABC')` is 17
    - unknown characters draw as a 5×7 box and do not throw
  - **flow:** every transition above, and no transition on unrelated input
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS.
- [ ] **Step 3:** Placeholder screens in `main.ts`:
  - title text "NO GOBLINS PLEASE"
  - pause "PAUSED"
  - game over "> TAKE ARMOUR" with a blinking `_`, then "JUST ONE MORE TRY"
  - ending "IT WAS ALL AN ILLUSION. START AGAIN."

  "Just one more try" restarts from the checkpoint with 3 lives.
- [ ] **Step 4:** Play `npm run dev -- ` with `?level=greybox-gate` by hand: title, play to the end, game over, retry. Update `CHANGELOG.md` with version `0.2.0` (greybox playable). Commit: `Add the pixel font, HUD and greybox game flow`.

### Milestone 2 review

- [ ] Run `npm run typecheck && npm test && npm run e2e`. Expected: all green.
- [ ] A fresh reviewer plays the greybox through `?lab` stills and reads the diff against design.md (Gameplay → Hero, Weapons: spear) and this plan's Review Focus. Fix or list the findings.

---

## Milestone 3: Greybox level and boss

Every task in this milestone extends `drawGreybox` for what it adds, with a distinct flat colour, so the whole level stays playable and readable in greybox.

### Task 15: Knives, fire flask and sickle

**Files:**
- Modify: `src/sim/projectiles.ts`, `src/sim/tuning.ts`, `src/render/greybox.ts`
- Test: `tests/sim/weapons.test.ts`

**Interfaces:**
- Consumes: `Projectile`, `WeaponKind`, `World.weapon`, `enemyHitBy`
- Produces: throwing uses `World.weapon`. Every hero projectile deals 1 damage per hit. `Projectile` gets `hits: number[]`, the indices of enemies already hit, used by the sickle so it hits each enemy only once.

  | Weapon | Size | Movement | On hit |
  |---|---|---|---|
  | Knives | 10×3 px | `KNIFE_SPEED = 1536`, flies straight, ignores gravity. `KNIFE_COOLDOWN = 8` | Removed on its first hit, enemy or wall |
  | Fire flask | 6×6 px | Starts with `vx = ±640`, `vy = -768`, falls with `GRAVITY` | On touching ground or a wall it becomes `burn`: 24×10 px, sitting on the ground, for `FLASK_BURN = 60` ticks. It hits each enemy in it every 15 ticks. On hitting an enemy in flight it bursts into `burn` at that spot. |
  | Sickle | 10×10 px | Starts with `vx = ±512`, `vy = -1152`, falls with `GRAVITY / 2` | Passes through enemies (pierces). Removed on walls or below the map. |

  The limit `MAX_HERO_PROJECTILES = 2` counts every kind together.

- [ ] **Step 1:** Write tests, one block per weapon:
  - spawn position and starting velocity
  - the cooldown
  - knives are removed on the first hit
  - the flask follows an arc, turns into fire on the ground, and the fire hits an enemy standing in it 4 times in 60 ticks
  - the sickle passes through two enemies in a row and hits each once
  - a weapon pickup changes what the next throw spawns
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS.
- [ ] **Step 3:** Commit: `Add knives, fire flask and sickle`.

### Task 16: Bellbat and Censer

**Files:**
- Create: `src/sim/enemies/bellbat.ts`, `src/sim/enemies/censer.ts`, `src/sim/trig.ts`
- Modify: `src/sim/enemies/index.ts`, `src/sim/level.ts`, `src/sim/tuning.ts`, `src/render/greybox.ts`
- Test: `tests/sim/bellbat.test.ts`, `tests/sim/censer.test.ts`, `tests/sim/trig.test.ts`

**Interfaces:**
- Consumes: `Enemy`, `Spawner`, `updateEnemies`, `enemyHitBy`, `hurtHero`, `Projectile` with `owner: 'enemy'`
- Produces:
  - `src/sim/trig.ts`: `SIN64: Int16Array`, 64 entries of a full sine wave scaled to ±256, generated at build time as literal numbers in the file (no `Math.sin` at run time), and `isin(phase: number): number`, which indexes `phase & 63`
  - New level entity letters: `v` Bellbat and `c` Censer. Both are placed enemies: they are created at level start and restored on respawn like spawners.
  - **Bellbat:**
    - 12×10 px, 1 HP, 100 score
    - hangs still until the hero is within 128 px horizontally
    - then swoops: `vx` towards the hero at 384, vertical offset `isin(phase) * 24 / 256` px around its start height, with phase advancing 1 per 2 ticks
    - ignores tiles
    - removed more than 320 px from the hero
  - **Censer:**
    - 16×20 px, 3 HP, 300 score
    - a cycle of `closed` 120 ticks (immune), `opening` 20, `open` 60 (vulnerable), `closing` 20
    - while open it lobs an ember every 30 ticks: 6×6 px, `owner: 'enemy'`, `vy = -896`, `vx` = the horizontal distance to the hero in sub-units divided by 48 ticks (integer division), clamped to ±768, falling with `GRAVITY`
    - embers hurt the hero and vanish on tiles
    - hits while closed emit `enemyHit` with `data = 0` (blocked) and do no damage
- [ ] **Step 1:** Write tests:
  - `SIN64[0] = 0`, `SIN64[16] = 256`, `SIN64[48] = -256`
  - **Bellbat:**
    - stays hanging out of range
    - swoops towards the hero in range
    - its vertical position follows the table
    - dies to one spear
    - is restored after a respawn
  - **Censer:**
    - immune while closed: a spear hit does no damage, emits a blocked `enemyHit`, and the spear is removed
    - takes damage while open
    - dies after 3 hits
    - lobs embers only while open, every 30 ticks
    - an ember hitting the hero calls `hurtHero`
    - the ember aim is deterministic
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS. Commit: `Add the Bellbat and the Censer`.

### Task 17: Spire Fiend

**Files:**
- Create: `src/sim/enemies/fiend.ts`
- Modify: `src/sim/enemies/index.ts`, `src/sim/level.ts`, `src/sim/tuning.ts`, `src/render/greybox.ts`
- Test: `tests/sim/fiend.test.ts`

**Interfaces:**
- Produces:
  - entity letter `F`, a placed enemy
  - 16×18 px, 5 HP, 1000 score
  - **States:**
    - `perch`: still until the hero is within 160 px
    - `hover`: moves towards a point 56 px above and 64 px beside the hero at at most 512 per tick on each axis
    - `dodge`: entered when a hero projectile is within 56 px and approaching. It moves up or away at 1024 for 12 ticks. At most once every 40 ticks.
    - `dive`: every 100 + `nextInt(rng, 60)` ticks in hover, a 24-tick windup, then a straight line at 1280 towards the hero's position at windup start, for up to 40 ticks or until it reaches it
    - `recover`: back to hover
  - ignores tiles
  - contact hurts the hero
  - each hit gives 6 ticks of hit flash; hits during `dodge` still count
- [ ] **Step 1:** Write tests:
  - perch until in range
  - hover converges to the offset point
  - dodges an approaching spear, and only once per 40 ticks
  - the dive aims at the hero's position from windup start, not his current one
  - dies after 5 hits and gives 1000 score
  - timings are identical for the same seed
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS. Commit: `Add the Spire Fiend`.

### Task 18: Level extras: secrets, death lines, rain zone

**Files:**
- Create: `src/sim/lines.ts`
- Modify: `src/sim/level.ts`, `src/sim/damage.ts`, `src/sim/world.ts`, `src/render/greybox.ts`, `src/render/hud.ts`
- Test: `tests/sim/extras.test.ts`

**Interfaces:**
- Produces:
  - Entity `R`: the rubber chicken pickup. Taking it gives 1 score, emits `pickup` with `data = -1`, and sets `World.chicken = true`.
  - `DEATH_LINES: readonly string[]` in `lines.ts`, exactly these 14 lines, our own:
    1. "The armour was decorative."
    2. "Gravity remains undefeated."
    3. "That went about as planned."
    4. "The monks would like a word."
    5. "Bold. Brief. Buried."
    6. "You have been recycled."
    7. "The bell tolls. For you, specifically."
    8. "Next time, try the other direction."
    9. "A classic mistake. Very classic."
    10. "Your spear outlived you."
    11. "Even the chicken is disappointed."
    12. "Someone will write a song. A short one."
    13. "The graveyard has a vacancy. Had."
    14. "Technically, that was a landing."
  - On every death: `World.deathLine = nextInt(w.rng, DEATH_LINES.length)`, never the same index twice in a row (on a repeat, take the next index modulo the length).
  - Level header keys: `zones`, a comma-separated list of `name:startTx` (for example `gate:0,cloister:40,...`), and `rain`, the tile column where rain starts. `zoneAt(level, tx): string`.
  - The HUD shows the current death line centred during `dying`.
- [ ] **Step 1:** Write tests:
  - the chicken pickup
  - the death line differs from the previous one over 50 consecutive deaths
  - `zoneAt` resolves boundaries correctly
  - the header keys are optional, defaulting to one zone `gate` and no rain
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS. Commit: `Add the rubber chicken, death lines and level zones`.

### Task 19: The Bell Warden

**Files:**
- Create: `src/sim/boss.ts`
- Modify: `src/sim/world.ts`, `src/sim/level.ts`, `src/sim/hero.ts`, `src/sim/events.ts`, `src/sim/tuning.ts`, `src/render/greybox.ts`, `src/render/hud.ts`
- Test: `tests/sim/boss.test.ts`

**Interfaces:**
- Produces:
  - Entity letters:
    - `W`: the boss start position, bottom centre
    - `L`: the arena lock line. Crossing its column starts the intro.
    - `G`: gate tiles, empty until the lock, then solid
  - `World` gets its own copy of the tile array, made by `createWorld`, so locking the gates does not mutate the shared `Level`
  - `interface Boss { body: Body; hp: number; state: 'dormant' | 'intro' | 'idle' | 'slam' | 'shards' | 'summon' | 'stagger' | 'dying' | 'dead'; timer: number; phase: 1 | 2; cycle: number; flash: number }`, and `World.boss: Boss | null`
  - `BOSS_HP = 20`. The body is 40×96 px, the weak spot 16×16 px centred 30 px below the top. Hero projectiles hit only through the weak spot: 1 damage, `bossHit` event. Anywhere else they bounce off with `bossBlock`.
  - **Intro:** `intro` lasts `BOSS_INTRO = 150` ticks, during which the hero ignores input except Pause. Events at tick 0 `bossIntro` (data 0, lightning), tick 40 `bossIntro` (data 1, bell toll), tick 120 `bossIntro` (data 2, roar). Then `idle`.
  - **Attack cycle in phase 1:** `idle` 50, `slam`, `idle` 50, `shards`, repeat.
    - **slam:** 40 ticks windup, then a `bossSlam` event and two shockwaves (16×10 px, on the floor, `vx` ±768, `owner: 'enemy'`, removed at walls), then 30 ticks recovery
    - **shards:** 3 shards (6×6 px) with `vy = -1024` and `vx` in {-384, -640, -896} towards the hero's side, falling with `GRAVITY`, 30 ticks recovery
  - **Phase 2** starts below half HP. All waits and windups are multiplied by 3/4 (integer). Every second cycle adds `summon`: 2 Bellbats appear at the arena's upper corners, 30 ticks.
  - Each hit gives a 6-tick `flash`. Every 5th hit causes `stagger` for 30 ticks (no attacks).
  - **At 0 HP:** `dying` for 180 ticks with a `bossDie` event at the start, then `dead`, `mode = 'won'` and `levelEnd`. All enemy projectiles and enemies are removed at `bossDie`.
  - The boss moves only during `idle`: towards the hero at 128, keeping 48 px or more away, never past the arena edges.
  - Greybox: the boss body in `#4a2f3a`, the weak spot in `#ff6a3a` (white while flashing), and an HP bar of 20 segments at the top centre while the fight runs.
- [ ] **Step 1:** Write tests:
  - dormant until the hero crosses `L`
  - the gates are solid after the lock
  - input is ignored during the intro
  - the intro events fire at ticks 0, 40 and 120
  - the slam's shockwaves move both ways on the floor and hurt the hero unless he is airborne above them
  - three shards are thrown towards the hero's side
  - phase 2 below half HP with shorter timings
  - a summon every second cycle in phase 2
  - non-weak-spot hits are blocked
  - every 5th hit staggers
  - death at 0 HP leads to `won` after 180 ticks and clears enemies and projectiles
  - the same seed and inputs give identical boss behaviour (hash sequence)
- [ ] **Step 2:** Run. Expected: FAIL. Implement. Run. Expected: PASS. Commit: `Add the Bell Warden boss`.

### Task 20: The real level and the full bot run

**Files:**
- Create: `levels/level1.txt`, `tests/bot/full-run.test.ts`, `replays/full-run.json`
- Modify: `src/bot/bot.ts` (only if needed), `src/main.ts` (default level becomes `level1`), `tools/run-bot.ts`

**Interfaces:**
- Consumes: everything above
- Produces: `levels/level1.txt` with the six parts from design.md (Gameplay → Level), the `zones` header naming them `gate`, `cloister`, `shrine`, `cliff`, `bridge`, `arena`, and the `rain` header starting at the cliff path. It contains:
  - **Gate:** Hollow spawners, a chest with knives
  - **Cloister:**
    - ladders, Bellbats, two Censers
    - the hidden niche: a ledge 3 to 4 tiles above the reachable floor, with no ladder, reachable only by standing on a stuck spear thrown into the wall below it
    - an `A` armour pickup and the `R` chicken in the niche
  - **Shrine:** the `S` checkpoint
  - **Cliff:** one Spire Fiend, a fire flask pickup
  - **Bridge:**
    - at least three gaps of 2 to 3 tiles
    - Hollow spawners at the railing
    - a sickle pickup
    - a second Spire Fiend
  - **Arena:** `L`, `G` gates on both sides, `W`, and a flat floor of at least 20 tiles

  The level is 18 tiles high.
- [ ] **Step 1:** Write `tests/bot/full-run.test.ts` (it may take up to 120 s; give it its own timeout):
  - `runBot(level1, seed 1, { jumpMode: 'fixed' })` returns `won`
  - its tick count is between 9000 and 16200 (2:30 to 4:30)
  - the stored `replays/full-run.json` replays to `won` with the same tick count and final hash
- [ ] **Step 2:** Build the level and run the bot with `npm run bot -- level1`.
  - Bot faster than 9000 ticks: lengthen the level with more encounters, not with empty floor.
  - Bot fails: fix the level's fairness first, then the bot's scoring or macros. A `b` waypoint is allowed, but every hint must be justified in a comment line in the level header.
- [ ] **Step 3:** Store the bot's replay as `replays/full-run.json`. Run all tests. Expected: PASS.
- [ ] **Step 4:** Also store `replays/boss-only.json` with a `start` at the checkpoint before the arena (a replay may start at any `S`). This keeps quick boss tests short. Commit: `Add the full first level and the golden bot run`.

### Milestone 3 review

- [ ] Run `npm run typecheck && npm test && npm run e2e`. Expected: all green. Update `CHANGELOG.md` with version `0.3.0` (full level and boss in greybox).
- [ ] A fresh reviewer plays the full greybox level by hand through lab stills at fixed ticks of `full-run.json` and checks it against design.md (Gameplay) and the anti-goal "deaths feel unfair". Fix or list the findings.

## Milestone 4: Art and look

The art itself is produced by separate art runs into `assets/` (see `art-src/README.md`):

| What | Files |
|---|---|
| Backgrounds | `assets/bg/<zone>-<far\|mid\|near>-x1.png` and `-x2.png` for zones `monastery` and `storm` (RGBA, sky keyed out, tiling horizontally) |
| Hero | `assets/hero/hero-<armour\|shirt>-x1.png` and `-x2.png`, plus `assets/hero/hero.json` (cells, anchor, grid, animations) |
| Enemies, boss, items (when present) | `assets/sprites/<name>-x1.png`, `-x2.png` and `<name>.json` in the same format |

Every sprite must also work without its PNG: a code-drawn fallback is used whenever the asset is missing.

**Render rules for the whole milestone:**
- The world is drawn into the pixel layer at whole art pixels. The camera fraction is applied in `present`, as now.
- The UI (HUD, texts) goes into a separate UI pixel layer that light and post-processing never touch.
- Light, fog, weather and post-processing run in full-resolution passes. Only the light buffer may use a lower resolution (High: screen/2, Standard: screen/3, Low: screen/4), upsampled bilinearly.
- Render-side randomness (particles, lightning timing) uses its own seeded generator seeded from the world tick, never the simulation RNG, so replays look identical every time.
- Near background layers are drawn behind the playfield, never in front of the hero (ruling from the art review).

### Task 21: Entity ids and interpolated drawing

**Files:**
- Modify: `src/sim/projectiles.ts`, `src/sim/damage.ts` (pickups), `src/sim/world.ts`
- Create: `src/render/snapshot.ts`
- Modify: `src/main.ts`, `src/app/lab.ts`
- Test: `tests/render/snapshot.test.ts`, `tests/sim/ids.test.ts`

**Interfaces:**
- Produces:
  - `id: number` on `Projectile` and `Pickup` from `World.nextId`, like `Enemy.id`, and hashed
  - `interface DrawState { hero: { x: number; y: number }; byId: Map<number, { x: number; y: number }>; cam: { x: number; y: number } }`, positions in world pixels as floats
  - `captureDrawState(w: World, cam): DrawState`
  - `lerpDrawState(prev: DrawState, cur: DrawState, alpha: number): DrawState`. An id missing in `prev` uses its current position.
  - The game captures the state after every tick and draws `lerp(prev, cur, alpha)`. The lab draws `cur`.
- [ ] Tests:
  - ids are unique and stable across ticks, and new ids on respawn
  - lerp at 0, 0.5 and 1
  - a missing id falls back to its current position
  - the hash includes the new ids
- [ ] Commit: `Give projectiles and pickups ids and interpolate drawing between ticks`.

### Task 22: Asset loading, textured sprite batch, UI layer

**Files:**
- Create: `src/render/assets.ts`, `src/render/sprites.ts`
- Modify: `src/render/gl.ts`, `src/render/hud.ts`, `src/main.ts`, `src/app/lab.ts`
- Test: `tests/render/sprites.test.ts`, `e2e/sprites.spec.ts`

**Interfaces:**
- Produces:
  - `loadAssets(density: 1 | 2): Promise<Assets>`
    - Images come from `import.meta.glob('/assets/**/*.png', { query: '?url', import: 'default', eager: true })`, so the single-file build inlines them.
    - The JSON comes from `import.meta.glob('/assets/**/*.json', { eager: true })`.
    - A missing image yields `undefined`, not an error.
  - `interface SheetMeta { cell: [number, number]; anchor: [number, number]; grid: { columns: number; rows: number }; animations: Record<string, { frames: number[]; fps: number; loop: boolean }> }`, for the chosen density
  - Renderer additions:
    - `createTexture(img: ImageBitmap | HTMLImageElement | ImageData): Tex`
    - `sprite(tex: Tex, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, flipX: boolean, tint?: number)`, batched per texture
    - `beginUi()` / `endUi()`, a second (grid + 1) layer that `present` composites last, unlit
  - `frameRect(meta: SheetMeta, frame: number): { sx: number; sy: number }`
  - `animFrame(anim, tick: number): number`, where `tick` counts 60 Hz ticks since the animation started; looping and clamping
- [ ] Tests:
  - `frameRect` for a 8×4 grid
  - `animFrame` for loop and non-loop at the fps boundaries
  - **e2e:**
    - lab renders a sprite from `assets/hero/hero-armour-x1.png` and finds its known opaque pixel colours in the pixel layer
    - the HUD pixels appear in the UI layer, not the world layer
    - single-file build still loads the assets
- [ ] Commit: `Load PNG assets and draw textured sprites and a separate UI layer`.

### Task 23: Hero animation

**Files:**
- Create: `src/render/hero-anim.ts`, `src/render/fallback-hero.ts`
- Modify: `src/render/world-draw.ts` (new; replaces `greybox.ts` as the main draw entry, keeping greybox drawing behind `?greybox`), `src/main.ts`
- Test: `tests/render/hero-anim.test.ts`

**Interfaces:**
- Produces:
  - `heroAnimation(h: Hero, events: SimEvent[], prev: HeroAnimState): HeroAnimState`, where `HeroAnimState = { name: string; startTick: number; variant: 'armour' | 'shirt' }`
  - Mapping:

    | Hero state | Animation |
    |---|---|
    | `stand` | `idle` |
    | `walk` | `run` |
    | `jump` / `fall` | `jump-up` while `vy < 0`, else `jump-down` |
    | `crouch` | `crouch` |
    | `climb` | `climb`; frames advance only while moving |
    | `hurt` | `hurt` |
    | `dead` / dying | `death` |

    A `throw` event starts `throw` (standing or airborne) or `crouch-throw` for its duration, then returns. The variant follows `hero.armour`.
  - The sprite is placed so the sheet anchor sits on the bottom centre of the hero body, flipped by `facing`. If the sheet is missing, `fallback-hero.ts` draws a code-drawn hero in the same poses (simple but intentional: hood, armour, cape).
- [ ] Tests:
  - the state-to-animation mapping
  - the throw overlay and its return
  - the variant switch on armour loss
  - the anchor maths for both facings
- [ ] Commit: `Animate the hero from the sprite sheets`.

### Task 24: Enemy, boss, item and projectile sprites

**Files:**
- Create: `src/render/entity-draw.ts`, `src/render/fallback-sprites.ts`
- Test: `tests/render/entity-draw.test.ts`

**Interfaces:**
- Produces: one draw function per kind (Hollow, Bellbat, Censer, Spire Fiend, Bell Warden, pickups, chicken, every projectile kind). Each picks an animation from the sim state:
  - Hollow: `rise`, `walk`, `die`
  - Bellbat: `hang`, `fly`, `die`
  - Censer: `closed`, `opening`, `open`, `die`
  - Fiend: `perch`, `hover`, `windup`, `dive`, `die`
  - Warden: `idle`, `slam`, `throw`, `summon`, `stagger`, `die`
  - Hit flash: a white tint for the enemy's flash ticks
  - Dying enemies: a short render-side death animation at their last position, started by the `enemyDie` event
- `fallback-sprites.ts` holds code-drawn pixel art as palette-indexed strings (our own designs) for every kind. It is used when an asset is missing. Projectiles are always code-drawn:
  - spear: a shaft with a metal tip
  - knives: a blade glint
  - flask: glass with fire
  - sickle: rotating in 4 steps
  - ember: a 2-frame flicker
  - shockwave, shards
- [ ] Tests:
  - every enemy state maps to an existing animation name in the asset JSON when present, and in the fallback set always
  - each fallback sprite string has consistent row lengths and only palette keys
- [ ] Commit: `Draw enemies, the boss, items and projectiles`.

### Task 25: Tiles, decoration and light sources

**Files:**
- Create: `src/render/tiles.ts`, `src/render/decor.ts`
- Modify: `src/sim/level.ts` (documentation of render-only entity letters only), `levels/level1.txt` (add light and decoration markers)
- Test: `tests/render/tiles.test.ts`

**Interfaces:**
- Produces:
  - `buildTileset(zone: string, density: 1 | 2, seed: number): ImageData`, a procedural tileset, deterministic per seed
    - stone bricks with moss for `gate`, `cloister` and `shrine`
    - rough rock for `cliff`
    - stone deck with planks and railing posts for `bridge` and `arena`
    - wooden ladders
    - one-way ledges as stone or wooden beams
    - gate bars for `G`
  - `autotile(level, tiles, tx, ty): number`, picking variants from the 4 neighbours: top edge, sides, inner, single
  - Render-only entity letters, which the sim ignores:
    - `i`: wall torch, with a light
    - `u`: candles, with a light
    - `g`: gravestone
    - `n`: chains
  - `decorFor(level): Decor[]` places procedural props deterministically from the tile hash: grass tufts on graveyard floors, cracks, puddles on the bridge
- [ ] Tests:
  - tileset determinism (same seed, same bytes)
  - autotile cases
  - render-only letters do not create sim entities that affect gameplay (the hash of a level with and without them is equal after 600 ticks of the same input)
- [ ] Commit: `Draw procedural tiles, decoration and light sources`.

### Task 26: Sky and parallax

**Files:**
- Create: `src/render/sky.ts`, `src/render/parallax.ts`

**Interfaces:**
- Produces:
  - `drawSky(r, zone, camX, tick)`: a vertical gradient per zone, a twinkling star field (monastery only), a pixel-art moon at a fixed screen position in the monastery, and slow cloud bands (storm: dark, fast)
  - `drawParallax(r, assets, zoneBlend, camX, camY)`
    - Factors: far 0.15, mid 0.35, near 0.6. Layers tile horizontally.
    - Bottom edges anchor to the level's floor line with a vertical factor of 0.2.
    - Crossfade between the monastery and storm sets over 12 tiles around the `cliff` zone start.
    - A missing layer is skipped.
- [ ] Test: the tiling offset maths and the crossfade weights (unit). Plus an e2e still check that parallax layers move slower than tiles between two camera positions.
- [ ] Commit: `Add the sky and parallax backgrounds`.

### Task 27: Light

**Files:**
- Create: `src/render/light.ts`, `src/render/shaders/light.glsl.ts`, `src/render/shaders/composite.glsl.ts`
- Modify: `src/render/gl.ts`, `src/main.ts`
- Test: `tests/render/light.test.ts`, `e2e/light.spec.ts`

**Interfaces:**
- Produces:
  - `collectLights(w, level, decor, events, tick): Light[]` with `Light = { x: number; y: number; radius: number; color: number; intensity: number; flicker: number }` in world px
  - **Light sources:**
    - torches and candles (flickering)
    - flying fire flask and burning fire
    - embers
    - the Censer while open
    - the boss weak spot
    - spear sparks on `spearStick` (short)
    - lightning flashes (global)
  - **Ambient per zone:**
    - monastery: cold blue
    - storm: slate
    - arena: darker
  - **Light buffer pass:**
    - additive point lights with soft shadows from an occlusion texture (one texel per tile, solid tiles opaque), ray-marched in at most 24 steps
    - shadows only in High and Standard
  - **Composite pass:**
    - `lit = base * (ambient + light) + emissive glow`
    - the moon adds a faint rim on sprite edges facing it (alpha-gradient trick in the shader)
  - Quality levels `high`, `standard`, `low`, set with `?quality=`. Automatic choice: start at High and step down if the 95th-percentile frame time over the first 120 frames exceeds 16.7 ms.
- [ ] Tests:
  - `collectLights` returns the expected lights for a known world state
  - the auto-quality step-down logic (unit, with fake frame times)
  - **e2e:** a torch-lit spot is brighter than an unlit spot in the final canvas, and Low has no shadow difference behind a wall
- [ ] Commit: `Light the scene with point lights, soft shadows and zone ambience`.

### Task 28: Atmosphere, weather and particles

**Files:**
- Create: `src/render/fog.ts`, `src/render/weather.ts`, `src/render/particles.ts`, `src/render/shaders/fog.glsl.ts`

**Interfaces:**
- Produces:
  - **Fog:** 2 to 3 layers of value-noise fog at full resolution, scrolling with parallax, denser near the ground. Ground mist in the graveyard and the bridge.
  - **Moonbeams:** a screen-space radial blur of the moon through the mid-layer alpha (High only).
  - **Rain:**
    - from the `rain` column on, slanted streaks at full resolution, with splashes on tile tops
    - density by quality: High 600, Standard 300, Low 120 drops on screen
  - **Lightning:**
    - render-side, timed by a seeded hash of the tick: every 6 to 14 s in storm zones
    - a 2-frame white flash, ambient boost, and silhouettes of the far layer
    - the boss intro event triggers one too
  - **Particles** in the pixel layer (crisp), triggered by sim events:
    - `land`: dust
    - `armourBreak`: armour pieces bursting outward with gravity, the strongest effect in the game
    - `spearStick`: sparks
    - `enemyDie`: dust or bone chips
    - fire flask: embers
    - Hollow `rise`: soil
    - the boss slam: debris
  - **Glow:** additive full-resolution glow particles for sparks and embers
- [ ] Tests: the particle system is deterministic for a given tick seed (unit), and the lightning schedule from the tick hash (unit).
- [ ] Commit: `Add fog, moonbeams, rain, lightning and particles`.

### Task 29: Post-processing and impact

**Files:**
- Create: `src/render/post.ts`, `src/render/shaders/post.glsl.ts`
- Modify: `src/sim/world.ts`, `src/sim/tuning.ts` (hit stop)
- Test: `tests/sim/hitstop.test.ts`

**Interfaces:**
- Produces:
  - **Bloom:** threshold, 4-level downsample and upsample chain (High), 2 levels (Standard), off (Low)
  - **Grading per zone:** lift, gamma, gain and saturation. Monastery is cold blue with a warm torch contrast, storm desaturated teal, the arena dark and red-tinged.
  - Vignette, subtle animated grain
  - **Screen shake:** render-side, from `armourBreak`, `bossSlam` and `bossDie`, decaying over 12 to 20 frames
  - **Hit stop:** in the simulation, `World.hitStop`, hashed. 3 ticks on `enemyDie`, 5 on `armourBreak`, 8 on `bossHit` every fifth hit. While `hitStop > 0`, `step` only counts it down. After this, re-run the bot tests and regenerate any committed replays (Task 20's golden replay too).
- [ ] Tests:
  - hit stop freezes all entities for the given ticks
  - replays stay deterministic
  - the regenerated golden replay passes the full-run test
- [ ] Commit: `Add bloom, colour grading, vignette, grain, screen shake and hit stop`.

### Task 30: Easter eggs, look script and visual review

**Files:**
- Create: `src/render/eggs.ts`, `tools/look.ts`
- Modify: `package.json` (script `look`), `README.md`

**Interfaces:**
- Produces:
  - **Easter eggs:**
    - a faint wireframe cuboctahedron slowly turning high in the monastery night sky (render-side 3D, about 24 px, drawn as pixel lines)
    - in the storm far background, a row of six tiny figures (3×5 px) marching one by one towards a cliff edge and dropping off, looping every 40 s
    - the rubber chicken is already a pickup
  - **`npm run look`:**
    - builds and starts `vite preview`
    - plays `replays/full-run.json` in lab mode
    - writes stills at fixed ticks (title, each zone, the hidden niche, checkpoint, boss intro, boss fight, ending) at 1920×1080 and 3840×2160, in both grids, into `build/look/`
- [ ] Run `npm run look`.
- [ ] Visual review: a fresh reviewer compares the stills with `docs/concept/art/chatgpt-concepts/01-moonlit-monastery.jpg`, `05-storm-bridge.jpg` and the design's anti-goals, especially "looks like a tech demo". Fix the findings, or list them as known gaps.
- [ ] Copy the 4 best stills into `docs/stills/` for the README.
- [ ] Commit: `Add background easter eggs and the look script`.

### Milestone 4 review

- [ ] All tests green. Update `CHANGELOG.md` with version `0.4.0` (art and look).

## Milestone 5: Sound

**Sound rules for the whole milestone:**
- One synthesizer, written in plain TypeScript, renders samples into `Float32Array`s. The game plays the rendered buffers through Web Audio `AudioBuffer`s. Tests and the WAV export run the same code in Node. That way Node, every browser and the exported files sound identical, and sound is testable.
- Recipes use MAM's rack layout (`kind: "rack"`, `nodes`, `mixer`, `commands`), as in `audio/landing.json`.
- The simulation never waits for audio. With no audio device, or before the first user input unlocks audio, every call is a no-op.

### Task 31: Synthesizer core

**Files:**
- Create: `src/audio/synth/` (`nodes.ts`, `rack.ts`, `render.ts`, `wav.ts`), `tools/export-wav.ts`
- Modify: `package.json` (script `wav`)
- Test: `tests/audio/synth.test.ts`

**Interfaces:**
- Produces:
  - `renderRack(rack: Rack, opts: { sampleRate: number; durationMs: number; seed?: number }): { left: Float32Array; right: Float32Array }`. Deterministic per seed. Noise uses its own xorshift.
  - **Node types:**
    - `kick`: MAM's parameter names `f0`, `fend`, `pitchDecayMs`, `ampDecayMs`, `gain`
    - `ngp-osc`: `wave` sine, square, saw, triangle or noise; `freq`, `freqEnd`, `sweepMs`, `duty`, `gain`
    - `ngp-env`: `attackMs`, `decayMs`, `sustain`, `releaseMs`, `holdMs`, applied to its `input` node
    - `ngp-filter`: `mode` lp, hp or bp; `cutoff`, `cutoffEnd`, `sweepMs`, `q`
    - `ngp-dist`: `drive`
    - `ngp-delay`: `ms`, `feedback`, `mix`
    - `ngp-reverb`: a small Schroeder or Freeverb style, `size`, `damp`, `mix`
    - `ngp-pan`: `pan`
    - Mixer inputs with `gainPercent`, `masterPercent`
    - Commands `Trigger` and `Release` at `sampleTime`
  - `encodeWav(left, right, sampleRate, bits: 16): Uint8Array`
  - `npm run wav -- <recipe.json> <out.wav>`
- [ ] Tests:
  - `audio/landing.json` renders a pitch drop: the zero-crossing rate falls over the first 30 ms, the peak is in [0.2, 0.6], and the last 10 ms are silent
  - every node type renders finite samples in [-1, 1] after the master
  - same seed gives identical samples, a different seed gives different noise
  - the WAV header is correct (RIFF, sizes, 16-bit stereo)
- [ ] Commit: `Add a small synthesizer that reads MAM's rack layout`.

### Task 32: Sound effects

**Files:**
- Create: `audio-src/sfx/*.json` (inside the prototype), `src/audio/sfx.ts`, `src/audio/table.ts`, `src/audio/player.ts`
- Test: `tests/audio/sfx.test.ts`

**Interfaces:**
- Produces: `SOUND_TABLE: Record<SimEventType, string | null>`, mapping every simulation event to a sound id. `null` only where silence is intended, documented per entry.
- **Sound ids, at least:**

  | Group | Ids |
  |---|---|
  | Hero | `jump`, `land` (from `audio/landing.json`), `throw-spear`, `throw-knife`, `throw-flask`, `throw-sickle`, `spear-stick`, `hit`, `armour-break`, `death` |
  | Enemies | `enemy-spawn`, `enemy-hit`, `enemy-block`, `enemy-die`, `bellbat-swoop`, `censer-open`, `ember`, `fiend-dive` |
  | Pickups and flow | `pickup-weapon`, `pickup-armour`, `pickup-chicken` (a squeak, the easter egg), `checkpoint` |
  | Boss | `boss-intro-thunder`, `boss-intro-bell`, `boss-intro-roar`, `boss-slam`, `boss-hit`, `boss-block`, `boss-die` |
  | Menu | `ui-select`, `ui-confirm` |

- `SfxPlayer`:
  - renders all recipes at start-up into `AudioBuffer`s, within 300 ms total
  - plays sounds for a tick's events, with small render-side pitch variation
  - at most 3 voices per id
  - if `assets/audio/mam/<id>.wav` exists it plays that instead (loaded through the asset glob)
  - `isPlaceholder(id)`: true unless the sound is a MAM render
- [ ] Tests:
  - every `SimEventType` has a table entry (a compile-time exhaustive map), and every non-null id has a recipe or a MAM file
  - every recipe renders without error, with a peak between 0.05 and 0.95
  - a MAM file overrides its recipe
- [ ] Commit: `Give every game event a sound`.

### Task 33: Music

**Files:**
- Create: `src/audio/music/` (`score.ts` with the format and sequencer, `tracks/*.ts` with six tracks, `worker.ts` for rendering in a Web Worker), `src/audio/music-player.ts`
- Test: `tests/audio/music.test.ts`

**Interfaces:**
- Produces:
  - **Score format:**
    - `{ bpm, stepsPerBeat, instruments: Record<string, VoicePreset>, patterns: Record<string, Note[][]>, order: string[], loopFrom: number }`
    - `Note`: `{ step, len, midi, vel }`
  - `renderScore(score, sampleRate): stereo buffers`
  - **Tracks:** our own compositions in a gothic mood (organ, choir pad, bells, low drums, an 8-bit edge)

    | Track | Length | Character |
    |---|---|---|
    | `title` | 30-45 s loop | slow, bells |
    | `monastery` | 60-90 s loop | tense, steady |
    | `storm` | 60-90 s loop | faster, driving drums |
    | `boss` | 45-60 s loop | urgent, heavy |
    | `gameover` | 4 s sting | |
    | `victory` | 8 s plus a credits loop | |
  - Rendered in a Web Worker (inline worker so the single-file build works) during the title screen. A track that is not ready yet starts when it is.
  - `MusicPlayer`:
    - crossfades by screen and zone: title → monastery → storm (at the `cliff` zone) → boss (at `bossIntro` data 2) → victory
    - ducks −9 dB during the boss intro
    - restarts the level track after a respawn
- [ ] Tests:
  - every track renders, loops without a click (sample continuity at the loop point within a threshold)
  - each track's length is in its range
  - the score sequencer places notes at exact sample offsets
- [ ] Commit: `Compose and play music for every part of the game`.

### Task 34: Ambience and mix

**Files:**
- Create: `src/audio/ambience.ts`, `src/audio/mixer.ts`
- Modify: `src/main.ts`

**Interfaces:**
- Produces:
  - **Ambience:**
    - wind (all zones, stronger at the cliff and bridge)
    - rain (from the `rain` column)
    - thunder synchronised with render-side lightning
    - a distant bell every 20-40 s in the monastery
  - **Mixer:** buses master, music, sfx and ambience, with volume settings 0-10
  - **Start-up:** audio starts on the first key or pad press (browser autoplay rules) and resumes on focus
  - **Silence:** `?mute` or no audio device means silence without errors. Lab mode is muted.
- [ ] Test: e2e — the page with `?mute` has no console errors, and the audio graph is created after a key press (checked through a debug flag on `window`).
- [ ] Commit: `Add ambience and a mixer with volume buses`.

### Milestone 5 review

- [ ] All tests green. Export every sound effect and the first 20 s of each track to `build/audio/` with `npm run wav`. A fresh reviewer listens by reading the waveforms (peak, length, spectrum summary) and checks the coverage table. Update `CHANGELOG.md` with version `0.5.0` (sound and music).

## Milestone 6: Polish and acceptance

### Task 35: Options, title scene, ending and credits

**Files:**
- Create: `src/app/options.ts`, `src/render/title.ts`, `src/render/ending.ts`
- Modify: `src/app/flow.ts`, `src/main.ts`

**Interfaces:**
- Produces:
  - **Options:** `{ grid: 320 | 640; jumpMode: 'fixed' | 'air'; quality: 'auto' | 'high' | 'standard' | 'low'; music: 0-10; sfx: 0-10 }`
    - stored in `localStorage` under `ngp.options.v1`, with defaults on any parse error
    - an options screen reached from the title, with keyboard and pad navigation
    - a controls page
  - **Title:**
    - the monastery scene with light and fog, the camera slowly drifting
    - the logo "NO GOBLINS PLEASE" in a larger pixel font made from the 5×7 glyphs at 2× with a shadow
    - "Press jump" blinking, and the version number in a corner
  - **Ending:**
    - after the boss: "It was all an illusion. Start again." held for 4 s
    - then credits roll anyway, with team, tools (TypeScript, WebGL2, OpenAI image generation via the Codex CLI, Claude Code) and "Assets: see ASSETS.md"
    - then back to the title
  - **Game over:** gameover and ending ignore input for the first 45 ticks (fixes the mashing finding).
- [ ] Tests:
  - options round trip, and the defaults on corrupt storage
  - flow transitions with the input lock
  - e2e: an options change of `grid` changes the pixel-layer size
- [ ] Commit: `Add options, the title scene, the ending and credits`.

### Task 36: Performance measurement and tuning

**Files:**
- Create: `tools/measure.ts`
- Modify: `package.json` (script `measure`)

**Interfaces:**
- Produces: `npm run measure`
  - starts `vite preview`
  - opens a headed Chromium on this machine
  - plays `replays/full-run.json` in real time through a lab real-time mode (`?lab&realtime`: the lab feeds the replay inputs to the normal fixed loop)
  - records `requestAnimationFrame` deltas, for each combination:
    - canvas sizes 1920×1080 and 3840×2160 (the window sized to it, or `deviceScaleFactor` 2 at 1920×1080)
    - qualities high, standard and low
  - writes `build/measure/report.json` and a Markdown table: p50, p95, p99, frames over 16.7 ms, the GPU string from `WEBGL_debug_renderer_info`
  - documents how to run it on the dedicated GPU (Chromium flags, or the Windows graphics setting for the browser)
- [ ] Run it. If the acceptance targets are missed (p95 ≤ 16.7 ms at 1080p Standard on the integrated GPU, and at a 4K canvas High on the dedicated GPU), profile and fix the heaviest pass, then re-run. Record the final table in the README. If a target stays out of reach, record it as a known gap (stop rule).
- [ ] Commit: `Measure frame times and tune the render passes`.

### Task 37: Documentation and asset table

**Files:**
- Modify: `README.md`, `ASSETS.md`, `CHANGELOG.md`, `../README.md` (overview line), `package.json` (version 1.0.0)

**Interfaces:**
- **README:**
  - what the prototype is, with 4 stills
  - how to play: single file, `npm run dev`, controls for keyboard and gamepad, options
  - how to test: unit, e2e, bot, look, measure, wav
  - architecture in 10 lines
  - the measured frame-time table
  - known gaps, honest and complete
  - a pointer to design.md and plan.md
- **ASSETS.md:**
  - every file under `assets/` and every generated sound and music track
  - source (OpenAI image generation via Codex CLI with date and prompt file, or "code, this repository"), licence (MIT as far as we hold rights, with the AI note from `docs/concept/README.md`), status (placeholder or final)
- **CHANGELOG:** `1.0.0`
- **Overview line** in `prototypes/README.md`
- [ ] A test checks that every file under `assets/` appears in `ASSETS.md`.
- [ ] Commit: `Document the prototype, its assets and its known gaps`.

### Task 38: Final review, push and pull request

- [ ] Run the whole suite: typecheck, unit, e2e in three browsers, the bot full run, look, measure.
- [ ] Final whole-branch review (subagent-driven-development `references/final-review.md`), on the most capable model, with the deferred minor findings from the ledger. Fix wave as that reference describes.
- [ ] Check acceptance criteria 1 to 9 of design.md one by one. Write the result into the pull request body.
- [ ] Push the branch `prototypes/first-level` and open a pull request against `main`. Body sections "Intent and API", "Verification" and "Human feedback" (the repository owner's proposed template), the acceptance table, the known gaps, and the image budget used. Wait for CI. If GitHub refuses the workflow file or Actions is off, say so in the PR for the repository owner.
- [ ] Do not merge. The project lead decides.
