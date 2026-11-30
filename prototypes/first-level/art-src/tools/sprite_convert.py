"""Convert AI enemy, boss and item sprite sheets (cells on magenta) into game-ready pixel sheets.

Usage (from art-src/):
  python tools/sprite_convert.py <name> <raw.png> [<raw2.png> ...]

<name> is one of the configurations in CHARS below (hollow, bellbat, censer, fiend,
warden, items); the warden takes its three raw sheets in the order a, b, c.
Writes ../assets/sprites/<name>-x1.png and -x2.png (x2 sampled from the raw image at
twice the x1 density, not upscaled), ../assets/sprites/<name>.json in the hero.json
format, and review previews in previews/ (sheet x4 on a dark background with the anchor
row in red, one GIF per animation).

Same method as hero_convert.py:
 1. magenta (and near-magenta) is keyed out; the source pixels next to the background
    count as outline, so no pink fringe survives;
 2. inside each raw cell only the figure and pieces attached to it are kept; detached
    bits are dropped and reported (death animations keep their debris);
 3. one scale per character: the median height (or width) of a reference animation
    gives the source pixels per x1 art pixel;
 4. per animation the frame is placed by its feet (lowest opaque row on the anchor row)
    or by its body (centre of the thick part of the figure, found by erosion, so wings,
    arms and chains do not pull it); the horizontal position is the body centre; some
    animations share one offset for all their frames so the AI's own motion is kept;
    Near-static loops (idle, perch, hang) are registered to their first frame by the
    best integer source shift, so they do not shimmer from sub-pixel placement;
 5. one palette per character (MAXCOVERAGE seeds refined by k-means on the clean
    source pixels; magenta-tinted pixels get no vote); small glowing accents (eyes,
    embers, the boss core) get a forced entry if k-means lost them; the darkest colour
    becomes the hero's navy outline;
 6. one palette colour per art pixel by a centre-weighted vote of the block's source
    pixels (outline wins above a set share, accent votes count double), opaque when at
    least half of the block is opaque; no dithering; every accent blob of the source
    keeps at least one pixel; lone pixels are merged into their surroundings (except
    outline and accents);
 7. the cell is sized to fit the largest frame plus a 2 px margin, centred on the
    anchor column (bottom centre of the simulation hitbox).
"""
import argparse
import json
import os
import re
from collections import deque

import numpy as np
from PIL import Image

# ---- accent colour tests (on int arrays r, g, b) -----------------------------------
ACC = {
    "ember": lambda r, g, b: (r > 200) & (g > 70) & (g < 200) & (b < 90) & (r - b > 140),
    "yellow": lambda r, g, b: (r > 215) & (g > 180) & (b < 80),
    "red": lambda r, g, b: (r > 170) & (g < 70) & (b < 80),
    "pale": lambda r, g, b: (b > 200) & (g > 210) & (r > 150) & (r < 235) & (b - r > 15),
    "green": lambda r, g, b: (g > r + 25) & (g > b + 5) & (g > 90),
}


def A(frames, fps, loop, align, shared=None, keep=None, extra=None, reg=False):
    d = {"frames": frames, "fps": fps, "loop": loop, "_align": align, "_shared": shared, "_reg": reg}
    if keep is not None:
        d["_keep"] = keep
    if extra:
        d.update(extra)
    return d


