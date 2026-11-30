"""Convert an AI hero sprite sheet (8x4 cells on magenta) into game-ready pixel sheets.

Usage (from art-src/):
  python tools/hero_convert.py <sheet.png> <variant>

Writes ../assets/hero/hero-<variant>-x1.png (8x4 cells of 48x48, hero 40 px tall) and
-x2.png (8x4 cells of 96x96, hero 80 px tall), plus ../assets/hero/hero.json and
review previews in previews/.

Per frame:
 1. magenta (and near-magenta) is keyed out;
 2. inside the cell only the body and pieces attached to it are kept: detached
    bits (a flying spear, a neighbour's spear tip) are dropped and reported;
 3. the soles (lowest opaque source row) land on the cell's anchor row and the
    body centre (median x of the non-red torso pixels) on the anchor column;
    loop animations use one shared offset per animation so the AI's own motion
    is kept and nothing jitters;
 4. one 16-colour palette per variant: MAXCOVERAGE seeds (keeps skin and gold) on the
    clean source pixels, refined by k-means; purple
    cape shades (magenta spill) are pulled back to crimson and the darkest colour
    becomes the dark navy outline;
 5. one palette colour per art pixel by a centre-weighted vote of the block's
    source pixels (outline wins above a set share, so the outline stays closed),
    opaque when at least half of the block is opaque; no dithering;
 6. lone pixels (no neighbour of the same colour) are merged into the colour that
    surrounds them, except outline, skin and gold (eyes, buckle);
 7. a death frame that would leave its cell is shifted sideways to fit; other frames
    keep their anchor and are clipped at the cell edge (both reported).
"""
import argparse
import json
import os
import re
from collections import deque

import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("sheet")
ap.add_argument("variant")
ap.add_argument("--cols", type=int, default=8)
ap.add_argument("--rows", type=int, default=4)
ap.add_argument("--height", type=int, default=40, help="hero height in x1 art pixels")
ap.add_argument("--colors", type=int, default=16)
ap.add_argument("--opaque", type=float, default=0.5, help="weighted opaque share for an opaque art pixel")
ap.add_argument("--outline", type=float, default=0.35, help="outline colour wins above this vote share")
ap.add_argument("--despeckle", type=int, default=1)
ap.add_argument("--keep", type=float, default=0.25, help="keep components >= this share of the largest")
ap.add_argument("--out", default=os.path.join("..", "assets", "hero"))
ap.add_argument("--prev", default="previews")
args = ap.parse_args()

# ---- layout shared by both variants (cell index = row * 8 + column) -------------
ANIMS = {
    "idle": {"frames": [8, 9, 10, 11], "fps": 6, "loop": True},
    "run": {"frames": [0, 1, 2, 3, 4, 5, 6, 7], "fps": 12, "loop": True},
    "jump-up": {"frames": [12], "fps": 1, "loop": False},
    "jump-down": {"frames": [13], "fps": 1, "loop": False},
    "crouch": {"frames": [14], "fps": 1, "loop": False},
    "hurt": {"frames": [15], "fps": 1, "loop": False},
    "throw": {"frames": [16, 17, 18], "fps": 15, "loop": False, "spawnFrame": 2},
    "crouch-throw": {"frames": [19, 20], "fps": 12, "loop": False, "spawnFrame": 1},
    "climb": {"frames": [21, 22], "fps": 6, "loop": True},
    "death": {"frames": [24, 25, 26, 27], "fps": 6, "loop": False},
}
LOOPS = {"idle", "run", "climb"}
SHIFTABLE = set(ANIMS["death"]["frames"])  # may move sideways to fit; others clip
DENS = {"x1": 1, "x2": 2}
CELL = 48
ANCHOR = (24, 46)  # pixel-edge coordinates inside an x1 cell: soles end on row 45

os.makedirs(args.out, exist_ok=True)
os.makedirs(args.prev, exist_ok=True)

a = np.asarray(Image.open(args.sheet).convert("RGB")).astype(np.int32)
H, W, _ = a.shape
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mn = np.minimum(r, b)
bg = ((r > 150) & (b > 150) & (g < 110) & (np.abs(r - b) < 90)) | \
     ((mn - g > 90) & (np.abs(r - b) < 110) & (mn > 120))
