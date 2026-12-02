# No Goblins Please changelog

## Highlights

- In browser playtest 1.0.1-rc.2, hold a direction and tap C to jump and throw a spear together. Separate jump and throw keys now remember quick taps between game ticks.
- The C++20 test room reproduces the browser’s hero and spear positions across five recordings and all 715 simulation ticks, including a landing on a stuck spear.
- The native replay tool can save one JSON record per tick. Its verbose diagnostics go to standard error, so players and automated testers can save a clean trace on Windows, Linux and macOS.

These are the public playtest and native development milestones as of 2 December 2026. The full first level is playable in the RC2 browser preview. The linked C++ development snapshot runs the test room from the command line. [Play the browser build](https://www.pwl.art/no-goblins-please/) · [Build the native development snapshot and trace a run](https://github.com/pwlart/no-goblins-please/blob/0acf981bac092e22d1096031a7d5c9d7927eaa60/native/README.md)

## Earlier milestones

| Version | What players gained |
| --- | --- |
| 1.0.1-rc.1 | The first community playtest packaged the level as a single offline HTML file, with controls, a tester’s guide and screenshots. |
| 1.0.0 | Moonlight in the cloister and lightning on the storm bridge made the hero easier to follow. The camera now frames the arena when the Bell Warden wakes. |
| 0.3–0.5 | The first complete level brought a shrine checkpoint and a boss fight, followed by two illustrated zones, reactive sound effects and an original score. |

[Detailed browser version history](https://github.com/pwlart/no-goblins-please/blob/91da313a01d233a6219d68effc99a8716bc30e92/prototypes/first-level/CHANGELOG.md) · [MAM concept music and listening notes](docs/concept/music/README.md)
