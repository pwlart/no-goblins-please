"""Compares stills with the concept art in CIE Lab (dE per region, brightness, colour).

Usage: python tools/score.py --concept <image> [--darken <f>] <stills...>
--darken multiplies the linear RGB brightness of the concept art before comparing.
"""
import argparse

import numpy as np
from PIL import Image

W, H = 1920, 1080
REGIONS = {'himmel': (0, 330), 'mitte': (330, 650), 'steg': (650, 1080), 'gesamt': (0, 1080)}
LUMA = [.2126, .7152, .0722]
DARKEN_DEFAULT = 0.928  # blind-comparison target: lumMean(exposure 0.75 still) / lumMean(concept); use via --darken


def load(path):
    return np.asarray(Image.open(path).convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.float64) / 255


def to_linear(a):
    return np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)


def to_srgb(a):
    return np.where(a > 0.0031308, 1.055 * np.power(np.maximum(a, 0), 1 / 2.4) - 0.055, a * 12.92)


def load_concept(path, darken=1.0):
    a = load(path)
    return a if darken == 1.0 else np.clip(to_srgb(to_linear(a) * darken), 0, 1)


def lab(a):
    a = to_linear(a)
    m = np.array([[.4124, .3576, .1805], [.2126, .7152, .0722], [.0193, .1192, .9505]])
    x = a @ m.T / np.array([.95047, 1, 1.08883])
    f = np.where(x > 0.008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def stats(path, ref):
    a = load(path)
    diff = lab(a) - lab(ref)
    lum = a @ LUMA
    r = {'lumMean': lum.mean(), 'lumStd': lum.std(), 'RGB': a.reshape(-1, 3).mean(0)}
    for k, (y0, y1) in REGIONS.items():
        r['dE_' + k] = np.sqrt((diff[y0:y1] ** 2).sum(-1)).mean()
    r['MAE_rgb'] = np.abs(a - ref).mean()
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--concept', required=True)
    ap.add_argument('--darken', type=float, default=1.0)
    ap.add_argument('stills', nargs='+')
    args = ap.parse_args()
    ref = load_concept(args.concept, args.darken)
    lr = ref @ LUMA
    print('%-34s lumM  lumS   R     G     B   dE_himm dE_mitte dE_steg dE_ges MAE' % 'file')
    print('%-34s %.3f %.3f %.3f %.3f %.3f' % ('CONCEPT', lr.mean(), lr.std(), *ref.reshape(-1, 3).mean(0)))
    for p in args.stills:
        r = stats(p, ref)
        print('%-34s %.3f %.3f %.3f %.3f %.3f  %6.2f %6.2f %6.2f %6.2f %.4f' % (
            p[-34:], r['lumMean'], r['lumStd'], *r['RGB'],
            r['dE_himmel'], r['dE_mitte'], r['dE_steg'], r['dE_gesamt'], r['MAE_rgb']))


if __name__ == '__main__':
    main()