fg_all = ~bg
red = (r > 110) & (r > 1.8 * g) & (r > 1.3 * b)  # cape and scarf
cw, ch = W / args.cols, H / args.rows


def cell_box(idx):
    row, col = divmod(idx, args.cols)
    return int(round(col * cw)), int(round(row * ch)), int(round((col + 1) * cw)), int(round((row + 1) * ch))


def components(mask, step=2):
    """8-connected components on a 1/step grid. Returns label grid (step-scaled) and sizes."""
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


used = sorted({f for an in ANIMS.values() for f in an["frames"]})
frames = {}
log = []
for idx in used:
    x0, y0, x1, y1 = cell_box(idx)
    m = fg_all[y0:y1, x0:x1].copy()
    lab, sizes = components(m)
    if len(sizes) <= 1:
        log.append(f"cell {idx}: EMPTY")
        continue
    big = max(sizes[1:])
    keep = [i for i, s in enumerate(sizes) if i and s >= args.keep * big]
    dropped = [s for i, s in enumerate(sizes) if i and s < args.keep * big and s > 3]
    m &= np.isin(lab, keep)
    if dropped:
        log.append(f"cell {idx}: dropped detached pieces of {dropped} (grid units, largest {big})")
    ys, xs = np.nonzero(m)
    ybot = ys.max()
    hgt = ybot - ys.min() + 1
    # torso band: non-red opaque pixels between 35 % and 75 % of the frame height
    body = m & ~red[y0:y1, x0:x1]
    by, bx = np.nonzero(body)
    band = (by <= ybot - 0.35 * hgt) & (by >= ybot - 0.75 * hgt)
    cx = float(np.median(bx[band])) if band.any() else float(np.median(xs))
    frames[idx] = {"box": (x0, y0, x1, y1), "mask": m, "ybot": ybot, "cx": cx, "h": hgt}

idle_h = np.median([frames[i]["h"] for i in ANIMS["idle"]["frames"]])
K1 = idle_h / args.height
print(f"sheet {W}x{H}, cells {cw:.1f}x{ch:.1f}, idle height {idle_h:.0f} src px -> {K1:.3f} src px per x1 art pixel")

# loops: one shared centre offset per animation (relative to the cell origin)
for name in LOOPS:
    offs = [frames[i]["cx"] for i in ANIMS[name]["frames"]]
    med = float(np.median(offs))
    for i in ANIMS[name]["frames"]:
        frames[i]["cx"] = med


def sample(idx, K, cellpx, anchor):
    """One palette index per art pixel by a weighted vote of the block's opaque source
    pixels (centre counts most). The outline colour wins when it covers a good share
    of the block, so the 1-pixel outline stays closed."""
    f = frames[idx]
    x0, y0, x1, y1 = f["box"]
    pim = PIDX[y0:y1, x0:x1]
    m = f["mask"]
    out = np.full((cellpx, cellpx), -1, np.int32)
    ax, ay = anchor
    base = f["ybot"] + 1
    for j in range(cellpx):
        ya, yb = base + (j - ay) * K, base + (j + 1 - ay) * K
        ia, ib = int(np.floor(ya)), int(np.ceil(yb))
        if ib <= 0 or ia >= m.shape[0]:
            continue
        for i in range(cellpx):
            xa, xb = f["cx"] + (i - ax) * K, f["cx"] + (i + 1 - ax) * K
            ja, jb = int(np.floor(xa)), int(np.ceil(xb))
            if jb <= 0 or ja >= m.shape[1]:
                continue
            ia2, ib2, ja2, jb2 = max(ia, 0), min(ib, m.shape[0]), max(ja, 0), min(jb, m.shape[1])
            yy = (np.arange(ia2, ib2) + 0.5 - (ya + yb) / 2) / K
            xx = (np.arange(ja2, jb2) + 0.5 - (xa + xb) / 2) / K
            # weights: inside the block, peaked at the centre
            wy = np.clip(1 - np.abs(yy) * 1.2, 0, None)
            wx = np.clip(1 - np.abs(xx) * 1.2, 0, None)
            w = wy[:, None] * wx[None, :]
            mm = m[ia2:ib2, ja2:jb2]
            tot = w.sum()
            if tot <= 0:
                continue
            if (w * mm).sum() / tot < args.opaque:
                continue
            votes = np.bincount(pim[ia2:ib2, ja2:jb2][mm], weights=w[mm], minlength=len(PAL))
            if votes[OUTLINE] >= args.outline * votes.sum():
                out[j, i] = OUTLINE
            else:
                out[j, i] = int(np.argmax(votes))
    rgba = np.zeros((cellpx, cellpx, 4), np.uint8)
    o = out >= 0
    rgba[o, :3] = PAL[out[o]]
    rgba[o, 3] = 255
    return rgba


