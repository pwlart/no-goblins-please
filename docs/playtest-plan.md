# First-level playtest and C++20 roadmap

The browser prototype at 1.0.0 is the reference for candidate 1.0.1-rc.1. Test the candidate revision first. The native work below is a proposal for subsequent iterations. Record results against the commit under test. [Development cycle](../CONTRIBUTING.md)

## Test the browser candidate

From `prototypes/first-level/` with Node 22, run the following. Record the OS and outcome for each command. The CI definition covers both builds and unit tests on Windows, macOS and Linux. Its browser job covers Chromium, Firefox and WebKit on Linux. [CI workflow](../.github/workflows/first-level.yml)

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run build:single
npx playwright install chromium firefox webkit
npm run e2e
```

Ask for one hands-on session per desktop OS, including Safari on macOS. Open the single-file build and try the first gap, shrine respawn and Bell Warden. Try a keyboard and a physical gamepad. Start once using only the pad, then press a key and note when audio begins. Record the time to finish or the last landmark reached. Ask **“Where did you first have to guess what to do?”** Give the player the revised build and repeat that encounter. [Controls and known gaps](../prototypes/first-level/README.md#known-gaps)

**RC1 handover, 1 December 2026.** On macOS with Node 22.23.5, type checking, 687 tests in 57 files and both production builds passed. The local Playwright browser binaries were unavailable and the installed Chrome exited before loading the game. Hosted browser checks and hands-on sessions on all three platforms are pending.

The PWL page was also checked in a local browser preview against the parent site's stylesheet. The controls table fitted at 375 CSS pixels. Play opened the RC1 title screen and keyboard confirmation entered the cloister. The game file matched the standalone RC1 byte for byte.

For frame pacing, run `npm run measure` on hardware. Compare p95 with 16.7 ms at 1080p Standard on integrated graphics and 4K High on dedicated graphics. Record the actual GPU and display refresh rate. [Measurement procedure](../prototypes/first-level/README.md#performance)

## Port one C++20 slice at a time

Use the same level files and replay inputs in both engines. Replay v1 stores the seed, options, optional starting tile and lives, and pairs of action bits and repeat counts. The reference advances at 60 ticks per second. Compare world hashes every 60 ticks, ordered events and the final tick, hash and outcome. On a mismatch, rerun with `hashEvery: 1` to find the first divergent tick. [Replay contract](../prototypes/first-level/src/replay/replay.ts) · [Stored inputs](../prototypes/first-level/replays/)

| Slice | Start with | Exit check |
| --- | --- | --- |
| First PR: replay reader | The TypeScript replay v1 contract and three stored inputs | Build a headless C++20 CTest target on all three systems. Match the decoded action bits on every tick and reject a malformed input. |
| One jump | Passing reader tests and the small test room | Feed the same jump to both simulations. Match the position and landing event at each tick, including the first grounded tick. |
| First encounter | Passing movement tests | Play `greybox-gate-bot.json` in both engines. Match the reference hashes and win after 1,310 ticks with all lives. |
| Shrine and Bell Warden | Matching greybox hashes | Port one encounter rule per change, with its own event trace. Use `boss-only.json` to check the assembled encounter from the shrine: one boss death and victory at tick 6,126. |
| Whole-level parity | A matching boss run | Play `full-run.json` from the start and win at tick 10,641 with all lives. Require replay parity on every OS. |
| First native playtests | Matching headless runs | Show one room and try one keyboard jump on each OS. Add gamepad input in the next iteration, then a MAM landing cue. Compare the same jump with the browser build after each change. Check replay parity with sound enabled and muted. |

Report one reproducible issue at a time. Include the revision, OS, browser or native build, input device, expected and observed behaviour, and the shortest steps or replay with its failing tick. Mark untested cases as pending. Before promotion, an independent reviewer reruns the affected checks and records the player's verdict alongside the technical results. [Community issues](https://github.com/pwlart/no-goblins-please/issues)
