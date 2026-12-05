"""Turns a painted flame sheet on black into a game sprite sheet.

Usage: python tools/prep_flame.py <raw.png> <out.png> [cols rows]

The raw sheet is a cols x rows grid (default 4 x 2) of flames on pure black. Black becomes alpha
(alpha = max(R,G,B), colour = RGB / alpha), every frame is shifted so its base sits at the same
spot, and the frames are written side by side as one row (8 columns for hframes = 8).
"""
import sys

import numpy as np
from PIL import Image

ALPHA_MIN = 0.15      # pixels above this alpha count as flame when finding the base
BASE_SHARE = 0.10     # the lowest 10 % of the flame height define the base
BASE_ROW = 0.85       # the base bottom is placed at 85 % of the cell height


def black_to_alpha(rgb):
    """RGB uint8 on black -> straight RGBA uint8."""
    c = rgb.astype(np.float64)
    alpha = c.max(axis=-1)
    colour = np.where(alpha[..., None] > 0, c / np.maximum(alpha[..., None], 1e-9) * 255, 0)
    return np.dstack([np.round(colour), alpha]).astype(np.uint8)


def cut_grid(img, cols, rows):
    h, w = img.shape[0] // rows, img.shape[1] // cols
    return [img[r * h:(r + 1) * h, c * w:(c + 1) * w] for r in range(rows) for c in range(cols)]


def base_centroid(frame):
    """(x, bottom row) of the flame base: alpha-weighted x of the lowest 10 % of the flame, and its lowest row."""
    a = frame[..., 3].astype(np.float64) / 255
    rows = np.where((a > ALPHA_MIN).any(axis=1))[0]
    if len(rows) == 0:
        return frame.shape[1] / 2, frame.shape[0] / 2
    bottom, top = rows.max(), rows.min()
    y0 = int(bottom - max(1, (bottom - top + 1) * BASE_SHARE))
    band = a[y0:bottom + 1]
    x = (band.sum(axis=0) * np.arange(a.shape[1])).sum() / max(band.sum(), 1e-9)
    return float(x), float(bottom)


def shift(frame, dx, dy):
    out = np.zeros_like(frame)
    h, w = frame.shape[:2]
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = frame[ys, xs]
    return out


def align(frames):
    h, w = frames[0].shape[:2]
    tx, ty = (w - 1) / 2, int(h * BASE_ROW)
    out = []
    for f in frames:
        x, y = base_centroid(f)
        out.append(shift(f, int(round(tx - x)), int(round(ty - y))))
    return out


def make_sheet(rgb, cols=4, rows=2):
    return np.concatenate(align(cut_grid(black_to_alpha(rgb), cols, rows)), axis=1)


def main(argv):
    cols, rows = (int(argv[3]), int(argv[4])) if len(argv) > 4 else (4, 2)
    rgb = np.asarray(Image.open(argv[1]).convert('RGB'))
    Image.fromarray(make_sheet(rgb, cols, rows)).save(argv[2])


if __name__ == '__main__':
    main(sys.argv)
