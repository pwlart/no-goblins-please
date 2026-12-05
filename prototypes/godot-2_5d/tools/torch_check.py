"""Checks a lit torch render against its unlit twin: no white ball, a warm light pool.

Usage: python tools/torch_check.py <lit.png> <unlit.png> --flame x0,y0,x1,y1 --pool x0,y0,x1,y1 [--ref-delta d]
Prints clip_share (share of flame-box pixels with min(R,G,B) > 0.95), pool_delta (mean luma gain in the
pool box) and pool_hue (HSV hue in degrees of the mean gain). Exit 0 only if
clip_share <= 0.05, 20 <= pool_hue <= 50 and, with --ref-delta, pool_delta >= 0.6 * ref-delta.
"""
import argparse
import colorsys
import sys

import numpy as np
from PIL import Image

LUMA = np.array([.2126, .7152, .0722])
MAX_CLIP, HUE_RANGE, DELTA_FACTOR = 0.05, (20.0, 50.0), 0.6


def load(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(np.float64) / 255


def crop(a, box):
    x0, y0, x1, y1 = box
    return a[y0:y1, x0:x1]


def measure(lit_path, unlit_path, flame, pool, ref_delta=None):
    lit, unlit = load(lit_path), load(unlit_path)
    clip_share = float((crop(lit, flame).min(axis=-1) > 0.95).mean())
    gain = (crop(lit, pool) - crop(unlit, pool)).reshape(-1, 3).mean(0)
    pool_delta = float(gain @ LUMA)
    pool_hue = colorsys.rgb_to_hsv(*np.clip(gain, 0, 1))[0] * 360 if gain.max() > 0 else 0.0
    passed = clip_share <= MAX_CLIP and HUE_RANGE[0] <= pool_hue <= HUE_RANGE[1]
    if ref_delta is not None:
        passed = passed and pool_delta >= DELTA_FACTOR * ref_delta
    return {'clip_share': clip_share, 'pool_delta': pool_delta, 'pool_hue': float(pool_hue), 'passed': passed}


def box(text):
    v = tuple(int(x) for x in text.split(','))
    if len(v) != 4:
        raise argparse.ArgumentTypeError('expected x0,y0,x1,y1')
    return v


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('lit')
    ap.add_argument('unlit')
    ap.add_argument('--flame', type=box, required=True)
    ap.add_argument('--pool', type=box, required=True)
    ap.add_argument('--ref-delta', type=float)
    args = ap.parse_args(argv)
    r = measure(args.lit, args.unlit, args.flame, args.pool, args.ref_delta)
    print('clip_share %.4f' % r['clip_share'])
    print('pool_delta %.4f' % r['pool_delta'])
    print('pool_hue %.1f' % r['pool_hue'])
    print('PASS' if r['passed'] else 'FAIL')
    return 0 if r['passed'] else 1


if __name__ == '__main__':
    sys.exit(main())
