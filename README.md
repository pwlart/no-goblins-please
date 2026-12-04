# No Goblins Please

A hard 2D action platformer that plays like a 1980s arcade game and looks like a game from today: pixel art with modern lighting. It is planned for Windows, macOS and Linux and is open source under the [MIT licence](LICENSE). Characters, levels, art, music and name are our own. Classic games only inspire the genre and the feel.

**Playtest:** the first level is playable in a desktop browser. Cross the storm bridge and face the Bell Warden. The browser build is the reference for a C++20 version on Windows, macOS and Linux.

## Play the first level

[Play on pwl.art](https://www.pwl.art/no-goblins-please/) · [Read the project changelog](CHANGELOG.md)

Choose **Play in your browser** or **Download offline HTML** on the playtest page. Open the downloaded file in a WebGL2-capable desktop browser to play offline. Press Space to start and jump, use the arrows to move, press X to throw and K to swap weapons.

To play the version you have checked out, use Node.js 22. In `prototypes/first-level/`, run `npm ci` and then `npm run dev -- --open`. For a portable copy, run `npm run build:single` in the same directory and open `dist-single/no-goblins-please-first-level.html`. [Controls and known gaps](prototypes/first-level/README.md) · [Playtest plan and native roadmap](docs/playtest-plan.md)

## Play the C++ test room

The C++ playtest reaches the throwing knives on the platform above the gate ladder. Press T to start nearby, walk right to pick them up and press K to switch between knives and spear. You can [record a run locally](native/PLAYTEST-LOG.md) for feedback or debugging. One SDL3 host draws the same C++20 simulation on desktop and in WebAssembly. Open the offline HTML or launch the desktop executable from a [playtest build](https://github.com/pwlart/no-goblins-please/actions/workflows/native.yml). [Controls and feedback](native/PLAYTEST.md) · [Build from source](native/README.md) · [What is still missing](docs/playtest-plan.md#port-one-c20-slice-at-a-time)

## Look around

| What | Where |
|---|---|
| Concept gallery with playable demos | Open [docs/index.html](docs/index.html) in a browser from your local checkout. |
| Goals, style and open questions | [docs/concept/](docs/concept/README.md) |
| Community design draft | [docs/game-design-draft.md](docs/game-design-draft.md) |
| Game audio with MAM | [audio/README.md](audio/README.md) |

## Contributing

Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before you change anything. The same rules apply to people and to coding agents.
