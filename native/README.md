# Build the portable C++ room

[Download a playtest build](https://github.com/pwlart/no-goblins-please/actions/workflows/native.yml) from a successful run. Under **Artifacts**, choose your platform or `ngp-room-web` and extract both ZIPs. [Controls and the five-minute playtest](PLAYTEST.md) · [Port roadmap](../docs/playtest-plan.md#port-one-c20-slice-at-a-time)

For a first code read, follow the [room simulation](src/room.cpp) from a movement input to its next tick. To compare it with the other playable interpretations, see the [illustrated project overview](../README.md#choose-your-first-playtest).

## Desktop

Use a C++20 compiler, CMake 3.20 or newer, and Python 3.8 or newer for the tests. On macOS use Xcode Command Line Tools. On Windows use Developer PowerShell for Visual Studio with Desktop development with C++ installed. On Linux install a compiler and the window and input development libraries for your distribution. The [workflow](../.github/workflows/native.yml) lists the Ubuntu packages.

Run these commands from the repository root. The first graphical build downloads a checksum-pinned SDL3 release and links it statically. Repeat builds reuse the download.

```sh
cmake -S . -B build/native -DNGP_BUILD_ROOM=ON -DCMAKE_BUILD_TYPE=Release
cmake --build build/native --config Release --parallel
ctest --test-dir build/native -C Release --output-on-failure
cmake --install build/native --config Release --prefix build/package
./build/package/bin/ngp-room
```

On Windows use `.\build\package\bin\ngp-room.exe`. To use an installed SDL3 development package, add `-DNGP_SYSTEM_SDL=ON` at configure time. To build only the core and its replay tool offline, omit `-DNGP_BUILD_ROOM=ON` in a fresh build directory. A physical controller is optional. A Windows PC on the same LAN can build the checkout locally. If you already administer it via OpenSSH, use your normal build account and keep connection details outside Git. [Windows OpenSSH setup](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse)

## Browser

Activate Emscripten 7.0.1 from the [official SDK](https://emscripten.org/docs/getting_started/downloads.html). With Ninja available, build the same host and level into one offline HTML file.

```sh
emcmake cmake -S . -B build/wasm -G Ninja -DCMAKE_BUILD_TYPE=Release -DNGP_BUILD_ROOM=ON -DBUILD_TESTING=OFF
cmake --build build/wasm --parallel
```

Open `build/wasm/web/ngp-room.html` or serve its directory with `python3 -m http.server 8000 --directory build/wasm/web`. Open the page and focus the canvas to play. No web service, SDK or game assets need installing on a player's machine.

## Repeat a run

The installed runner accepts recorded inputs and writes one JSON object per simulation tick with `--trace`. Positions use 256 units per pixel. From the package directory run

```sh
./bin/ngp-replay -v --trace levels/test-room.txt replays/running-jump-throw.json > run.jsonl
```

Look for jump and throw on tick 3, spear impact on tick 31 and landing on tick 38. For the greybox gate recordings use

```sh
./bin/ngp-replay --trace levels/first-hollow.txt replays/first-hollow-bot.json
./bin/ngp-replay --trace levels/first-gap.txt replays/first-gap-bot.json
./bin/ngp-replay --trace levels/high-ledge.txt replays/high-ledge-bot.json
./bin/ngp-replay --trace levels/gate-ladder.txt replays/gate-ladder-bot.json
./bin/ngp-replay --trace levels/gate-knives.txt replays/gate-knives-bot.json
```

Each map and bundled recording is an excerpt of the original gate. A right wall marks the end of each playable section.

| Excerpt | Original columns | End of the recording |
| --- | ---: | --- |
| First Hollow | 14 | Tick 381, after the third Hollow |
| First Gap | 25 | Tick 537, after the first gap and fourth Hollow |
| High Ledge | 31 | Tick 860, on the raised platform with 600 points and three lives |
| Gate Ladder | 34 | Tick 998, standing at the ladder top with 600 points and three lives |
| Gate Knives | 38 | Tick 1,027, knives equipped and spear in reserve with 600 points and three lives |

Gate Knives practice starts at tile `(32, 4)` on the upper floor with a fresh score and spear. The packaged bot replay always starts at the gate.

The gate trace includes Hollow positions, armour, lives, score and hit-stop (the short freeze on impact). Use `--frames` to print the action mask for any browser replay. Verbose messages go to standard error. In a room with weapon pickups, the trace also includes both weapon slots and the pickup positions and flags. A flying knife has `kind: "knives"` in the projectile array. Checkpoints, other weapons, the exit, the boss and audio remain to be ported.

From `prototypes/first-level` with Node 22 and `npm ci`, run the comparisons below. On Windows append `.exe` to the native executable path. Substitute `../../build/wasm/ngp-replay.cjs` to check the WebAssembly build against the same reference.

```sh
node --import tsx ../../native/tests/browser-parity.ts ../../build/package/bin/ngp-replay replays
node --import tsx ../../native/tests/room-parity.ts ../../build/package/bin/ngp-replay
node --import tsx ../../native/tests/encounter-parity.ts ../../build/package/bin/ngp-replay ../../build/package/levels ../../build/package/replays
```

## Optional recording

[Record and inspect a playtest](PLAYTEST-LOG.md). The shared simulation calls a read-only `RoomObserver` after a successful fixed step. Desktop uses an asynchronous spdlog sink and the offline browser stores compact replay inputs in memory. A headless CMake consumer can link `ngp_playtest_log` without SDL. Running without an observer has no recording side effects.

## Distribution and dependencies

The [room workflow](../.github/workflows/native.yml) builds desktop and web independently of the public website. It exercises extracted desktop downloads and checks the browser with Chromium. Use **Run workflow** to request hosted macOS coverage. Apple silicon also builds locally. Every room archive includes licences, per-file SHA-256 checksums, its build revision and the playtest instructions.

To make a desktop ZIP after the pinned SDL build, run `python3 tools/bundle_room.py desktop build/package build/ngp-room-desktop.zip`. For web, run `cmake --install build/wasm --prefix build/wasm/web --component room-notices` and then `python3 tools/bundle_room.py web build/wasm/web build/ngp-room-web.zip`. Use a clean checkout for a shareable build.

[SDL3](https://github.com/libsdl-org/SDL) handles windows, controllers and drawing under the zlib licence. The CLI uses [CLI11](vendor/cli11/upstream.json) and [spdlog](vendor/spdlog/upstream.json). Replay files use the same [JSON library](vendor/nlohmann/upstream.json) as MAM. The room simulation takes input and data in memory and has no windowing or audio dependencies.
