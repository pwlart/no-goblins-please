# First level 1.1, stage 3: nods, lure, music and the ending — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build stage 3 of version 1.1: the reference-game nods, the rubber chicken as a lure, the repository owner's MAM music as an option, and an ending that shows the run. End with version `1.1.0` and a single-file build for the project lead's playtest.

**Architecture:** Only the lure changes the rules; it lives in the deterministic simulation (`src/sim`) as a new projectile kind that never hurts and never counts as a weapon. Everything else is render-only or app-only: the nods read the world and its events and never write them, the music option is an app setting the music director reads, and the ending receives a summary of the finished run. Two shared building blocks carry most nods: an **inscription** (text shown while the hero stands at a spot) and a **background figure** (a small figure acting in a far layer, a pure function of the tick like the marchers).

**Tech Stack:** TypeScript, Vite, Vitest, Playwright, the project's own WebGL2 renderer and synthesizer, Web Audio. Node 22. All commands run from `prototypes/first-level/`.

**Spec:** `prototypes/first-level/docs/design-1.1.md`, stage 3 (sections 3.1 to 3.4).

**Start point:** branch `prototypes/first-level-1.1-stage-3`, cut from `main` at `23f1256` (stages 1 and 2 are merged there as pull request 7), worktree `.worktrees/v1.1-s3`. Run `npm ci` in `prototypes/first-level/` first.

## Global Constraints

- Work on branch `prototypes/first-level-1.1-stage-3`. Commit after every task. Never push; nothing goes out without the project lead's OK.
- `native/` stays untouched.
- **The three stored replays stay byte-identical** (`replays/full-run.json` 10282 frames, `boss-only.json` 5772, `greybox-gate-bot.json` 1310). Stage 3 changes no rule the bot meets: new `World`, `Hero`, `Enemy`, `Boss` and `Projectile` state enters `hashWorld` only when it differs from its default (pattern: the conditional block in `world.ts` around `chicken2`/`found`). If a task cannot keep a replay identical, it stops and reports instead of regenerating.
- The simulation stays deterministic: integer sub-units (`px(n)`), no `Math.random`, no `Math.sin`, no clock in `src/sim`. The renderer, the sound and the app never write the world. Render-only nods use a tick-hashed pattern, never `Math.random`, so stills are repeatable.
- Enum arrays (`PROJECTILE_KINDS`, `PROJECTILE_STATES`, `SimEventType`, `BOSS_STATES`, `ENEMY_STATES`) only grow at the end.
- New render-only level letters go into `DECOR_LETTERS` (`src/sim/level.ts`), so they never reach `Level.entities`. A test proves that the level's tiles, entities and props are unchanged by the new letters.
- We take the idea behind a nod, never names, characters, art, music, levels or quotes of the reference games. Every line of text is our own.
- Art for all new things is drawn in code. The image pipeline stays unused (budget stays at 17 of 40).
- English for code comments and documentation. Repository files name roles, never people, and contain no machine-specific paths.
- Every sim tuning value goes into `src/sim/tuning.ts` with a one-line comment; render timings stay next to their drawing code as named constants.
- Before each commit: `npm run typecheck` and `npm test` pass.

## Models (binding for the build session)

| Task | Implementer | Why not the default |
|---|---|---|
| 1 – 10 | Sonnet | — |
| Task reviews | Sonnet; re-reviews after a fix round Haiku | — |
| Final review of the stage | Opus | Whole-branch review across sim, render, audio and docs; one pass. |

If a task needs a second fix round, the controller may rerun it on Opus and writes one line of reason into the ledger first.

## Decisions fixed here

**New render-only letters** (all in `DECOR_LETTERS`; the builder places them, design: "exact placement of nods left to the builder", within the zone named):

