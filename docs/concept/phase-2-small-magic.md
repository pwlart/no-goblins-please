# Phase 2 input: how Small Magic was built

Status: research from 30 November 2026, kept for a later phase.

Small Magic is a free 3D wizard sandbox and duel game that runs in the browser on the Patch platform (patch.gg). Its developer built it with Claude. The game itself is not our model. We are interested in **how** it was built, tested and released.

## Sources and limits

The findings below come from the public source code, the commit history and the public API on patch.gg. We could not check the developer's Reddit and X posts, because both block automated access.

## Key facts

| Claim | Finding |
|---|---|
| Built with Claude | 31 of the 32 visible commits carry "Co-Authored-By: Claude Fable 5.2", and one carries "Claude Opus 5.5". The first commit already adds about 30,000 lines, and the work before it is not visible. |
| Rendering | three.js with WebGL. WebGPU is used only for physics. |
| Open source | Only partly. Versions up to 2.2.1 are MIT. Since 28 November the "Patch licence" applies: you may read the code and remix it on Patch, but not use it elsewhere. The art is proprietary. |
| World | Generated entirely in code, with no models or textures |
| Destructible buildings | GPU physics with the MIT library three-avbd |
| Character | A Mixamo character and animations, not included in the repository |
| Sound | Partly generated in code, plus CC0 sounds (Kenney), Sonniss recordings that may not be redistributed, and CC BY 4.0 music |
| Icons and logo | Made with image models |
| Pace | 16 releases in 16 days |

## How the developer worked

- **Testable from the start.**
  - With `?capture` in the address, the game has no real clock. A test object (`window.lab.step(dt, n)`) advances it step by step from outside.
  - Other address switches isolate single systems.
- **Three kinds of tools,** more than 50 Playwright scripts in total:
  - **look:** stills and short videos, for example of every screen or of fire seen from different distances.
  - **check:** duels and rules run without a screen and report what happened.
  - **measure:** every frame slower than 30 ms is reported, console errors are collected, and sound is recorded as a WAV file without a sound card.
- **Safer AI edits.** A helper script replaces text exactly and fails loudly when the target is missing.
- **Asset discipline.**
  - A table lists the source and licence of every asset.
  - A separate file explains how to obtain the assets that may not be redistributed.
  - `.gitignore` keeps those assets out of the repository.
- **Small, frequent releases,** each with a version number, a detailed commit message and a changelog for players.
- **Listening to players.** After a report of about 10 fps on a GTX 1650, the developer added quality levels with automatic detection. According to the commit, a laptop with integrated graphics went from 16 to 60 fps.

## What we should adopt

1. **Testability from day one.** Use a fixed time step, a game loop that tests can step from outside, and recorded input. In a platformer this lets us check position and collision exactly.
2. **Exact image comparisons.** Pixel art has no soft edges, so we can compare screenshots with reference images pixel for pixel. That goes a step beyond Small Magic.
3. **Agent instructions in the repository.** This repository already has them in [AGENTS.md](../../AGENTS.md).
4. **A licence and asset table from the start.**
5. **Small, frequent releases** with a changelog.
6. **Measure performance,** with a frame-time limit and a mode for weak hardware.

## What does not fit

- **Procedural graphics without textures:** pixel art lives on sprites and tilesets.
- **Mixamo, Blender and rigid-body GPU physics:** a platformer needs its own finely tuned movement.
- **The Patch platform:** it ties hosting, multiplayer and licensing to Patch. We want desktop builds and MIT.
- **Small Magic's code:** we must not reuse it, not even as a remix, because the current version is under the Patch licence.

## Sources

- Source code and README: https://patch.gg/games/blendi/small-magic/source
- Commits: https://patch.gg/games/blendi/small-magic/source/commits
- Licence: https://patch.gg/games/blendi/small-magic/source/files/LICENSE
- Licence notes: https://patch.gg/games/blendi/small-magic/source/files/LICENCE-NOTES.md
- Test tools: https://patch.gg/games/blendi/small-magic/source/files/tools
- Project API: https://patch.gg/api/v1/projects/blendi/small-magic
- Patch terms, including the Patch licence: https://patch.gg/terms
