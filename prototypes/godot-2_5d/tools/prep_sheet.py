"""Turns a raw painted sprite sheet (frames on a #FF00FF background) into one animation row of the hero sheet.

Usage: python tools/prep_sheet.py <raw.png> --grid CxR --frames N --anim <name> --height 180
           --out-png <sheet.png> --out-json <frames.json> [--append] [--fps F] [--auto-fps SPEED] [--ref-frame I] [--anchor-box] [--skip K]

Frames are read row by row from the grid. Each frame is keyed (despill, 1 px erosion, as in prep_layers.py),
scaled so the median figure height of the animation equals --height, put on a common foot line (lowest opaque
row) and centred on the head. One animation fills one row of the sheet (--anchor-box centres on the silhouette instead, for lying poses); --append adds a row to an existing sheet.
JSON per animation: row, frames, fps, size [w, h], foot_y, hand [[x, y], ...] (measured fist: the frontmost silhouette
extremity between 35 % and 75 % of the figure height, taken HAND_INSET px inside the edge), head [[x, y, w, h], ...]
(head box, top 22 % of the figure), foot_x (lowest point per frame).
--auto-fps SPEED: fps = SPEED / px per frame, where px per frame is the stance-foot travel between consecutive frames
with the same foot planted (see stance_step).
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import prep_layers

CELL = (280, 250)
FOOT_Y = 230
HAND_BAND = (0.35, 0.75)   # the fist is searched in this share of the figure height (from the top)
HAND_INSET = 6             # fist centre: this far inside the frontmost silhouette edge
HEAD_SHARE = 0.22   # the head box is the top 22 % of the figure


def load_cells(path, grid, n, skip=0):
    cols, rows = grid
    with Image.open(path) as im:
        a = np.asarray(im.convert('RGBA'))
        if im.mode == 'RGB':
            a = prep_layers.key_magenta(a[..., :3])
    ch, cw = a.shape[0] // rows, a.shape[1] // cols
    cells = [a[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] for r in range(rows) for c in range(cols)]
    return cells[skip:skip + n]


def bbox(al):
    ys = np.where((al > 0.5).any(1))[0]
    xs = np.where((al > 0.5).any(0))[0]
    return xs.min(), xs.max(), ys.min(), ys.max()


def resize(rgb, al, scale):
    h, w = al.shape
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    pm = np.dstack([rgb * al[..., None], al])
    ims = [Image.fromarray(pm[..., i]).resize(size, Image.LANCZOS) for i in range(4)]
    o = np.dstack([np.asarray(i) for i in ims]).astype(np.float32)
    a2 = np.clip(o[..., 3], 0, 1)
    c = np.clip(o[..., :3] / np.maximum(a2[..., None], 1e-4), 0, 1)
    # the scaled rim blends outline and key colour again: remove the remaining magenta tint from the soft edge
    spill = np.clip(np.minimum(c[..., 0], c[..., 2]) - c[..., 1], 0, 1) * (a2 < 0.97)
    c[..., 0] -= spill
    c[..., 2] -= spill
    return c, a2


def drop_specks(al, min_px=60):
    """Zeroes the alpha of opaque islands smaller than min_px (stray key leftovers next to the figure)."""
    solid = al > 0.5
    seen = np.zeros(solid.shape, bool)
    h, w = solid.shape
    for sy, sx in zip(*np.where(solid)):
        if seen[sy, sx]:
            continue
        stack, comp = [(sy, sx)], []
        seen[sy, sx] = True
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            for ny in (y - 1, y, y + 1):
                for nx in (x - 1, x, x + 1):
                    if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        if len(comp) < min_px:
            for y, x in comp:
                al[y, x] = 0.0
    return al


def stance_step(foot_x):
    """Pixels per frame the planted foot travels backwards, from the lowest-foot x of each frame of a cycle.

    A planted foot moves backwards relative to the body, so a step to a larger x is a foot switch and is skipped:
    only consecutive frames with the same foot planted count."""
    n = len(foot_x)
    back = [foot_x[i] - foot_x[(i + 1) % n] for i in range(n)]
    back = [b for b in back if b > 0]
    if not back:
        raise ValueError('no stance travel found')
    return sum(back) / len(back)


def find_fist(canvas, top, bottom):
    """Fist centre (x, y): frontmost silhouette extremity in the hand band, HAND_INSET px inside the edge."""
    h = bottom - top + 1
    y0, y1 = top + int(HAND_BAND[0] * h), top + int(HAND_BAND[1] * h)
    solid = canvas[y0:y1 + 1, :, 3] > 0.5
    xmax = int(np.where(solid.any(0))[0].max())
    ys = np.where(solid[:, max(0, xmax - HAND_INSET):].any(1))[0]
    return [xmax - HAND_INSET, int(y0 + round(ys.mean()))]


def process(cells, height, ref_frame=None, anchor_box=False):
    cleaned = [prep_layers.clean(c) for c in cells]
    heights = [bbox(al)[3] - bbox(al)[2] + 1 for _, al in cleaned]
    ref = float(np.median(heights)) if ref_frame is None else float(heights[ref_frame])
    scale = height / ref
    out, hands, heads, foot_x = [], [], [], []
    for rgb, al in cleaned:
        r, a = resize(rgb, al, scale)
        a = drop_specks(a)
        x0, x1, y0, y1 = bbox(a)
        head = a[y0:y0 + max(1, int((y1 - y0 + 1) * 0.25))] > 0.5
        hx = np.where(head.any(0))[0]
        anchor = int(round((hx.min() + hx.max()) / 2)) if not anchor_box else int(round((x0 + x1) / 2))
        dx, dy = CELL[0] // 2 - anchor, FOOT_Y - y1
        canvas = np.zeros((CELL[1], CELL[0], 4), np.float32)
        ys, xs = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        tx, ty = xs + dx, ys + dy
        ok = (tx >= 0) & (tx < CELL[0]) & (ty >= 0) & (ty < CELL[1])
        if not ok.all() and (a[~ok] > 0.5).any():
            raise ValueError('figure does not fit the cell; lower --height')
        canvas[ty[ok], tx[ok], :3] = r[ok]
        canvas[ty[ok], tx[ok], 3] = a[ok]
        out.append(canvas)
        hands.append(find_fist(canvas, y0 + dy, y1 + dy))
        rows = max(1, int(round((y1 - y0 + 1) * HEAD_SHARE)))
        hb = canvas[y0 + dy:y0 + dy + rows, :, 3] > 0.5
        hxs = np.where(hb.any(0))[0]
        heads.append([int(hxs.min()), int(y0 + dy), int(hxs.max() - hxs.min() + 1), rows])
        low = canvas[FOOT_Y - 2:FOOT_Y + 1, :, 3] > 0.5
        foot_x.append(float(np.where(low.any(0))[0].mean()) if low.any() else CELL[0] / 2)
    return out, hands, heads, foot_x


def run(raw, grid, n, anim, height, out_png, out_json, append, fps=8.0, auto_fps=None, ref_frame=None, anchor_box=False, skip=0):
    frames, hands, heads, foot_x = process(load_cells(raw, grid, n, skip), height, ref_frame, anchor_box)
    data = {}
    sheet = np.zeros((0, 0, 4), np.float32)
    if append and os.path.exists(out_json):
        data = json.load(open(out_json))
        with Image.open(out_png) as im:
            sheet = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
    if anim in data:
        row = data[anim]['row']
    else:
        row = max((v['row'] for v in data.values()), default=-1) + 1
    if auto_fps:
        step = stance_step(foot_x)
        fps = auto_fps / step
        print(f'{anim}: foot_x {[round(x, 1) for x in foot_x]}, stance travel {step:.2f} px per frame, fps {fps:.2f}')
    h = CELL[1] * (row + 1)
    w = max(sheet.shape[1], CELL[0] * n)
    big = np.zeros((max(h, sheet.shape[0]), w, 4), np.float32)
    big[:sheet.shape[0], :sheet.shape[1]] = sheet
    big[row * CELL[1]:(row + 1) * CELL[1], :] = 0
    for i, f in enumerate(frames):
        big[row * CELL[1]:(row + 1) * CELL[1], i * CELL[0]:(i + 1) * CELL[0]] = f
    data[anim] = {'row': row, 'frames': n, 'fps': round(fps, 2), 'size': list(CELL), 'foot_y': FOOT_Y,
                  'hand': hands, 'head': heads, 'foot_x': [round(x, 1) for x in foot_x]}
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    Image.fromarray((big * 255 + 0.5).astype(np.uint8), 'RGBA').save(out_png)
    with open(out_json, 'w') as fh:
        json.dump(data, fh, indent=1)
    return data


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('raw')
    p.add_argument('--grid', required=True)
    p.add_argument('--frames', type=int, required=True)
    p.add_argument('--anim', required=True)
    p.add_argument('--height', type=float, default=180)
    p.add_argument('--out-png', required=True)
    p.add_argument('--out-json', required=True)
    p.add_argument('--append', action='store_true')
    p.add_argument('--fps', type=float, default=8.0)
    p.add_argument('--auto-fps', type=float, default=None)
    p.add_argument('--anchor-box', action='store_true', help='centre on the silhouette box instead of the head (lying poses)')
    p.add_argument('--ref-frame', type=int, default=None, help='scale so this frame is --height tall (default: the median frame)')
    p.add_argument('--skip', type=int, default=0, help='first frame of the animation in the grid (several animations on one raw sheet)')
    a = p.parse_args()
    c, r = (int(v) for v in a.grid.lower().split('x'))
    run(a.raw, (c, r), a.frames, a.anim, a.height, a.out_png, a.out_json, a.append, a.fps, a.auto_fps, a.ref_frame, a.anchor_box, a.skip)