def fits(idx, K, cellpx, anchor):
    """Shift (in art px) needed so the frame stays inside the cell; clipped rows above."""
    f = frames[idx]
    ys, xs = np.nonzero(f["mask"])
    left = (xs.min() - f["cx"]) / K + anchor[0]
    right = (xs.max() + 1 - f["cx"]) / K + anchor[0]
    top = (ys.min() - f["ybot"] - 1) / K + anchor[1]
    shift = 0
    if left < 0:
        shift = int(np.ceil(-left))
    elif right > cellpx:
        shift = -int(np.ceil(right - cellpx))
    return shift, top


# one 16-colour palette per variant, MAXCOVERAGE on the clean opaque source pixels of
# all frames: pixels next to the background (the outer half of the outline, where the
# magenta bleeds in) and magenta-tinted pixels do not get a vote on the palette
def dilate(mask, n):
    out = mask.copy()
    for _ in range(n):
        o = out.copy()
        o[1:] |= out[:-1]; o[:-1] |= out[1:]; o[:, 1:] |= out[:, :-1]; o[:, :-1] |= out[:, 1:]
        out = o
    return out


edge = dilate(bg, 2) & ~bg
tinted = (r - g > 20) & (b - g > 20) & (b > 0.6 * r)
clean = ~edge & ~tinted
src_px = np.concatenate([a[f["box"][1]:f["box"][3], f["box"][0]:f["box"][2]][
    f["mask"] & clean[f["box"][1]:f["box"][3], f["box"][0]:f["box"][2]]] for f in frames.values()])
rng = np.random.default_rng(7)
src_px = src_px[rng.choice(len(src_px), size=min(len(src_px), 250000), replace=False)].astype(np.uint8)
side = int(np.ceil(np.sqrt(len(src_px))))
pad = np.repeat(src_px[:1], side * side, 0)
pad[: len(src_px)] = src_px
q = Image.fromarray(pad.reshape(side, side, 3)).quantize(
    colors=args.colors, method=Image.Quantize.MAXCOVERAGE, dither=Image.Dither.NONE)
PAL = np.asarray(q.getpalette()[: args.colors * 3], np.float64).reshape(-1, 3)
# refine with a few k-means steps: MAXCOVERAGE seeds keep rare colours (skin, gold),
# k-means moves the entries to where the pixels are (more armour greys, fewer reds)
X = src_px.astype(np.float64)
for _ in range(12):
    lab_ = np.argmin(((X[:, None, :] - PAL[None]) ** 2).sum(-1), 1)
    for k in range(len(PAL)):
        sel = X[lab_ == k]
        if len(sel):
            PAL[k] = sel.mean(0)
# keep the small gold buckle: if no entry is close to the gold pixels' mean, the most
# redundant entry (closest to another entry) becomes gold
gold = X[(X[:, 0] > 200) & (X[:, 1] > 150) & (X[:, 2] < 120)]
if len(gold) > 50:
    gm = gold.mean(0)
    if np.sqrt(((PAL - gm) ** 2).sum(1)).min() > 30:
        dd = np.sqrt(((PAL[:, None] - PAL[None]) ** 2).sum(-1)) + np.eye(len(PAL)) * 1e9
        PAL[int(np.argmin(dd.min(1)))] = gm
        print("gold entry forced:", np.round(gm))
