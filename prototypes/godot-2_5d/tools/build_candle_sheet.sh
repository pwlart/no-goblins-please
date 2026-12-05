#!/bin/sh
# Rebuilds art/enemies/candle_sheet.png and candle_frames.json from the raw Codex sheets in art/enemies/raw/.
# Run from the project directory. walk2.png is a 3 x 2 grid (6 frames); hurt_burn_dead.png is a 4 x 2 grid (8 frames).
# The two raw sheets differ in scale, so the heights below are chosen from the measured silhouettes: hurt, burn and the
# first dead frame share one scale (0.468 per raw px), the walk sheet has its own (0.386), so the body has the same size
# in every animation (the monster faces left in the sheet).
set -e
P="python tools/prep_sheet.py"
O="--out-png art/enemies/candle_sheet.png --out-json art/enemies/candle_frames.json"
R=art/enemies/raw
rm -f art/enemies/candle_sheet.png art/enemies/candle_frames.json
$P $R/walk2.png --grid 3x2 --frames 6 --anim walk --height 170 --fps 8 $O
$P $R/hurt_burn_dead.png --grid 4x2 --frames 1 --skip 0 --anim hurt --height 170 --ref-frame 0 --fps 1 $O --append
$P $R/hurt_burn_dead.png --grid 4x2 --frames 4 --skip 1 --anim burn --height 170 --ref-frame 0 --fps 8 $O --append
$P $R/hurt_burn_dead.png --grid 4x2 --frames 3 --skip 5 --anim dead --height 124 --ref-frame 0 --anchor-box --fps 5 $O --append
