"""Convert AI parallax layers (magenta = sky/empty) into true pixel-grid game layers.

Usage:
  python tools/bg_convert.py <zone> <far.png> <mid.png> <near.png> [--seam FRAC] [--search FRAC] [--win N] [--cut layer=xa:xb] [--colors N]

Run from art-src/. Writes ../assets/bg/<zone>-<layer>-x1.png (height 180) and -x2.png
(height 360), RGBA, magenta keyed to alpha 0, one shared N-colour palette per zone
(default 32), no dithering. Also writes review previews to previews/.

Steps per layer:
 1. key: pure and near-magenta becomes transparent (hue test, generous);
 2. spill: pink fringe (red and blue both well above green) is pulled back to the
    cold palette, strong fringe is keyed;
 3. seam: find two columns near the ends (within SEARCH of the width) whose
    surroundings match best, or take them from --cut; keep the span between them
    and cross-fade the content after the right column into the first SEAM of the
    span, so the layer tiles left-right;
 4. downsample with premultiplied area averaging, alpha threshold at 50 %;
 5. one shared palette per zone: MEDIANCUT to 2N colours on an equal sample from
    every layer and both densities, then the closest pairs are merged down to N
    (no near-duplicate darks); violet entries (magenta blended into thin dark
    strokes) are dropped; nearest-colour mapping, no dithering;
 6. remove isolated single opaque pixels left from fringe, report any pink survivor.
"""
import argparse
import os
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("zone")
ap.add_argument("far")
ap.add_argument("mid")
ap.add_argument("near")
ap.add_argument("--seam", type=float, default=0.03, help="cross-fade band as fraction of width")
ap.add_argument("--search", type=float, default=0.1,
                help="look for the best-matching cut columns within this fraction at each end (0 = keep full width)")
ap.add_argument("--win", type=int, default=24, help="comparison window (columns of a 120 px high copy) for the cut search")
ap.add_argument("--colors", type=int, default=32)
ap.add_argument("--h1", type=int, default=180)
ap.add_argument("--out", default=os.path.join("..", "assets", "bg"))
ap.add_argument("--prev", default="previews")
ap.add_argument("--cut", action="append", default=[],
                help="manual period for a layer in source pixels, e.g. mid=194:1980 (columns that look alike)")
args = ap.parse_args()
CUTS = {c.split("=")[0]: tuple(int(v) for v in c.split("=")[1].split(":")) for c in args.cut}

OUT = args.out
PREV = args.prev
os.makedirs(OUT, exist_ok=True)
os.makedirs(PREV, exist_ok=True)


def key_mask(a):
    """True where the pixel is magenta background (incl. near-magenta)."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mn = np.minimum(r, b)
    strong = (mn - g > 90) & (np.abs(r - b) < 110) & (mn > 120)
    return strong


def spill_fix(a, alpha):
    """Pull pinkish fringe back to cold colours; key what is mostly magenta."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    spill = np.clip(np.minimum(r - g, b - g), 0, None)  # magenta excess
    pink = (spill > 18) & (r > 0.55 * b)
    # heavy contamination -> background
    heavy = pink & (spill > 70)
    alpha = alpha * (~heavy)
    # light contamination -> drop the red excess so the colour falls back to blue/grey
    out = a.copy()
    fix = pink & ~heavy
    out[..., 0] = np.where(fix, np.minimum(r, g + 0.35 * (b - g)), r)
    return out, alpha


def seam_crossfade(rgb, alpha, xa, xb, frac):
    """Return columns [xa, xb) made periodic: the first n columns fade from the
    content right after xb (what follows the right edge) into the content at xa.
    Requires the surroundings of xa and xb to look alike (see find_cut)."""
    H, W, _ = rgb.shape
    n = max(2, int((xb - xa) * frac))
    n = min(n, W - xb) if W - xb >= 2 else 0
    pre = rgb * alpha[..., None]
    if n == 0:  # no room after xb: fall back to fading the last n columns
        n = max(2, int((xb - xa) * frac))
        xb = xb - n
    t = np.linspace(0, 1, n)[None, :]
    after_p, head_p = pre[:, xb:xb + n], pre[:, xa:xa + n]
    after_a, head_a = alpha[:, xb:xb + n], alpha[:, xa:xa + n]
    band_p = after_p * (1 - t[..., None]) + head_p * t[..., None]
    band_a = after_a * (1 - t) + head_a * t
    pre2 = np.concatenate([band_p, pre[:, xa + n:xb]], axis=1)
    a2 = np.concatenate([band_a, alpha[:, xa + n:xb]], axis=1)
    rgb2 = pre2 / np.maximum(a2[..., None], 1e-4)
    return rgb2, a2


