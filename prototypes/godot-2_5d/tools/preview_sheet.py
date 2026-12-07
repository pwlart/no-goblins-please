"""Preview and edge check for one animation of a prepped sprite sheet.

Usage: python tools/preview_sheet.py <sheet.png> <frames.json> --anim <name> [--glow <glow_sheet.png>] --out <dir>

Writes into --out:
  <anim>-contact.png  every frame side by side on flat dark (#14161f), flat light (#d8d8d8) and a crop of the composited
                      monastery layers L0-L3 (game background), first at 100 %, then at 200 % (nearest neighbour)
  <anim>-size.png     frame 0 next to hero 'stand' frame 0 on one foot line (game scale, dark), line at the hero's head height
  <anim>.gif          the animation looping at its fps on the game background
The glow sheet (optional, same grid as the sheet) is added additively on top of the body.
Prints: max magenta tint left in edge pixels (0 < alpha < 1, min(R, B) - G > 0.08), stray opaque islands, figure height.
"""
import argparse
import functools
import json
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
HERO_SHEET = os.path.join(ROOT, 'art', 'hero', 'hero_sheet.png')
HERO_JSON = os.path.join(ROOT, 'art', 'hero', 'hero_frames.json')
BG_LAYERS = [os.path.join(ROOT, 'art', 'monastery', f'L{i}.png') for i in range(4)]   # L0 (opaque sky) under L1..L3
DARK = (0x14, 0x16, 0x1f)
LIGHT = (0xd8, 0xd8, 0xd8)
PINK_LIMIT = 0.08
SPECK_PX = 60   # islands below this size are stray (prep_sheet drops them)
BG_ORIGIN = (0, 505)   # x, y of the background crop in the composited layers: the 250 px band with the fewest soft layer edges


def read_rgba(path):
    with Image.open(path) as im:
        return np.asarray(im.convert('RGBA')).astype(np.float32) / 255


def cells(sheet, entry, row=None):
    """The frames of one animation row as a list of (H, W, 4) float arrays."""
    w, h = entry['size']
    r = entry['row'] if row is None else row
    return [sheet[r * h:(r + 1) * h, i * w:(i + 1) * w] for i in range(entry['frames'])]


def edge_pink(frame):
    """Per-pixel magenta tint of the soft edge (0 < alpha < 1); zero elsewhere."""
    a = frame[..., 3]
    tint = np.minimum(frame[..., 0], frame[..., 2]) - frame[..., 1]
    return np.where((a > 0) & (a < 1), tint, 0.0)


def island_sizes(alpha):
    """Sizes of the 8-connected opaque (alpha > 0.5) islands."""
    solid = alpha > 0.5
    seen = np.zeros(solid.shape, bool)
    h, w = solid.shape
    sizes = []
    for sy, sx in zip(*np.where(solid)):
        if seen[sy, sx]:
            continue
        stack, n = [(sy, sx)], 0
        seen[sy, sx] = True
        while stack:
            y, x = stack.pop()
            n += 1
            for ny in (y - 1, y, y + 1):
                for nx in (x - 1, x, x + 1):
                    if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        sizes.append(n)
    return sizes


def figure_height(frame):
    ys = np.where((frame[..., 3] > 0.5).any(1))[0]
    return int(ys.max() - ys.min() + 1) if len(ys) else 0


def measure(frames):
    """Edge pink (max tint, pixel count over the limit), stray islands (opaque islands < SPECK_PX px) and figure heights."""
    tint = max(float(edge_pink(f).max()) for f in frames)
    bad = sum(int((edge_pink(f) > PINK_LIMIT).sum()) for f in frames)
    stray = sum(sum(1 for s in island_sizes(f[..., 3]) if s < SPECK_PX) for f in frames)
    heights = [figure_height(f) for f in frames]
    return {'max_tint': max(tint, 0.0), 'pink_pixels': bad, 'stray_islands': stray, 'heights': heights}


@functools.lru_cache(maxsize=1)
def background_rgba():
    """L0..L3 of the monastery composited in order (L0 is fully opaque, so the result is too); loaded once."""
    out = read_rgba(BG_LAYERS[0])
    for path in BG_LAYERS[1:]:
        layer = read_rgba(path)
        a = layer[..., 3:4]
        out[..., :3] = out[..., :3] * (1 - a) + layer[..., :3] * a
        out[..., 3:4] = 1 - (1 - out[..., 3:4]) * (1 - a)
    return out


def background(w, h):
    """w x h crop of the composited game background (wraps around if the crop is wider than the image)."""
    bg = background_rgba()
    ys = (BG_ORIGIN[1] + np.arange(h)) % bg.shape[0]
    xs = (BG_ORIGIN[0] + np.arange(w)) % bg.shape[1]
    return bg[np.ix_(ys, xs)][..., :3]


