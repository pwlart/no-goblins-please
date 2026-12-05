"""Measures how visible a vertical seam in a layer is.

Usage: python tools/seam_check.py <layer.png> --x <seam_x> [--band 8]

ratio = mean column jump |col[x] - col[x-1]| over the seam band (only pixels opaque on both sides of the
jump) divided by the median of that jump over all columns of the image. Exit 0 if ratio <= 2.0.
"""
import argparse
import sys

import numpy as np
from PIL import Image

LIMIT = 2.0
FLOOR = 1e-3  # keeps a flat image (median jump 0) from dividing by zero


def column_jumps(img):
    """Mean absolute colour change (0..1) between neighbouring columns; NaN where no opaque pixel pair exists."""
    a = np.asarray(img, np.float32) / 255
    rgb, alpha = a[..., :3], a[..., 3]
    both = (alpha[:, 1:] > 0.5) & (alpha[:, :-1] > 0.5)
    diff = np.abs(rgb[:, 1:] - rgb[:, :-1]).mean(axis=2)
    n = both.sum(axis=0)
    total = (diff * both).sum(axis=0)
    return np.where(n > 0, total / np.maximum(n, 1), np.nan)  # index i: jump between column i and i+1


def ratio(img, x, band=8):
    j = column_jumps(img)
    lo = max(x - band // 2, 1)
    seam = j[lo - 1:lo - 1 + band]  # jumps into columns lo .. lo+band-1
    if np.isnan(seam).all():
        return 0.0  # no opaque pixels around the seam: nothing visible
    typical = max(float(np.nanmedian(j)), FLOOR)
    return float(np.nanmean(seam)) / typical


def main():
    p = argparse.ArgumentParser()
    p.add_argument('layer')
    p.add_argument('--x', type=int, required=True)
    p.add_argument('--band', type=int, default=8)
    args = p.parse_args()
    r = ratio(np.asarray(Image.open(args.layer).convert('RGBA')), args.x, args.band)
    print(f'ratio {r:.2f}')
    sys.exit(0 if r <= LIMIT else 1)


if __name__ == '__main__':
    main()
