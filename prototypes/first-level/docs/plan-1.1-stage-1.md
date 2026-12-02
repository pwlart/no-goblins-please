# First level 1.1, stage 1: hero and weapons — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build stage 1 of version 1.1: two weapon slots, turning in mid-air, armour layers, fliers that cross the throwing line, and the new shapes of sickle, flask and knives. End with a single-file build for the project lead's playtest.

**Architecture:** Every rule lives in the deterministic simulation (`src/sim`). The renderer, the HUD and the sound only read it. New state is added to `World`, `Hero` or `Projectile` and to `hashWorld`. Enum arrays get new entries appended at the end, never reordered. The bot does not learn to swap, so its runs change only where the rules change what happens.

**Tech Stack:** TypeScript, Vite, Vitest, Playwright, the project's own WebGL2 renderer and synthesizer. Node 22. All commands run from `prototypes/first-level/`.

**Spec:** `prototypes/first-level/docs/design-1.1.md`, stage 1 (sections 1.1 to 1.5).

## Global Constraints

- Work on branch `prototypes/first-level-1.1`. Commit after every task. Never push.
- `native/` stays untouched (project lead's decision). The native check will fail on this branch. Task 11 records the follow-up for the repository owner.
- The simulation stays deterministic: integer sub-units (`px(n)` is n world pixels), no `Math.random`, no `Math.sin`, no clock in `src/sim`. The renderer and the sound never write the world.
- New enum entries (`ENEMY_STATES`, `PROJECTILE_STATES`, `SimEventType`) are appended at the end.
- Every new piece of `World`, `Hero` or `Projectile` state is added to `hashWorld`.
- The bot does not press Swap.
- English for code comments and documentation. Repository files name roles (project lead, repository owner), never people, and contain no machine-specific paths.
- Values in this plan come from the design or are fixed here. Put every tuning value in `src/sim/tuning.ts` with a one-line comment.
- Before each commit: `npm run typecheck` and `npm test` pass.

## Review Focus

1. A Swap press during a hit stop is kept and applied on the first tick that plays again, like Jump and Throw (test in Task 1).
2. A sickle that comes back to the hero is caught: it disappears, never hurts him, and stops counting towards the limit (test in Task 8).
3. A knife fan thrown while crouching under a low ceiling: the straight knife flies, the other two vanish on the tile, nothing breaks (test in Task 7).
4. Pressing left or right while knocked back (`hurt`) does not turn the hero (test in Task 3).
5. A respawn after the hero took a new weapon and an armour pickup behind the checkpoint: both slots return to the checkpoint state, the pickups come back, and the hero has one armour layer (test in Task 4).

---

### Task 1: Two weapon slots in the simulation

**Files:**
- Modify: `src/sim/input.ts` (new bit)
- Create: `src/sim/weapons.ts` (slot rules)
- Modify: `src/sim/world.ts` (`spare`, hash, create)
- Modify: `src/sim/damage.ts` (`RespawnState.spare`, pickups use `takeWeapon`, snapshot and restore)
- Modify: `src/sim/hero.ts` (Swap press)
- Modify: `src/sim/events.ts` (event `swap`)
- Modify: `src/sim/tuning.ts`
- Test: `tests/sim/weapon-slots.test.ts`

**Interfaces:**
- Produces: `A.Swap = 128`; `World.spare: WeaponKind | null`; `RespawnState.spare: WeaponKind | null`; `takeWeapon(w: World, kind: WeaponKind): void` and `swapWeapons(w: World): boolean` in `src/sim/weapons.ts`; event type `'swap'`; `WEAPON_REPEAT_SCORE = 100`.

- [ ] **Step 1: Write the failing tests** in `tests/sim/weapon-slots.test.ts`, using a small room with knives, flask and sickle pickups (same helper style as `tests/sim/weapons.test.ts`):
  - `starts with the spear active and an empty spare`: `w.weapon === 'spear'`, `w.spare === null`.
  - `a new kind becomes active and the old active becomes the spare`: walk over `k` → `weapon 'knives'`, `spare 'spear'`.
  - `a third kind replaces the spare`: then over `f` → `weapon 'flask'`, `spare 'knives'` (the spear is gone).
  - `the spare kind swaps the slots`: with `weapon 'flask'`, `spare 'knives'`, walk over a `k` → `weapon 'knives'`, `spare 'flask'`.
  - `the active kind gives 100 points and changes nothing`: with `weapon 'knives'`, over a `k` → slots unchanged, `score` up by `WEAPON_REPEAT_SCORE` (100).
  - `Swap switches the slots once per press and emits swap`: `weapon 'knives'`, `spare 'spear'`; one tick with `A.Swap` → `weapon 'spear'`, `spare 'knives'`, one event `swap`; holding `A.Swap` for 10 more ticks changes nothing.
  - `Swap does nothing with an empty spare, while hurt or dead`: no change, no `swap` event.
  - `a Swap press during a hit stop counts on the first tick that plays again` (Review Focus 1): set `w.hitStop = 3`, press and release `A.Swap` inside the freeze, then step with input 0 → slots swapped once.
  - `a respawn restores both slots as at the checkpoint`: take knives before an `S`, flask after it, die → `weapon 'knives'`, `spare 'spear'`.
  - `the hash covers the spare`: two worlds that differ only in `spare` hash differently.

- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/weapon-slots.test.ts`. Expected: FAIL (`A.Swap` and `w.spare` do not exist).

- [ ] **Step 3: Implement.**
  - `A.Swap = 128` in `src/sim/input.ts`.
  - `takeWeapon(w, kind)`: same kind as active → `score += WEAPON_REPEAT_SCORE`; same as spare → swap the slots; otherwise `spare = weapon`, `weapon = kind`.
  - `swapWeapons(w)`: returns false and does nothing when `spare === null`; otherwise swaps and emits `swap` at the hero's chest.
  - In `updateHero`, after the state switch and before the throw: a Swap press calls `swapWeapons` unless the state is `hurt` or `dead`.
  - `updateTriggers` calls `takeWeapon` for weapon pickups. `snapshotRespawn` and `restoreRespawn` carry `spare`. `createWorld` starts with `spare: null` and `respawn.spare: null`.
  - `hashWorld`: add `spare` and `respawn.spare` as `WEAPON_KINDS.indexOf(...)`, or -1 for null, right after the existing weapon entries.

- [ ] **Step 4: Run the tests.** Run: `npx vitest run tests/sim/weapon-slots.test.ts`, then `npm test`. Expected: PASS. Existing tests still pass, because the active weapon behaves as before.

- [ ] **Step 5: Commit.** `git add src/sim tests/sim/weapon-slots.test.ts` and `git commit -m "Carry an active and a spare weapon and swap them"`.

### Task 2: Swap controls, HUD and sound

**Files:**
- Modify: `src/app/keyboard.ts`, `src/app/gamepad.ts`
- Modify: `src/render/menus.ts` (controls screen), `README.md` (controls table)
- Modify: `src/render/hud.ts`
- Create: `audio-src/sfx/swap.json`
- Modify: `src/audio/table.ts`, `ASSETS.md`
- Test: `tests/app/input.test.ts`, `tests/audio/sfx.test.ts`, `tests/docs/assets-table.test.ts` (existing)

**Interfaces:**
- Consumes: `A.Swap`, event `swap`, `World.spare` (Task 1).

- [ ] **Step 1: Write the failing tests.**
  - `tests/app/input.test.ts`: `keysToActions(new Set(['KeyK'])) === A.Swap`. Z and Space still give `A.Jump`. `padToActions` with button 3 pressed gives `A.Swap`.
  - `tests/audio/sfx.test.ts`: a tick with a `swap` event plays the sound id `swap`.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/app/input.test.ts tests/audio/sfx.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `KeyK` maps to `A.Swap` and no longer to Jump. Gamepad button 3 maps to `A.Swap`.
  - Controls screen and README: Jump becomes "Z or Space / A". Add a row "Swap weapon / K / Y".
  - HUD: after the active weapon name, draw the spare's name in a dimmed colour when `spare !== null`.
  - Sound recipe `swap.json`: a short two-click metal sound, under 200 ms, in the style of the other recipes. Add `swap: 'swap'` to the event table and a row to `ASSETS.md`.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS, including `tests/docs/assets-table.test.ts`.
- [ ] **Step 5: Commit.** Message: `Swap weapons with K or gamepad Y, show the spare and play a swap sound`.

### Task 3: Turning in mid-air

**Files:**
- Modify: `src/sim/hero.ts` (`updateAir`)
- Test: `tests/sim/hero.test.ts`

- [ ] **Step 1: Write the failing tests.**
  - `turns in mid-air without changing the arc (fixed jumps)`: jump to the right with Right held for 1 tick. From tick 5 hold Left. Expected: `facing === -1`, `body.vx === h.jumpVx` (still `WALK`), and positions equal to a run that never pressed Left.
  - `a throw in mid-air goes the way the hero faces`: after turning, Throw → the spear's `vx < 0`.
  - `does not turn while hurt` (Review Focus 4): put the hero in `hurt`, hold the opposite direction → `facing` unchanged.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/hero.test.ts`.
- [ ] **Step 3: Implement.** In `updateAir`, fixed mode: `const dir = inputDir(input); if (dir !== 0) h.facing = dir;` and keep `b.vx = h.jumpVx`. `updateHurt` stays without input.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Let the hero turn in mid-air without changing the jump arc`.

### Task 4: Armour layers

**Files:**
- Modify: `src/sim/hero.ts` (`armour: number`), `src/sim/damage.ts` (`hurtHero`, armour pickup), `src/sim/world.ts` (hash), `src/sim/tuning.ts`
- Modify: `src/render/hero-anim.ts`, `src/render/greybox.ts`, `src/render/hud.ts`, `src/app/lab.ts`
- Test: `tests/sim/armour.test.ts`, plus existing tests that set or read `hero.armour`

**Interfaces:**
- Produces: `Hero.armour: number` (0 shirt, 1 armour, 2 extra layer); `ARMOUR_MAX = 2`; `ARMOUR_FULL_SCORE = 500`; `armourBreak` event `data` = layers left.
- `lab.state().hero.armour` stays a boolean (`armour > 0`), so the e2e tests keep working.

- [ ] **Step 1: Write the failing tests** in `tests/sim/armour.test.ts`:
  - `a new hero wears one layer`: `hero.armour === 1`.
  - `an armour pickup adds a layer up to two`: 1 → 2.
  - `at two layers a pickup gives 500 points`: `armour` stays 2, `score += 500`.
  - `a hit takes one layer with knockback and invulnerability`: 2 → 1, `state 'hurt'`, `invuln === INVULN_TICKS`, `armourBreak` with `data === 1`. After the invulnerability, a second hit → 0. A third hit kills.
  - `a respawn restores the checkpoint` (Review Focus 5): take an armour pickup and the knives behind the `S`, die. Expected: `armour === 1`, `weapon` and `spare` as at the checkpoint, both pickups not taken.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/armour.test.ts`.
- [ ] **Step 3: Implement.**
  - `createHero` sets `armour: 1`. `hurtHero` kills at 0, otherwise decrements and emits `armourBreak` with the layers left. An armour pickup adds a layer up to `ARMOUR_MAX`, otherwise adds `ARMOUR_FULL_SCORE`. `hashWorld` adds `h.armour`.
  - Renderers use `armour > 0`. The HUD draws a second shield next to the first when `armour === 2`, and the weapon text moves right to make room.
  - Run `npm run typecheck` and change every test that uses `armour: true/false` or `hero.armour = true/false` to 1/0.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Wear up to two armour layers and show the second in the HUD`.

### Task 5: Bellbat wakes with a drop and dips through the throwing line

**Files:**
- Modify: `src/sim/enemies/bellbat.ts`, `src/sim/enemies/index.ts` (append state `drop`), `src/sim/tuning.ts`
- Modify: `src/sim/projectiles.ts` (export `chestLineY`)
- Modify: `src/render/entity-anim.ts` (`drop` → `'hang'` frames), `src/audio/table.ts` (the swoop sound now plays on `hang` → `drop`)
- Test: `tests/sim/bellbat.test.ts`

**Interfaces:**
- Produces: `chestLineY(h: Hero): number`, the centre of a level throw from the **standing** chest: the feet minus `px(HERO_H)`, plus `CHEST`, plus `px(1)`. It does not depend on crouching.
- Tuning: `BELLBAT_DROP = 20` (ticks), `BELLBAT_PHASE_TICKS = 1` (was 2, one dip per 64 ticks, about once a second).

- [ ] **Step 1: Update and write the failing tests** in `tests/sim/bellbat.test.ts`:
  - `wakes into drop, then swoops`: within 128 px the state is `drop` for `BELLBAT_DROP` ticks, then `swoop`.
  - `drops in a straight line from its hanging height to the wave's start height`: at the last drop tick `body.y === originY`, and `x` is unchanged during the drop.
  - `the lowest point of each swing crosses the throwing line`: on the swoop tick where `isin(phase) === 256`, the bat's body overlaps the y range `[chestLineY - px(1), chestLineY + px(2)]` measured at waking. One full wave takes 64 ticks.
  - The old test `follows the sine table vertically, one phase step per 2 ticks` becomes `one phase step per tick`, counted from the end of the drop.
  - `a summoned Bellbat still passes without a drop`: the boss summon starts in `pass`, unchanged.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/bellbat.test.ts`.
- [ ] **Step 3: Implement.** On waking: `originY = chestLineY(hero) - (px(BELLBAT_H) >> 1) - 256 * BELLBAT_SWING`, so that at `isin === 256` the bat's centre lies on the line. Then `state = 'drop'` and `timer = 0`. During `drop`, y moves linearly from the hanging y to `originY`, and x stays. After `BELLBAT_DROP` ticks: `swoop` with `timer = 0`, with today's horizontal chase and speed.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Wake the Bellbat with a drop and let each swing dip through the throwing line`.

### Task 6: Spire Fiend: a longer wind-up and a dazed second after each dive

**Files:**
- Modify: `src/sim/enemies/fiend.ts`, `src/sim/enemies/index.ts` (append state `dazed`), `src/sim/tuning.ts`
- Modify: `src/render/entity-anim.ts` (`dazed` → `'perch'` frames)
- Test: `tests/sim/fiend.test.ts`

**Interfaces:**
- Tuning: `FIEND_WINDUP = 36` (was 24), `FIEND_DAZED = 60`.

- [ ] **Step 1: Update and write the failing tests:**
  - `winds up for 36 ticks before the dive` (the old 24 becomes 36).
  - `is dazed for 60 ticks at the end of every dive`: after the dive ends, at the target or after `FIEND_DIVE_TICKS`, the state is `dazed`, with `vx` and `vy` 0 and the same position for 60 ticks. Then `recover`, then `hover`.
  - `does not dodge while dazed`: a spear thrown at it during `dazed` hits (hp 5 → 4).
  - `still hurts on touch while dazed`.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/fiend.test.ts`.
- [ ] **Step 3: Implement.** Where a dive ends today (both branches): `state = 'dazed'` and `timer = FIEND_DAZED`. The `dazed` case counts down and then sets `recover` and draws the next dive countdown. The dodge check stays limited to `hover` and `recover`.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Give the Spire Fiend a longer wind-up and a dazed second after each dive`.

### Task 7: Knives fly as a fan, with a short range and one count per throw

**Files:**
- Modify: `src/sim/projectiles.ts` (`Projectile.volley`, `throwWeapon`, `updateKnife`, limit), `src/sim/world.ts` (hash), `src/sim/tuning.ts`
- Modify: every place that creates a `Projectile` (boss shards and shockwaves, Censer embers): `volley` = own id
- Test: `tests/sim/weapons.test.ts`

**Interfaces:**
- Produces: `Projectile.volley: number`, the id of the first projectile of the throw. `heroThrowsInPlay(w: World): number`, the number of distinct `volley` values among hero projectiles that are not burning. `throwWeapon` refuses when it is `>= MAX_HERO_PROJECTILES`.
- Tuning: `KNIFE_SPREAD_VY = 256` (1 px per tick), `KNIFE_LIFE = 14` ticks (about 84 px at 6 px per tick).

- [ ] **Step 1: Write the failing tests:**
  - `a knife throw sends three knives: straight, slightly up, slightly down`: three projectiles of kind `knives` with `vy` 0, `-KNIFE_SPREAD_VY` and `KNIFE_SPREAD_VY`, the same `volley`, and one `throw` event.
  - `knives vanish after KNIFE_LIFE ticks`.
  - `one fan counts once towards the limit`: two fans in flight, and a third throw is refused. One fan in flight, and a second fan is allowed.
  - `a fan under a low ceiling` (Review Focus 3): crouching under a one-tile ceiling, the straight knife keeps flying and the others vanish within a tick. No error.
- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/sim/weapons.test.ts`.
- [ ] **Step 3: Implement.** The fan is created in `throwWeapon` for `knives`. `updateKnife` moves x and y, counts `timer` down from `KNIFE_LIFE` and stops on solid, at the map edge or at 0. `hashWorld` adds `p.volley`.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Throw knives as a fan of three with a short range`.

### Task 8: The sickle flies up and comes back like a boomerang

**Files:**
- Modify: `src/sim/projectiles.ts` (launch, `updateSickle`, `inFlight`, `hitEnemies`), `src/sim/boss.ts` (hit check), `src/sim/enemies/fiend.ts` (dodge check), `src/sim/tuning.ts`
- Append `'return'` to `PROJECTILE_STATES`
- Test: `tests/sim/weapons.test.ts`

**Interfaces:**
- Produces: `inFlight(p: Projectile): boolean`, true for `fly` and `return`. Use it in `hitEnemies`, in `hitBoss` (`src/sim/boss.ts:397`) and in the Fiend's `approachingProjectile` (`src/sim/enemies/fiend.ts:91`).
- Tuning: `SICKLE_SPEED = 768` (3 px per tick on each axis), `SICKLE_OUT = 30` ticks, `SICKLE_LIFE = 90` ticks. `SICKLE_VX` and `SICKLE_VY` go away.

- [ ] **Step 1: Write the failing tests:**
  - `flies diagonally up and forward`: `vx === dir * SICKLE_SPEED`, `vy === -SICKLE_SPEED`, no gravity.
  - `turns after SICKLE_OUT ticks and flies back along the same line`: state `return`, velocity negated, `hits` cleared.
  - `hits an enemy once on the way out and once on the way back` (an enemy with more than one HP).
  - `is caught by the hero` (Review Focus 2): while returning, overlapping the hero removes it without hurting him (no `hit` event, armour unchanged). The next throw is allowed.
  - `vanishes on a solid tile, at the map edge or after SICKLE_LIFE ticks`.
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** `timer` counts up from 0. Movement is linear. The turn happens at `timer === SICKLE_OUT`. A returning sickle that overlaps the hero's body is removed.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Throw the sickle up and catch it on the way back`.

### Task 9: The fire flask drops steeply from a jump, and its fire spreads without counting

**Files:**
- Modify: `src/sim/projectiles.ts` (`launchOf` and `launchBody` take the hero's airborne state, `updateFlask` burn width, limit), `src/sim/tuning.ts`
- Test: `tests/sim/weapons.test.ts`

**Interfaces:**
- Tuning: `FLASK_AIR_VX = 128`, `FLASK_AIR_VY = 384` (downwards), `FLASK_SPREAD_W = 48` (px, the burn width at the end).
- `heroThrowsInPlay` (Task 7) already skips burning fire. This task adds the test for it.

- [ ] **Step 1: Write the failing tests:**
  - `on the ground the flask arcs as today`: unchanged values.
  - `in a jump or fall it drops steeply`: `vx === dir * FLASK_AIR_VX`, `vy === FLASK_AIR_VY`.
  - `the fire spreads from 24 px to 48 px while it burns, around the same centre`: width at the first burn tick `px(24)`, at the last `px(48)`, with the centre constant.
  - `burning fire does not count towards the limit`: two fires burning, and a third throw is allowed.
  - `it still bursts on a Bellbat in the air` (exists today; keep or add).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement.** The width grows linearly with the elapsed burn ticks, rounded to whole sub-units, and the centre is kept.
- [ ] **Step 4: Run the tests.** Run: `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** Message: `Drop the fire flask steeply from a jump and let its fire spread`.

### Task 10: Bot, replays and golden checks

**Files:**
- Modify: `replays/full-run.json`, `replays/boss-only.json`, `replays/greybox-gate-bot.json`
- Modify, if needed: `tests/bot/*.test.ts` (tick windows only if the design's 2:30 to 4:30 still holds), `src/bot/*` (only if the bot can no longer win)

- [ ] **Step 1: Run the bot tests.** Run: `npx vitest run tests/bot`. Expected: the stored-replay comparisons fail. The bot must still win.
- [ ] **Step 2: If the bot loses,** find out why (a new flier pattern, a weapon change) and fix the bot's macros or scoring, not the rules. The bot does not press Swap.
- [ ] **Step 3: Regenerate each replay** with the command named in its test file, for example `npm run bot -- level1 --out replays/full-run.json`.
- [ ] **Step 4: Run everything.** Run: `npm run typecheck`, `npm test`, `npm run build`, `npm run build:single`, `npm run e2e`. Expected: all pass in Chromium, Firefox and WebKit. Note the new winning ticks of the three replays.
- [ ] **Step 5: Commit.** Message: `Regenerate the golden replays for the stage-1 rules`, with the three new frame counts in the body.

### Task 11: Documentation and the playtest build

**Files:**
- Modify: `README.md` (controls, weapons, armour, known gaps), `CHANGELOG.md`, `package.json` (version `1.1.0-alpha.1`)

- [ ] **Step 1: Update the README:** the new controls (K swaps). The weapons table: sickle upwards and back, flask steep from a jump with spreading fire, knives as a fan. Up to two armour layers. The Bellbat's drop and dip, the Spire Fiend's dazed second.
- [ ] **Step 2: Add a `1.1.0-alpha.1 – stage 1: hero and weapons` entry to the changelog.** It ends with a section **"Native follow-up for the repository owner"**:
  - the three new frame counts for `native/tests/check_replays.py`, from Task 10;
  - the new input bit `128` (Swap), which `native/src/replay.cpp` rejects today (`all_action_bits = 0x7f`), together with the test that expects it to be rejected.
- [ ] **Step 3: Set the version to `1.1.0-alpha.1`** in `package.json` and `package-lock.json`. Run `npm test` and `npm run build:single`. Expected: PASS, and `dist-single/no-goblins-please-first-level.html` exists.
- [ ] **Step 4: Commit.** Message: `Document stage 1 and mark version 1.1.0-alpha.1`.
- [ ] **Step 5: Hand over.** Give the single file to the project lead with the stage question: **"Can you now deal with the Bellbats and the Spire Fiend after a missed throw?"** Do not push.
