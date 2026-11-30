# Art sources

Raw AI images, prompts, conversion scripts and review previews for the converted game art in `../assets/`. The game build never needs anything in this folder; the converted PNGs and JSON files in `../assets/` are the outputs.

## What is where

| Path | Content |
|---|---|
| `prompts/` | One prompt file per generation request (`bg-<zone>-<layer>.txt`, `hero-<variant>.txt`, `hollow.txt`, `bellbat.txt`, `censer.txt`, `fiend.txt`, `warden-a.txt` / `-b` / `-c`, `items.txt`) |
| `raw/` | Unchanged AI images, named `<asset>-gNN.png` (NN = generation number) |
| `raw/logs/` | Codex CLI output of each generation, and the output of each conversion run (`convert-*.txt`) |
| `ref/` | Single reference images given to the image model: `held-referenz.png` (idle frame from the local sprite test), `hero-armour-idle-g02.png` (idle frame cut from generation 2, upscaled 2x nearest), `hero-armour-idle-g09.png` (idle cell of generation 9, upscaled 2x nearest; style and scale reference for every enemy, the first boss sheet and the items), `warden-and-hero-g14.png` (first idle frame of generation 14 next to the hero idle frame of generation 9 scaled to 40 % of the Warden's height; reference for the boss sheets b and c). `sprite-prompt-feasibility.txt` is the prompt of the earlier feasibility test that the hero prompts build on |
| `tools/gen.sh` | Runs one generation through the Codex CLI and copies the image into `raw/` |
| `tools/bg_convert.py` | Parallax layer converter (magenta key, pink-fringe removal, seam fix, area downsampling, shared zone palette of at most 32 colours) |
| `tools/hero_convert.py` | Hero sheet converter (component clean-up, feet baseline and body-centre anchoring, 16-colour palette, weighted-vote pixel sampling, despeckle); also writes `../assets/hero/hero.json` |
| `tools/sprite_convert.py` | Enemy, boss and item converter (same keying, palette and vote sampling as `hero_convert.py`, plus feet or body placement per animation, accent colours that keep eyes and embers, frame registration for near-static loops, cells sized to the largest frame); writes `../assets/sprites/<name>-x1.png`, `-x2.png` and `<name>.json`. The per-character settings are in its `CHARS` table |
| `tools/preview_zone.py` | 960x540 zone mock-ups |
| `tools/preview_enemies.py` | 1434x540 composite of the hero, all enemies, the boss and the items at x1 on the monastery mid layer |
| `tools/pixel_grid_check.py` | Grid check, copied unchanged from `docs/concept/tools/` |
| `previews/` | Review images only: `<zone>-<layer>-tile-x3.png` (two copies side by side, yellow tick = seam), `<zone>-mockup-x3.png` (x1 layers over a stand-in night gradient), `<zone>-mockup-hero-x3.png` (same with the hero for scale), `hero-<variant>-x1-x4.png` (all cells, x4, red line = feet row), `hero-<variant>-<anim>.gif`, `grid-check.txt`; `<name>-x1-x4.png` (enemy, boss or item sheet x4, red line = anchor row, faint vertical line = anchor column), `<name>-x2-x2.png` (the x2 sheet at x2), `<name>-<anim>.gif`, `enemies-mockup-x3.png` (scale composite) |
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
| `sprites/hollow-x1.png`, `-x2.png`, `hollow.json` | `prompts/hollow.txt` + `ref/hero-armour-idle-g09.png` | `raw/hollow-g10.png` | `python tools/sprite_convert.py hollow raw/hollow-g10.png` |
| `sprites/bellbat-x1.png`, `-x2.png`, `bellbat.json` | `prompts/bellbat.txt` + `ref/hero-armour-idle-g09.png` | `raw/bellbat-g11.png` | `python tools/sprite_convert.py bellbat raw/bellbat-g11.png` |
| `sprites/censer-x1.png`, `-x2.png`, `censer.json` | `prompts/censer.txt` + `ref/hero-armour-idle-g09.png` | `raw/censer-g12.png` | `python tools/sprite_convert.py censer raw/censer-g12.png` |
| `sprites/fiend-x1.png`, `-x2.png`, `fiend.json` | `prompts/fiend.txt` + `ref/hero-armour-idle-g09.png` | `raw/fiend-g13.png` | `python tools/sprite_convert.py fiend raw/fiend-g13.png` |
| `sprites/warden-x1.png`, `-x2.png`, `warden.json` | `prompts/warden-a.txt` + `ref/hero-armour-idle-g09.png`; `prompts/warden-b.txt` and `prompts/warden-c.txt` + `ref/warden-and-hero-g14.png` | `raw/warden-a-g14.png`, `raw/warden-b-g16.png`, `raw/warden-c-g17.png` | `python tools/sprite_convert.py warden raw/warden-a-g14.png raw/warden-b-g16.png raw/warden-c-g17.png` |
| `sprites/items-x1.png`, `-x2.png`, `items.json` | `prompts/items.txt` + `ref/hero-armour-idle-g09.png` | `raw/items-g15.png` | `python tools/sprite_convert.py items raw/items-g15.png` |

Not used in the game: `raw/hero-armour-g02.png` (superseded by g09; its idle frame is the reference of the shirt sheet).

After any conversion, refresh the mock-ups with `python tools/preview_zone.py` and `python tools/preview_enemies.py`.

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

**Enemy, boss and item sheets** (`assets/sprites/<name>-x1.png`, `-x2.png`, `<name>.json`): RGBA, alpha only 0 or 255, x2 exactly twice the x1 size and sampled from the raw image at twice the density (not upscaled). One figure per cell, every frame faces right, at most 16 colours per character (items: 24) with the hero's navy outline (20, 18, 40). The JSON follows `hero.json`: cell size and anchor per density, grid, animations (frames, fps, loop), notes; the Warden also has `weakSpot` and `throw.spawnFrame`. The anchor is the bottom centre of the simulation hitbox: walkers, the Censer, the perching Fiend and the Warden are placed by their lowest row (on `anchor.y - 1`); the Bellbat and the flying Fiend by the centre of their body (the thick part found by erosion), with the hitbox centred on it. Cells are sized to the largest frame plus 2 px, centred on the anchor column.

| Sheet | x1 cell | Anchor (x1) | Grid | Animations (frame indices) |
|---|---|---|---|---|
| `hollow` | 34x36 | 17, 34 | 6x3 | rise 0-5, walk 6-11, die 12-15 |
| `bellbat` | 28x21 | 14, 16 | 4x3 | hang 0-1, fly 4-7, die 8-10 |
| `censer` | 40x35 | 20, 33 | 5x2 | closed 0-1, opening 2-4, open 5-6, die 7-9 |
| `fiend` | 36x31 | 18, 22 | 4x4 | hover 0-3, perch 4-5, windup 6-7, dive 8-9, die 12-15 |
| `warden` | 138x118 | 69, 116 | 8x3 | idle 0-3, stagger 4-5, summon 6-7, slam-windup 8-10, slam 11-12, throw 13-15, die 16-21; weak spot x1 (5, -58), x2 (11, -114) from the anchor |
| `items` | 16x16 | 8, 16 | 4x3 | armour 0, knives 1, flask 2, sickle 3, chicken 4, candles 5, chest-closed 6, chest-open 7, grave-1 8, grave-2 9, torch 10 |

## Known conversion notes

- Armour throw release (cell 17): the spear tip is clipped by 4 px (x1) / 7 px (x2) at the right cell edge.
- Shirt crouch-throw release (cell 20): 2 px (x1) / 3 px (x2) of the cape tip clipped at the left cell edge.
- Death frames 26 and 27 are shifted sideways (x1: +1/+5 armour, +2/+9 shirt) so the lying body fits the cell; all other frames keep the anchor exactly.
- The converter drops detached pieces smaller than a quarter of the body (a flying spear, a neighbour's spear tip reaching into the cell) and logs them in `raw/logs/convert-*.txt`. Nothing was dropped from the two sheets in use; it mattered for generation 2.
- Enemies, boss and items: magenta that bled into orange or red edges (pink) gets no vote on the palette, and the edge band next to the background is outline, so no pink pixel survives (checked: no pixel with min(R, B) - G > 45 in any sheet).
- Eyes, embers and the boss core are accent colours: their votes count double, despeckle keeps them, and every accent blob of the source keeps at least one pixel (`accent rescue` in `raw/logs/convert-*.txt`).
- Near-static loops (Warden idle, Censer closed and open, Fiend perch, Bellbat hang) are registered to their first frame by the best integer source shift, so they do not shimmer from sub-pixel placement. The Warden's idle frames are true AI redraws (shift 0); about 20 % of their pixels change between frames (the hero's idle: up to 44 %).
- Death animations keep their debris (dust, shards, rubble, armour pieces) and use the first frame's horizontal position for all frames, so the pieces fall where the AI drew them.
- Items use one scale for the whole sheet: the largest object is 16 px (x1) in its longest direction, so the chests and gravestones fill their cells.
