"""Turns the raw painted layers into game textures.

Usage: python tools/prep_layers.py <raw_dir> <out_dir> <extra_px>

Reads <raw_dir>/ebene-<n>-*.png (RGBA, or opaque RGB with a pure #FF00FF background that is keyed here), writes L0..L4.png (1920 + extra_px
wide, 1080 high) and L3_nrm.png into <out_dir>.
Layers are extended to the right with their last column; Task 4 replaces that by real width.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

NAMES = ['1-himmel', '2-ruinen', '3-mitte', '4-nah', '5-vorne']
NORMAL_LAYER = 3
OUT_W, OUT_H = 1920, 1080


def gauss_blur(a, r):
    k = int(r * 3) + 1
    x = np.arange(-k, k + 1)
    g = np.exp(-x * x / (2 * r * r))
    g /= g.sum()
    extra = ((0, 0),) * (a.ndim - 2)
    p = np.pad(a, ((0, 0), (k, k)) + extra, mode='edge')
    o = sum(g[i] * p[:, i:i + a.shape[1]] for i in range(2 * k + 1))
    p = np.pad(o, ((k, k), (0, 0)) + extra, mode='edge')
    return sum(g[i] * p[i:i + a.shape[0]] for i in range(2 * k + 1))


def sobel(h):
    p = np.pad(h, 1, mode='edge')
    gx = (p[:-2, 2:] + 2 * p[1:-1, 2:] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[1:-1, :-2] + p[2:, :-2])
    gy = (p[2:, :-2] + 2 * p[2:, 1:-1] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[:-2, 1:-1] + p[:-2, 2:])
    return gx / 8, gy / 8


def clean(a):
    """Removes the magenta key spill from the rim and softens the alpha edge."""
    rgb = a[..., :3].astype(np.float32) / 255
    al = a[..., 3]
    if (al == 255).all():
        return rgb, np.ones(al.shape, np.float32)
    img = Image.fromarray(al)
    inner = np.asarray(img.filter(ImageFilter.MinFilter(5))) > 127
    band = (al > 0) & ~inner
    spill = np.clip(np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1], 0, 1)
    rgb2 = rgb.copy()
    rgb2[..., 0] -= spill * band
    rgb2[..., 2] -= spill * band
    m = inner.astype(np.float32)
    num = gauss_blur(rgb2 * m[..., None], 3.0)
    den = gauss_blur(m, 3.0)[..., None]
    fill = num / np.maximum(den, 1e-4)
    use = (band | ((al > 127) & (den[..., 0] < 0.9) & ~inner)) & (den[..., 0] > 0.02)
    rgb3 = np.where(use[..., None], 0.35 * rgb2 + 0.65 * fill, rgb2)
    eroded = np.asarray(img.filter(ImageFilter.MinFilter(3))).astype(np.float32) / 255
    return rgb3, np.clip(gauss_blur(eroded, 0.9), 0, 1)


def upscale(rgb, al):
    """Premultiplied Lanczos resize to 1920x1080."""
    pm = np.dstack([rgb * al[..., None], al])
    ims = [Image.fromarray(pm[..., i]).resize((OUT_W, OUT_H), Image.LANCZOS) for i in range(4)]
    o = np.dstack([np.asarray(i) for i in ims]).astype(np.float32)
    al2 = np.clip(o[..., 3], 0, 1)
    c = o[..., :3] / np.maximum(al2[..., None], 1e-4)
    return np.clip(c, 0, 1), al2


def save_normal(alpha, lum, path):
    h = gauss_blur(alpha, 5.0) * 30 + (gauss_blur(lum, 1.6) - gauss_blur(lum, 6.0)) * 14
    gx, gy = sobel(h)
    n = np.dstack([-gx, gy, np.ones_like(h)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)).save(path)


def key_magenta(rgb):
    """Opaque RGB with a #FF00FF background -> RGBA; anti-aliased rim pixels get partial alpha."""
    f = rgb.astype(np.float32) / 255
    spill = np.clip(np.minimum(f[..., 0], f[..., 2]) - f[..., 1], 0, 1)
    alpha = 1 - np.clip((spill - 0.2) / 0.6, 0, 1)
    return np.dstack([rgb, np.round(alpha * 255).astype(np.uint8)])


def find_raw(raw_dir, i):
    for f in sorted(os.listdir(raw_dir)):
        if f.startswith(f'ebene-{i + 1}-') and f.endswith('.png') and not f.endswith('.orig.png'):  # .orig.png: untouched originals
            return os.path.join(raw_dir, f)
    raise FileNotFoundError(f'no ebene-{i + 1}-*.png in {raw_dir}')


def load_layer(path):
    """Raw painted layer (RGBA, or RGB on #FF00FF) -> cleaned 1920x1080 colour (0..1) and alpha."""
    with Image.open(path) as im:
        a = np.asarray(im.convert('RGBA'))
        if im.mode == 'RGB':
            a = key_magenta(a[..., :3])
    return upscale(*clean(a))


def prep(raw_dir, out_dir, extra_px):
    os.makedirs(out_dir, exist_ok=True)
    for i in range(len(NAMES)):
        rgb, al = load_layer(find_raw(raw_dir, i))
        rgb = np.pad(rgb, ((0, 0), (0, extra_px), (0, 0)), mode='edge')
        al = np.pad(al, ((0, 0), (0, extra_px)), mode='edge')
        Image.fromarray((np.dstack([rgb, al]) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out_dir, f'L{i}.png'))
        if i == NORMAL_LAYER:
            save_normal(al, rgb @ [.2126, .7152, .0722], os.path.join(out_dir, 'L3_nrm.png'))


if __name__ == '__main__':
    prep(sys.argv[1], sys.argv[2], int(sys.argv[3]))
