"""Turns a raw painted sprite sheet (frames on a #FF00FF background) into one animation row of the hero sheet.

Usage: python tools/prep_sheet.py <raw.png> --grid CxR --frames N --anim <name> --height 180
           --out-png <sheet.png> --out-json <frames.json> [--append] [--fps F] [--auto-fps SPEED] [--ref-frame I] [--anchor-box] [--skip K]
           [--glow <raw-glow.png> --out-glow <glow_sheet.png>]

Frames are read row by row from the grid. Each frame is keyed (despill, 1 px erosion, as in prep_layers.py),
scaled so the median figure height of the animation equals --height, put on a common foot line (lowest opaque
row) and centred on the head. One animation fills one row of the sheet (--anchor-box centres on the silhouette instead, for lying poses); --append adds a row to an existing sheet.
JSON per animation: row, frames, fps, size [w, h], foot_y, hand [[x, y], ...] (measured fist: the frontmost silhouette
extremity between 35 % and 75 % of the figure height, taken HAND_INSET px inside the edge), head [[x, y, w, h], ...]
(head box, top 22 % of the figure), foot_x (lowest point per frame).
--auto-fps SPEED: fps = SPEED / px per frame, where px per frame is the stance-foot travel between consecutive frames
with the same foot planted (see stance_step).
--glow: a second raw sheet (same grid and frame order, pure black background) is turned into alpha as in prep_flame
and placed with the exact scale and shift of the body frame of the same cell, so the glow follows the body. It is clipped
to the cell (warning if more than 2 % of the alpha is lost); the JSON entry gets "glow": true.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import prep_layers
import prep_flame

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


def resize(rgb, al, scale, despill=True):
    h, w = al.shape
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    pm = np.dstack([rgb * al[..., None], al])
    ims = [Image.fromarray(pm[..., i]).resize(size, Image.LANCZOS) for i in range(4)]
    o = np.dstack([np.asarray(i) for i in ims]).astype(np.float32)
    a2 = np.clip(o[..., 3], 0, 1)
    c = np.clip(o[..., :3] / np.maximum(a2[..., None], 1e-4), 0, 1)
    if despill:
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


def process(cells, height, ref_frame=None, anchor_box=False, placements=None, keep_y=False):
    """placements: optional list that receives (scale, dx, dy) of every frame (the glow pass reuses them).
    keep_y: floating figures: keep each frame's vertical position from the raw cell (the lowest frame sits on the foot line)
    instead of putting every frame's bottom on it."""
    cleaned = [prep_layers.clean(c) for c in cells]
    heights = [bbox(al)[3] - bbox(al)[2] + 1 for _, al in cleaned]
    ref = float(np.median(heights)) if ref_frame is None else float(heights[ref_frame])
    scale = height / ref
    low_y = max(bbox(resize(rgb, al, scale)[1])[3] for rgb, al in cleaned) if keep_y else None
    out, hands, heads, foot_x = [], [], [], []
    for rgb, al in cleaned:
        r, a = resize(rgb, al, scale)
        a = drop_specks(a)
        x0, x1, y0, y1 = bbox(a)
        head = a[y0:y0 + max(1, int((y1 - y0 + 1) * 0.25))] > 0.5
        hx = np.where(head.any(0))[0]
        anchor = int(round((hx.min() + hx.max()) / 2)) if not anchor_box else int(round((x0 + x1) / 2))
        dx, dy = CELL[0] // 2 - anchor, FOOT_Y - (y1 if low_y is None else low_y)
        if placements is not None:
            placements.append((scale, dx, dy))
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


def check_same_size(raw, glow):
    """The glow raw must have the same pixel size as the body raw, or the cells (and the placement) drift apart."""
    with Image.open(raw) as a, Image.open(glow) as b:
        if a.size != b.size:
            raise ValueError(f'glow raw is {b.size[0]} x {b.size[1]} px but body raw is {a.size[0]} x {a.size[1]} px; '
                             'they must have the same pixel size')


def load_glow_cells(path, grid, n, skip=0):
    """Glow raw sheet (pure black background) -> straight RGBA float cells in [0, 1], same grid order as load_cells."""
    cols, rows = grid
    with Image.open(path) as im:
        a = prep_flame.black_to_alpha(np.asarray(im.convert('RGB')))
    ch, cw = a.shape[0] // rows, a.shape[1] // cols
    cells = [a[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] for r in range(rows) for c in range(cols)]
    return [c.astype(np.float32) / 255 for c in cells[skip:skip + n]]


