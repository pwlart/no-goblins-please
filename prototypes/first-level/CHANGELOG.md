## 1.0.1-rc.2 – running jump and throw playtest

- Hold a direction and tap C to jump and throw together. Separate jump and throw keys also remember short taps until the next simulation tick.
- Added a 48-tick replay of a running jump, spear throw and landing for comparison with the C++ port.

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
