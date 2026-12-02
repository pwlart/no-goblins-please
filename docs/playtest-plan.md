# First-level playtest and C++20 roadmap

The browser prototype supplies the reference behaviour for the C++ port. Record each native iteration against its commit and the browser replay it reproduces. [Development cycle](../CONTRIBUTING.md)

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

**RC2 controls playtest, 2 December 2026.** All 698 prototype tests passed. In the single-file build, Right and C moved the hero forwards into the air with a spear in flight. The native reader matched all 18,125 input ticks across four recordings. A player's verdict on a physical keyboard and controller is still pending.

For frame pacing, run `npm run measure` on hardware. Compare p95 with 16.7 ms at 1080p Standard on integrated graphics and 4K High on dedicated graphics. Record the actual GPU and display refresh rate. [Measurement procedure](../prototypes/first-level/README.md#performance)

## Port one C++20 slice at a time

Desktop executables, the replay tool and the future browser module all link the same `ngp_core` sources. The core owns the fixed 60 Hz simulation, input masks, RNG and ordered events as each rule is ported. Its API accepts data in memory. Device input, clocks, rendering, file access and audio output belong to the host. A recorded input and a controller press enter the same simulation step.

Use the same level files and replay inputs in both engines. Replay v1 stores the seed, options, optional starting tile and lives, and pairs of action bits and repeat counts. The reference advances at 60 ticks per second. Compare world hashes every 60 ticks, ordered events and the final tick, hash and outcome. On a mismatch, rerun with `hashEvery: 1` to find the first divergent tick. [Replay contract](../prototypes/first-level/src/replay/replay.ts) · [Stored inputs](../prototypes/first-level/replays/)

| Slice | Start with | Exit check |
| --- | --- | --- |
| Replay reader (implemented) | The TypeScript replay v1 contract and the stored inputs | Build and test the headless executable on all three systems. Match the decoded action bits on every tick and reject malformed input before emitting frames. [Build the reader](../native/README.md) |
| Running jump and throw (implemented) | The [48-tick recording](../prototypes/first-level/replays/running-jump-throw.json) and four variations | The installed macOS executable matched the reference on all 715 ticks for hero and spear positions, ground contact, spear impacts and ordered events. The same comparison runs in desktop CI. [Reproduce the trace](../native/README.md#trace-the-test-room) |
| Play that jump in a browser (next) | The tested `ngp::Room::step(actions)` | Build the core with Emscripten and give the browser a test-room entry point. Pass held and tapped actions to C++ at 60 Hz and draw its hero and spears with the existing renderer. Compare the five recordings with native output, then ask a player to try Right and C. Keep RC2 available for comparison. |
| Play that jump on the desktop | One matching room and trace | Open the room in a window on macOS and Linux. Feed the same actions from keyboard or controller and draw the positions returned by the core. Build that target on Windows and have a player try both input devices before packaging the three executables. |
| First encounter | Passing movement tests | Play `greybox-gate-bot.json` in both engines. Match the reference hashes and win after 1,310 ticks with all lives. |
| Shrine and Bell Warden | Matching greybox hashes | Port one encounter rule per change, with its own event trace. Use `boss-only.json` to check the assembled encounter from the shrine: one boss death and victory at tick 6,126. |
| Whole-level parity | A matching boss run | Play `full-run.json` from the start and win at tick 10,641 with all lives. Require replay parity on every OS. |
| First MAM cue | An agreed landing event | Play the same MAM-rendered WAV on desktop and web for that event. Check replay parity with sound enabled and muted. In a later MAM branch isolate the required portable DSP target from its Apple host, pin one revision, and compare the PCM generated by native and WebAssembly builds before adopting live synthesis. |

**First playable room.** Start on solid ground with the spear ready. Hold Right and tap Space and J together, then repeat with Right and C. On a standard controller use the stick or D-pad with A and B. Try both button orders, hold the buttons through landing, then release and try again. A successful take-off keeps horizontal speed and launches one spear. Holding the buttons produces one jump and one throw. Existing weapon cooldowns and movement rules still apply. The desktop input adapter must collect key events between simulation ticks, clear pending input on focus loss and pass the same action mask to the core as the keyboard, pad or replay.

On macOS, Linux and Windows, give a player the same room and ask, **“Can you keep moving and throw on take-off every time?”** Capture the revision, input device, exact combination and which action missed. Compare the separate keys with the C shortcut on that keyboard. Record hardware results alongside the deterministic replay.

For each native game candidate, build every desktop executable and the playable WebAssembly module from one tagged revision of the core and the same level data. Run the replay suite against those built artefacts. Record the revision, architecture and checksums, and smoke-test the packaged game on each target before attaching it to the release. A headless CI build is a developer artefact. The first public native game candidate needs a playable room on all three desktops.

Report one reproducible issue at a time. Include the revision, OS, browser or native build, input device, expected and observed behaviour, and the shortest steps or replay with its failing tick. Mark untested cases as pending. Before promotion, an independent reviewer reruns the affected checks and records the player's verdict alongside the technical results. [Community issues](https://github.com/pwlart/no-goblins-please/issues)
