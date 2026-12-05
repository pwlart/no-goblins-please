#!/bin/sh
# Rebuilds art/enemies/toad_sheet.png and toad_frames.json from the raw Codex sheets in art/enemies/raw/.
# Run from the project directory. The raw sheets are 3 x 2 grids; --skip picks the animation inside a grid.
# Heights are chosen so that the body has the same size in every animation (the toad faces left in the sheet).
set -e
P="python tools/prep_sheet.py"
O="--out-png art/enemies/toad_sheet.png --out-json art/enemies/toad_frames.json"
R=art/enemies/raw
rm -f art/enemies/toad_sheet.png art/enemies/toad_frames.json
$P $R/statue_wake_hurt.png --grid 3x2 --frames 1 --skip 0 --anim statue --height 140 --ref-frame 0 --fps 1 $O
$P $R/statue_wake_hurt.png --grid 3x2 --frames 4 --skip 1 --anim wake --height 140 --ref-frame 0 --fps 5 $O --append
$P $R/fly.png --grid 3x2 --frames 6 --anim fly --height 150 --fps 10 $O --append
$P $R/dive_dead.png --grid 3x2 --frames 2 --skip 0 --anim dive --height 170 --fps 8 --anchor-box $O --append
$P $R/statue_wake_hurt.png --grid 3x2 --frames 1 --skip 5 --anim hurt --height 150 --ref-frame 0 --fps 1 $O --append
$P $R/dive_dead.png --grid 3x2 --frames 3 --skip 2 --anim dead --height 160 --fps 6 --anchor-box $O --append