CHARS = {
    "hollow": {
        "raws": [(6, 3)], "out_cols": 6, "hitbox": (12, 28),
        "scale": ("walk", "h", 30), "erode": 2.0, "colors": 16,
        "accents": ["pale"],
        "anims": {
            "rise": A([0, 1, 2, 3, 4, 5], 8, False, "feet", "last", keep=0.02),
            "walk": A([6, 7, 8, 9, 10, 11], 8, True, "feet", "median"),
            "die": A([12, 13, 14, 15], 8, False, "feet", "first", keep=0.005),
        },
        "notes": ["rise: the lowest row (soil heap or the cut-off body) is the ground surface; "
                  "nothing below the ground is drawn, so draw the sprite at the ground line.",
                  "The simulation hitbox is 12x28 px (x1); anchor is its bottom centre."],
    },
    "bellbat": {
        "raws": [(4, 3)], "out_cols": 4, "hitbox": (12, 10),
        "scale": ("fly", "wmax", 22), "erode": 2.0, "colors": 16,
        "accents": ["yellow", "ember", "green"],
        "anims": {
            "hang": A([0, 1], 3, True, "body", "median", reg=True),
            "fly": A([4, 5, 6, 7], 12, True, "body"),
            "die": A([8, 9, 10], 10, False, "body", "first", keep=0.02),
        },
        "notes": ["Every frame is placed by the centre of the bell body: the hitbox (12x10 px at x1) "
                  "is centred on it, anchor is the hitbox bottom centre.",
                  "hang is upside down; the claws at the top grip the ceiling."],
    },
    "censer": {
        "raws": [(5, 2)], "out_cols": 5, "hitbox": (16, 20),
        "scale": ("closed", "h", 24), "erode": 2.5, "colors": 16,
        "accents": ["ember", "yellow"],
        "anims": {
            "closed": A([0, 1], 4, True, "feet", "median", reg=True),
            "opening": A([2, 3, 4], 10, False, "feet", "median"),
            "open": A([5, 6], 6, True, "feet", "median", reg=True),
            "die": A([7, 8, 9], 8, False, "feet", "first", keep=0.02),
        },
        "notes": ["The simulation hitbox is 16x20 px (x1); anchor is its bottom centre (the feet).",
                  "Vulnerable only in open; opening plays once, then open loops."],
    },
    "fiend": {
        "raws": [(4, 4)], "out_cols": 4, "hitbox": (16, 18),
        "scale": ("hover", "h", 22), "erode": 2.0, "colors": 16,
        "accents": ["red"],
        "anims": {
            "perch": A([4, 5], 3, True, "feet", "median", reg=True),
            "hover": A([0, 1, 2, 3], 10, True, "body"),
            "windup": A([6, 7], 8, False, "body"),
            "dive": A([8, 9], 10, True, "body"),
            "die": A([12, 13, 14, 15], 8, False, "body", "first", keep=0.02),
        },
        "notes": ["perch is placed by the feet (they stand on the anchor row); all flying frames by the "
                  "centre of the body, with the hitbox (16x18 px at x1) centred on it. anchor is the "
                  "hitbox bottom centre in both cases."],
    },
    "warden": {
        "raws": [(4, 2), (4, 2), (4, 2)], "out_cols": 8, "hitbox": (40, 96),
        "scale": ("idle", "h", 100), "erode": 4.0, "colors": 16,
        "accents": ["ember", "yellow", "green"],
        "anims": {
            "idle": A([0, 1, 2, 3], 4, True, "feet", "median", reg=True),
            "stagger": A([4, 5], 6, False, "feet"),
            "summon": A([6, 7], 4, False, "feet"),
            "slam-windup": A([8, 9, 10], 6, False, "feet"),
            "slam": A([11, 12], 10, False, "feet"),
            "throw": A([13, 14, 15], 8, False, "feet", extra={"spawnFrame": 2}),
            "die": A([16, 17, 18, 19, 20, 21], 5, False, "feet", "first", keep=0.01),
        },
        "notes": ["Row 1: idle, stagger, summon (raw a); row 2: slam-windup, slam, throw (raw b); "
                  "row 3: die (raw c).",
                  "spawnFrame: index inside throw at whose start the game spawns the bell shards "
                  "(the hand is empty from that frame on). The sheet never draws flying shards.",
                  "slam: the bell hits the ground in frame 1 of slam (index 1): spawn the shockwave there.",
                  "The simulation hitbox is 40x96 px (x1); anchor is its bottom centre.",
                  "weakSpot: centre of the glowing core in the idle frames, relative to the anchor (y up is negative); "
                  "mirror its x together with the sprite. The core moves a little in the other animations.",
                  "The Warden is drawn in a front three-quarter view turned to the right (the chest core stays "
                  "visible); slam and throw go to the right."],
    },
    "items": {
        "raws": [(4, 3)], "out_cols": 4, "hitbox": None,
        "scale": ("fit", "max", 16), "erode": 1.0, "colors": 24, "cell": 16,
        "accents": ["ember", "yellow", "red"],
        "anims": {
            "armour": A([0], 1, False, "center"), "knives": A([1], 1, False, "center"),
            "flask": A([2], 1, False, "center"), "sickle": A([3], 1, False, "center"),
            "chicken": A([4], 1, False, "ground"), "candles": A([5], 1, False, "ground"),
            "chest-closed": A([6], 1, False, "ground"), "chest-open": A([7], 1, False, "ground"),
            "grave-1": A([8], 1, False, "ground"), "grave-2": A([9], 1, False, "ground"),
            "torch": A([10], 1, False, "center"),
        },
        "notes": ["One item per cell. The pickups armour, knives, flask and sickle and the torch are centred in "
                  "the cell; chicken, candles, chests and gravestones lie or stand on the bottom row "
                  "(anchor = bottom centre of the cell).",
                  "candles and torch are unlit: the flames are drawn in code."],
    },
}

