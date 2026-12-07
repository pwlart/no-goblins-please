#!/bin/sh
# Builds art/enemies/wisp_sheet.png, wisp_glow.png and wisp_frames.json: the wisp lantern floating (animation "float"),
# from two raw passes in art/enemies/raw/ (see docs/art-style-prompt.md, "Pass A" and "Pass B").
# Pass A is the body on magenta (flame core only, no glow), pass B the ghost-flame glow on black, same 3 x 2 grid.
# Height 110 is the "new small monster" class (hero 180). Run from the project directory.
set -e
R=art/enemies/raw
rm -f art/enemies/wisp_sheet.png art/enemies/wisp_glow.png art/enemies/wisp_frames.json
python tools/prep_sheet.py $R/wisp_a_try1.png --grid 3x2 --frames 6 --anim float --height 110 --fps 8 --keep-y \
  --out-png art/enemies/wisp_sheet.png --out-json art/enemies/wisp_frames.json \
  --glow $R/wisp_glow_try1.png --out-glow art/enemies/wisp_glow.png
