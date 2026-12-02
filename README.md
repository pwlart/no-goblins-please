# No Goblins Please

A hard 2D action platformer that plays like a 1980s arcade game and looks like a game from today: pixel art with modern lighting. It is planned for Windows, macOS and Linux and is open source under the [MIT licence](LICENSE). Characters, levels, art, music and name are our own. Classic games only inspire the genre and the feel.

**Playtest:** the first level is playable in a desktop browser. Cross the storm bridge and face the Bell Warden. The browser build is the reference for a C++20 version on Windows, macOS and Linux.

## Play the release candidate

[Play on pwl.art](https://www.pwl.art/no-goblins-please/) · [Read the project changelog](CHANGELOG.md)

Download the playtest ZIP from the [release page](https://github.com/pwlart/no-goblins-please/releases), extract it and open `no-goblins-please/index.html`. Choose **Play** to start in a WebGL2-capable browser. Press Space to confirm and jump, use the arrows to move, and press X to throw. The shrine halfway through the level is your checkpoint.

If you are building from source, use Node.js 22. In `prototypes/first-level/`, run `npm ci` once, then `npm run dev -- --open`. [Controls and known gaps](prototypes/first-level/README.md) · [Playtest plan and native roadmap](docs/playtest-plan.md)

The C++20 replay tool can simulate a running jump and spear throw in the test room. Run it from the command line to see the hero and spear positions after each tick. [Build and run it on macOS, Linux or Windows](native/README.md)

## Look around

| What | Where |
|---|---|
| Concept gallery with playable demos | [docs/index.html](docs/index.html). On github.com HTML files show as source, so download the file or use GitHub Pages once it is enabled. |
| Goals, style and open questions | [docs/concept/](docs/concept/README.md) |
| Community design draft | [docs/game-design-draft.md](docs/game-design-draft.md) |
| Game audio with MAM | [audio/README.md](audio/README.md) |

## Contributing

Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before you change anything. The same rules apply to people and to coding agents.