| Letter | Nod | Zone |
|---|---|---|
| `a` | owl on a gravestone (Giana Sisters) | gate |
| `J` | black slugs (Another World) | gate |
| `d` | drainpipe that drops a coin now and then (Mario Bros.) | gate or cloister wall |
| `e` | door left ajar with a bucket (Spy vs. Spy) | cloister |
| `I` | crumbling statue over an existing Hollow spawner (The Bard's Tale) | cloister |
| `U` | runes that light up as the hero passes (Dungeon Master) | cloister wall |
| `y` | mirror in a niche (Prince of Persia) | cloister or shrine |
| `Q` | gold behind bars, out of reach (Lode Runner) | any wall the hero passes |
| `O` | rock that wobbles when the hero comes near, gem glints under it (Boulder Dash) | inside the crypt, hidden place 1 |
| `V` | pulley next to the rubber chicken (Monkey Island) | next to the first `R` |

**Inscriptions** are a header key read only by the renderer: `inscriptions: x,y=Text; ...` (file tiles; the text runs to the next `;`, so it may not contain `;`). An inscription shows while the hero's centre is within 1 tile horizontally and 2 tiles vertically of it, fading in over 12 ticks. Level 1 gets at least two of our own cryptic lines (Eye of the Beholder), for example near the crypt and in the vault.

**The lure** (design 3.2; tuning values are targets, the exact numbers go into `tuning.ts`):

- `PROJECTILE_KINDS` gains `'lure'` at the end, `PROJECTILE_STATES` gains `'rest'`, `SimEventType` gains `'lure'` with data `1` bounce, `2` comes to rest, `3` picked up again, `4` the boss starts staring.
- **Throw:** when `w.chicken` is true, no lure is in play, the hero can throw (`canThrow`) and is not at a ladder centre, a fresh press of Throw while Up is held throws the lure instead of the weapon. On that tick Up does not pull a lever. At a ladder centre Up still grabs the ladder as today. Down + Throw stays the crouching weapon throw. Without the chicken found, Up + Throw is a weapon throw as before.
- **Flight:** an arc like a short underhand toss that lands about 48 to 80 px ahead on flat ground, bounces once or twice (`lure` event 1 each time) and then rests (`rest`, event 2). It never hurts, never sticks, never hits props, never counts toward `MAX_HERO_PROJECTILES`, and the hero's throw range does not remove it. Falling below the map returns it to the hero (removed, event 3).
- **Pick-up:** the hero's body overlapping a resting lure takes it back (removed, event 3), not before `LURE_PICKUP_DELAY` (about 30) ticks after the throw. A respawn removes it like every projectile; `w.chicken` stays, so the hero carries it again.
- **Effect:** from `LURE_NOTICE` (about 20) ticks after its first ground contact, every awake enemy whose centre is within 96 px horizontally and 48 px vertically of the lure turns towards it once (`e.dir`); the ids are recorded in the lure's `hits` list so each enemy reacts once per throw. A Hollow additionally walks towards it for `LURE_HOLD` (about 180) ticks, then walks on as before. The **Bell Warden** stares at it once per fight: in `idle`, when a lure lies in the arena and `stared` is false, it enters the new boss state `'stare'` (appended to `BOSS_STATES`) for `LURE_STARE` (about 120) ticks, then returns to `idle`; `stared` is reset when the fight restarts after a death.
- The second chicken (`chicken2`) is a trophy only.

**MAM music** (design 3.3): a new option `soundtrack: 'own' | 'mam'` (default `'own'`), label **Music style**, values **Own** / **MAM**. With `'mam'` the music director plays `mam-vespers` wherever it would play `monastery` and `mam-span` wherever it would play `storm`; title, boss, game over and victory are unchanged. The two pieces are imported from the repository's `docs/concept/music/moonlit-monastery.flac` ("After Vespers") and `storm-bridge.flac` ("The Missing Span") with Vite's `?url` (no copy in `assets/`), decoded with `decodeAudioData` and looped whole (`loop = true`; the files loop on the downbeat). If a browser cannot decode FLAC, the player falls back to the own track and logs nothing louder than `console.info`. The MAM landing sound stays out.

**The ending** (design 3.4): a `RunSummary { ticks: number; score: number; relics: number; found: number; chickens: number }` built from the world when the run is won (`ticks` = `w.tick` at `won`; `found` = number of set bits in `w.found`; `chickens` = `w.chicken` + `w.chicken2`). The ending shows, under the existing two lines: time as `m:ss`, score, `Relics 3 / 5`, `Hidden places 7 / 13`, `Rubber chickens 1 / 2`. The credits gain `Rubber chicken: found` or `Rubber chicken: still waiting` (by `w.chicken`) and, near the end, `Rubber chicken ... as itself`. Credits still name no people.

**Pause line** (Monkey Island): after 36000 ticks (10 minutes) in the pause menu, counted across Options and Controls opened from it and reset on returning to play, a line of our own appears under the menu: `Ten minutes. Lucky he can hold his breath that long.`

## Review Focus

1. A player who has the chicken and presses Up + Throw on a lever, at a ladder, while crouching or in mid-air gets exactly one predictable action: lure on the lever and in mid-air, ladder grab at a ladder centre, weapon throw while crouching (tests in Task 6).
2. A lure that lands in a pit, on a vanishing floor, or behind the hero's respawn point never leaves the hero without it: a fall below the map and every respawn give it back (tests in Task 6).
3. A Hollow following the lure off a ledge or into a wall must not get stuck walking in place after `LURE_HOLD` ends (test in Task 7).
4. The Bell Warden after a death: a new fight lets him stare again once; a second lure in the same fight does nothing (test in Task 7).
5. A browser that cannot decode FLAC (Playwright WebKit on Windows may be one) still plays music with **Music style: MAM** selected, and switching the option during play changes the track at the next cue without a restart of the game (tests in Task 8).

---

### Task 1: Inscriptions and background figures

**Files:**
- Modify: `src/sim/level.ts` (header comment, `parseInscriptions`, new decor letters from the table above, all at once so later tasks only place them)
- Create: `src/render/inscriptions.ts`, `src/render/figures.ts`
- Modify: `src/render/world-draw.ts` (draw inscriptions after the world, before the HUD), `src/render/decor.ts` (`DecorKind` gains the new kinds; `decorFor` maps the letters; drawing stays empty until their tasks)
- Test: `tests/sim/level.test.ts`, `tests/render/inscriptions.test.ts`, `tests/render/figures.test.ts`

**Interfaces:**
- Produces: `parseInscriptions(level: Level): { x: number; y: number; text: string }[]` (file tiles); `inscriptionAlpha(hero: Body, ins, ageTicks): number` (0 to 1); `drawInscriptions(r, world, camX, camY, mem: InscriptionMemory)`.
- Produces: `interface Figure { x: number; y: number; frame: number; flip: boolean }` and the convention that a figure is `(tick: number) => Figure | null`, a pure function; `drawFigure(r, shift, top, fig, pixels: readonly string[], colour, weight)` for a far-layer pixel figure (the marchers' way, see `eggs.ts` `drawMarchers`).

- [ ] **Step 1: Write the failing tests.**
  - `parses inscriptions`: `inscriptions: 3,4=The door remembers; 9,2=Seven steps` gives two entries with those coordinates and texts; a level without the key gives `[]`.
  - `new decor letters stay out of the simulation`: a level with `a J d e I U y Q O V` in empty cells has the same tiles, entities and props as the same level with `.` there.
  - `an inscription shows only near it`: alpha 0 when the hero is 2 tiles away horizontally, rises to 1 within 12 ticks when he stands on its tile, falls back to 0 when he leaves.
  - `a figure is a function of the tick`: calling one sample figure twice with the same tick gives equal results.
- [ ] **Step 2: Run and see them fail.** `npx vitest run tests/sim/level.test.ts tests/render/inscriptions.test.ts tests/render/figures.test.ts`
- [ ] **Step 3: Implement** the parser, the letters, the inscription drawing (font helpers in `font.ts`, wrapped to 160 px, a dark plate behind it) and `drawFigure`. Put two inscriptions of our own into `levels/level1.txt`.
- [ ] **Step 4: Check.** `npm test`; the golden replay tests must pass unchanged.
- [ ] **Step 5: Commit.** `Add inscriptions and background figures for the nods`

### Task 2: Far figures: the shrine thief, the storm giant, the watching peak, the umbrella

**Files:**
- Modify: `src/render/eggs.ts` (umbrella marcher), `src/render/figures.ts` (three figures), `src/render/parallax.ts` and/or `src/render/sky.ts` (call sites), `tools/look.ts` (stills)
- Test: `tests/render/figures.test.ts`, `tests/render/eggs.test.ts`

**Interfaces:**
- Consumes: `Figure`, `drawFigure` (Task 1); `marchersAt`, `marcherPixels` (`eggs.ts`); `atmosphereLightning` level (`atmosphere.ts`); the checkpoint position from the level.
- Produces: `shrineThiefAt(tick, restingTicks): Figure | null`, `stormGiantAt(tick, lightning: number): Figure | null`, `peakWatcherFacing(heroStillTicks: number): number` (0 to 7, the statue's turn step).

- [ ] **Step 1: Write the failing tests.**
  - `the shrine thief walks only while the hero rests`: `shrineThiefAt` is null until the hero has stood still within 3 tiles of the shrine checkpoint for 120 ticks, then crosses the far layer within 600 ticks and is null afterwards until the next rest.
  - `the storm giant shows only in lightning`: null at lightning 0, a figure at lightning ≥ 0.5, drawn as a silhouette (one dark colour).
  - `the peak watcher turns while the hero stands still`: facing steps one step every 90 still ticks and resets when he moves.
  - `one marcher floats`: in every `MARCH_LOOP`, exactly one marcher at the cliff edge has an umbrella frame and falls at most a quarter as fast as the others.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** The thief: a small hunched figure with a sack in the shrine's far layer. The giant: a tall striding outline far behind the storm ridge. The watcher: a tall statue on a distant peak in the monastery far layer. The umbrella: one marcher per loop.
- [ ] **Step 4: Stills.** Add `look` shots `nod-shrine-thief`, `nod-storm-giant`, `nod-umbrella` (lab shots with a `cam` and a tick found by search like the existing `egg-*` shots); run `npm run look` and view them.
- [ ] **Step 5: Commit.** `Add far figures: shrine thief, storm giant, peak watcher and an umbrella`

### Task 3: Nods at the graveyard gate and the level start

**Files:**
- Modify: `src/render/decor.ts` (owl, slugs, drainpipe), `src/render/atmosphere.ts` or a new `src/render/arrival.ts` (start flash), `src/main.ts` (start the arrival on title → play), `levels/level1.txt` (place `a`, `J`, `d`), `tools/look.ts`
- Test: `tests/render/decor.test.ts`, `tests/render/arrival.test.ts`

**Interfaces:**
- Produces: `owlHeadTurn(owl: {x,y}, heroX: number): -1 | 0 | 1`; `slugRetreat(slug, heroX, heroY, tick): number` (0 out to 1 pulled back); `drainCoinAt(pipe, tick): {x,y} | null`; `arrivalLevel(age: number): number` (white flash 1 → 0 over 30 ticks, hero hidden for the first 8).

- [ ] **Step 1: Write the failing tests.**
  - `the owl turns its head with the hero`: −1 when the hero is more than 8 px left of it, 1 right, 0 in between.
  - `slugs pull back`: 1 within 32 px of the hero, back out to 0 within 60 ticks after he left.
  - `a coin tumbles now and then`: over 3600 ticks, a drainpipe drops between 2 and 6 coins, each visible for at most 40 ticks; no coin is a pickup (the world's pickups are unchanged).
  - `the hero arrives in a flash`: `arrivalLevel(0) = 1`, `arrivalLevel(30) = 0`, the hero sprite is skipped while `age < 8`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement** and place the letters at the gate. The arrival is render-only: the world starts as before.
- [ ] **Step 4: Stills.** `nod-gate` (owl, slugs, pipe) and `nod-arrival`; view them. `npm test`.
- [ ] **Step 5: Commit.** `Add the owl, the slugs, the drainpipe coin and the arrival flash`

### Task 4: Nods in the cloister and the crypt, and knives that put out lights

**Files:**
- Modify: `src/render/light.ts` (`collectLights` skips put-out torches and candles), `src/render/decor.ts` (bucket door, crumbling statue, runes, mirror, gold behind bars, wobbling rocks, a put-out torch or candle drawn with smoke instead of a flame), `src/render/atmosphere.ts` (statue crumble on `enemySpawn` at its spawner), `src/render/hero-anim.ts` (mirror needs the hero's frame history), `levels/level1.txt` (place `e I U y Q O`), `tools/look.ts`
- Test: `tests/render/decor.test.ts`, `tests/render/atmosphere.test.ts`

**Interfaces:**
- Consumes: `enemySpawn` events with their spawner position; `StatueMemory` pattern (`decor.ts`) for per-object render state.
- Produces: `bucketSplash(door, heroX, tick, mem): number` (splash age, once per approach, no damage); `runeGlow(rune, heroX): number`; `mirrorFrame(history, delayTicks = 12)`; `rockWobble(rock, heroX, heroY, tick): number` (pixels of sway, 0 beyond 48 px); `LightsOut` render memory: `updateLightsOut(mem, projectiles, decor, tick)` and `isOut(mem, decorIndex, tick): boolean` (Thief: a flying knife whose body crosses a torch's or candle's flame puts it out; it relights after 1800 ticks; only the light and the drawing change).

- [ ] **Step 1: Write the failing tests.**
  - `the bucket splashes once per approach`: walking through the door tile starts a splash; standing there for 300 ticks does not start a second; leaving 64 px and returning does.
  - `the hero's health is untouched by the splash` (world hash before and after equal).
  - `the statue crumbles when its spawner raises a Hollow`: a statue `I` within 1 tile of a spawner shows the crumble frames for 30 ticks after that spawner's `enemySpawn`, then rubble; other spawners do not affect it.
  - `runes light near the hero`, `the mirror lags`: the mirror shows the hero's frame from 12 ticks ago, flipped.
  - `rocks wobble only near the hero`.
  - `a knife puts out a torch`: a `knives` projectile crossing a torch's flame makes `isOut` true and removes that torch from `collectLights`; a spear, sickle or flask does not; it relights after 1800 ticks; the world hash is unchanged.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement** and place the letters (bucket door before the chapel, statue on the cloister spawner, runes on a cloister wall, mirror in a niche, gold behind bars in a wall the hero passes, two or three wobbling rocks with gem glints in the crypt).
- [ ] **Step 4: Stills.** `nod-cloister`, `nod-crypt`; view them. `npm test`.
- [ ] **Step 5: Commit.** `Add the cloister and crypt nods and let knives put out lights`

### Task 5: Hero and enemy nods, the title layers, the pulley and the pause line

**Files:**
- Modify: `src/render/atmosphere.ts` and `src/render/entity-anim.ts` (goblin drags a Hollow away), `src/render/hero-anim.ts` (impatient swing), `src/render/title.ts` / `src/render/parallax.ts` (extra title layers), `src/render/decor.ts` (pulley `V`), `src/render/hud.ts` and `src/main.ts` (pause counter and line), `levels/level1.txt` (place `V`), `tools/look.ts`
- Test: `tests/render/entity-anim.test.ts`, `tests/render/hero-anim.test.ts`, `tests/render/title.test.ts`, `tests/app/flow.test.ts`

**Interfaces:**
- Produces: `goblinDragAt(corpse, age): {x, frame} | null` (enters from the nearer screen edge within 20 ticks of a Hollow's `enemyDie`, drags the corpse off in about 90 ticks); `UiState.pausedFor: number` (ticks in pause, Options or Controls since leaving play).

- [ ] **Step 1: Write the failing tests.**
  - `a goblin drags a dead Hollow away`: only for Hollows (not Bellbats or the boss); the corpse moves with it and is gone after it leaves the view.
  - `the hero swings impatiently`: after 600 ticks standing still with no input, the throw frames play once without a projectile (world unchanged), then again every 600 ticks.
  - `the title has more layers`: the title draws at least 6 parallax layers (the 3 sheets plus at least 3 code-drawn ones, each with its own factor); play still draws 3.
  - `the pause line waits ten minutes`: absent at `pausedFor = 35999`, present at 36000; opening Options from pause does not reset `pausedFor`; returning to play does.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement**; place the pulley next to the first chicken.
- [ ] **Step 4: Stills.** `title`, `nod-goblin`, `pause-10min` (via `?screen=pause&age=36000` if the screen hook needs a `pause` entry, add it); view them. `npm test`.
- [ ] **Step 5: Commit.** `Add the goblin, the impatient swing, the title layers, the pulley and the pause line`

### Task 6: The lure: throw, flight, rest and pick-up

**Files:**
- Modify: `src/sim/projectiles.ts` (`'lure'`, `'rest'`, `throwLure`, flight and bounce, exclusions), `src/sim/hero.ts` (Up + Throw rule, lever skip), `src/sim/events.ts` (`'lure'`), `src/sim/tuning.ts`, `src/sim/world.ts` (hash: nothing new in the world when no lure is in play), `src/sim/props.ts` (`propHit` ignores lures)
- Test: `tests/sim/lure.test.ts`

**Interfaces:**
- Produces: `throwLure(w: World): boolean`; `lureInPlay(w: World): Projectile | undefined`; event `lure` data 1/2/3 as fixed above; tuning `LURE_PICKUP_DELAY`, `LURE_NOTICE`, `LURE_HOLD`, `LURE_STARE`, `LURE_RANGE_X = 96`, `LURE_RANGE_Y = 48`.

- [ ] **Step 1: Write the failing tests** (small arenas built from level text like `tests/sim/weapons.test.ts`):
  - `without the chicken, Up + Throw throws the weapon`.
  - `with the chicken, Up + Throw throws the lure` and lands 48 to 80 px ahead on flat ground after one or two `lure` 1 events, then `lure` 2.
  - `the lure is no weapon`: two weapons in flight plus the lure are allowed; the lure never damages an enemy, never sticks, never triggers a switch, never breaks a cracked wall.
  - `only one lure`: a second Up + Throw while one is out throws the weapon.
  - Review Focus 1: `Up + Throw on a lever throws the lure and leaves the lever`; `at a ladder centre Up grabs the ladder`; `Down + Throw stays the crouching weapon throw`; `in mid-air Up + Throw throws the lure`.
  - Review Focus 2: `a lure falling into a pit comes back`; `a respawn gives the lure back`; `the hero picks it up by touching it, not within 30 ticks of the throw`.
  - `the second chicken alone cannot be thrown`.
  - `replays unchanged`: the golden tests pass without regeneration.
- [ ] **Step 2: Run and see them fail.** `npx vitest run tests/sim/lure.test.ts`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Check.** `npm test` (golden replays unchanged).
- [ ] **Step 5: Commit.** `Let the hero throw the rubber chicken as a lure`

### Task 7: The lure works on enemies and the Bell Warden; sound and look

**Files:**
- Modify: `src/sim/enemies/index.ts` (notice pass), `src/sim/enemies/hollow.ts` (walk to the lure), `src/sim/boss.ts` (`'stare'`, `stared`), `src/sim/world.ts` (conditional hash of `stared` and the Hollow lure timer), `src/audio/table.ts` (squeak on `lure` 1 and 2, reuse `pickup-chicken`), `src/render/entity-draw.ts` (lure drawn with the chicken frame, tumbling in flight), `src/render/entity-anim.ts` (boss stare pose: the idle frame held), `src/render/menus.ts` (Controls screen: `Up + Throw: rubber chicken (once found)`)
- Test: `tests/sim/lure.test.ts`, `tests/audio/table.test.ts`, `tests/render/entity-draw.test.ts`

**Interfaces:**
- Consumes: `lureInPlay`, the lure's `hits` list (Task 6).
- Produces: `noticeLure(w: World): void` (called once per tick after enemies move); boss state `'stare'`; event `lure` data 4.

- [ ] **Step 1: Write the failing tests.**
  - `enemies near a resting lure turn to it`: a Hollow, a Bellbat, a Spire Fiend and a Censer within range face the lure `LURE_NOTICE` ticks after its first ground contact; one 100 px away does not; each turns once per throw.
  - `a Hollow walks to the lure, then on` (Review Focus 3): it walks towards the lure for `LURE_HOLD` ticks, also when the lure is beyond a ledge or a wall, and afterwards walks on (its x keeps changing over the next 120 ticks).
  - `the Bell Warden stares once per fight` (Review Focus 4): idle Warden + lure in the arena → `stare` for `LURE_STARE` ticks, event `lure` 4, then idle; a second lure in the same fight does nothing; after a death and a new fight he stares again.
  - `a squeak plays on bounce and rest`.
  - `replays unchanged`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Check.** `npm test`, `npx playwright test --project=chromium`.
- [ ] **Step 5: Commit.** `Let enemies and the Bell Warden fall for the lure`

### Task 8: The MAM music option

**Files:**
- Modify: `src/app/options.ts` (`soundtrack`, row, choices, parse), `src/render/menus.ts` (label, value, layout with 6 option rows plus Back inside the 180-px grid), `src/audio/music-player.ts` (cue mapping, a decoded-file source, fallback), `src/main.ts` (pass the option), `vite.config.ts` and `vite.single.config.ts` (allow the import from `docs/concept/music/`; the single file inlines both pieces), `ASSETS.md` (a "Music by the repository owner" row naming both files and their path)
- Test: `tests/app/options.test.ts`, `tests/audio/music-player.test.ts`, `tests/render/menus.test.ts`, `e2e/audio.spec.ts`, `e2e/single-file.spec.ts`

**Interfaces:**
- Produces: `Options.soundtrack: 'own' | 'mam'`; `createMusicDirector(soundtrack: () => 'own' | 'mam')`; track ids `'mam-vespers' | 'mam-span'` as a separate `FileTrackId` type, not added to the synthesized `TRACK_IDS`.

- [ ] **Step 1: Write the failing tests.**
  - `the option defaults to own and survives old stored options` (`ngp.options.v1` without the field parses to `'own'`).
  - `MAM replaces the level pieces only`: gate, cloister and shrine → `mam-vespers`; cliff, bridge and the arena before the fight → `mam-span`; title, boss, game over and victory unchanged.
  - Review Focus 5: `switching during play takes effect at the next cue` and `a failed decode falls back to the own track`.
  - `the options screen fits`: every row and hint lies inside 320 × 180 and no two text boxes overlap.
  - e2e: with `soundtrack: 'mam'` stored, chromium plays a decoded file source in the cloister; the single-file build contains both pieces and still starts.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Check.** `npm test`, `npx playwright test` in all three browsers, `npm run build:single` (expect about +3.5 MB).
- [ ] **Step 5: Commit.** `Add the MAM soundtrack as a music option`

### Task 9: The ending shows the run

**Files:**
- Modify: `src/render/ending.ts` (`RunSummary`, numbers, chicken credits), `src/render/hud.ts` (pass the summary), `src/app/flow.ts` or `src/main.ts` (build the summary when the run is won), `src/main.ts` (`?screen=ending` hook takes `&summary=` for stills), `tools/look.ts`
- Test: `tests/render/title.test.ts` (ending and credits), `e2e/screens.spec.ts`

**Interfaces:**
- Produces: `runSummary(w: World): RunSummary`; `drawEnding(r, age, summary: RunSummary)`; `creditsFor(summary: RunSummary): CreditLine[]`.

- [ ] **Step 1: Write the failing tests.**
  - `runSummary counts the run`: a world with `tick = 10800`, three relics, places 1, 4 and 7 found, `chicken` true and `chicken2` false gives `{ ticks: 10800, relics: 3, found: 3, chickens: 1 }`; the ending text reads `3:00`, `Relics 3 / 5`, `Hidden places 3 / 13`, `Rubber chickens 1 / 2`.
  - `the credits thank the chicken`: `Rubber chicken: found` with `chicken`, `Rubber chicken: still waiting` without; `Rubber chicken ... as itself` always; no line names a person.
  - `everything fits the 320 × 180 grid`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Stills.** `ending` and `credits` with a sample summary; view them. `npm test`.
- [ ] **Step 5: Commit.** `Show the run in the ending and thank the rubber chicken`

### Task 10: Version 1.1.0, docs and the playtest build

**Files:**
- Modify: `package.json` (`1.1.0`), `CHANGELOG.md` (`## 1.1.0 – stage 3: nods, lure, music and the ending`, plus a "Native follow-up for the repository owner" note: no replay changed in stage 3; the lure is a new rule for the port to mirror later, with its enum, state and event additions), `README.md` (lure control, Music style option, the ending; no spoilers of nod positions), `ASSETS.md` (code-drawn nod art in one row)
- Test: `tests/docs/*`

- [ ] **Step 1: Update docs and version.** Keep README and changelog free of hints where nods or hidden places are.
- [ ] **Step 2: Full check.** `npm run typecheck`, `npm test`, `npx playwright test` (three browsers), `npm run look` (view every new still), `npm run build:single`. Confirm the three replays are byte-identical to `23f1256` (`git diff --stat 23f1256 -- replays/` is empty).
- [ ] **Step 3: Commit.** `Mark version 1.1.0 and describe stage 3`
- [ ] **Step 4: Hand-over.** The single-file build goes to the project lead with one question: **"Which nod did you notice without being told?"**