def place_glow(cells, placements):
    """Scales every glow cell and shifts it exactly like the body frame of the same index; clips to the cell."""
    if len(cells) != len(placements):
        raise ValueError(f'glow sheet has {len(cells)} frames, body has {len(placements)}')
    out = []
    for i, (cell, (scale, dx, dy)) in enumerate(zip(cells, placements)):
        r, a = resize(cell[..., :3], cell[..., 3], scale, despill=False)
        canvas = np.zeros((CELL[1], CELL[0], 4), np.float32)
        ys, xs = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        tx, ty = xs + dx, ys + dy
        ok = (tx >= 0) & (tx < CELL[0]) & (ty >= 0) & (ty < CELL[1])
        canvas[ty[ok], tx[ok], :3] = r[ok]
        canvas[ty[ok], tx[ok], 3] = a[ok]
        total = float(a.sum())
        lost = (total - float(a[ok].sum())) / total if total > 0 else 0.0
        if lost > 0.02:
            print(f'warning: glow frame {i} loses {lost * 100:.1f} % of its alpha outside the {CELL[0]} x {CELL[1]} cell')
        out.append(canvas)
    return out


def write_row(frames, n, row, out_png, base):
    """Puts one animation row into the sheet at out_png (base: existing sheet array or empty) and saves it."""
    h = CELL[1] * (row + 1)
    w = max(base.shape[1], CELL[0] * n)
    big = np.zeros((max(h, base.shape[0]), w, 4), np.float32)
    big[:base.shape[0], :base.shape[1]] = base
    big[row * CELL[1]:(row + 1) * CELL[1], :] = 0
    for i, f in enumerate(frames):
        big[row * CELL[1]:(row + 1) * CELL[1], i * CELL[0]:(i + 1) * CELL[0]] = f
    os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
    Image.fromarray((big * 255 + 0.5).astype(np.uint8), 'RGBA').save(out_png)


def read_sheet(path):
    with Image.open(path) as im:
        return np.asarray(im.convert('RGBA')).astype(np.float32) / 255


def run(raw, grid, n, anim, height, out_png, out_json, append, fps=8.0, auto_fps=None, ref_frame=None, anchor_box=False, skip=0,
        glow=None, out_glow=None, keep_y=False):
    if glow:
        check_same_size(raw, glow)
    placements = []
    frames, hands, heads, foot_x = process(load_cells(raw, grid, n, skip), height, ref_frame, anchor_box, placements, keep_y)
    if glow and not out_glow:
        raise ValueError('--glow needs --out-glow')
    glow_frames = place_glow(load_glow_cells(glow, grid, n, skip), placements) if glow else None
    data = {}
    sheet = np.zeros((0, 0, 4), np.float32)
    if append and os.path.exists(out_json):
        data = json.load(open(out_json))
        sheet = read_sheet(out_png)
    if anim in data:
        row = data[anim]['row']
    else:
        row = max((v['row'] for v in data.values()), default=-1) + 1
    if auto_fps:
        step = stance_step(foot_x)
        fps = auto_fps / step
        print(f'{anim}: foot_x {[round(x, 1) for x in foot_x]}, stance travel {step:.2f} px per frame, fps {fps:.2f}')
    if glow_frames is not None:
        gsheet = read_sheet(out_glow) if append and os.path.exists(out_glow) else np.zeros((0, 0, 4), np.float32)
        write_row(glow_frames, n, row, out_glow, gsheet)
    data[anim] = {'row': row, 'frames': n, 'fps': round(fps, 2), 'size': list(CELL), 'foot_y': FOOT_Y,
                  'hand': hands, 'head': heads, 'foot_x': [round(x, 1) for x in foot_x]}
    if glow_frames is not None:
        data[anim]['glow'] = True
    write_row(frames, n, row, out_png, sheet)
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
    p.add_argument('--glow', default=None, help='raw glow sheet on pure black, same grid and frame order as the body sheet')
    p.add_argument('--out-glow', default=None, help='glow sheet to write (same rows and columns as the body sheet)')
    p.add_argument('--keep-y', action='store_true', help='floating figure: keep the vertical bob of the raw frames (lowest frame on the foot line)')
    a = p.parse_args()
    c, r = (int(v) for v in a.grid.lower().split('x'))
    run(a.raw, (c, r), a.frames, a.anim, a.height, a.out_png, a.out_json, a.append, a.fps, a.auto_fps, a.ref_frame, a.anchor_box, a.skip, a.glow, a.out_glow, a.keep_y)
