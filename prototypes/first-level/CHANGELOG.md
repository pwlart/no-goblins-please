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
