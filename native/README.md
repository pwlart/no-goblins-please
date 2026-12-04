# Build the portable C++ room

[Download a playtest build](https://github.com/pwlart/no-goblins-please/actions/workflows/native.yml) from a successful run. Under **Artifacts**, choose your platform or `ngp-room-web` and extract both ZIPs. [Controls and the five-minute playtest](PLAYTEST.md) · [Port roadmap](../docs/playtest-plan.md#port-one-c20-slice-at-a-time)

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

Look for jump and throw on tick 3, spear impact on tick 31 and landing on tick 38. For the first gate encounter use

```sh
./bin/ngp-replay --trace levels/first-hollow.txt replays/first-hollow-bot.json
```

The packaged map contains the first 14 columns of the original gate plus a right wall. The packaged replay contains the first 381 ticks of the 1.1 gate bot. With seed 1 the first Hollow spawns on tick 39 and dies on tick 59. On landing after the third defeat, the hero has 300 points and all three lives. Verbose messages go to standard error. Use `--frames` to print the action mask for each tick of any browser replay. Both rooms share the same simulation. The encounter trace adds Hollow positions, armour, lives, score and hit-stop (the short freeze on impact). The full gate, ladder traversal, inventory, boss and audio remain to be ported.

From `prototypes/first-level` with Node 22 and `npm ci`, run the comparisons below. On Windows append `.exe` to the native executable path. Substitute `../../build/wasm/ngp-replay.cjs` to check the WebAssembly build against the same reference.

```sh
node --import tsx ../../native/tests/browser-parity.ts ../../build/package/bin/ngp-replay replays
node --import tsx ../../native/tests/room-parity.ts ../../build/package/bin/ngp-replay
node --import tsx ../../native/tests/encounter-parity.ts ../../build/package/bin/ngp-replay ../../build/package/levels/first-hollow.txt ../../build/package/replays/first-hollow-bot.json
```

## Distribution and dependencies

The [room workflow](../.github/workflows/native.yml) builds desktop and web independently of the public website. It exercises extracted desktop downloads and checks the browser with Chromium. Use **Run workflow** to request hosted macOS coverage. Apple silicon also builds locally. Every room archive includes licences, per-file SHA-256 checksums, its build revision and the playtest instructions.

To make a desktop ZIP after the pinned SDL build, run `python3 tools/bundle_room.py desktop build/package build/ngp-room-desktop.zip`. For web, run `cmake --install build/wasm --prefix build/wasm/web --component room-notices` and then `python3 tools/bundle_room.py web build/wasm/web build/ngp-room-web.zip`. Use a clean checkout for a shareable build.

[SDL3](https://github.com/libsdl-org/SDL) handles windows, controllers and drawing under the zlib licence. The CLI uses [CLI11](vendor/cli11/upstream.json) and [spdlog](vendor/spdlog/upstream.json). Replay files use the same [JSON library](vendor/nlohmann/upstream.json) as MAM. The room simulation takes input and data in memory and has no windowing or audio dependencies.
