# No Goblins Please

A gothic side-scrolling platformer with the feel of a 1980s arcade game. Four playable prototypes explore its movement, combat and artwork. The characters, levels, artwork and music are our own. [MIT licence](LICENSE) · [Changelog](CHANGELOG.md)

**Play now** — [First level in your browser](https://www.pwl.art/no-goblins-please/play/) · [Stable Vesper Crossing offline ZIP](https://nightly.link/pwlart/no-goblins-please/workflows/vesper-lines/main/the-vesper-crossing.zip) · [Run any prototype from source](prototypes/README.md)

## Choose your first playtest

| The Vesper Crossing · WebGL | First level · TypeScript and WebGL2 |
|---|---|
| [![Torchlight falls across the timbers of the watch gallery.](docs/screenshots/vesper-torch.png)](docs/concept/demos/vesper-lines/README.md#try-the-torchlight) | [![The hooded hero faces the Bell Warden beneath its health bar.](prototypes/first-level/docs/stills/boss-fight.png)](https://www.pwl.art/no-goblins-please/play/) |
| **Draw the guard towards the fire.** Open the [torchlight playtest](https://nightly.link/pwlart/no-goblins-please/workflows/vesper-lines/feature%2Fvesper-torchlight/the-vesper-crossing.zip), choose **Practise torchlight** and throw with **F**. Slip past while the candle investigates, or [strike the overhead chime](docs/concept/demos/vesper-lines/README.md#ring-the-chime) twice to see it swing. For a puzzle, choose **Start at Belfry Reach** and [push the loading-bay crate](docs/concept/demos/vesper-lines/README.md#cross-belfry-reach) to reach the loft. | **Take on the Bell Warden.** [Play the complete browser prototype](https://www.pwl.art/no-goblins-please/play/) to see the armour, weapon swaps and checkpoint working together. Move with the arrows, jump with Space and throw with X. [Controls and source guide](prototypes/first-level/README.md) |
| **Painted monastery · Godot 2.5D** | **Native gate room · C++20 and SDL3** |
| [![The hero carries a torch through layered monastery ruins towards a candle monster.](docs/screenshots/godot-monastery.jpg)](prototypes/godot-2_5d/README.md) | [![Three knives spread across the gate ladder in the native practice room.](docs/screenshots/gate-knives.png)](native/PLAYTEST.md) |
| **Meet the original toad.** Run the [Godot prototype](prototypes/godot-2_5d/README.md) to compare the painted creature’s dive with its vector counterpart. Carry a burning torch onto the storm bridge and watch the light move across the stone. | **Compare desktop and browser.** [Download a native or WebAssembly build](https://github.com/pwlart/no-goblins-please/actions/workflows/native.yml). Press **T** to practise the knife pickup by the ladder. Both builds run the same C++ simulation and SDL renderer. [Build guide](native/README.md) · [Record a playtest](native/PLAYTEST-LOG.md) |

## Start developing

Use the [prototype directory](prototypes/README.md) for launch commands, the first source file to read and a check to run for each implementation. If you have just cloned the repository, the vector game needs no build or server. Open `docs/concept/demos/vesper-lines/index.html` in your browser.

The [public playtest page](https://www.pwl.art/no-goblins-please/) offers the full first level for offline play. The [concept gallery](docs/index.html) includes the earlier [playable lighting and sprite test](docs/concept/demos/test-scene.html). The [art guide](docs/art-style-prompt.md) explains the painted and vector directions. [MAM sound recipes](audio/README.md) · [Design draft](docs/game-design-draft.md) · [Playtest plan and port roadmap](docs/playtest-plan.md)

Before changing code or artwork, read the [shared ground rules](AGENTS.md) and [contributor guide](CONTRIBUTING.md).
