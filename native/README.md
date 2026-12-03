# Build the C++20 core

`ngp-replay` reads the browser’s recorded inputs. In the test room it can also run the C++ simulation and report where the hero and spears go. The playable first level is the TypeScript prototype. [Port milestones and acceptance tests](../docs/playtest-plan.md#port-one-c20-slice-at-a-time)

## Install the tools

| Platform | Build tools |
| --- | --- |
| macOS | Xcode Command Line Tools (`xcode-select --install`), CMake 3.20 or newer, Python 3.8 or newer for CTest |
| Linux | A C++20 compiler such as GCC or Clang, CMake 3.20 or newer, Make or Ninja, and Python 3.8 or newer for CTest |
| Windows 10/11 | Visual Studio Build Tools with **Desktop development with C++**, the MSVC toolset, Windows SDK and **C++ CMake tools for Windows**. Install Python 3.8 or newer for CTest. Open **Developer PowerShell for Visual Studio**. |

Use Git to clone the sources or extract a source archive. The C++ build and tests work offline. The command-line tool uses CLI11 for arguments and spdlog for messages. The core uses the same JSON reader as MAM. [CLI11](vendor/cli11/upstream.json) · [spdlog](vendor/spdlog/upstream.json) · [JSON reader](vendor/nlohmann/upstream.json)

## Build and run

From the repository root on any of the three systems:

```sh
cmake -S . -B build/native -DCMAKE_BUILD_TYPE=Release
cmake --build build/native --config Release --parallel
ctest --test-dir build/native -C Release --output-on-failure
cmake --install build/native --config Release --prefix build/playtest
./build/playtest/bin/ngp-replay build/playtest/replays/greybox-gate-bot.json
```

In PowerShell the executable is also available as `.\build\playtest\bin\ngp-replay.exe`. The sample prints `greybox-gate | 1310 ticks | seed 1 | jump fixed`. Add `--frames` before the filename to print one decimal action mask per tick. The OS-specific CI archives contain this executable, the sample replay and the licences. [Native builds](https://github.com/pwlart/no-goblins-please/actions/workflows/native.yml)

Use `--help` for the available modes. A successful run writes its result to standard output. Add `-v` or `--verbose` for a diagnostic on standard error. For example, from the unpacked folder:

```sh
./bin/ngp-replay -v --trace levels/test-room.txt replays/running-jump-throw.json > run.jsonl
```

The terminal shows `[ngp-replay] [info] Loaded test-room | 48 ticks | seed 1`. The file contains 48 JSON objects, one per line. Errors use `[ngp-replay] [error]`. Exit codes are 0 for success, 1 for a replay or I/O error and 2 for invalid arguments.

## Trace the test room

From the installed `build/playtest` directory or an extracted CI archive, run

```sh
./bin/ngp-replay --trace levels/test-room.txt replays/running-jump-throw.json
```

Each line is one tick of JSON. It contains the hero’s top-left position and grounded flag, each spear’s position and stuck flag, and the events in order. Positions use 256 units per pixel. Look for `jump` and `throw` together on tick 3, `spearStick` on tick 31 and `land` on tick 38.

The room supports walking, fixed jumps, air control and spear throws. The trace stops with a non-zero exit status if it reaches an action or game state outside that scope, such as climbing or respawning. Any earlier lines describe completed ticks. Use `--frames` to inspect recordings for the full level.

To compare the room with the reference simulation, run `node --import tsx ../../native/tests/room-parity.ts ../../build/playtest/bin/ngp-replay` from `prototypes/first-level` after `npm ci`. On Windows append `.exe` to the executable name.

## Use a physical Windows machine

For a local build, run the commands above on the PC. For remote command-line builds, enable **OpenSSH Server** in Windows Optional Features, start the **OpenSSH SSH Server** service and authorise the Mac's **public** key for a standard build account. Scope inbound SSH to the private LAN. From the Mac, use `ssh user@host` with that account and the PC's hostname or LAN address. Confirm the host key fingerprint with the PC owner on first connection. Keep hostnames, login details and keys in local configuration. [Microsoft's OpenSSH setup](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse) · [Key-based authentication](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement)

## Browser 1.1 rules

Replay v1 accepts all eight input bits, including Swap (128). The room begins with no spare weapon. Swapping there leaves the active spear unchanged. A spear stuck in a wall remains a platform and frees its throw slot. A flying spear disappears when its centre is more than 192 pixels from the hero's centre on either axis. The replay and room tests cover these boundaries against the 1.1 TypeScript simulation.
