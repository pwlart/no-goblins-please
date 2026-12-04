# Record a playtest

Recording is off by default. Files stay on your machine. Use the same build revision when comparing a recording or replay. To help someone investigate, share the report and the moment that surprised you. Inspect any file before sharing it.

## Desktop

From an extracted desktop package, choose a **new filename** in an existing directory and run

```sh
./bin/ngp-room --playtest-log knives.playtest.jsonl
```

On Windows use `.\bin\ngp-room.exe`. In Gate Knives, press T for upper-platform practice, collect the knives and try a swap, then close the game normally to finish the file. The recorder refuses to replace an existing file. Run the included report with Python 3 (`py -3` on Windows).

```sh
python3 tools/playtest_report.py knives.playtest.jsonl
```

The report shows each run, its last observed tick, score, lives, damage and observed milestones. In Gate Knives, it can identify a pickup, swaps and the final weapon slots. “Capture complete” describes the recording. Only the player can say whether the controls felt right. Exit status 0 means an intact capture, 1 means incomplete and 2 means invalid or unreadable.

Each line is one JSON object. The first records the schema and build revision. Starting a room or practice run records its level, seed and starting conditions. Every simulation tick records the applied action mask, hero position, posture and armour, Hollows, spears, score, lives, hit-stop and ordered engine events. Positions use 256 units per pixel at 60 ticks per second. Separate input records identify transitions on mapped game keys and controller bindings, including short taps between ticks. Their tick is the last completed step. Controller stick positions use three values per axis. The host also records pause, focus and controller changes. The current native renderer has no independent decal objects. Lodged spears and impacts are visible in projectile state and events. Weapon rooms include active and spare slot values, and each knife projectile is marked with its kind.

The simulation hands a bounded snapshot to a dedicated spdlog worker. The worker formats JSON and writes to disk. A full queue discards new records so gameplay can continue. A frame holds up to 32 Hollows, 32 projectiles (lodged spears and flying weapons combined) and 32 events. The final record counts any loss or truncation. A missing final record means the run may be incomplete. Normal shutdown waits for accepted records to finish. A long session can produce a large file.

No text input, device identifiers, screenshots, audio or network traffic are recorded. No account or upload is required.

## Offline browser

Choose a room or press T for the current practice start, then select **Restart and record replay**. This starts a fresh run at the selected start. Choose **Stop and download replay** to save the applied inputs. Restarting, changing rooms or reaching ten minutes of simulation freezes the recording for download. The HTML works offline.

The downloaded replay contains the seed, revision, starting conditions, action masks and a final state summary. To reconstruct tick positions and events, use the same revision’s desktop package and the map named in the replay. For example, from that package run

```sh
./bin/ngp-replay --trace levels/gate-knives.txt gate-knives.playtest-replay.json
```

The browser replay does not contain physical key names or focus events. For those details, use the desktop recording.
