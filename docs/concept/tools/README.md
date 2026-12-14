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
| `vesper-fullscreen-check.cjs [--file PAGE.html] [--game] [--screenshots DIR]` | Browser check of fullscreen at 1366x768, 1920x1080 and 2560x1080 (and two small windows): F and the button, no pause, no stuck key, Escape and P, the refused request and its window fallback, the picture after leaving; with the tools on, the builder's bar, drawer and level check around a 16:7 stage, pointer mapping with every panel open, F2 in fullscreen, and the builder story once more at 1366x768 with wide stand-in fonts (DejaVu Sans, Verdana or Arial at 112 %), so a bar that wraps on a machine with wider fonts is found here. With `--game --file` it checks the game-only page. `--screenshots DIR` saves `vesper-fullscreen.png` and `vesper-fullscreen-builder.png` at 1920x1080 (the pictures in the page's README) |
| `vesper-monster-check.cjs [--file PAGE.html] [--screenshots DIR] [--part yard\|cards]` | Two browser runs on the page's clock (no waiting in real time): the Monster yard played from the start to its bell, then the nine newest monsters (guardian, mimic, hollow, thief, ember censer, spire fiend, scarab, small scarab, Bell Warden), each placed from the palette on a fresh Monster yard, ticked until it wakes or acts, seen to catch the courier where its card says, put out the way its text says and looked at for a drawing that is not blank. `--part` runs one of the two |
| `vesper-*-check.cjs`, `vesper-web-smoke.cjs` | The other browser checks (play, spear, toad, belfry, watch, builder, height, tower, layers); each takes `--file PAGE.html` to run on a pack. The tower check plays the Bell tower from the foot to its sixth lantern with God mode off (six lanterns lit, the Bell Warden still asleep), then walks to the bell in God mode and sees that it does not ring while the Warden lives; the fight itself is the golden scenario `bell-tower-warden` |
| `tests/vesper-*.test.cjs` | Node tests: `node --test docs/concept/tools/tests/vesper-*.test.cjs` |

Tools that sit around the stage in fullscreen (`data-fs`, `data-fs-keep`, the `layout(mode)` hook, what `stop()` must clear) are described in [the page's README](../demos/vesper-lines/README.md#three-layers-the-game-the-dock-and-the-tools); the fullscreen check is the one to extend for a new tool.

Everything, in the order CI runs it:

```sh
node --test docs/concept/tools/tests/vesper-*.test.cjs
node docs/concept/tools/pack-vesper.cjs build/the-vesper-crossing.html
node docs/concept/tools/pack-vesper.cjs --game build/the-vesper-crossing-game.html
node docs/concept/tools/vesper-game-check.cjs                                              # the checkout
node docs/concept/tools/vesper-game-check.cjs --file build/the-vesper-crossing.html        # the whole pack
node docs/concept/tools/vesper-game-check.cjs --game --file build/the-vesper-crossing-game.html   # the game-only pack
node docs/concept/tools/vesper-fullscreen-check.cjs                                        # fullscreen: the checkout
node docs/concept/tools/vesper-fullscreen-check.cjs --file build/the-vesper-crossing.html  # the whole pack
node docs/concept/tools/vesper-fullscreen-check.cjs --game --file build/the-vesper-crossing-game.html   # the game-only pack
```

Tools can be switched off at run time: after a switch-off the page behaves as one that never had them, and the game check proves it.
