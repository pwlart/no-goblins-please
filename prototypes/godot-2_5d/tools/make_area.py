"""Builds the wide layers of the joined area (monastery on the left, storm bridge on the right).

Usage:
  python tools/make_area.py templates <out_dir>   # one outpainting template per layer for the transition pieces
  python tools/make_area.py build                 # join the layers into art/area/L0..L4.png and L3_nrm.png

Per layer at distance d the area core is Wc = 1920 + 1920 * 14 / d px wide (what a camera pan of 1920 px
at the play plane needs). It is the monastery layer (cropped on the right), the transition piece
art/joint/raw/ebene-<n>-*.png (a full 1920 px wide painting) and the storm layer (cropped on the left),
joined with OVERLAP px of soft transition, plus RESERVE px of edge extension on the right.
The piece starts with the monastery columns [a-OVERLAP, a-OVERLAP+STRIP) and ends with the storm columns
[1920-c-STRIP+OVERLAP, 1920-c+OVERLAP) so that its edges follow both screens.

Removing a painted object (the stone toad on the storm tower) is done in the raw layer, so that it survives a rebuild:
art/storm/raw/ebene-4-nah.orig.png is the untouched original (find_raw skips *.orig.png), art/storm/raw/mask-toad.png the
mask, and
  LAMA_ONNX=<lama_fp32.onnx> python tools/remove_object.py art/storm/raw/ebene-4-nah.orig.png art/storm/raw/mask-toad.png       art/storm/raw/ebene-4-nah.png --key-magenta
re-creates the cleaned raw layer. Then: python tools/prep_layers.py art/storm/raw art/storm 200 and make_area.py build.
(Before this was done the build was checked to reproduce the committed art/area byte for byte.)
"""
import math
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import join_layers
import prep_layers
from prep_layers import find_raw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DISTANCES = [250.0, 70.0, 31.0, 14.0, 10.8]
PLAY_D = 14.0
SCREEN_W = 1920
PAN_PX = 1920
OVERLAP = 200
STRIP = 480
RESERVE = 200
TEMPLATE_SIZE = (1672, 941)
# Wider blend at the storm side where the layer has a textured cliff (layer index -> overlap in px); the seam
# metric of the far layer stays below the limit with it.
WIDE_END_OVERLAP = {1: 600}


def layout(d):
    """(core width Wc, monastery crop a, storm crop c) of the layer at distance d; a + 1920 + c - 2 * OVERLAP = Wc."""
    wc = math.ceil(SCREEN_W + PAN_PX * PLAY_D / d)
    rest = wc + 2 * OVERLAP - SCREEN_W
    return wc, rest // 2, rest - rest // 2


def layer_rgba(raw_dir, i):
    rgb, al = prep_layers.load_layer(find_raw(raw_dir, i))
    if i == 0:
        al = np.ones_like(al)
    return (np.dstack([rgb, al]) * 255 + 0.5).astype(np.uint8)


def piece_strips(m, s, a, c):
    """Left and right edge strips of the transition piece cut from the monastery and storm layers."""
    return m[:, a - OVERLAP:a - OVERLAP + STRIP], s[:, SCREEN_W - c - STRIP + OVERLAP:SCREEN_W - c + OVERLAP]


def flatten_on_magenta(rgba):
    f = rgba.astype(np.float32) / 255
    out = f[..., :3] * f[..., 3:] + np.array([1, 0, 1], np.float32) * (1 - f[..., 3:])
    return (out * 255 + 0.5).astype(np.uint8)


def make_templates(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for i, d in enumerate(DISTANCES):
        _, a, c = layout(d)
        m = layer_rgba(os.path.join(ROOT, 'art/monastery/raw'), i)
        s = layer_rgba(os.path.join(ROOT, 'art/storm/raw'), i)
        left, right = piece_strips(m, s, a, c)
        canvas = np.zeros((m.shape[0], SCREEN_W, 4), np.uint8)
        canvas[..., 0] = canvas[..., 2] = canvas[..., 3] = 255
        canvas[:, :STRIP] = left
        canvas[:, SCREEN_W - STRIP:] = right
        Image.fromarray(flatten_on_magenta(canvas)).resize(TEMPLATE_SIZE, Image.LANCZOS).save(
            os.path.join(out_dir, f'template-{i + 1}.png'))


def build():
    joint_raw = os.path.join(ROOT, 'art/joint/raw')
    out_dir = os.path.join(ROOT, 'art/area')
    os.makedirs(out_dir, exist_ok=True)
    for i, d in enumerate(DISTANCES):
        end = WIDE_END_OVERLAP.get(i, OVERLAP)
        wc, a, c = layout(d)
        c += end - OVERLAP  # a wider blend reaches further into the storm layer; the piece stays aligned with it
        m = layer_rgba(os.path.join(ROOT, 'art/monastery/raw'), i)
        s = layer_rgba(os.path.join(ROOT, 'art/storm/raw'), i)
        p = layer_rgba(joint_raw, i)
        wide = join_layers.join([m[:, :a], p, s[:, SCREEN_W - c:]], [OVERLAP, end])
        assert wide.shape[1] == wc, (wide.shape, wc)
        wide = np.pad(wide, ((0, 0), (0, RESERVE), (0, 0)), mode='edge')
        Image.fromarray(wide).save(os.path.join(out_dir, f'L{i}.png'))
        print(f'L{i}: {wide.shape[1]} px wide, seams at x={a - OVERLAP // 2} and x={wc - c + end // 2}')
        if i == prep_layers.NORMAL_LAYER:
            f = wide.astype(np.float32) / 255
            prep_layers.save_normal(f[..., 3], f[..., :3] @ [.2126, .7152, .0722], os.path.join(out_dir, 'L3_nrm.png'))


if __name__ == '__main__':
    if sys.argv[1:2] == ['templates'] and len(sys.argv) == 3:
        make_templates(sys.argv[2])
    elif sys.argv[1:] == ['build']:
        build()
    else:
        sys.exit(__doc__)
