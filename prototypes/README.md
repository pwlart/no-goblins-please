# Playable prototypes

[See all five prototypes in pictures](../README.md#choose-your-first-playtest). Commands below start at the repository root. To try the vector game from a fresh checkout, open its HTML file in a browser. The generated copy in `prototypes/vector/` is optional.

| Prototype | Start here | Read this next |
|---|---|---|
| **The Vesper Crossing** · WebGL | Open `docs/concept/demos/vesper-lines/index.html`. Choose **Practise the candle watch** for stealth and aimed throws, **Practise the dive** for the gargoyle, **Start at Belfry Reach** for the drawbridge, **Play the crossing** for both districts, or press **F2** for the [level builder](../docs/concept/demos/vesper-lines/index.html#builder). Choose **Bell tower** and turn **God mode** off to [fight the Warden](../docs/concept/demos/vesper-lines/README.md#fell-the-bell-warden). | [Movement, collisions and encounter states](../docs/concept/demos/vesper-lines/play.js) · [Drawing the play plane](../docs/concept/demos/vesper-lines/play-art.js) · [Controls and offline export](../docs/concept/demos/vesper-lines/README.md) |
| **First level** · TypeScript and WebGL2 | [Play online](https://www.pwl.art/no-goblins-please/play/), or with Node.js 22 run `cd prototypes/first-level`, `npm ci`, then `npm run dev -- --open`. | [World simulation](first-level/src/sim/world.ts) · [Weapon collisions](first-level/src/sim/projectiles.ts) · [Boss, bot and controls](first-level/README.md) |
| **Monastery and storm bridge** · Godot 2.5D | With Godot 4.7.2 installed, run `godot --path prototypes/godot-2_5d`. Move with A/D, jump with Space, throw a spear with J and a torch with K. | [The original toad’s behaviour](godot-2_5d/scripts/play/toad_brain.gd) · [Project, controls and exports](godot-2_5d/README.md) |
| **Gate practice room** · C++20, SDL3 and WebAssembly | From a successful [native build](https://github.com/pwlart/no-goblins-please/actions/workflows/native.yml), download your OS or `ngp-room-web` and extract both ZIPs. Run `bin/ngp-room` (Windows: `bin/ngp-room.exe`) or open `ngp-room.html` for WebAssembly. | [Shared room simulation](../native/src/room.cpp) · [Desktop and browser build commands](../native/README.md) · [Five-minute playtest](../native/PLAYTEST.md) |
| **Kopflos** · WebGL2, 2.5D | Open `prototypes/kopflos/kopflos.html`. Press Enter to play, Space to jump and X to throw or recall the glowing skull. No server or build needed. | [Rules, level and bot](kopflos/src/sim.js) · [Renderer](kopflos/src/gl.js) · [Controls and checks](kopflos/README.md) |
| **Early playable art test** · HTML | Open `docs/concept/demos/test-scene.html` to run, jump and switch between the code-drawn and painted hero. | [Art feasibility notes and screenshots](../docs/concept/art/feasibility/README.md) |

## Make a small change

Pick one comparison you can repeat. For the gargoyle, stand still for one dive, then move when the wings spread on the next attempt. The [vector encounter tests](../docs/concept/tools/tests/vesper-toad.test.cjs) express that distinction. Run `node --test docs/concept/tools/tests/vesper-toad.test.cjs` to check it. For another prototype, follow its own linked test or build guide.

Prototypes may use different technologies. Each prototype must be playable on Windows, macOS and Linux. Give each new prototype a directory and a README, and credit its assets. The [repository rules](../AGENTS.md), [development cycle](../CONTRIBUTING.md) and [shared art guide](../docs/art-style-prompt.md) apply throughout.
