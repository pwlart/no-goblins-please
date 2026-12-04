# No Goblins Please changelog

## Unreleased

- The portable playtest opens with the first Hollow from the greybox gate. Jump and throw to earn 100 points, or let it reach you to test armour loss and respawning. Press 2 for the earlier cloister room.

- The C++ cloister room is playable on desktop and as a self-contained web page. Both share the room, input and drawing code. [Try the room](native/PLAYTEST.md).
- C combines jump and throw. Quick keyboard taps now survive until the next game tick in the browser prototype. K still swaps weapons.

## Highlights

- Browser version 1.1.0 adds thirteen optional hidden places. Carry a spare weapon and swap it into your hand, or try a found rubber chicken as a lure for the Bell Warden.
- Choose MAM in the music options to hear the monastery and storm bridge scores. Finish the level to see your time, score and discoveries.
- The C++20 test room matches the browser’s hero and spear positions across five recordings and all 715 simulation ticks. The command-line tool can save one JSON record per tick.

[Play the browser game](https://www.pwl.art/no-goblins-please/) · [Build the native development snapshot and trace a run](https://github.com/pwlart/no-goblins-please/blob/0acf981bac092e22d1096031a7d5c9d7927eaa60/native/README.md)

## Earlier milestones

| Version | What players gained |
| --- | --- |
| 1.0.1-rc.2 | This preview trialled a combined jump-and-throw key and buffered quick keyboard taps. |
| 1.0.1-rc.1 | The first community playtest packaged the level as a single offline HTML file, with controls, a tester’s guide and screenshots. |
| 1.0.0 | Moonlight in the cloister and lightning on the storm bridge made the hero easier to follow. The camera now frames the arena when the Bell Warden wakes. |
| 0.3–0.5 | The first complete level brought a shrine checkpoint and a boss fight, followed by two illustrated zones, reactive sound effects and an original score. |

[Detailed browser version history](prototypes/first-level/CHANGELOG.md) · [MAM concept music and listening notes](docs/concept/music/README.md)