ap = argparse.ArgumentParser()
ap.add_argument("name", choices=sorted(CHARS))
ap.add_argument("raws", nargs="+")
ap.add_argument("--opaque", type=float, default=0.5)
ap.add_argument("--outline", type=float, default=0.35)
ap.add_argument("--keep", type=float, default=0.25)
ap.add_argument("--despeckle", type=int, default=1)
ap.add_argument("--accent-weight", type=float, default=2.0, help="vote weight of accent colours (small eyes, embers)")
ap.add_argument("--out", default=os.path.join("..", "assets", "sprites"))
ap.add_argument("--prev", default="previews")
args = ap.parse_args()
C = CHARS[args.name]
assert len(args.raws) == len(C["raws"]), f"{args.name} needs {len(C['raws'])} raw sheets"
os.makedirs(args.out, exist_ok=True)
os.makedirs(args.prev, exist_ok=True)
OUTLINE_RGB = (20, 18, 40)  # the hero's outline colour
log = []

# ---- load raws, key magenta ---------------------------------------------------------
RAW = []
for path, (cols, rows) in zip(args.raws, C["raws"]):
    a = np.asarray(Image.open(path).convert("RGB")).astype(np.int32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mn = np.minimum(r, b)
    bg = ((r > 150) & (b > 150) & (g < 110) & (np.abs(r - b) < 90)) | \
         ((mn - g > 90) & (np.abs(r - b) < 110) & (mn > 120))
    RAW.append({"a": a, "bg": bg, "cols": cols, "rows": rows,
                "cw": a.shape[1] / cols, "ch": a.shape[0] / rows})
    print(f"{path}: {a.shape[1]}x{a.shape[0]}, cells {a.shape[1] / cols:.1f}x{a.shape[0] / rows:.1f}")

OFFS = []
o = 0
for R in RAW:
    OFFS.append(o)
    o += R["cols"] * R["rows"] if len(RAW) == 1 else C["out_cols"] * ((R["cols"] * R["rows"] + C["out_cols"] - 1) // C["out_cols"])
# with several raws each raw fills whole output rows: raw i starts at row i * (cells / out_cols)


def locate(idx):
    """Output frame index -> (raw number, cell box in that raw)."""
    for i in range(len(RAW) - 1, -1, -1):
        if idx >= OFFS[i]:
            R = RAW[i]
            cell = idx - OFFS[i]
            row, col = divmod(cell, R["cols"])
            return i, (int(round(col * R["cw"])), int(round(row * R["ch"])),
                       int(round((col + 1) * R["cw"])), int(round((row + 1) * R["ch"])))
    raise KeyError(idx)


def components(mask, step=2):
    """8-connected components on a 1/step grid. Returns label grid (full size) and sizes."""
    h, w = mask.shape
    sm = mask[: h // step * step, : w // step * step].reshape(h // step, step, w // step, step).any(axis=(1, 3))
    lab = np.zeros(sm.shape, np.int32)
    sizes = [0]
    cur = 0
    for y0, x0 in zip(*np.nonzero(sm)):
        if lab[y0, x0]:
            continue
        cur += 1
        n = 0
        q = deque([(y0, x0)])
        lab[y0, x0] = cur
        while q:
            y, x = q.popleft()
            n += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < sm.shape[0] and 0 <= xx < sm.shape[1] and sm[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = cur
                        q.append((yy, xx))
        sizes.append(n)
    full = np.zeros((h, w), np.int32)
    full[: h // step * step, : w // step * step] = np.repeat(np.repeat(lab, step, 0), step, 1)
    return full, sizes


def dilate(mask, n):
    out = mask.copy()
    for _ in range(n):
        o_ = out.copy()
        o_[1:] |= out[:-1]; o_[:-1] |= out[1:]; o_[:, 1:] |= out[:, :-1]; o_[:, :-1] |= out[:, 1:]
        out = o_
    return out


def erode(mask, n):
    return ~dilate(~mask, n)


# ---- frames: clean masks ------------------------------------------------------------
ANIMS = C["anims"]
used = sorted({f for an in ANIMS.values() for f in an["frames"]})
keep_of = {f: an.get("_keep", args.keep) for an in ANIMS.values() for f in an["frames"]}
frames = {}
for idx in used:
    ri, (x0, y0, x1, y1) = locate(idx)
    R = RAW[ri]
    m = ~R["bg"][y0:y1, x0:x1]
    lab, sizes = components(m)
    if len(sizes) <= 1:
        log.append(f"cell {idx}: EMPTY")
        continue
    big = max(sizes[1:])
    bigi = sizes.index(big)
    hh, ww = m.shape
    keep, dropped = [], []
    for i, s in enumerate(sizes):
        if not i:
            continue
        ys_, xs_ = np.nonzero(lab == i)
        touches = ys_.min() <= 1 or xs_.min() <= 1 or ys_.max() >= hh - 2 or xs_.max() >= ww - 2
        if i == bigi or (s >= keep_of[idx] * big and s >= 6 and not touches):
            keep.append(i)
        elif s > 3:
            dropped.append(s)
    m &= np.isin(lab, keep)
    if dropped:
        log.append(f"cell {idx}: dropped detached pieces of {dropped} (grid units, largest {big})")
    ys, xs = np.nonzero(m)
    frames[idx] = {"raw": ri, "box": (x0, y0, x1, y1), "mask": m,
                   "bbox": (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)}

# ---- scale ----------------------------------------------------------------------------
s_anim, s_dim, s_target = C["scale"]


def bbox_wh(f):
    x0_, y0_, x1_, y1_ = f["bbox"]
    return x1_ - x0_, y1_ - y0_


if s_anim == "fit":  # items: the largest object fits s_target art pixels
    K1 = max(max(bbox_wh(frames[i])) for i in frames) / s_target
elif s_dim == "bell":  # bellbat: the height of the thick body part in the fly frames
    hs = []
    for i in ANIMS[s_anim]["frames"]:
        m = frames[i]["mask"]
        cols_ = m.sum(0)
        core = cols_ >= 0.5 * cols_.max()  # columns through the bell body, not the thin wings
        rows_ = m[:, core].any(1)
        hs.append(rows_.sum())
    K1 = float(np.median(hs)) / s_target
elif s_dim == "wmax":  # the widest frame (wings spread level) has the target width
    K1 = max(bbox_wh(frames[i])[0] for i in ANIMS[s_anim]["frames"]) / s_target
else:
    vals = [bbox_wh(frames[i])[0 if s_dim == "w" else 1] for i in ANIMS[s_anim]["frames"]]
    K1 = float(np.median(vals)) / s_target
print(f"scale: {K1:.3f} source px per x1 art pixel (from {s_anim} {s_dim} = {s_target})")

# ---- body centres (erosion removes thin wings, arms and chains) ------------------------
for idx, f in frames.items():
    m = f["mask"]
    n = max(1, int(round(C["erode"] * K1)))
    core = None
    while n >= 1:
        e = erode(m, n)
        if e.sum() >= 4:
            lab, sizes = components(e, 1)
            core = lab == int(np.argmax(sizes[1:]) + 1)
            break
        n //= 2
    if core is None or core.sum() == 0:
        core = m
    cy, cx = np.nonzero(core)
    f["cx"], f["cy"] = float(cx.mean()) + 0.5, float(cy.mean()) + 0.5
    f["ybot"] = f["bbox"][3]

# ---- placement: source point (px, py) -> target point (tx, ty), anchor-relative --------
HB = C["hitbox"]
for name, an in ANIMS.items():
    al = an["_align"]
    for i in an["frames"]:
        f = frames[i]
        if al == "feet":
            f["p"] = [f["cx"], f["ybot"]]
            f["t"] = (0.0, 0.0)
        elif al == "body":
            f["p"] = [f["cx"], f["cy"]]
            f["t"] = (0.0, -HB[1] / 2)
        elif al == "center":
            x0_, y0_, x1_, y1_ = f["bbox"]
            f["p"] = [(x0_ + x1_) / 2, (y0_ + y1_) / 2]
            f["t"] = (0.0, -C["cell"] / 2)
        elif al == "ground":
            x0_, y0_, x1_, y1_ = f["bbox"]
            f["p"] = [(x0_ + x1_) / 2, y1_]
            f["t"] = (0.0, 0.0)
    sh = an["_shared"]
    if sh:
        fr = an["frames"]
        pts = np.array([frames[i]["p"] for i in fr])
        ref = {"median": np.median(pts, 0), "first": pts[0], "last": pts[-1]}[sh]
        for i in fr:
            frames[i]["p"][0] = float(ref[0])
            if al == "body":
                frames[i]["p"][1] = float(ref[1])

# ---- palette ---------------------------------------------------------------------------
band = max(1, int(round(0.45 * K1)))
PIX = []
for ri, R in enumerate(RAW):
    a = R["a"]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    R["edge"] = dilate(R["bg"], band) & ~R["bg"]
    # magenta blended into the figure (also into orange or red: pink) has no vote on the palette
    tinted = ((r - g > 20) & (b - g > 20) & (b > 0.6 * r)) | (np.minimum(r, b) - g > 45)
    clean = ~R["edge"] & ~tinted
    for idx, f in frames.items():
        if f["raw"] != ri:
            continue
        x0, y0, x1, y1 = f["box"]
        PIX.append(a[y0:y1, x0:x1][f["mask"] & clean[y0:y1, x0:x1]])
src_px = np.concatenate(PIX)
rng = np.random.default_rng(7)
src_px = src_px[rng.choice(len(src_px), size=min(len(src_px), 250000), replace=False)].astype(np.uint8)
side = int(np.ceil(np.sqrt(len(src_px))))
pad = np.repeat(src_px[:1], side * side, 0)
pad[: len(src_px)] = src_px
NC = C["colors"]
q = Image.fromarray(pad.reshape(side, side, 3)).quantize(colors=NC, method=Image.Quantize.MAXCOVERAGE,
                                                          dither=Image.Dither.NONE)
PAL = np.asarray(q.getpalette()[: NC * 3], np.float64).reshape(-1, 3)
X = src_px.astype(np.float64)
for _ in range(12):
    lab_ = np.argmin(((X[:, None, :] - PAL[None]) ** 2).sum(-1), 1)
    for k in range(len(PAL)):
        sel = X[lab_ == k]
        if len(sel):
            PAL[k] = sel.mean(0)
# accents: small bright areas (eyes, embers, core) keep their own entry
PROTECT = set()
Xi = X.astype(np.int32)
for acc in C["accents"]:
    sel = ACC[acc](Xi[:, 0], Xi[:, 1], Xi[:, 2])
    if sel.sum() < 30:
        continue
    gm = X[sel].mean(0)
    d = np.sqrt(((PAL - gm) ** 2).sum(1))
    if d.min() > 30:
        dd = np.sqrt(((PAL[:, None] - PAL[None]) ** 2).sum(-1)) + np.eye(len(PAL)) * 1e9
        for k in PROTECT:
            dd[k, :] = 1e9
        k = int(np.argmin(dd.min(1)))
        PAL[k] = gm
        print(f"accent '{acc}' entry forced: {np.round(gm)}")
    else:
        k = int(np.argmin(d))
    PROTECT.add(k)
PAL = np.round(PAL).astype(np.int32)
for k, (pr, pg, pb) in enumerate(PAL):  # magenta spill: purple shades back towards neutral
    if pr > pg + 30 and pb > pg + 30 and pb > 0.45 * pr and k not in PROTECT:
        PAL[k] = (pr, pg, int(pg + (pb - pg) * 0.45))
        log.append(f"palette entry {k}: purple spill reduced to {tuple(PAL[k])}")
OUTLINE = int(np.argmin(PAL.sum(1)))
if PAL[OUTLINE].sum() < 110:
    PAL[OUTLINE] = OUTLINE_RGB
for k in range(len(PAL)):  # every entry that is itself an accent colour
    pr_, pg_, pb_ = (np.array([v]) for v in PAL[k])
    if any(ACC[acc](pr_, pg_, pb_)[0] for acc in C["accents"]):
        PROTECT.add(k)
PROTECT.discard(OUTLINE)
print("palette:", [tuple(int(v) for v in c) for c in PAL])
print("accent entries:", sorted(PROTECT))
for R in RAW:
    flat = R["a"].reshape(-1, 3)
    P = np.empty(len(flat), np.int32)
    for s0 in range(0, len(flat), 200000):
        chunk = flat[s0:s0 + 200000]
        P[s0:s0 + 200000] = np.argmin(((chunk[:, None, :] - PAL[None]) ** 2).sum(-1), 1)
    P = P.reshape(R["a"].shape[:2])
    P[R["edge"]] = OUTLINE
    R["pidx"] = P


# ---- registration: near-static loops (idle, perch, hang) are sampled at one phase ----------
# Each frame after the first is matched to the first frame by the integer source shift with the
# fewest differing pixels (for feet-placed loops only the lower 40 % of the figure, so planted
# feet stay planted while the upper body breathes). Without this, the AI's sub-pixel placement
# differences make the resampled frames shimmer.
for name, an in ANIMS.items():
    if not an.get("_reg"):
        continue
    fr = an["frames"]
    f0 = frames[fr[0]]
    A0 = RAW[f0["raw"]]["pidx"][f0["box"][1]:f0["box"][3], f0["box"][0]:f0["box"][2]]
    M0 = f0["mask"]
    bx0, by0, bx1, by1 = f0["bbox"]
    if an["_align"] == "feet":
        by0 = int(by1 - 0.4 * (by1 - by0))
    Rr = int(np.ceil(1.5 * K1))
    for i in fr[1:]:
        fi = frames[i]
        Bi = RAW[fi["raw"]]["pidx"][fi["box"][1]:fi["box"][3], fi["box"][0]:fi["box"][2]]
        Mi = fi["mask"]
        best = None
        for dy in range(-Rr, Rr + 1):
            for dx in range(-Rr, Rr + 1):
                ya, yb, xa, xb = by0, by1, bx0, bx1
                if ya + dy < 0 or yb + dy > Mi.shape[0] or xa + dx < 0 or xb + dx > Mi.shape[1]:
                    continue
                m0 = M0[ya:yb, xa:xb]
                mi = Mi[ya + dy:yb + dy, xa + dx:xb + dx]
                diff = (m0 != mi).sum() + (m0 & mi & (A0[ya:yb, xa:xb] != Bi[ya + dy:yb + dy, xa + dx:xb + dx])).sum()
                if best is None or diff < best[0]:
                    best = (diff, dx, dy)
        _, dx, dy = best
        fi["p"] = [f0["p"][0] + dx, f0["p"][1] + dy]
        log.append(f"{name}: frame {i} registered to frame {fr[0]} with shift ({dx}, {dy}) source px")


# ---- sampling --------------------------------------------------------------------------
def weights(n_src, p, t, K, lo, hi):
    """Weight matrix (target pixels lo..hi-1) x (source pixels 0..n_src-1), centre-weighted
    inside each block, like hero_convert.sample."""
    u = np.arange(lo, hi)[:, None]
    a_ = p + (u - t) * K
    b_ = a_ + K
    c_ = (a_ + b_) / 2
    s = np.arange(n_src)[None, :]
    w = np.clip(1 - np.abs((s + 0.5 - c_) / K) * 1.2, 0, None)
    w[(s < np.floor(a_)) | (s >= np.ceil(b_))] = 0
    return w


def sample(idx, d):
    """Return (rgba, u0, v0): the sampled frame and the anchor-relative position of its
    top-left pixel."""
    f = frames[idx]
    K = K1 / d
    x0, y0, x1, y1 = f["box"]
    R = RAW[f["raw"]]
    m = f["mask"]
    pim = R["pidx"][y0:y1, x0:x1]
    px, py = f["p"]
    tx, ty = f["t"][0] * d, f["t"][1] * d
    bx0, by0, bx1, by1 = f["bbox"]
    u0 = int(np.floor((bx0 - px) / K + tx)) - 1
    u1 = int(np.ceil((bx1 - px) / K + tx)) + 1
    v0 = int(np.floor((by0 - py) / K + ty)) - 1
    v1 = int(np.ceil((by1 - py) / K + ty)) + 1
    Wx = weights(m.shape[1], px, tx, K, u0, u1)
    Wy = weights(m.shape[0], py, ty, K, v0, v1)
    tot = Wy @ np.ones(m.shape) @ Wx.T
    op = Wy @ m.astype(np.float64) @ Wx.T
    votes = np.stack([Wy @ (m & (pim == k)).astype(np.float64) @ Wx.T for k in range(len(PAL))], -1)
    for k in PROTECT:  # small bright details (eyes, embers) must not vanish in the vote
        votes[..., k] *= args.accent_weight
    with np.errstate(invalid="ignore", divide="ignore"):
        opaque = (tot > 0) & (op / np.where(tot > 0, tot, 1) >= args.opaque)
    out = np.argmax(votes, -1)
    vs = votes.sum(-1)
    out[(votes[..., OUTLINE] >= args.outline * vs) & (vs > 0)] = OUTLINE
    out[~opaque] = -1
    # accent rescue: every accent blob of the source (at least a fifth of an art pixel)
    # keeps at least one pixel; a 1-pixel eye can fall between two target pixels
    rescued = 0
    for k in sorted(PROTECT):
        am = m & (pim == k)
        if am.sum() < 0.2 * K * K:
            continue
        lab, sizes = components(am, 1)
        for ci in range(1, len(sizes)):
            if sizes[ci] < 0.2 * K * K:
                continue
            ys_, xs_ = np.nonzero(lab == ci)
            us = np.floor((xs_ + 0.5 - px) / K + tx).astype(int) - u0
            vs_ = np.floor((ys_ + 0.5 - py) / K + ty).astype(int) - v0
            ok = (us >= 0) & (us < out.shape[1]) & (vs_ >= 0) & (vs_ < out.shape[0])
            if not ok.any() or (out[vs_[ok], us[ok]] == k).any():
                continue
            pairs, cnt = np.unique(np.stack([vs_[ok], us[ok]], 1), axis=0, return_counts=True)
            vv, uu = pairs[np.argmax(cnt)]
            if out[vv, uu] >= 0:
                out[vv, uu] = k
                rescued += 1
    RESCUED[d] = RESCUED.get(d, 0) + rescued
    return out, u0, v0


RESCUED = {}


def despeckle(c):
    """Lone pixels (no 4-neighbour of the same colour) take the colour most of their
    4-neighbours agree on; outline and accent pixels are kept."""
    o = c >= 0
    hh, ww = c.shape
    pad_ = np.full((hh + 2, ww + 2), -2)
    pad_[1:-1, 1:-1] = c
    nbs = np.stack([pad_[:-2, 1:-1], pad_[2:, 1:-1], pad_[1:-1, :-2], pad_[1:-1, 2:]], -1)
    changed = 0
    for y, x in zip(*np.nonzero(o)):
        v = c[y, x]
        if v == OUTLINE or v in PROTECT:
            continue
        nb = nbs[y, x]
        if (nb == v).any():
            continue
        vals, cnt = np.unique(nb[nb >= 0], return_counts=True)
        if len(vals) and cnt.max() >= 3 and vals[np.argmax(cnt)] != OUTLINE:
            c[y, x] = vals[np.argmax(cnt)]
            changed += 1
    return changed


S = {}
for tag, d in (("x1", 1), ("x2", 2)):
    S[tag] = {}
    n = 0
    for idx in frames:
        out, u0, v0 = sample(idx, d)
        if args.despeckle:
            n += despeckle(out)
        S[tag][idx] = (out, u0, v0)
    log.append(f"{tag}: despeckle changed {n} lone pixels, accent rescue set {RESCUED.get(d, 0)} pixels")

# ---- cell size: largest frame + 2 px margin, centred on the anchor column ---------------
MARGIN = 2
if "cell" in C:
    CW = CH = C["cell"]
    AX, AY = CW // 2, CH
else:
    L = Rt = U = D = 0
    for tag, d in (("x1", 1), ("x2", 2)):
        for idx, (out, u0, v0) in S[tag].items():
            ys, xs = np.nonzero(out >= 0)
            if not len(ys):
                continue
            L = max(L, -(u0 + xs.min()) / d)
            Rt = max(Rt, (u0 + xs.max() + 1) / d)
            U = max(U, -(v0 + ys.min()) / d)
            D = max(D, (v0 + ys.max() + 1) / d)
    half = int(np.ceil(max(L, Rt))) + MARGIN
    CW = 2 * half
    AX = half
    AY = int(np.ceil(U)) + MARGIN
    CH = AY + int(np.ceil(max(D, 0))) + MARGIN
print(f"cell {CW}x{CH} (x1), anchor ({AX}, {AY})")

cols = C["out_cols"]
rows = (max(used) // cols) + 1
SHEETS = {}
for tag, d in (("x1", 1), ("x2", 2)):
    cw, ch = CW * d, CH * d
    ax, ay = AX * d, AY * d
    sheet = np.zeros((ch * rows, cw * cols, 4), np.uint8)
    for idx, (out, u0, v0) in S[tag].items():
        row, col = divmod(idx, cols)
        ys, xs = np.nonzero(out >= 0)
        cy_ = ys + v0 + ay
        cx_ = xs + u0 + ax
        ok = (cy_ >= 0) & (cy_ < ch) & (cx_ >= 0) & (cx_ < cw)
        if (~ok).any():
            log.append(f"{tag} cell {idx}: {(~ok).sum()} pixels clipped at the cell edge")
        vals = out[ys[ok], xs[ok]]
        sheet[row * ch + cy_[ok], col * cw + cx_[ok], :3] = PAL[vals]
        sheet[row * ch + cy_[ok], col * cw + cx_[ok], 3] = 255
    fn = os.path.join(args.out, f"{args.name}-{tag}.png")
    Image.fromarray(sheet, "RGBA").save(fn, optimize=True)
    SHEETS[tag] = sheet
    o_ = sheet[..., 3] > 0
    print(f"{fn}: {sheet.shape[1]}x{sheet.shape[0]}, {len(np.unique(sheet[o_][:, :3], axis=0))} colours")

# ---- per-frame stats ------------------------------------------------------------------------
print("cell  anim          w   h   lowest-row  bbox-x")
for name, an in ANIMS.items():
    for i in an["frames"]:
        row, col = divmod(i, cols)
        c = SHEETS["x1"][row * CH:(row + 1) * CH, col * CW:(col + 1) * CW, 3]
        ys, xs = np.nonzero(c)
        if not len(ys):
            print(f"{i:4d}  {name:12s}  EMPTY")
            continue
        print(f"{i:4d}  {name:12s}  {xs.max() - xs.min() + 1:2d}  {ys.max() - ys.min() + 1:2d}  {ys.max():10d}  {xs.min()}-{xs.max()}")

# ---- weak spot (boss): centre of the orange core in the idle frames -----------------------
weak = None
if args.name == "warden":
    weak = {}
    for tag, d in (("x1", 1), ("x2", 2)):
        pts = []
        for i in ANIMS["idle"]["frames"]:
            out, u0, v0 = S[tag][i]
            rgb = PAL[np.clip(out, 0, None)]
            core = (rgb[..., 0] > 200) & (rgb[..., 1] < 130) & (rgb[..., 2] < 60) & (out >= 0)
            if not core.any():
                continue
            lab, sizes = components(core, 1)
            ys, xs = np.nonzero(lab == int(np.argmax(sizes[1:]) + 1))
            # the core is an orange ring around a yellow centre: the blob's bounding-box centre
            pts.append(((xs.min() + xs.max() + 1) / 2 + u0, (ys.min() + ys.max() + 1) / 2 + v0))
        if pts:
            mx, my = np.mean(pts, 0)
            weak[tag] = [int(np.floor(mx)), int(np.floor(my))]
    print("weak spot (pixel containing the core centre, relative to the anchor):", weak)

# ---- metadata -----------------------------------------------------------------------------------
meta = {
    "cell": {"x1": [CW, CH], "x2": [CW * 2, CH * 2]},
    "anchor": {"x1": [AX, AY], "x2": [AX * 2, AY * 2]},
    "grid": {"columns": cols, "rows": rows},
    "animations": {k: {kk: vv for kk, vv in v.items() if not kk.startswith("_")} for k, v in ANIMS.items()},
}
if weak:
    meta["weakSpot"] = weak
meta["notes"] = [f"Frame indices count cells left-to-right, top-to-bottom ({cols} per row).",
                 "anchor is in pixel-edge coordinates: a frame placed by its feet has its lowest row at anchor.y - 1.",
                 "Every frame faces right; mirror for facing left."] + C["notes"]
txt = json.dumps(meta, indent=2)
txt = re.sub(r"\[\s*([0-9,\s-]+?)\s*\]", lambda mm: "[" + ", ".join(v.strip() for v in mm.group(1).split(",")) + "]", txt)
with open(os.path.join(args.out, f"{args.name}.json"), "w", encoding="utf-8") as fh:
    fh.write(txt + "\n")

for line in log:
    print("note:", line)

# ---- previews ---------------------------------------------------------------------------------------
SC = 4
BGC = (58, 64, 88)
sheet = Image.fromarray(SHEETS["x1"], "RGBA")
gd = np.zeros((sheet.height, sheet.width, 4), np.uint8)
gd[..., :3] = BGC
gd[..., 3] = 255
for k in range(0, sheet.width, CW):
    gd[:, k, :3] = (70, 77, 104)
for k in range(0, sheet.height, CH):
    gd[k, :, :3] = (70, 77, 104)
    if k + AY < sheet.height:
        gd[k + AY, :, :3] = (110, 70, 70)
for k in range(0, sheet.width, CW):
    gd[:, k + AX, :3] = np.maximum(gd[:, k + AX, :3], (78, 70, 92))
bgi = Image.fromarray(gd, "RGBA")
bgi.alpha_composite(sheet)
bgi.resize((sheet.width * SC, sheet.height * SC), Image.NEAREST).convert("RGB").save(
    os.path.join(args.prev, f"{args.name}-x1-x4.png"))
sh2 = Image.fromarray(SHEETS["x2"], "RGBA")
b2 = Image.new("RGBA", sh2.size, BGC + (255,))
b2.alpha_composite(sh2)
b2.resize((sh2.width * 2, sh2.height * 2), Image.NEAREST).convert("RGB").save(
    os.path.join(args.prev, f"{args.name}-x2-x2.png"))
for name, an in ANIMS.items():
    if len(an["frames"]) < 2:
        continue
    ims = []
    for i in an["frames"]:
        row, col = divmod(i, cols)
        fr = sheet.crop((col * CW, row * CH, (col + 1) * CW, (row + 1) * CH))
        bgf = Image.new("RGBA", fr.size, BGC + (255,))
        bgf.alpha_composite(fr)
        ims.append(bgf.resize((CW * SC, CH * SC), Image.NEAREST).convert("RGB"))
    ims[0].save(os.path.join(args.prev, f"{args.name}-{name}.gif"), save_all=True,
                append_images=ims[1:], duration=int(1000 / an["fps"]), loop=0)
print("previews written to", args.prev)