def flat(w, h, colour):
    return np.broadcast_to(np.array(colour, np.float32) / 255, (h, w, 3)).copy()


def composite(bg, body, glow=None):
    """Body over the background, then the glow added on top (additive, clipped)."""
    out = bg * (1 - body[..., 3:4]) + body[..., :3] * body[..., 3:4]
    if glow is not None:
        out = out + glow[..., :3] * glow[..., 3:4]
    return np.clip(out, 0, 1)


def strip(bg_fn, body_frames, glow_frames):
    w, h = body_frames[0].shape[1], body_frames[0].shape[0]
    parts = [composite(bg_fn(w, h), b, glow_frames[i] if glow_frames else None) for i, b in enumerate(body_frames)]
    return np.concatenate(parts, axis=1)


def to_image(a, scale=1):
    im = Image.fromarray((a * 255 + 0.5).astype(np.uint8), 'RGB')
    return im.resize((im.width * scale, im.height * scale), Image.NEAREST) if scale != 1 else im


def contact_sheet(body_frames, glow_frames):
    strips = [strip(f, body_frames, glow_frames) for f in (lambda w, h: flat(w, h, DARK), lambda w, h: flat(w, h, LIGHT), background)]
    block = np.concatenate(strips, axis=0)
    one = to_image(block)
    two = to_image(block, 2)
    out = Image.new('RGB', (two.width, one.height + two.height), DARK)
    out.paste(one, (0, 0))
    out.paste(two, (0, one.height))
    return out


def size_image(frame, foot_y, glow, hero, hero_foot_y, hero_head_y):
    """Hero and figure side by side on one shared foot line (each cell is placed by its own foot_y, so cells of
    different size still line up), dark background, yellow line at the hero's head height."""
    line = max(foot_y, hero_foot_y)
    below = max(frame.shape[0] - foot_y, hero.shape[0] - hero_foot_y)
    h = line + below
    width = hero.shape[1] + frame.shape[1]
    canvas = flat(width, h, DARK)
    x = 0
    for cell, fy, g in ((hero, hero_foot_y, None), (frame, foot_y, glow)):
        y = line - fy
        ch, cw = cell.shape[:2]
        canvas[y:y + ch, x:x + cw] = composite(canvas[y:y + ch, x:x + cw], cell, g)
        x += cw
    px = np.asarray(to_image(canvas)).copy()
    px[line - hero_foot_y + hero_head_y, :] = (255, 255, 0)
    return Image.fromarray(px)


def make_gif(path, body_frames, glow_frames, fps):
    imgs = [to_image(composite(background(*reversed(f.shape[:2])), f, glow_frames[i] if glow_frames else None))
            for i, f in enumerate(body_frames)]
    imgs[0].save(path, save_all=True, append_images=imgs[1:], duration=max(1, round(1000 / fps)), loop=0)


def run(sheet_path, json_path, anim, out_dir, glow_path=None):
    with open(json_path) as fh:
        data = json.load(fh)
    if anim not in data:
        raise ValueError(f'animation {anim!r} not in {json_path}')
    entry = data[anim]
    body = cells(read_rgba(sheet_path), entry)
    glow = cells(read_rgba(glow_path), entry) if glow_path else None
    os.makedirs(out_dir, exist_ok=True)
    contact_sheet(body, glow).save(os.path.join(out_dir, f'{anim}-contact.png'))
    with open(HERO_JSON) as fh:
        hero_data = json.load(fh)['stand']
    hero = cells(read_rgba(HERO_SHEET), hero_data)[0]
    size_image(body[0], int(entry['foot_y']), glow[0] if glow else None, hero, int(hero_data['foot_y']), int(hero_data['head'][0][1])).save(os.path.join(out_dir, f'{anim}-size.png'))
    make_gif(os.path.join(out_dir, f'{anim}.gif'), body, glow, entry['fps'])
    m = measure(body)
    m['hero_height'] = figure_height(hero)
    return m


def report(anim, m):
    hs = m['heights']
    print(f"{anim}: max edge tint {m['max_tint']:.3f} ({m['pink_pixels']} pink edge pixels), stray islands {m['stray_islands']}, "
          f"figure height {int(np.median(hs))} px (frames {min(hs)}-{max(hs)}, hero {m['hero_height']} px)")


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('sheet')
    p.add_argument('frames_json')
    p.add_argument('--anim', required=True)
    p.add_argument('--glow', default=None, help='glow sheet with the same grid as the sheet (optional)')
    p.add_argument('--out', required=True)
    a = p.parse_args()
    report(a.anim, run(a.sheet, a.frames_json, a.anim, a.out, a.glow))
