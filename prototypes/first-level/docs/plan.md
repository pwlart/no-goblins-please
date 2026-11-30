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
- TypeScript `strict: true`, target ES2022, ES modules. No runtime dependencies. Dev dependencies only: `vite`, `typescript`, `vitest`, `@playwright/test`, `tsx`, `vite-plugin-singlefile`.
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

## Milestones 3 to 6 (outline; detailed tasks are appended when reached)

- **M3 Greybox level and boss:**
  - the real level file with all six parts
  - Bellbat, Censer, Spire Fiend; knives, fire flask, sickle
  - the hidden niche with armour and the rubber chicken; death lines
  - Bell Warden states and patterns, entrance sequence, arena lock, weak spot, death, ending trigger
  - the bot beats the whole level; golden replay `replays/full-run.json` with a time window test (2:30 to 4:30)
- **M4 Art pipeline and look:**
  - check for a style document first
  - Python conversion tools under `tools/art/`; Codex CLI image runs with the prompts stored in `art-src/prompts/`, at most 40 generations, logged in `art-src/generations.md`
  - background layers for monastery and storm at both densities; hero sheets with and without armour; code-drawn sprites for everything, AI sheets for enemies and boss while budget remains; procedural tiles
  - sprite renderer with atlas and animation
  - light, shadow, fog, rain, lightning, bloom and grading passes; the quality levels
  - easter eggs in the background
  - `look` script with stills of every part
- **M5 Sound:**
  - synthesizer (browser and Node) reading MAM's rack layout
  - effect recipes for every event, ambience
  - music for title, monastery, storm, boss, game over and victory
  - MAM override by file name; WAV export tool; event-to-sound coverage test
- **M6 Polish and acceptance:**
  - options screen (grid, jump mode, quality, volume, controls); automatic quality choice
  - measuring tool on both GPUs; title scene and credits
  - fresh visual review against the concept images
  - README with stills, `ASSETS.md` complete, changelog, version 1.0.0 of the prototype
  - overview line in `prototypes/README.md`
  - push, CI green or documented as blocked, pull request
