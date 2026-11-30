"""Slice an AI sprite sheet into frames and put them on a real pixel grid.

Usage: python sprites.py SHEET OUT_STRIP OUT_PREVIEW OUT_GIF OUT_META

Expects rows of 8 run, 4 idle and 6 attack frames in 256x256 cells on a magenta
background. Magenta becomes transparent. All frames are cropped to one shared box
(so their relative positions stay intact), scaled to TARGET_H pixels high,
alpha-thresholded and reduced to one shared 16-colour palette.
Writes the frame strip for the game, a 6x preview, a run-cycle GIF and frame metadata.
"""
import sys, json
from PIL import Image
import numpy as np

src, out_strip, out_preview, out_gif, out_meta = sys.argv[1:6]
TARGET_H = 30
CELL = 256
ROWS = [8, 4, 6]

sheet = Image.open(src).convert("RGB")
a = np.asarray(sheet).astype(int)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
magenta = (np.minimum(r, b) - g) > 60
alpha = np.where(magenta, 0, 255).astype(np.uint8)
rgba = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), "RGBA")

cells = []
for row, n in enumerate(ROWS):
    for i in range(n):
        cells.append(rgba.crop((i * CELL, row * CELL, (i + 1) * CELL, (row + 1) * CELL)))

x0 = y0 = 10**9
x1 = y1 = -1
for c in cells:
    bb = c.getchannel("A").point(lambda v: 255 if v > 128 else 0).getbbox()
    if bb:
        x0, y0, x1, y1 = min(x0, bb[0]), min(y0, bb[1]), max(x1, bb[2]), max(y1, bb[3])
scale = TARGET_H / (y1 - y0)
fw = max(1, round((x1 - x0) * scale))
fh = TARGET_H
anchor_x = round((CELL / 2 - x0) * scale)

small = []
for c in cells:
    c = c.crop((x0, y0, x1, y1))
    arr = np.asarray(c).astype(float)
    al_full = arr[..., 3:4] / 255.0
    pre = Image.fromarray((arr[..., :3] * al_full).astype(np.uint8), "RGB").resize((fw, fh), Image.BOX)
    al_small = np.asarray(c.getchannel("A").resize((fw, fh), Image.BOX)).astype(float)
    rgb_arr = np.asarray(pre).astype(float) / np.maximum(al_small[..., None] / 255.0, 1e-3)
    rgb = Image.fromarray(np.clip(rgb_arr, 0, 255).astype(np.uint8), "RGB")
    al = Image.fromarray(np.where(al_small > 110, 255, 0).astype(np.uint8), "L")
    small.append((rgb, al))

strip_rgb = Image.new("RGB", (fw * len(small), fh), (40, 40, 48))
for i, (rgb, al) in enumerate(small):
    strip_rgb.paste(rgb, (i * fw, 0), al)
pal = strip_rgb.quantize(colors=16, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
strip = Image.new("RGBA", pal.size, (0, 0, 0, 0))
for i, (_, al) in enumerate(small):
    strip.paste(pal.crop((i * fw, 0, (i + 1) * fw, fh)), (i * fw, 0), al)
strip.save(out_strip)

S = 6
bg = Image.new("RGBA", (strip.width * S + 40, fh * S + 40), (20, 22, 36, 255))
bg.alpha_composite(strip.resize((strip.width * S, fh * S), Image.NEAREST), (20, 20))
bg.convert("RGB").save(out_preview)

frames = []
for i in range(8):
    f = Image.new("RGBA", (fw * S, fh * S), (20, 22, 36, 255))
    f.alpha_composite(strip.crop((i * fw, 0, (i + 1) * fw, fh)).resize((fw * S, fh * S), Image.NEAREST))
    frames.append(f.convert("RGB"))
frames[0].save(out_gif, save_all=True, append_images=frames[1:], duration=80, loop=0)

json.dump({"fw": fw, "fh": fh, "ax": anchor_x, "n": len(small)}, open(out_meta, "w"))
print(f"{len(small)} frames of {fw}x{fh} px, anchor x={anchor_x}, 16 colours")
