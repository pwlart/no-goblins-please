"""Turn a painted 'pixel look' image into real pixel art on a strict grid.

Usage: python pixelize.py SRC OUT_SMALL OUT_BIG WIDTH COLORS [SCALE] [CROP_HEIGHT]

- downsamples with area averaging to WIDTH (keeps the aspect ratio),
- optionally keeps only the top CROP_HEIGHT rows,
- reduces to COLORS colours without dithering,
- writes the small native image and a nearest-neighbour upscale (SCALE, default 4).
"""
import sys
from PIL import Image

src, out_small, out_big, width, colors = sys.argv[1:6]
scale = int(sys.argv[6]) if len(sys.argv) > 6 else 4
crop_h = int(sys.argv[7]) if len(sys.argv) > 7 else 0
width, colors = int(width), int(colors)

img = Image.open(src).convert("RGB")
h = round(img.height * width / img.width)
small = img.resize((width, h), Image.BOX)
if crop_h:
    small = small.crop((0, 0, width, crop_h))
q = small.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
q.save(out_small)
q.resize((q.width * scale, q.height * scale), Image.NEAREST).save(out_big)
print(f"{out_small}: {q.width}x{q.height}, {len(q.getcolors(1 << 16))} colours")
