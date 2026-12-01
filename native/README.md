# Build the C++20 core

`ngp-replay` is the first executable linked to `ngp_core`. It reads a replay from the browser game, prints its tick count and start settings, or streams the input mask for each tick with `--frames`. The playable first level is still the TypeScript prototype. [Port milestones and acceptance tests](../docs/playtest-plan.md#port-one-c20-slice-at-a-time)

## Install the tools

| Platform | Build tools |
| --- | --- |
| macOS | Xcode Command Line Tools (`xcode-select --install`), CMake 3.20 or newer, Python 3.8 or newer for CTest |
| Linux | A C++20 compiler such as GCC or Clang, CMake 3.20 or newer, Make or Ninja, and Python 3.8 or newer for CTest |
| Windows 10/11 | Visual Studio Build Tools with **Desktop development with C++**, the MSVC toolset, Windows SDK and **C++ CMake tools for Windows**. Install Python 3.8 or newer for CTest. Open **Developer PowerShell for Visual Studio**. |

Use Git to clone the sources or extract a source archive. The C++ build and tests work offline. The JSON reader is the same pinned header used by MAM. [Dependency and licence](vendor/nlohmann/upstream.json)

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

## Use a physical Windows machine

For a local build, run the commands above on the PC. For remote command-line builds, enable **OpenSSH Server** in Windows Optional Features, start the **OpenSSH SSH Server** service and authorise the Mac's **public** key for a standard build account. Scope inbound SSH to the private LAN. From the Mac, use `ssh user@host` with that account and the PC's hostname or LAN address. Confirm the host key fingerprint with the PC owner on first connection. Keep hostnames, login details and keys in local configuration. [Microsoft's OpenSSH setup](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse) · [Key-based authentication](https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_keymanagement)