PAL = np.round(PAL).astype(np.int32)
# colour fixes: purple cape shades (magenta spill in the AI image) back to crimson,
# the darkest colour becomes the dark navy outline
for k, (pr, pg, pb) in enumerate(PAL):
    if pr > pg + 30 and pb > pg + 30 and pb > 0.45 * pr:
        PAL[k] = (pr, pg, int(pg + (pb - pg) * 0.45))
OUTLINE = int(np.argmin(PAL.sum(1)))
if PAL[OUTLINE].sum() < 60:
    PAL[OUTLINE] = (20, 18, 40)
# palette index of every source pixel (nearest colour); the edge band is outline
flat = a.reshape(-1, 3)
PIDX = np.empty(len(flat), np.int32)
for s0 in range(0, len(flat), 200000):
    chunk = flat[s0:s0 + 200000]
    PIDX[s0:s0 + 200000] = np.argmin(((chunk[:, None, :] - PAL[None]) ** 2).sum(-1), 1)
PIDX = PIDX.reshape(H, W)
PIDX[edge] = OUTLINE
print("palette:", [tuple(int(v) for v in c) for c in PAL])

# sample both densities
sheets = {}
for tag, d in DENS.items():
    K = K1 / d
    cellpx = CELL * d
    anchor = (ANCHOR[0] * d, ANCHOR[1] * d)
    cells = {}
    for idx in frames:
        shift, top = fits(idx, K, cellpx, anchor)
        if shift and idx not in SHIFTABLE:
            log.append(f"{tag} cell {idx}: {abs(shift)} px clipped at the {'left' if shift > 0 else 'right'} cell edge")
            shift = 0
        if shift:
            frames[idx].setdefault("shift", {})[tag] = shift
            log.append(f"{tag} cell {idx}: shifted {shift:+d} px to stay inside the cell")
            frames[idx]["cx"] -= shift * K
            cells[idx] = sample(idx, K, cellpx, anchor)
            frames[idx]["cx"] += shift * K
        else:
            cells[idx] = sample(idx, K, cellpx, anchor)
        if top < 0:
            log.append(f"{tag} cell {idx}: top clipped by {-top:.1f} px")
    sheets[tag] = cells

