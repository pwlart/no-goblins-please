# First level 1.1, stage 2: the level — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build stage 2 of version 1.1: a taller level, the new building blocks, the thirteen hidden places with their traps, and the rule that what the hero discovers stays discovered. End with a single-file build for the project lead's playtest.

**Architecture:** Everything that changes the game lives in the deterministic simulation (`src/sim`). Stateful level objects become **props** (`src/sim/props.ts`): each prop owns a group of tiles and writes them into the world's tile copy (`World.map`), the way the arena gates already do. Falling things and arrows are projectiles with a new owner `trap`, so a respawn clears them. A respawn restores the checkpoint state as today, except for an explicit list of things that stay discovered. The renderer and the sound only read the world; dark rooms, the statue, the window, the fireflies and the false wall are render-only.

**Tech Stack:** TypeScript, Vite, Vitest, Playwright, the project's own WebGL2 renderer and synthesizer. Node 22. All commands run from `prototypes/first-level/`.

**Spec:** `prototypes/first-level/docs/design-1.1.md`, stage 2 (sections 2.1 to 2.5).

**Start point:** the commit that closes the stage-1 playtest fixes on `prototypes/first-level-1.1` (after `acd120c`). Do not start while the worktree has uncommitted changes from another session.

## Global Constraints

- Work on branch `prototypes/first-level-1.1`. Commit after every task. Never push.
- `native/` stays untouched (project lead's decision). Task 16 records the follow-up for the repository owner.
- The simulation stays deterministic: integer sub-units (`px(n)` is n world pixels), no `Math.random`, no `Math.sin`, no clock in `src/sim`. The renderer and the sound never write the world. Render-only letters never reach `Level.entities`.
- Enum arrays (`ENEMY_KINDS`, `ENEMY_STATES`, `PROJECTILE_KINDS`, `PROJECTILE_STATES`, `WEAPON_KINDS`, `SimEventType`, `PROP_KINDS`, `PROP_STATES`) only grow at the end.
- Every new piece of `World`, `Hero`, `Projectile`, `Pickup` or `Prop` state is added to `hashWorld`.
- Hidden places stay optional: nothing on the main route forces the hero into one or needs one. The main route does not get longer.
- Nothing carries the hero upward except ladders, chains and stuck spears.
- Every trap shows itself after the first time and has a way out (duck, wait or look).
- Replays that only serve the hidden-place tests live under `tests/`, never in `replays/`. The bot does not press Swap and does not seek hidden places.
- Art for all new things is drawn in code in this stage. The image pipeline stays unused (a code-drawn version is always acceptable per the design; it saves the generation budget for stage 3).
- English for code comments and documentation. Repository files name roles, never people, and contain no machine-specific paths.
- Every tuning value goes into `src/sim/tuning.ts` with a one-line comment.
- Before each commit: `npm run typecheck` and `npm test` pass.

## Models (binding for the build session)

| Task | Implementer | Why not the default |
|---|---|---|
| 1 – 16 | Sonnet | — |
| Task reviews | Sonnet; re-reviews after a fix round Haiku | — |
| Final review of the stage | Opus | Whole-branch review across sim, render, level and replays; one pass. |

If a task needs a second fix round, the controller may rerun it on Opus and writes one line of reason into the ledger first.

## Decisions fixed here

**Rows.** The level file gets 4 new rows at the top and 3 at the bottom (18 + 7 = 25 rows, file rows 0 to 24). The design's map coordinates convert as **file row = map row + 4**; columns are unchanged. In the rest of this plan, coordinates are the design's map coordinates unless they are marked *file*. Tests use a helper `mapRow(y) = y + 4`.

**Level-file letters** (documented in the header of `src/sim/level.ts`):

| Letter | Thing | Kind of entry |
|---|---|---|
| `\|` | climbing chain | tile `T.Chain = 4` |
| `+` | hidden ladder (empty until revealed) | prop `hiddenLadder` |
| `~` | breaking floor | prop `breaking` |
| `_` | crumbling ledge | prop `crumbling` |
| `%` | cracked wall | prop `cracked` |
| `X` | barricade | prop `barricade` |
| `D` | door (key) | prop `door` |
| `p` | portcullis or slab opened by a link | prop `gate` |
| `l` | lever | prop `lever` |
| `^` | spikes | prop `spikes` |
| `t` | arrow-trap slab (in the floor) | prop `slab` |
| `<` `>` | arrow shooter facing left or right | prop `shooter` |
| `B` | dynamite barrel | prop `barrel` |
| `o` | falling rock | prop `rock` |
| `x` | wall switch | prop `switch` |
| `N` | niche | prop `niche` |
| `r` | cuttable rope | prop `rope` |
| `@` | chandelier | prop `chandelier` |
| `b` | bell | prop `bell` |
| `C` | chest | prop `chest` |
| `$` `*` `K` `Y` | relic, coin, key, golden spear | pickups |
| `R` (second one) | second rubber chicken | pickup `chicken2` |
| `M` `T` `j` | mimic, treasure guardian, thief | placed enemies |
| `w` `m` `q` `z` | false wall, statue, picture window, fireflies | render-only decor |

Adjacent tiles with the same prop letter form one prop (4-connected). The trapdoor of the crypt (place 1) is a plain one-way tile `=`: it opens only from below by its nature.

**Header keys** (all coordinates *file* tiles):

- `links: sx,sy>tx,ty; ...` — the prop at the source tile opens or fires the prop at the target tile. Used by lever → gate, switch → gate, niche → gate, slab → shooter, rope → chandelier, bell → its chain's top tile.
- `chests: x,y=points:N; x,y=armour; x,y=relic; x,y=weapon:<kind>; ...`
- `secrets: n=x,y,w,h; ...` — the trigger area of hidden place n (1 to 13).
- `dark: x,y,w,h; ...` — dark rooms, read only by the renderer.
- `thief: armour` or `thief: weapon:<kind>` — what the thief drops.

**What stays and what resets at a respawn** (design 2.4):

- Kept: pickups of kind `relic`, `key`, `chicken`, `chicken2`; props `cracked`, `barricade`, `door`, `gate`, `lever`, `switch`, `niche`, `bell`, `chest`, `hiddenLadder`, `barrel`; the `seen` flag of every slab; `World.found`, `World.relics`, `World.key`.
- Reset to the checkpoint snapshot as today: all other pickups (with their `hidden` flag and position), enemies, spawners; props `breaking`, `crumbling`, `spikes`, `slab` (timer only), `shooter`, `rock`, `rope`, `chandelier`.
- The bell's swarm: if the hero dies after the 13th toll and before the relic drops, the bell goes back to 12 tolls, so one more toll releases a new swarm. The relic is never lost.

**Chest contents:** place 8 `points:2000`, place 10 `armour`, place 12 `points:3000`. Thief: `armour`.

**Trap placement** (design 2.5): arrow trap in the cloister before the chapel; spikes in the vault (place 9); dynamite barrel and a cracked wall with a coin cache in the dark cellar (place 7); falling rock in the crypt (place 1); crumbling ledges at place 13 and one more over the cloister roof gallery's first gap; hidden ladder at the graveyard gate up to a ledge with a coin cache; wall switch in the cellar opening a gate up into the hall beyond the hole; niche in the vault opening a side door to a coin cache; the thief in the cloister.

**Trap death lines:** a new list `TRAP_LINES` in `src/sim/lines.ts` with at least three dry lines of our own (no quotes from any game). A death caused by a trap shows one of them.

## Review Focus

1. A bot or player who crouch-throws on the main route over the breaking floor of place 1 must not fall in: only 30 continuous crouching ticks break it (tests in Task 4 and Task 15).
2. A hero projectile that hits a cracked wall, a wall switch, a niche or the bell is spent and never sticks; a spear stuck in tiles that later vanish is removed (tests in Task 2 and Task 6).
3. A death in the middle of the bell's swarm: the bats are gone, the bell is back at 12 tolls, the relic can still be won (test in Task 10).
4. A respawn after taking a relic, the key and opening a chest behind the checkpoint: all three stay, and taking nothing twice pays twice (test in Task 3).
5. The taller level must not change what the player sees on the main route: at the start and on the bridge the camera shows the same rows as in 1.0 (test in Task 1).

---

### Task 1: The level grows by four rows at the top and three at the bottom

**Files:**
- Modify: `levels/level1.txt` (rows only, no new content), `src/app/camera.ts` (only if Step 3 needs it)
- Modify: `tests/sim/level1.test.ts`, `tests/app/camera.test.ts`, every test that reads absolute rows of `level1`
- Modify: `replays/*.json` and the golden hashes they carry (positions shift by 64 px; winning ticks must not change)

- [ ] **Step 1: Write the failing tests.**
  - `level1 is 25 tiles high` (was 18).
  - `pits still kill`: for every pit column of 1.0, the three new bottom rows are empty, so a hero falling there dies (`h.body.y >= map.h * TILE`).
  - `the camera frames the main route as in 1.0` (Review Focus 5): at the start and at the first bridge tile, `camera.y` minus the hero's feet is the same as with the old 18-row file (keep a copy of the old file under `tests/fixtures/level1-1.0.txt` for this comparison).
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/level1.test.ts tests/app/camera.test.ts`.
- [ ] **Step 3: Implement.** Add 4 rows on top (copying the outer wall column 0 and the right edge columns) and 3 rows below: solid under solid ground, empty under pits. If the camera test fails, keep the camera's vertical clamp relative to the old top row (`CAMERA_TOP_ROW = 4` in the camera module) rather than showing more sky.
- [ ] **Step 4: Regenerate replays and check everything.** Run: `npm run bot -- level1 --out replays/full-run.json` (and the other two as named in their tests), then `npm test` and `npm run e2e`. Expected: same winning ticks as before, new hashes only. Check `npm run look` stills of the start and the bridge against 1.1.0-alpha.1.
- [ ] **Step 5: Commit.** Message: `Grow level 1 by four rows above and three below`.

### Task 2: Props, chains and the new level format

**Files:**
- Modify: `src/sim/level.ts` (letters, `T.Chain`, header parsers), `src/sim/hero.ts` (chain climbs like a ladder), `src/sim/physics.ts` (chain top is one-way like a ladder top)
- Create: `src/sim/props.ts`
- Modify: `src/sim/world.ts` (`props`, hash, step order), `src/sim/damage.ts` (respawn split), `src/sim/projectiles.ts` (owner `trap`, prop hits)
- Test: `tests/sim/props.test.ts`, `tests/sim/level.test.ts`

**Interfaces:**
- Produces: `T.Chain = 4`; `parseLinks(level): [number, number, number, number][]`, `parseChests(level): Map<string, ChestContent>`, `parseSecrets(level): Map<number, Rect>` (tiles), `parseDark(level): Rect[]` in `level.ts`.
- `PROP_KINDS` (order of the letter table above), `PROP_STATES = ['idle', 'armed', 'triggered', 'open', 'gone']`, `KEPT_PROPS: ReadonlySet<PropKind>`.
- `interface Prop { id: number; kind: PropKind; tx: number; ty: number; w: number; h: number; tiles: number[] /* tile indices */; state: PropState; timer: number; hp: number; link: number /* index into World.props or -1 */; seen: boolean }`.
- `createProps(w: World): Prop[]`, `setPropTiles(w: World, p: Prop, code: number): void` (writes `World.map`, removes stuck spears whose tip lies in a tile that becomes empty), `openProp(w: World, p: Prop): void`, `updateProps(w: World): void`, `propHit(w: World, p: Projectile): boolean` (true when the projectile hit a prop and is spent).
- `Projectile.owner: 'hero' | 'enemy' | 'trap'`; `PROJECTILE_OWNERS` for the hash. `RespawnState.props: { state, timer, hp }[]`.
- `World.props: Prop[]`; step order: projectiles, hero, triggers, **props**, enemies, boss, hits.

- [ ] **Step 1: Write the failing tests.**
  - `parses every new letter`: a small test level with one of each; props are grouped 4-connected, decor letters `w m q z` go to `decor`.
  - `parses links, chests, secrets and dark areas`; malformed entries throw with the line named.
  - `a chain is climbed like a ladder` and `its top tile is one-way`.
  - `solid props write their tiles into the world's map, not the level's`.
  - `a stuck spear in a tile that becomes empty is removed` (Review Focus 2).
  - `a projectile that hits a solid prop tile it acts on is spent and does not stick` (Review Focus 2).
  - `a respawn restores reset props and keeps kept props` (one of each, using the table above).
  - `the hash covers prop state`.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/props.test.ts tests/sim/level.test.ts`.
- [ ] **Step 3: Implement** the interfaces above. Prop behaviour per kind comes in the following tasks; here only the frame: creation, tiles, links, hash, respawn split. `hashWorld`'s comment about `map` becomes: the map differs from the level by the gates and the props' tiles, both hashed through their state.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS, replays unchanged.
- [ ] **Step 5: Commit.** Message: `Add props, climbing chains and the level format for hidden places`.

### Task 3: Relics, coins, chests, key and door, found places

**Files:**
- Modify: `src/sim/damage.ts` (new pickup kinds, `hidden`, kept kinds), `src/sim/props.ts` (`chest`, `door`), `src/sim/world.ts` (`relics`, `key`, `found`, `chicken2`), `src/sim/events.ts`, `src/sim/tuning.ts`
- Test: `tests/sim/treasure.test.ts`

**Interfaces:**
- `Pickup.kind` adds `'relic' | 'coin' | 'key' | 'golden' | 'chicken2'`; `Pickup.hidden: boolean`.
- `World.relics: number`, `World.key: boolean`, `World.found: number` (bit n-1 for place n), `World.chicken2: boolean`.
- `foundPlace(w: World, n: number): void` emits `found` once per place.
- Events appended: `found`, `chestOpen`, `doorOpen`. Pickup event `data -2` = second chicken.
- Tuning: `RELIC_SCORE = 1000`, `COIN_SCORE = 50`.

- [ ] **Step 1: Write the failing tests.**
  - `a relic gives 1000 points and counts`; `a coin gives 50`.
  - `a chest opens on touch and gives its content once`: one test each for points, armour, relic, weapon.
  - `a door stays shut when touched without the key`; `with the key it opens and the key is used`.
  - `a hidden place counts as found the first time the body overlaps its area`, once.
  - `the second chicken counts on its own`.
  - `a respawn keeps relics, the key, opened chests and found places` (Review Focus 4): take all behind a checkpoint, die; nothing comes back, the score does not grow when walking over the spots again.
  - `a respawn brings coins back` (as today's pickups).
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/treasure.test.ts`.
- [ ] **Step 3: Implement.** Found areas come from `parseSecrets`. `restoreRespawn` leaves kept pickup kinds alone.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add relics, coins, chests, key and door, and count found places`.

### Task 4: Breaking floors, crumbling ledges and the hidden ladder

**Files:**
- Modify: `src/sim/props.ts`, `src/sim/events.ts`, `src/sim/tuning.ts`
- Test: `tests/sim/floors.test.ts`

**Interfaces:**
- Tuning: `BREAK_CROUCH_TICKS = 30`, `CRUMBLE_TICKS = 30`.
- Events: `floorBreak`, `crumble`, `ladderReveal`.

- [ ] **Step 1: Write the failing tests.**
  - `a breaking floor gives way after 30 continuous crouching ticks on it`.
  - `walking, standing or jumping over it never breaks it`; `29 crouching ticks, one standing tick, 29 again: intact` (Review Focus 1).
  - `a crumbling ledge falls 30 ticks after the hero first stands on it`, even if he leaves.
  - `both close again at a respawn`.
  - `the hidden ladder appears once every Hollow spawner of the gate zone is spent and its Hollows are dead`, and stays after a respawn.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/floors.test.ts`.
- [ ] **Step 3: Implement.** "On it" means `onGround` and the tile under the body's centre column belongs to the prop. "Spent" means `spawned === HOLLOW_MAX_TOTAL`, `alive === 0`.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add breaking floors, crumbling ledges and the hidden ladder`.

### Task 5: Cracked walls, barricades and dynamite

**Files:**
- Modify: `src/sim/props.ts`, `src/sim/projectiles.ts` (fire and hits on props), `src/sim/damage.ts` (`hurtHero` cause), `src/sim/hero.ts` (`killHero` cause), `src/sim/lines.ts`, `src/sim/world.ts` (`deathByTrap`), `src/sim/events.ts`, `src/sim/tuning.ts`
- Test: `tests/sim/walls.test.ts`

**Interfaces:**
- `hurtHero(w, fromX, trap = false)`, `killHero(w, trap = false)`; `World.deathByTrap: boolean`; `TRAP_LINES`.
- `explode(w: World, cx: number, cy: number): void`.
- Tuning: `CRACKED_HP = 3`, `BLAST_RADIUS = 32` (px, a square box), `BLAST_DAMAGE = 3`.
- Events: `wallHit`, `wallBreak`, `burn`, `explode`.

- [ ] **Step 1: Write the failing tests.**
  - `a cracked wall breaks after three hits of any weapon`; `a knife fan counts as one hit`; `one explosion breaks it`.
  - `a barricade burns away when fire touches it` and stays gone after a respawn.
  - `a barrel explodes when fire touches it`: cracked walls in range break, enemies in range take 3, the hero in range is hurt.
  - `a barrel next to a barrel goes off on the next tick`.
  - `a death by explosion shows a trap line`; a death by falling does not.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/walls.test.ts`.
- [ ] **Step 3: Implement.** A flask that bursts on a prop counts as one hit there and still burns. Write the trap lines.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add cracked walls, barricades and dynamite barrels`.

### Task 6: Levers, portcullises, wall switches and niches

**Files:**
- Modify: `src/sim/props.ts`, `src/sim/hero.ts` (Up at a lever), `src/sim/events.ts`
- Test: `tests/sim/switches.test.ts`

**Interfaces:**
- Events: `lever`, `gateOpen`.

- [ ] **Step 1: Write the failing tests.**
  - `Up at the lever opens the linked gate for good`; `Up at a lever that is not linked does nothing`.
  - `Up at a lever that stands next to a ladder pulls the lever, not the ladder` (the lever wins only when the body overlaps it and not a ladder tile).
  - `any hero projectile that hits a wall switch opens its gate and is spent`.
  - `a weapon thrown into a niche opens its gate; the projectile is spent, the weapon stays active`.
  - `all of these stay open after a respawn`.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/switches.test.ts`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add levers, portcullises, wall switches and niches`.

### Task 7: Spikes, the arrow trap and falling rocks

**Files:**
- Modify: `src/sim/props.ts`, `src/sim/projectiles.ts` (append kinds `arrow`, `rock`), `src/sim/events.ts`, `src/sim/tuning.ts`
- Test: `tests/sim/traps.test.ts`

**Interfaces:**
- Tuning: `SPIKES_PERIOD = 120`, `SPIKES_OUT = 42` (out at the end of each period, phase from `w.tick`), `ARROW_SPEED = 1024` (4 px per tick), `ARROW_ABOVE_FLOOR = 22` (px from the floor to the arrow's bottom), `ARROW_REARM = 120`, `ROCK_WOBBLE = 20`.
- Events: `spikesOut`, `arrowFire`, `rockWobble`, `rockShatter`.

- [ ] **Step 1: Write the failing tests.**
  - `spikes are out for 42 of every 120 ticks and hurt only while out`.
  - `stepping on the slab fires the linked shooter along the row`; `a standing hero is hit`; `a crouching hero is not` (arrow bottom 22 px above the floor, crouching hero 20 px tall).
  - `the slab re-arms after 120 ticks`; `after the first shot it is seen, also after a respawn`.
  - `a rock wobbles for 20 ticks when the hero passes beneath, then falls, hurts and shatters on the ground`; `it is back at a respawn`.
  - `a death by spikes, arrow or rock shows a trap line`.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/traps.test.ts`.
- [ ] **Step 3: Implement.** Arrows and rocks are projectiles with owner `trap`; they hurt the hero with `trap = true`.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add spikes, the arrow trap and falling rocks`.

### Task 8: The golden spear, the cuttable rope and the chandelier

**Files:**
- Modify: `src/sim/projectiles.ts` (append weapon `golden`, kind `chandelier`), `src/sim/props.ts`, `src/sim/tuning.ts`, `src/render/hud.ts` (weapon name only)
- Test: `tests/sim/golden.test.ts`

**Interfaces:**
- Tuning: `GOLDEN_PIERCE = 3`, `GOLDEN_STUCK_TICKS = 240` (twice `SPEAR_STUCK_TICKS`), `CHANDELIER_DAMAGE = 4`.
- `stuckSpearPlatforms` includes a stuck golden spear.

- [ ] **Step 1: Write the failing tests.**
  - `the golden spear flies and sticks like the spear`; `it pierces up to three enemies`; `it stays stuck 240 ticks`.
  - `a sickle cuts the rope; the chandelier falls`; `other weapons do not cut it`; `climbing chains can never be cut`.
  - `the falling chandelier takes four hits from the guardian` (use any enemy with 6 HP until Task 9 lands; switch to the guardian there).
  - `rope and chandelier are back at a respawn`.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/golden.test.ts`.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add the golden spear and the chandelier on a rope`.

### Task 9: Mimic, treasure guardian and thief

**Files:**
- Create: `src/sim/enemies/mimic.ts`, `src/sim/enemies/guardian.ts`, `src/sim/enemies/thief.ts`
- Modify: `src/sim/enemies/index.ts` (append kinds and states), `src/sim/damage.ts` (thief's hidden drop), `src/sim/tuning.ts`
- Test: `tests/sim/mimic.test.ts`, `tests/sim/guardian.test.ts`, `tests/sim/thief.test.ts`

**Interfaces:**
- `ENEMY_KINDS` adds `mimic`, `guardian`, `thief`. `ENEMY_STATES` adds `sleep`, `hop`, `run`.
- Tuning: `MIMIC_HP = 3`, `MIMIC_WAKE = 48` (px), `MIMIC_HOP_TICKS = 40`, `MIMIC_SCORE = 300`; `GUARDIAN_HP = 6`, `GUARDIAN_SPEED = 128`, `GUARDIAN_SCORE = 1500`; `THIEF_WAKE = 160` (px), `THIEF_SPEED = 512`, `THIEF_SCORE = 200`.

- [ ] **Step 1: Write the failing tests.**
  - Mimic: `sleeps and looks like a chest, harmless`; `wakes when the hero comes within 48 px and hops at him`; `three hits kill it`.
  - Guardian: `walks and turns at walls and edges, never leaves its room`; `six hits`; switch Task 8's chandelier test to the guardian.
  - Thief: `runs once when the hero comes near`; `a hit drops the thief pickup where he was`; `once he is off screen he is gone for good, also after a respawn`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** All three are placed enemies with today's respawn rule. The thief's drop is a pickup created hidden at load and revealed on the hit.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add the mimic, the treasure guardian and the thief`.

### Task 10: The bell and its swarm

**Files:**
- Modify: `src/sim/props.ts` (`bell`), `src/sim/enemies/bellbat.ts` (swarm bats), `src/sim/damage.ts` (hidden relic), `src/sim/events.ts`, `src/sim/tuning.ts`
- Test: `tests/sim/bell.test.ts`

**Interfaces:**
- Tuning: `BELL_TOLLS = 13`, `BELL_SWARM = 6`.
- Events: `toll` (data = tolls so far), `swarm`.

- [ ] **Step 1: Write the failing tests.**
  - `a hero projectile on the bell tolls once and is spent`.
  - `climbing the bell's chain tolls once per new tile reached upwards`.
  - `the 13th toll releases six Bellbats at the bell`; `the last one to die drops a relic`.
  - `a death during the swarm: bats gone, bell at 12 tolls, one more toll releases a new swarm, the relic still drops` (Review Focus 3).
  - `the tolls stay after a respawn`.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/bell.test.ts`.
- [ ] **Step 3: Implement.** Swarm bats are created awake in `swoop` with `spawner -1`, `placed -1`, and a marker in `aux`.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Add the bell that releases a swarm at the thirteenth toll`.

### Task 11: Drawing the new tiles, props, pickups and enemies, and the HUD

**Files:**
- Modify: `src/render/tiles.ts`, `src/render/greybox.ts`, `src/render/entity-draw.ts`, `src/render/entity-anim.ts`, `src/render/fallback-sprites.ts`, `src/render/hud.ts`, `src/render/light.ts` (fire light inside props), `src/app/lab.ts` (state for e2e)
- Test: `tests/render/*.test.ts` (existing style), `e2e/entities.spec.ts`

- [ ] **Step 1: Write the failing tests.** Pixel checks in the existing style: chain, rope (never drawn like a chain), cracked wall with cracks, breaking floor with a fine crack, seen slab with a gap, open and shut gate and door, chest open and shut, mimic asleep looks like the chest, coin, relic, key, golden spear, guardian, thief, bell. HUD: key icon while `w.key`; relic count when above 0.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement** all drawing in code, in the palette of the zone. No image generation.
- [ ] **Step 4: Run the tests.** Run: `npm test`, `npm run e2e`. Check `npm run look` stills of a test room with every block.
- [ ] **Step 5: Commit.** Message: `Draw the new building blocks and show key and relics in the HUD`.

### Task 12: Render-only places and the sounds

**Files:**
- Modify: `src/render/world-draw.ts`, `src/render/light.ts` (dark rooms), `src/render/decor.ts` (false wall, statue, window, fireflies)
- Create: `audio-src/sfx/*.json` for `relic`, `coin`, `chest`, `door`, `lever`, `crumble`, `break`, `spikes`, `arrow`, `explode`, `toll`, `swarm`, `ropeCut`; the second chicken reuses the chicken squeak an octave higher
- Modify: `src/audio/table.ts`, `ASSETS.md`
- Test: `tests/render/decor.test.ts`, `tests/render/light.test.ts`, `tests/audio/sfx.test.ts`, `tests/docs/assets-table.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - `a dark room is black unless a burning flask lies inside it`.
  - `the false wall looks like the wall next to it`.
  - `the statue turns when the hero's back is towards it, and the third time points at the cracked wall` (render-side counter; the simulation is not read for it beyond hero position and facing).
  - `the window's picture shows only inside torchlight`.
  - Sound: each new event plays its sound; pickup `data -2` plays the higher squeak.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** Sound recipes in the style of the existing ones, each under 600 ms.
- [ ] **Step 4: Run the tests.** Run: `npm test`, including `tests/docs/assets-table.test.ts`.
- [ ] **Step 5: Commit.** Message: `Draw dark rooms, the statue, the window and fireflies, and add the new sounds`.

### Task 13: Hidden places 1 to 8 (graveyard gate and cloister)

**Files:**
- Modify: `levels/level1.txt` (places 1 to 8, the thief, the arrow trap, the second crumbling ledge, the hidden ladder; header keys)
- Create: `tests/sim/places.ts` (helpers), `tests/sim/places-gate-cloister.test.ts`, `tests/replays/place-*.json` only if a script is long

**Interfaces:**
- `startAt(tx: number, mapY: number, setup?: (w: World) => void): World` — a level-1 world with the hero standing on the main route at that tile.
- `play(w: World, script: [buttons: number, ticks: number][]): void`.

- [ ] **Step 1: Write the failing tests**, one per place, each starting on the main route next to its entrance: the script reaches the place, the place's `found` bit is set, and the test checks its content (relic, mimic, chest content, golden spear and guardian, key, armour, coins). Plus:
  - `the hall has a way back from the cellar`: the switch opens the gate, the hero climbs out beyond the hole.
  - `every place reached is optional`: a test walks the main route of the gate and the cloister with the bot's macros and checks that no `floorBreak` happens and the hero never enters a secret area by force.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Build the places** from the design table and the decisions above. Shift coordinates where fixed jumps need it (jump height about 42 px, length about 46 px on flat ground; measure with a test, not by eye). Put a fire flask near the cellar hole and keep the tools rule: every place that needs a tool has another way or the tool nearby.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Check `npm run look` stills at each place.
- [ ] **Step 5: Commit.** Message: `Build hidden places 1 to 8 at the graveyard gate and in the cloister`.

### Task 14: Hidden places 9 to 13 (shrine, cliff path and bridge)

**Files:**
- Modify: `levels/level1.txt` (places 9 to 13, spikes and niche in the vault, a chain from the vault up to its door)
- Create: `tests/sim/places-shrine-bridge.test.ts`

- [ ] **Step 1: Write the failing tests**, one per place as in Task 13. Also:
  - `the vault needs the key from the cellar`: without it, the door stays shut.
  - `the lever on the cliff path opens the cage under the bridge arch`, and the cage is not on the walkway.
  - `place 10 is reached on spear stairs`: a script that throws spears into the gorge wall and climbs them.
  - `the crumbling ledges of place 13 fall and the hero lands on the bridge, not in the abyss`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Build the places.** Same rules as Task 13.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Check `npm run look` stills.
- [ ] **Step 5: Commit.** Message: `Build hidden places 9 to 13 at the shrine, the cliff path and the bridge`.

### Task 15: Bot, replays and golden checks

**Files:**
- Modify: `replays/full-run.json`, `replays/boss-only.json`, `replays/greybox-gate-bot.json`
- Modify, if needed: `src/bot/*`, `tests/bot/*.test.ts`

- [ ] **Step 1: Run the bot tests.** Run: `npx vitest run tests/bot`. Expected: the stored-replay comparisons fail; the bot must still win.
- [ ] **Step 2: Add a test** `the full run breaks no floor and needs no hidden place`: no `floorBreak` and no `crumble` event in the full-run replay, and the winning tick is between 2:30 and 4:30 (9000 to 16200 ticks). A `found` event by chance at place 2 is allowed.
- [ ] **Step 3: If the bot loses or falls in,** fix the bot's macros (for example shorter crouch-throws), not the rules.
- [ ] **Step 4: Regenerate each replay** with the command named in its test file. Run `npm run typecheck`, `npm test`, `npm run build`, `npm run build:single`, `npm run e2e` (all three browsers). Note the three new frame counts.
- [ ] **Step 5: Commit.** Message: `Regenerate the golden replays for the stage-2 level`, with the three frame counts in the body.

### Task 16: Documentation and the playtest build

**Files:**
- Modify: `README.md` (the level's new blocks, controls unchanged, known gaps), `CHANGELOG.md`, `ASSETS.md` (if not done), `package.json` and `package-lock.json` (version `1.1.0-alpha.2`), the header of `src/sim/level.ts` (complete letter list)

- [ ] **Step 1: Update the README:** what the hidden places hold in general terms (no map, no spoilers of locations), the traps and their tells, what a death keeps.
- [ ] **Step 2: Add a `1.1.0-alpha.2 – stage 2: the level` entry to the changelog,** ending with **"Native follow-up for the repository owner"**: the three new frame counts for `native/tests/check_replays.py` and the new level height (25 rows).
- [ ] **Step 3: Set the version** to `1.1.0-alpha.2`. Run `npm test` and `npm run build:single`. Expected: PASS, and `dist-single/no-goblins-please-first-level.html` exists.
- [ ] **Step 4: Commit.** Message: `Document stage 2 and mark version 1.1.0-alpha.2`.
- [ ] **Step 5: Hand over.** Final review (Opus, see Models), then give the single file to the project lead with the stage question: **"Which hidden place did you find first, and where did you have to guess?"** Do not push.
