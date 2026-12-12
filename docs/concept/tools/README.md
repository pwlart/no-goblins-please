# Concept tools

Small Python scripts from the [feasibility test](../art/feasibility/README.md). They need Python 3 with Pillow and NumPy.

| Script | What it does |
|---|---|
| `pixelize.py` | Converts an AI image with a pixel look into real pixel art: area downsampling, fixed palette without dithering and a nearest-neighbour preview |
| `sprites.py` | Slices an AI sprite sheet into frames, removes the magenta background and converts all frames to one shared pixel grid and palette |
| `pixel_grid_check.py` | Measures whether an image sits on a real pixel grid |

Example:

```sh
python pixelize.py ../art/chatgpt-concepts/05-storm-bridge.jpg storm-320.png storm-320-x4.png 320 32
python pixel_grid_check.py storm-320-x4.png
```

These scripts are throwaway tools for the concept phase, not part of the game build.

## The Vesper Crossing tools

The scripts named `*vesper*.cjs` and the tests in `tests/` belong to the [Vesper Crossing page](../demos/vesper-lines/README.md). They need Node 22 and, for the browser checks, `npm ci` in `prototypes/first-level` (Playwright and Chromium). The page has three layers (the game, the dock, the development tools; see [the page's README](../demos/vesper-lines/README.md#three-layers-the-game-the-dock-and-the-tools)). Two files tie these scripts to that line:

- `vesper-tool-list.cjs` is the one list of tool scripts and tool globals. The boundary test and the pack script both read it: add a new tool there.
- `vesper-dev-helper.cjs` is how a browser check switches the tools on (it sets the stored choice before the page loads and waits for the state).

| Script | What it does |
|---|---|
| `pack-vesper.cjs OUT.html` | Packs the whole page into one offline file: the game scripts inline, the tool scripts inline but inert (`type="text/plain" data-dev`), both scores |
| `pack-vesper.cjs --game OUT.html` | Packs the game alone: cuts every `<!--dev-->` block, every tool script and the switch; one score. Fails if a tool script name, a tool global, a `data-dev` element or a marker is left |
| `vesper-game-check.cjs [--file PAGE.html] [--game]` | Browser check of the line itself: tools off on a first visit, the four game scenes, the crossing replayed to its first lantern, then the switch, F2, a clean off, three on/off cycles, the stored choice, failed loads. With `--game --file` it plays the game-only page instead: no switch, F2 and the old tool links do nothing, no console error |
| `vesper-*-check.cjs`, `vesper-web-smoke.cjs` | The other browser checks (play, spear, toad, belfry, watch, builder, height, monster, tower, layers); each takes `--file PAGE.html` to run on a pack |
| `tests/vesper-*.test.cjs` | Node tests: `node --test docs/concept/tools/tests/vesper-*.test.cjs` |

Everything, in the order CI runs it:

```sh
node --test docs/concept/tools/tests/vesper-*.test.cjs
node docs/concept/tools/pack-vesper.cjs build/the-vesper-crossing.html
node docs/concept/tools/pack-vesper.cjs --game build/the-vesper-crossing-game.html
node docs/concept/tools/vesper-game-check.cjs                                              # the checkout
node docs/concept/tools/vesper-game-check.cjs --file build/the-vesper-crossing.html        # the whole pack
node docs/concept/tools/vesper-game-check.cjs --game --file build/the-vesper-crossing-game.html   # the game-only pack
```

Tools can be switched off at run time: after a switch-off the page behaves as one that never had them, and the game check proves it.
