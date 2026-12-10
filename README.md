# No Goblins Please

A hard side-scrolling platformer with the feel of a 1980s arcade game. The characters, levels, artwork and music are our own. The project is open source under the [MIT licence](LICENSE).

[Play in your browser](#play-the-first-level) · [Explore the 2.5D Godot prototype](#play-the-godot-prototype) · [Test the C++ port](#play-the-c-test-room)

## Play the first level

![The hooded hero faces the Bell Warden beneath its health bar.](prototypes/first-level/docs/stills/boss-fight.png)

[Play on pwl.art](https://www.pwl.art/no-goblins-please/) · [Read the project changelog](CHANGELOG.md)

Choose **Play in your browser** or **Download offline HTML** on the playtest page. Open the downloaded file in a WebGL2-capable desktop browser to play offline. Press Space to start and jump, use the arrows to move, press X to throw and K to swap weapons.

To play the version you have checked out, use Node.js 22. In `prototypes/first-level/`, run `npm ci` and then `npm run dev -- --open`. For a portable copy, run `npm run build:single` in the same directory and open `dist-single/no-goblins-please-first-level.html`. [Controls and known gaps](prototypes/first-level/README.md) · [Playtest plan and native roadmap](docs/playtest-plan.md)

## Play the Godot prototype

![The hooded hero holds a torch beside a monastery arch. A candle monster waits across a gap in the bridge.](docs/screenshots/godot-monastery.jpg)

Run from the moonlit monastery onto the storm bridge, armed with a spear and a burning torch. Godot places painted layers at different depths so the ruins move past at different speeds as the hero runs.

With Godot 4.7.2 installed, run `godot --path prototypes/godot-2_5d` from the repository root. Move with A/D, jump with Space, throw a spear with J and a torch with K. [Controls, demo and export instructions](prototypes/godot-2_5d/README.md)

## Play the C++ test room

![Three throwing knives fan out beside the ladder in the C++ practice room. The HUD shows the spear in reserve.](docs/screenshots/gate-knives.png)

The C++ playtest reaches the throwing knives on the platform above the gate ladder. Press T to start nearby, walk right to pick them up and press K to switch between knives and spear. You can [record a run locally](native/PLAYTEST-LOG.md) for feedback or debugging. The port follows the browser game. The same C++20 simulation and SDL3 renderer run on desktop and in WebAssembly. Open the offline HTML or launch the desktop executable from a [playtest build](https://github.com/pwlart/no-goblins-please/actions/workflows/native.yml). [Controls and feedback](native/PLAYTEST.md) · [Build from source](native/README.md) · [What is still missing](docs/playtest-plan.md#port-one-c20-slice-at-a-time)

## From the concept sketchbook

![A small armoured hero stands beside a chest in the moonlit monastery art test.](docs/concept/art/feasibility/still-2-monastery-ai-sprite-hero.png)

This early [playable art test](docs/concept/demos/test-scene.html) lets you switch the lighting and swap the hero sprite. Open the HTML from a local checkout. For new artwork, use the [art style and animation guide](docs/art-style-prompt.md).

### The Vesper Crossing

[![The courier jumps towards the candle patrol on the near causeway. Small rats cross the recessed gallery behind them.](docs/screenshots/vesper-play.png)](docs/concept/demos/vesper-lines/README.md#play-the-crossing)

[Play the crossing](docs/concept/demos/vesper-lines/index.html#play) from a checkout. Jump the gaps, light the checkpoint and ring the evening bell. Beside the lantern, embed a spear in the masonry and use it to reach the [pilgrim’s badge](docs/concept/demos/vesper-lines/README.md#try-the-optional-spear-niche). The [frame meter](docs/concept/demos/vesper-lines/README.md#read-the-frame-meter) shows how the game runs on your display. A two-hit candle patrols the walkable stone. Rats scurry along a fenced ledge in the background. Adjust their density under **Scene settings**. The [Causeway run](docs/concept/demos/vesper-lines/index.html#action) and [Evening greeting](docs/concept/demos/vesper-lines/index.html#greeting) remain available as films. Each [study build](https://github.com/pwlart/no-goblins-please/actions/workflows/vesper-lines.yml) includes all three modes in one offline HTML file, an MP4 with stereo sound and the [MAM effects library](audio/vesper/README.md). [Controls, drawing rules and export instructions](docs/concept/demos/vesper-lines/README.md)

## Look around

| What | Where |
|---|---|
| Concept gallery with playable demos | Open [docs/index.html](docs/index.html) in a browser from your local checkout. |
| Goals, style and open questions | [docs/concept/](docs/concept/README.md) |
| Community design draft | [docs/game-design-draft.md](docs/game-design-draft.md) |
| Game audio with MAM | [audio/README.md](audio/README.md) |

## Contributing

Read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md) before you change anything. The same rules apply to people and to coding agents.
