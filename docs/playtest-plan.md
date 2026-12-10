# First-level playtest and C++20 roadmap

The TypeScript first level at 1.1.0 supplies the reference behaviour for the C++ room. Record each native iteration against its commit and the browser replay it reproduces. [Development cycle](../CONTRIBUTING.md)

## Current vector playtest

[Ring the overhead watch chime](concept/demos/vesper-lines/README.md#ring-the-chime) twice, with the second strike on the return swing. Compare it with the heavier bell when you activate the Belfry checkpoint in the full crossing. With sound muted, can you tell the two weights apart? Repeat at **Prop motion** zero. Hits should still register, checkpoints should still light, and the bridge and spear foothold should keep their timing.

Open [Practise torchlight](concept/demos/vesper-lines/README.md#try-the-torchlight). From the gallery entrance, face right and throw. Wait for the torch to hit the boards, then hold **Shift + Right** to cross. Retry from the same spot and move immediately after throwing. Compare the guard’s response at the exit. Ask **“What told you the guard was following the torch or had seen you?”** Record the revision, input device and the player’s words. Repeat with sound muted and torch particles at zero. The guard should make the same choices. For the unlit comparison, use [the candle watch](concept/demos/vesper-lines/README.md#pass-the-candle-watch).

At the end of either gallery practice, check that **Gallery crossed** appears in the playfield without adding a retry. In the full crossing, compare walking off the same gallery with taking a running jump. If a death seems unexplained, expand **Last death** and include the JSON with the build revision. [Reading a death report](concept/demos/vesper-lines/README.md#when-the-crossing-stops)

In the full crossing, activate both checkpoints in order and retry after reaching the second. With sound and **Afterglow** off, can you tell which beacon will bring you back? Then choose [Start at Belfry Reach](concept/demos/vesper-lines/README.md#cross-belfry-reach) and try the loading bay. Compare walking into the uncovered opening with crossing on the parked crate. Check that the upper ledge is reachable from its lid and the ground route remains open.

## Frame performance across playable prototypes

The [Vesper Crossing meter](concept/demos/vesper-lines/README.md#read-the-frame-meter) is the first live readout. For each later port, show delivered frame rate and frame interval separately from the fixed simulation rate. During a playtest record the display refresh rate, resolution and the same scene before comparing builds. Headless CI measures correctness. Use real hardware for performance results.

For the TypeScript first level, reuse the existing [frame pacing measurements](../prototypes/first-level/README.md#performance). For Godot, reuse the [benchmark’s mean and p95 frame times](../prototypes/godot-2_5d/scripts/bench.gd). In the native host, follow up with optional **process CPU time** over elapsed time, specifying whether 100% means one logical core. Keep that figure separate from graphics submission, GPU time and system-wide pressure. This iteration changes only the Vesper WebGL prototype.

## Test the browser candidate

From `prototypes/first-level/` with Node 22, run the following. Record the OS and outcome for each command. CI runs both builds and unit tests on Windows and Linux. Run them on macOS locally or use the optional hosted macOS job. Its browser job covers Chromium, Firefox and WebKit on Linux. [CI workflow](../.github/workflows/first-level.yml)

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

The browser game at 1.1.0 remains playable throughout the port. The C++ test room has its own [playtest instructions](../native/PLAYTEST.md) and [build guide](../native/README.md). The default route reaches the knives on the upper platform. Players can start beside the pickup or return to an earlier room to practise movement and combat. The browser and desktop room use the same SDL3 renderer. The original TypeScript renderer continues to serve the full level.

| Iteration | Evidence or next acceptance check |
| --- | --- |
| Read recorded input | The native and WebAssembly runners decode four recordings identically to TypeScript. Include all eight action bits and reject malformed input before emitting frames. |
| Play a running jump | Six room recordings compare hero and spear positions, grounded state and ordered events on every tick. Cover a quick chord, held buttons, a backwards throw during a fixed jump, wall collisions, cooldown and landing on an expiring spear. |
| Put the room in players' hands | Run the exact packaged room on macOS, Linux and Windows, then the offline HTML in a browser. Log a physical keyboard and controller verdict for the take-off question in the [playtest](../native/PLAYTEST.md). The automated frame and input checks run in the [room workflow](../.github/workflows/native.yml). |
| Fight the first Hollow | The first 412 ticks agree with the original gate on hero, spears, Hollows, damage, lives, score and ordered events. The packaged 381-tick recording ends on the landing after the third defeat, with 300 points and all three lives. Ask a player when it feels fair to throw the first spear. |
| Cross the first gap | With seed 1 the bot jumps on tick 409 and lands on the far bank on 444. Omit that jump and the hero dies on 444, respawns on 534 with two lives and keeps the 300 points earned before the fall. Ask a player whether the take-off edge is easy to judge. |
| Reach the high ledge | The bot jumps on tick 835 and lands 32 pixels higher on 860 with 600 points and three lives. From the practice start, compare a standing jump and throw with a running jump. Verify the spear sticks, a missed jump returns to the lower floor and the next attempt can land on top. |
| Climb the ladder | The bot starts climbing on tick 919 and stands at the top on 998. Check holding, stopping, reversing, descending and dropping off. Use the same input with recording on and off and compare the resulting state. |
| Equip the gate knives | The original map uses lowercase `k` for throwing knives. The bot equips them on tick 1,027 and keeps the spear in reserve. Check a three-blade throw, swapping, a second pass over the pickup and recovery after death before a checkpoint. |
| Activate the checkpoint | The next landmark in the recording is the shrine on tick 1,090. Compare activation while carrying the knives, death on each side of the shrine and restoration of the saved weapon slots and pickup state. |
| Complete the greybox gate | Extend the map to the final gap and exit. Compare world hashes every 60 ticks and ordered events with the original full recording. The bot must win with all lives. |
| Shrine, Bell Warden and full level | Use the current boss-only and full-run recordings and the [browser replay tests](../prototypes/first-level/tests/bot/) as the reference for the revision being built. Decoding the inputs alone does not demonstrate a win. |
| First MAM cue | Play the same MAM-rendered WAV on a landing in native and web hosts. Compare the replay with sound enabled and muted. Investigate live synthesis separately in MAM, pin a portable DSP revision and compare its PCM output before integrating. |
| Android and iOS | Reuse the SDL host, C++ core and level. First add a touch adapter that emits the existing action bits, then test movement with simultaneous jump and throw on a real touchscreen. Package one Android build and one iOS build. Check pause/resume, rotation, safe areas and controller reconnection on physical devices. |

**Room handover, 3 December 2026.** On revision [697b962](https://github.com/pwlart/no-goblins-please/commit/697b962), the [Linux, Windows and WebAssembly builds](https://github.com/pwlart/no-goblins-please/actions/runs/47208340444) passed. The same source built and ran on Apple silicon with packaged SDL. Both replay runners matched all 17,412 recorded input ticks and 718 room simulation ticks. The browser prototype passed 1,193 unit tests locally. The controller chord, disconnect and focus tests use synthetic input. Physical playtesting was pending at that handover.

**Player handover, 4 December 2026.** The maintainers tested the Mac and other supplied binaries from [5df6143](https://github.com/pwlart/no-goblins-please/commit/5df6143) and approved moving on to the first greybox encounter. No device-by-device results or exact input combinations were reported.

**First Hollow verification, 4 December 2026.** The Apple silicon and WebAssembly replay runners matched 1,524 encounter ticks across five comparisons, including the packaged recording, damage and an input tapped during hit-stop. These comparisons overlap. The original gate and the enclosed room first differ on tick 413 at the temporary wall. The cloister still passes its six recordings (718 ticks). The maintainer playtested [917c8d6](https://github.com/pwlart/no-goblins-please/commit/917c8d6), reported that the encounter worked very well and approved moving on to the gap. No input device or timing-specific feedback was recorded.

**First Gap verification, 4 December 2026.** The macOS and WebAssembly runners match the original gate on the recorded crossing and the missed jump. The packaged recording stops on tick 537 with 400 points and three lives. The longer comparison agrees through tick 823. On tick 824 the excerpt’s right wall stops the hero. The maintainer tested [86c49b6](https://github.com/pwlart/no-goblins-please/commit/86c49b6) and approved proceeding to the raised ledge. No device or take-off timing was reported.

**High Ledge verification, 4 December 2026.** The 31-column room matches the browser on the recorded approach through tick 900. On 901 the temporary wall changes the run. The practice test starts at tile (25, 11), lodges a spear, misses the ledge, then reaches it on a second jump. The maintainer tested [3f7a167](https://github.com/pwlart/no-goblins-please/commit/3f7a167) and approved proceeding to the ladder. No device or jump-specific verdict was reported.

**Gate Ladder and recording checks.** Compare all 998 logged action masks, positions and events with the same unobserved replay. The packaged run reaches the top with 600 points and three lives. Also exercise a one-slot queue, a crowded room, an interrupted file and a browser replay exported after changing rooms. A complete capture and a positive player verdict are separate results.

**Gate Ladder player handover.** The maintainer ran [61e01ef](https://github.com/pwlart/no-goblins-please/commit/61e01ef) with recording enabled. The complete capture confirmed a ladder ascent. Replaying the applied inputs locally reproduced the recorded hero, Hollows, spears, score, lives and ordered events on every tick. The private recording stays outside the repository. No subjective control verdict was recorded.

On one Apple silicon Release build running the 998-tick ladder route at 60 Hz, the 95th-percentile simulation step took 0.0044 ms with the recorder off and 0.0222 ms with it on. No records were dropped in that run. This measures the simulation thread, excluding rendering and shutdown. Repeat the comparison on the target machine before drawing conclusions about frame pacing.

**Gate Knives verification.** The 38-column excerpt matches the original gate on the recorded approach through tick 1,063. The temporary right wall first changes the run on tick 1,064. Separate practice replays check that the fan spreads, one blade can hit a Hollow while its siblings continue, a swap preserves blades in flight, and the knives return to their shelf after an early death. The player question for this build is in the [playtest instructions](../native/PLAYTEST.md).

Keep platform handles, file access, input devices, presentation clocks and audio outside the core. Render and audio code consume state and events after the fixed 60 Hz simulation step. A replay, a keyboard and a future touch adapter must feed the same step. Optional recording observes completed steps. Keep CLI11, spdlog and the replay JSON reader out of gameplay logic.

Before tagging a native game candidate, package all targets from one revision, run the replay suite against the built artefacts and record the hardware verdicts. The branch downloads are development playtests. Publishing a tag, replacing the full browser game or shipping phone binaries is a separate release decision.

Report one reproducible issue at a time. Include the revision, OS, browser or native build, input device, expected and observed behaviour, and the shortest steps or replay with its failing tick. Mark untested cases as pending. Before promotion, an independent reviewer reruns the affected checks and records the player's verdict alongside the technical results. [Community issues](https://github.com/pwlart/no-goblins-please/issues)
