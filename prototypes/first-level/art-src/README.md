# Art sources

Raw AI images, prompts, conversion scripts and review previews for the converted game art in `../assets/`. The game build never needs anything in this folder; the converted PNGs and `hero.json` in `../assets/` are the outputs.

## What is where

| Path | Content |
|---|---|
| `prompts/` | One prompt file per generation request (`bg-<zone>-<layer>.txt`, `hero-<variant>.txt`) |
| `raw/` | Unchanged AI images, named `<asset>-gNN.png` (NN = generation number) |
| `raw/logs/` | Codex CLI output of each generation, and the output of each conversion run (`convert-*.txt`) |
| `ref/` | Single reference frames given to the image model: `held-referenz.png` (idle frame from the local sprite test), `hero-armour-idle-g02.png` (idle frame cut from generation 2, upscaled 2x nearest). `sprite-prompt-feasibility.txt` is the prompt of the earlier feasibility test that the hero prompts build on |
| `tools/gen.sh` | Runs one generation through the Codex CLI and copies the image into `raw/` |
| `tools/bg_convert.py` | Parallax layer converter (magenta key, pink-fringe removal, seam fix, area downsampling, shared zone palette of at most 32 colours) |
| `tools/hero_convert.py` | Hero sheet converter (component clean-up, feet baseline and body-centre anchoring, 16-colour palette, weighted-vote pixel sampling, despeckle); also writes `../assets/hero/hero.json` |
| `tools/preview_zone.py` | 960x540 zone mock-ups |
| `tools/pixel_grid_check.py` | Grid check, copied unchanged from `docs/concept/tools/` |
| `previews/` | Review images only: `<zone>-<layer>-tile-x3.png` (two copies side by side, yellow tick = seam), `<zone>-mockup-x3.png` (x1 layers over a stand-in night gradient), `<zone>-mockup-hero-x3.png` (same with the hero for scale), `hero-<variant>-x1-x4.png` (all cells, x4, red line = feet row), `hero-<variant>-<anim>.gif`, `grid-check.txt` |
| `generations.md` | Log of every image generation with verdict |

`bg_convert.py` and `hero_convert.py` are adapted from `docs/concept/tools/pixelize.py` and `sprites.py` and from `pixelize_sheet.py` / `build_strip.py` of the local sprite toolkit (`no-goblins-please.local/docs/konzeptbilder/realistisch/sprite-werkzeug/`).

## AI-generated assets (for ASSETS.md)

Every file below is converted from an AI image. Source: OpenAI image generation via the Codex CLI 0.160.1 (`codex exec --enable image_generation`) with the owner's ChatGPT login, generated 2026-11-30, converted with the scripts in `tools/`.

| Asset (`../assets/`) | Prompt | Raw image | Conversion command (run in `art-src/`) |
|---|---|---|---|
| `bg/monastery-far-x1.png`, `-x2.png` | `prompts/bg-monastery-far.txt` | `raw/bg-monastery-far-g01.png` | `python tools/bg_convert.py monastery raw/bg-monastery-far-g01.png raw/bg-monastery-mid-g03.png raw/bg-monastery-near-g05.png` |
| `bg/monastery-mid-x1.png`, `-x2.png` | `prompts/bg-monastery-mid.txt` | `raw/bg-monastery-mid-g03.png` | same command |
| `bg/monastery-near-x1.png`, `-x2.png` | `prompts/bg-monastery-near.txt` | `raw/bg-monastery-near-g05.png` | same command |
| `bg/storm-far-x1.png`, `-x2.png` | `prompts/bg-storm-far.txt` | `raw/bg-storm-far-g04.png` | `python tools/bg_convert.py storm raw/bg-storm-far-g04.png raw/bg-storm-mid-g06.png raw/bg-storm-near-g07.png --cut mid=194:1980` |
| `bg/storm-mid-x1.png`, `-x2.png` | `prompts/bg-storm-mid.txt` | `raw/bg-storm-mid-g06.png` | same command |
| `bg/storm-near-x1.png`, `-x2.png` | `prompts/bg-storm-near.txt` | `raw/bg-storm-near-g07.png` | same command |
| `hero/hero-armour-x1.png`, `-x2.png` | `prompts/hero-armour-v2.txt` + `ref/held-referenz.png` | `raw/hero-armour-g09.png` | `python tools/hero_convert.py raw/hero-armour-g09.png armour` |
| `hero/hero-shirt-x1.png`, `-x2.png` | `prompts/hero-shirt.txt` + `ref/hero-armour-idle-g02.png` | `raw/hero-shirt-g08.png` | `python tools/hero_convert.py raw/hero-shirt-g08.png shirt` |
| `hero/hero.json` | – | – | written by `hero_convert.py` (identical for both variants) |

Not used in the game: `raw/hero-armour-g02.png` (superseded by g09; its idle frame is the reference of the shirt sheet).

After any conversion, refresh the mock-ups with `python tools/preview_zone.py`.

## Formats

**Parallax layers** (`assets/bg/<zone>-<layer>-x1.png` and `-x2.png`): RGBA, height 180 (x1) and 360 (x2), x2 exactly twice the x1 width, alpha only 0 or 255. Magenta sky is alpha 0; no sky, moon, clouds or glow in the layers. Each layer tiles left-right. One palette per zone (31 colours: 32 minus one dropped violet entry), shared by all three layers and both densities. Widths (x1): monastery far 484, mid 478, near 486; storm far 480, mid 444, near 490.

**Hero sheets** (`assets/hero/hero-<variant>-x1.png` 384x192, `-x2.png` 768x384): 8 columns x 4 rows of 48x48 (x1) or 96x96 (x2) cells. The hero is 40 px (x1) or 80 px (x2) tall standing, faces right, 16 colours per variant with a dark navy outline. In every cell the lowest sole pixel sits on row 45 (x1) / 91 (x2), and the body centre on the anchor column. Layout and animations are in `hero.json`:

| Row | Cells |
|---|---|
| 1 | 0-7 run |
| 2 | 8-11 idle, 12 jump-up, 13 jump-down, 14 crouch, 15 hurt |
| 3 | 16-18 throw (wind-up, release with spear in hand, follow-through with empty hand), 19-20 crouch-throw (wind-up, release with empty hand), 21-22 climb (back view), 23 empty |
| 4 | 24-27 death, 28-31 empty |

`spawnFrame` in `hero.json` says at which frame of a throw animation the game spawns the spear projectile (the sheets never draw a flying spear).

## Known conversion notes

- Armour throw release (cell 17): the spear tip is clipped by 4 px (x1) / 7 px (x2) at the right cell edge.
- Shirt crouch-throw release (cell 20): 2 px (x1) / 3 px (x2) of the cape tip clipped at the left cell edge.
- Death frames 26 and 27 are shifted sideways (x1: +1/+5 armour, +2/+9 shirt) so the lying body fits the cell; all other frames keep the anchor exactly.
- The converter drops detached pieces smaller than a quarter of the body (a flying spear, a neighbour's spear tip reaching into the cell) and logs them in `raw/logs/convert-*.txt`. Nothing was dropped from the two sheets in use; it mattered for generation 2.
