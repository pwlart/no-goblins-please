"""Joins layer images left to right with a soft transition.

Usage: python tools/join_layers.py <left.png> <piece.png> <right.png> --overlap <px> --out <png>

Neighbours overlap by <px> columns; inside the overlap the alpha of the left image fades out and the
right one fades in linearly. Width = sum of widths - overlap * (images - 1).
"""
import argparse

import numpy as np
from PIL import Image


def blend_pair(a, b, overlap):
    """a, b: uint8 RGBA arrays of equal height."""
    if a.shape[0] != b.shape[0]:
        raise ValueError('images must have the same height')
    w = (np.arange(overlap, dtype=np.float32) + 0.5) / overlap
    fa, fb = a.astype(np.float32) / 255, b.astype(np.float32) / 255
    ta, tb = fa[:, -overlap:], fb[:, :overlap]
    wa = (1 - w)[None, :] * ta[..., 3]
    wb = w[None, :] * tb[..., 3]
    alpha = wa + wb
    rgb = (ta[..., :3] * wa[..., None] + tb[..., :3] * wb[..., None]) / np.maximum(alpha, 1e-6)[..., None]
    mid = np.dstack([rgb, alpha])
    out = np.concatenate([fa[:, :-overlap], mid, fb[:, overlap:]], axis=1)
    return np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8)


def join(images, overlap):
    """overlap: one int for all joins or one int per join (len(images) - 1)."""
    overlaps = [overlap] * (len(images) - 1) if isinstance(overlap, int) else list(overlap)
    out = images[0]
    for img, o in zip(images[1:], overlaps):
        out = blend_pair(out, img, o)
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument('images', nargs=3)
    p.add_argument('--overlap', type=int, required=True)
    p.add_argument('--out', required=True)
    args = p.parse_args()
    imgs = [np.asarray(Image.open(f).convert('RGBA')) for f in args.images]
    Image.fromarray(join(imgs, args.overlap)).save(args.out)


if __name__ == '__main__':
    main()
