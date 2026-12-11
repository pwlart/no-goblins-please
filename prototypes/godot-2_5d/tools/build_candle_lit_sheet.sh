#!/bin/sh
# Builds art/enemies/candle_lit_sheet.png, candle_lit_glow.png and candle_lit_frames.json: the candle monster walking
# with a lit wick, from two raw passes in art/enemies/raw/ (see docs/art-style-prompt.md, "Pass A" and "Pass B").
# Pass A is the body on magenta (flame core only, no glow), pass B the flame and cross glow on black, same 3 x 2 grid.
# Height 170 equals the existing candle walk in candle_sheet.png. Run from the project directory.
set -e
R=art/enemies/raw
rm -f art/enemies/candle_lit_sheet.png art/enemies/candle_lit_glow.png art/enemies/candle_lit_frames.json
python tools/prep_sheet.py $R/candle_lit_a_try2.png --grid 3x2 --frames 6 --anim walk --height 170 --fps 8 \
  --out-png art/enemies/candle_lit_sheet.png --out-json art/enemies/candle_lit_frames.json \
  --glow $R/candle_lit_a2_glow_try1.png --out-glow art/enemies/candle_lit_glow.png
