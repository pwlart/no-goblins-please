## 1.1.0 � stage 3: nods, lure, music and the ending

- **Nods.** The level and its backdrop carry small references to things players know and love: inscriptions, far figures, creatures that watch, and small scenes in the cloister and the crypt. Some react to the hero, for example knives put out torches and candles, which are relit after half a minute. They are render-only, so they never change a rule, and they are there to be noticed in normal play, not listed here.
- **The lure.** Up + Throw with the rubber chicken found tosses it as a lure that bounces and comes to rest. The hero picks it up again by walking over it, after a short delay. Nearby Censers, Bellbats and Spire Fiends keep looking at it, Hollows walk to it, and the Bell Warden stares at it once per fight. This is the one rule change of stage 3.
- **Music style.** A new option, Own or MAM: the repository owner's two pieces for the level, with the own track as fallback.
- **The ending** shows the run: time, score, relics, hidden places and rubber chickens. The credits thank the rubber chicken.
- A line appears in the pause menu after ten minutes spent away from play.
- No replay changed in stage 3: `full-run.json`, `boss-only.json` and `greybox-gate-bot.json` are byte-identical to stage 2. All new simulation state is hashed only when set.

### Native follow-up for the repository owner

The C++ port under `native/` was not touched. No stored replay changed, so its replay checks are unaffected. The lure is a new rule that a native simulation will have to mirror later. All enum arrays only grow at the end:

- `PROJECTILE_KINDS` adds `lure` (after `chandelier`) and `PROJECTILE_STATES` adds `rest`; a lure projectile carries the optional `lure { bounces, landedAt }`.
- `SimEventType` adds `lure`, with `data` 1 = bounce, 2 = rest, 3 = picked up or given back, 4 = the Bell Warden stares.
- `BOSS_STATES` adds `stare`, and the boss gets `stared` (once per fight; a fresh boss after a death starts with false).
- Enemies get the optional `look { left, dir }` (the look hold for Censer, Bellbat and Spire Fiend). A Hollow's lure walk is stored in `aux` as [ticks left, x of the lure].
- New tuning values in `src/sim/tuning.ts`: `LURE_PICKUP_DELAY`, `LURE_NOTICE`, `LURE_HOLD`, `LURE_STARE`, `LURE_LOOK`, `LURE_RANGE_X`, `LURE_RANGE_Y` and the toss values next to them; copy them from the file.
- The new state enters `hashWorld` only when set, so a level without a lure hashes as before.

## 1.1.0-alpha.2 – stage 2: the level

- The level is 25 rows high (was 18) and holds 13 optional hidden places. The main route did not get longer and needs none of them.
- New building blocks: climbing chains, hidden ladders, breaking floors, crumbling ledges, false and cracked walls, barricades, doors with a key, levers, portcullises, spikes, arrow traps, dynamite barrels, falling rocks, wall switches, niches, cuttable ropes with a chandelier, a bell, chests, dark rooms, relics and coins, a golden spear (fifth weapon), a second rubber chicken, a mimic, a treasure guardian and a thief. The statue, picture window and fireflies are render-only.
- A death keeps what was discovered: relics, chickens, the key, opened doors, levers, chests, broken walls, burnt barricades, the bell, switches, niches and the found places. Enemies, armour, weapon and coin pickups, floors, ledges and traps return to their state at the checkpoint (a floor or ledge that broke before the checkpoint stays broken). Death lines for traps.
- Hidden rooms are covered by stone until found. The camera band opens smoothly for a hero far above or below the old band; on the main route it equals 1.0 at every tick.
- New art and sounds for all of it, drawn and synthesized in code.
- Testing helper `?god` (app layer only, the simulation and replays are untouched): the hero cannot be hurt and a pit fall returns him to safe ground; a `GOD` marker with the hero's tile shows in the corner.
- One climb in the level got an extra stepping stone, so every hop of it is short.
- One ledge no longer blocks the way it hangs over: it is a thin platform now, passable in both directions.
- The bot got a stuck escape and no longer counts treasure as progress, so it never needs a hidden place. Stored replays regenerated: `full-run.json` is 10282 frames (was 10012), `boss-only.json` 5772 (was 5928) and `greybox-gate-bot.json` 1310 (unchanged).

### Native follow-up for the repository owner

The C++ port under `native/` was not touched. Its checks fail on this branch until these are done:

