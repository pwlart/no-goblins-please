#!/bin/sh
# Rebuilds art/hero/hero_sheet.png and hero_frames.json from the raw Codex sheets in art/hero/raw/.
# Run from the project directory. Per-animation heights keep the figure the same size across sheets.
set -e
P="python tools/prep_sheet.py"
O="--out-png art/hero/hero_sheet.png --out-json art/hero/hero_frames.json"
R=art/hero/raw
rm -f art/hero/hero_sheet.png art/hero/hero_frames.json
$P $R/stand.png --grid 2x2 --frames 4 --anim stand --height 180 --ref-frame 0 --fps 5 $O
$P $R/run.png --grid 4x2 --frames 8 --anim run --height 172 --auto-fps 330 $O --append
$P $R/jump.png --grid 2x2 --frames 4 --anim jump --height 180 --ref-frame 2 $O --append
$P $R/throw_spear.png --grid 2x2 --frames 4 --anim throw_spear --height 180 --ref-frame 2 --fps 10 $O --append
$P $R/throw_torch.png --grid 2x2 --frames 4 --anim throw_torch --height 180 --ref-frame 3 --fps 10 $O --append
$P $R/hurt.png --grid 2x1 --frames 2 --anim hurt --height 165 --ref-frame 1 --fps 6 $O --append
$P $R/dead.png --grid 2x2 --frames 4 --anim dead --height 180 --ref-frame 0 --fps 6 --anchor-box $O --append