def downsample(rgb, alpha, w, h):
    pre = rgb * alpha[..., None]
    chans = [Image.fromarray(pre[..., c].astype(np.float32), "F").resize((w, h), Image.BOX) for c in range(3)]
    al = np.asarray(Image.fromarray(alpha.astype(np.float32), "F").resize((w, h), Image.BOX))
    pre_s = np.stack([np.asarray(c) for c in chans], -1)
    col = pre_s / np.maximum(al[..., None], 1e-4)
    return np.clip(col, 0, 255), al


def find_cut(rgb, alpha, frac, win):
    """Pick columns xa (left end) and xb (right end) whose surroundings match best,
    so that [xa, xb) tiles with as little cross-fade ghosting as possible."""
    H, W = alpha.shape
    h = 120
    w = int(round(W * h / H))
    col, al = downsample(rgb, alpha, w, h)
    D = np.concatenate([col / 255 * al[..., None], al[..., None]], -1)
    lo = win // 3 + 1
    xa_c = np.arange(lo, int(w * frac))
    xb_c = np.arange(int(w * (1 - frac)), w - win)
    if frac <= 0 or len(xa_c) == 0 or len(xb_c) == 0:
        return 0, W
    off = np.arange(-win // 3, win)
    Wb = D[:, xb_c[:, None] + off[None, :]]  # h, nb, win, 4
    best = None
    for xa in xa_c:
        Wa = D[:, xa + off]  # h, win, 4
        d = np.abs(Wb - Wa[:, None]).mean(axis=(0, 2, 3))
        # small preference for keeping more width
        score = d + 0.02 * (xa + (w - xb_c)) / w
        i = int(np.argmin(score))
        if best is None or score[i] < best[0]:
            best = (score[i], xa, xb_c[i], d[i])
    _, xa, xb, dist = best
    s = W / w
    print(f"   cut at x1-ish columns {xa}..{xb} of {w} (edge mismatch {dist:.3f})")
    return int(round(xa * s)), int(round(xb * s))


def prepare(path, name):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.float64)
    alpha = (~key_mask(a)).astype(np.float64)
    a, alpha = spill_fix(a, alpha)
    if name in CUTS:
        xa, xb = CUTS[name]
        print(f"   manual cut at source columns {xa}..{xb}")
    else:
        xa, xb = find_cut(a, alpha, args.search, args.win)
    rgb, alpha = seam_crossfade(a, alpha, xa, xb, args.seam)
    return rgb, alpha


layers = {}
for name, path in (("far", args.far), ("mid", args.mid), ("near", args.near)):
    rgb, alpha = prepare(path, name)
    H, W = alpha.shape
    w1 = int(round(W * args.h1 / H / 2)) * 2
    res = {}
    for tag, (w, h) in (("x1", (w1, args.h1)), ("x2", (w1 * 2, args.h1 * 2))):
        col, al = downsample(rgb, alpha, w, h)
        op = al >= 0.5
        res[tag] = (col, op)
    layers[name] = res
    print(f"{name}: source {W}x{H} after seam -> x1 {w1}x{args.h1}, x2 {w1 * 2}x{args.h1 * 2}")

# shared palette per zone: equal-size random sample from each layer and density
rng = np.random.default_rng(1)
samples = []
for name, res in layers.items():
    for tag, (col, op) in res.items():
        px = col[op]
        if len(px):
            idx = rng.choice(len(px), size=min(len(px), 40000), replace=len(px) < 40000)
            samples.append(px[idx])