def despeckle(c):
    """Replace lone pixels (no 4-neighbour of the same colour) whose 4-neighbours
    mostly agree on one colour. Outline, skin and gold pixels are kept (eyes,
    buckle)."""
    o = c[..., 3] > 0
    rgb = c[..., :3].astype(int)
    key = rgb[..., 0] * 65536 + rgb[..., 1] * 256 + rgb[..., 2]
    key[~o] = -1
    outline_key = int(PAL[OUTLINE][0]) * 65536 + int(PAL[OUTLINE][1]) * 256 + int(PAL[OUTLINE][2])
    protect = (key == outline_key) | ((rgb[..., 0] > 200) & (rgb[..., 1] > 140) & (rgb[..., 2] < 200) & (rgb[..., 0] > rgb[..., 2] + 40))
    hh, ww = key.shape
    pad = np.full((hh + 2, ww + 2), -2)
    pad[1:-1, 1:-1] = key
    nbs = np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]], -1)
    changed = 0
    for y, x in zip(*np.nonzero(o & ~protect)):
        nb = nbs[y, x]
        if (nb == key[y, x]).any():
            continue
        vals, cnt = np.unique(nb[nb >= 0], return_counts=True)
        if len(vals) and cnt.max() >= 3 and vals[np.argmax(cnt)] != outline_key:
            v = vals[np.argmax(cnt)]
            c[y, x, :3] = (v // 65536, v // 256 % 256, v % 256)
            changed += 1
    return changed


if args.despeckle:
    for tag in DENS:
        n = sum(despeckle(c) for c in sheets[tag].values())
        log.append(f"{tag}: despeckle changed {n} lone pixels")

# assemble sheets
for tag, d in DENS.items():
    cellpx = CELL * d
    out = np.zeros((cellpx * args.rows, cellpx * args.cols, 4), np.uint8)
    for idx, c in sheets[tag].items():
        row, col = divmod(idx, args.cols)
        out[row * cellpx:(row + 1) * cellpx, col * cellpx:(col + 1) * cellpx] = c
    fn = os.path.join(args.out, f"hero-{args.variant}-{tag}.png")
    Image.fromarray(out, "RGBA").save(fn, optimize=True)
    o = out[..., 3] > 0
    print(f"{fn}: {out.shape[1]}x{out.shape[0]}, {len(np.unique(out[o][:, :3], axis=0))} colours")

# per-frame stats at x1: height, feet row, centre
print("cell  anim          height  feet-row  bbox-x")
for name, an in ANIMS.items():
    for i in an["frames"]:
        c = sheets["x1"].get(i)
        if c is None:
            print(f"{i:4d}  {name:12s}  MISSING")
            continue
        ys, xs = np.nonzero(c[..., 3])
        print(f"{i:4d}  {name:12s}  {ys.max() - ys.min() + 1:6d}  {ys.max():8d}  {xs.min():3d}-{xs.max():3d}")
for line in log:
    print("note:", line)

# metadata (shared by both variants)
meta = {
    "cell": {"x1": [CELL, CELL], "x2": [CELL * 2, CELL * 2]},
    "anchor": {"x1": list(ANCHOR), "x2": [ANCHOR[0] * 2, ANCHOR[1] * 2]},
    "grid": {"columns": args.cols, "rows": args.rows},
    "variants": {"armour": "hero-armour", "shirt": "hero-shirt"},
    "animations": ANIMS,
    "notes": [
        "Frame indices count cells left-to-right, top-to-bottom (8 per row).",
        "anchor is in pixel-edge coordinates: the lowest sole pixel row is anchor.y - 1.",
        "spawnFrame: index inside the animation at whose start the game spawns the spear projectile "
        "(the hand is empty from that frame on; the frame before still holds the spear). "
        "The sheet never draws the flying spear.",
        "The simulation hitbox is 12x32 px (x1); anchor is its bottom centre.",
        "Every frame faces right; mirror for facing left. climb is a back view and needs no mirroring.",
    ],
}
txt = json.dumps(meta, indent=2)
# keep number arrays on one line
txt = re.sub(r"\[\s*([0-9,\s]+?)\s*\]", lambda m: "[" + ", ".join(v.strip() for v in m.group(1).split(",")) + "]", txt)
with open(os.path.join(args.out, "hero.json"), "w", encoding="utf-8") as fh:
    fh.write(txt + "\n")

# previews: all cells x4 on a dark background with faint cell borders and baseline,
# plus one GIF per animation
S = 4
for tag in ("x1",):
    sheet = Image.open(os.path.join(args.out, f"hero-{args.variant}-{tag}.png"))
    bgc = Image.new("RGBA", sheet.size, (58, 64, 88, 255))
    gd = np.asarray(bgc).copy()
    for k in range(0, sheet.width, CELL):
        gd[:, k, :3] = (70, 77, 104)
    for k in range(0, sheet.height, CELL):
        gd[k, :, :3] = (70, 77, 104)
        gd[k + ANCHOR[1], :, :3] = (96, 70, 70)
    bgc = Image.fromarray(gd, "RGBA")
    bgc.alpha_composite(sheet)
    bgc.resize((sheet.width * S, sheet.height * S), Image.NEAREST).convert("RGB").save(
        os.path.join(args.prev, f"hero-{args.variant}-x1-x4.png"))
    for name, an in ANIMS.items():
        if len(an["frames"]) < 2:
            continue
        ims = []
        for i in an["frames"]:
            row, col = divmod(i, args.cols)
            fr = sheet.crop((col * CELL, row * CELL, (col + 1) * CELL, (row + 1) * CELL))
            bgf = Image.new("RGBA", fr.size, (58, 64, 88, 255))
            bgf.alpha_composite(fr)
            ims.append(bgf.resize((CELL * S, CELL * S), Image.NEAREST).convert("RGB"))
        ims[0].save(os.path.join(args.prev, f"hero-{args.variant}-{name}.gif"), save_all=True,
                    append_images=ims[1:], duration=int(1000 / an["fps"]), loop=0)
print("previews written to", args.prev)