- `native/tests/check_replays.py` hard-codes the frame counts 1310, 6126 and 10641 (the stage 1 entry below gives 5928 and 10012 for two of them). The counts to use now are 1310 (`greybox-gate-bot.json`), 5772 (`boss-only.json`) and 10282 (`full-run.json`).
- The level `levels/level1.txt` is 25 rows high (was 18) with the same width; `levels/props-test.txt` is new.
- A native simulation will need to mirror, in this order (all enum arrays only grow at the end):
  - `ENEMY_KINDS` adds `mimic`, `guardian`, `thief`; `ENEMY_STATES` adds `sleep`, `hop`, `run`; enemies get `fled` and `drop`.
  - `WEAPON_KINDS` adds `golden`; `PROJECTILE_KINDS` is `WEAPON_KINDS` followed by the others, so `ember`, `shockwave` and `shard` move up one index (the hash uses the index) and `arrow`, `rock`, `chandelier` follow; new `PROJECTILE_OWNERS` (`hero`, `enemy`, `trap`) and `Projectile.owner`.
  - New `PROP_KINDS` (`hiddenLadder`, `breaking`, `crumbling`, `cracked`, `barricade`, `door`, `gate`, `lever`, `spikes`, `slab`, `shooter`, `barrel`, `rock`, `switch`, `niche`, `rope`, `chandelier`, `bell`, `chest`) and `PROP_STATES` (`idle`, `armed`, `triggered`, `open`, `gone`); props carry `id`, `tiles`, `state`, `timer`, `hp`, `link` and `seen`.
  - New `SimEventType` entries after `swap`: `found`, `chestOpen`, `doorOpen`, `floorBreak`, `crumble`, `ladderReveal`, `wallHit`, `wallBreak`, `burn`, `explode`, `lever`, `gateOpen`, `spikesOut`, `arrowFire`, `rockWobble`, `rockShatter`, `ropeCut`, `chandelierCrash`, `toll`, `swarm`.
  - New tile `T.Chain` (4); new pickup kinds `chicken2`, `relic`, `coin`, `key`, `golden` and a `hidden` flag on pickups (thief drop).
  - New `World` fields `relics`, `key`, `found` (bit n-1 is place n), `chicken2`, `secrets`, `chests`, `deathByTrap`, `props`, `placed[].fled`, `placed[].drop`. They enter `hashWorld` only when set or nonzero, so a level without them hashes as before; the checkpoint copy carries the discovered state.
  - Throws have a range and stuck spears leave the limit: in `updateProjectiles`, after a projectile's own update, a hero projectile in state `fly` whose centre is farther than `HERO_THROW_RANGE` (192 px) from the hero's centre on either axis is removed (the sickle's `return` state and burning fire are exempt). `heroThrowsInPlay` skips projectiles in state `stuck`, so a spear in a wall frees its slot and stays a platform until its timer ends.
  - New tuning values in `src/sim/tuning.ts` (throw range, golden spear, relic and coin scores, break, crumble, cracked wall, blast, spikes, arrow trap, rock, chandelier, mimic, guardian, thief, bell and swarm); copy them from the file, they are not listed here.
  - Of two `R` letters in the level, the left one is the first rubber chicken and the right one the second. All level letters are listed in the header of `src/sim/level.ts`.

## 1.1.0-alpha.1 – stage 1: hero and weapons

- Two weapon slots, an active and a spare. A new kind becomes active and the old active becomes the spare; the spare's kind swaps; the active kind gives 100 points. K (or Y, button 3, on a gamepad) swaps, with its own sound and a dimmed spare in the HUD. K no longer jumps (Z and Space do).
- With fixed jumps, left and right in the air turn the hero without changing the arc, and throws go the way he faces.
- Armour has up to two layers: a second pickup adds a layer (a second shield in the HUD), a pickup at two layers gives 500 points, and a respawn gives one layer.
- Bellbat: drops with a squeak when it wakes, down onto the hero's throwing line, then swoops on from there; each swing dips through the line again about once a second. Summoned Bellbats in the boss fight are unchanged.
- Spire Fiend: wind-up of 0.6 s instead of 0.4 s, and a dazed second on the spot after each dive.
- Knives fly as a fan of three with a range of about 84 px; one fan counts once towards the limit of two throws and hits each enemy (and the boss) at most once, so the Bell Warden still takes its hits one at a time.
- The sickle flies diagonally up and forward and comes back along the same line like a boomerang; the hero catches it. It pierces and hits each enemy once per way.
- The fire flask drops steeply from a jump; burning fire spreads from 24 px to 48 px, drawn across its whole width, and no longer counts towards the limit.
- A Swap and a throw in the same tick sound like the weapon swapped in.
- The bot waits for a Bellbat it has woken and aims at where the bat will be; it still does not swap.
- Stored replays regenerated: `full-run.json` is 10012 frames (was 10641), `boss-only.json` 5928 (was 6126), `greybox-gate-bot.json` 1310 (unchanged).

### Native follow-up for the repository owner

The C++ port under `native/` was not touched, and its checks no longer pass on this branch. It reads the stored replays and prints their frames (there is no native simulation and no state hash yet). It needs two changes:

- `native/tests/check_replays.py` hard-codes the frame counts 1310, 6126 and 10641. The new counts are 1310, 5928 and 10012.
- The new input bit `128` (Swap) is rejected today: `native/src/replay.cpp` has `constexpr int all_action_bits = 0x7f;`, whose comment lists the seven action bits. Accept bit 128 (`0xff`) and add Swap to that comment. Two test cases in `check_replays.py` use bit 128 as an unknown bit and expect it to be rejected: `"unknown action bit"` with `[[128, 1]]` (line 119) and `"invalid action after valid run"` with `[[16, 3], [128, 2]]` (line 120). Give both a bit that is still unknown, for example 256.

## 1.0.1-rc.1 – first community playtest

- Packaged the first level for offline play and static hosting with a tester’s guide and screenshots.
- Added a three-platform playtest plan and a replay-based route to C++20. The browser simulation remains the reference for this candidate.

## 1.0.0 – documentation, performance and polish

- README with how to play, controls, options, address switches, how to test, architecture, the measured frame-time table and the known gaps. `ASSETS.md` lists every image, sound and music track with source, licence and status, and a test keeps it complete.
- The automatic quality choice looks at frame intervals (p90 of about 3 s above 18 ms steps down, never up). `npm run measure` records frame times at 1080p and 4K on both GPUs.
- Background easter eggs and `npm run look` for stills at fixed ticks of the golden replay.
- Look polish: torch light that keeps the hero readable, bridge colours, a tone-mapped light shoulder.
- Look polish from the visual review: a moon with a halo, a lightning bolt and wet highlights on the storm bridge, crimson ivy and banners, backed title menus, a crimson cape, visible marchers.
- The camera frames the boss arena from the intro on. Left Ctrl no longer throws (it collided with browser shortcuts such as Ctrl+W).
- `e2e/golden.spec.ts` plays the full golden run in Chromium, Firefox and WebKit with the Node hashes.

## 0.5.0 – sound and music

- Own synthesizer in TypeScript that runs in the browser and in Node. One sound recipe for every simulation event, ambience (wind, rain, thunder, a distant bell) and music for the title, the monastery, the storm bridge, the boss, game over and the victory. Volume options for music and effects.
- Music renders in a worker while the title shows. `npm run wav` writes recipes and music to WAV files.

## 0.4.0 – art, light and the look

- Converted AI pixel art for two zones of backgrounds, the hero (armour and shirt), the enemies, the Bell Warden and the items, at both pixel grids; procedural tiles and decoration.
- Point lights with soft shadows, fog, moonbeams, rain, lightning and particles, and a post chain with bloom, grading, vignette, grain and screen shake. Hit stop in the simulation.
- Title, options, controls and ending screens, and the 320x180 / 640x360 grid option.

## 0.3.0 – full level and boss in greybox

- The first level, `levels/level1.txt`, with the six parts of the design: graveyard gate, cloister ruins with the hidden niche, shrine checkpoint, cliff path, storm bridge and boss arena. The game starts there.
- Enemies: the Bellbat, the Censer and the Spire Fiend. Weapons: knives, fire flask and sickle. Also armour pickups, the rubber chicken, death lines, zones and rain.
- The Bell Warden: intro, bell slam with shockwaves, bell shards, summoned Bellbats in phase 2, stagger, death and the win.
- The planner bot beats the whole level. `replays/full-run.json` is its golden run (2:53 of play) and `replays/boss-only.json` starts at the checkpoint.

## 0.2.0 – greybox playable

- Pixel font, HUD (armour, weapon, lives, score) and the screen flow: title, pause, game over with "just one more try", ending.
- The game starts in the `greybox-gate` level; `?lab` still opens the test room.

## 0.1.0 – skeleton and tools

- Build, tests, lab mode, replays and the CI workflow file.