allpx = np.concatenate(samples).astype(np.uint8)
side = int(np.ceil(np.sqrt(len(allpx))))
pad = np.zeros((side * side, 3), np.uint8)
pad[: len(allpx)] = allpx
pad[len(allpx):] = allpx[0]
# MEDIANCUT with twice the colours, then merge the closest pair (count-weighted)
# until N are left: MEDIANCUT alone spends many entries on near-identical darks
q = Image.fromarray(pad.reshape(side, side, 3)).quantize(
    colors=args.colors * 2, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
pal = np.asarray(q.getpalette()[: args.colors * 6], np.float64).reshape(-1, 3)
cnt = np.bincount(np.asarray(q).reshape(-1)[: len(allpx)], minlength=len(pal)).astype(np.float64)
keep = cnt > 0
pal, cnt = pal[keep], cnt[keep]
while len(pal) > args.colors:
    d = np.sqrt(((pal[:, None] - pal[None]) ** 2).sum(-1)) + np.eye(len(pal)) * 1e9
    i, j = np.unravel_index(np.argmin(d), d.shape)
    pal[i] = (pal[i] * cnt[i] + pal[j] * cnt[j]) / (cnt[i] + cnt[j])
    cnt[i] += cnt[j]
    pal, cnt = np.delete(pal, j, 0), np.delete(cnt, j)
# violet entries come from thin dark strokes blended with the magenta (grass blades,
# chain links); the zones have no violet, so those pixels take the nearest other colour
violet = (pal[:, 0] > pal[:, 1] + 2) & (pal[:, 2] > pal[:, 1] + 8)
if violet.any():
    print("dropped violet palette entries:", [tuple(int(v) for v in c) for c in pal[violet]])
    pal = pal[~violet]


def is_pink(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    return ((np.minimum(r - g, b - g) > 18) & (r > 0.55 * b)) | ((r > g + 2) & (b > g + 8))


print("palette:", len(pal), "colours; pinkish entries:", int(is_pink(pal).sum()))


def map_pal(col, op):
    out = np.zeros(col.shape[:2] + (4,), np.uint8)
    px = col[op]
    d = ((px[:, None, :] - pal[None]) ** 2).sum(-1)
    out[op, :3] = pal[np.argmin(d, 1)].astype(np.uint8)
    out[op, 3] = 255
    # drop isolated opaque pixels (no opaque 4-neighbour): fringe crumbs
    o = out[..., 3] > 0
    nb = np.zeros_like(o, dtype=int)
    nb[1:] += o[:-1]
    nb[:-1] += o[1:]
    nb[:, 1:] += o[:, :-1]
    nb[:, :-1] += o[:, 1:]
    lone = o & (nb == 0)
    out[lone] = 0
    return out


report = []
for name, res in layers.items():
    for tag, (col, op) in res.items():
        img = map_pal(col, op)
        o = img[..., 3] > 0
        pinks = int((is_pink(img[..., :3].astype(np.float64)) & o).sum())
        ncol = len(np.unique(img[o][:, :3], axis=0)) if o.any() else 0
        fn = os.path.join(OUT, f"{args.zone}-{name}-{tag}.png")
        Image.fromarray(img, "RGBA").save(fn, optimize=True)
        cover = o.mean() * 100
        line = f"{fn}: {img.shape[1]}x{img.shape[0]}, {ncol} colours, opaque {cover:.0f}%, pink pixels {pinks}"
        print(line)
        report.append(line)

# review previews: each layer over a dark checker, plus two copies side by side (tiling)
for name in layers:
    im = Image.open(os.path.join(OUT, f"{args.zone}-{name}-x1.png"))
    w, h = im.size
    bg = Image.new("RGBA", (w * 2, h), (40, 44, 60, 255))
    chk = np.indices((h, w * 2)).sum(0) // 8 % 2
    bga = np.asarray(bg).copy()
    bga[chk == 1, :3] = (60, 66, 86)
    bg = Image.fromarray(bga, "RGBA")
    bg.alpha_composite(im, (0, 0))
    bg.alpha_composite(im, (w, 0))
    bg = bg.resize((w * 2 * 3, h * 3), Image.NEAREST)
    # mark the seam position with a tick at the top
    d = np.asarray(bg).copy()
    d[:6, w * 3 - 1: w * 3 + 1] = (255, 255, 0, 255)
    Image.fromarray(d, "RGBA").convert("RGB").save(os.path.join(PREV, f"{args.zone}-{name}-tile-x3.png"))
print("previews written to", PREV)
