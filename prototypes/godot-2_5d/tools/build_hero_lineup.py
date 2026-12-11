"""Builds the hero lineup: one standing frame per hero, keyed, scaled to its game height and placed on one foot line.

Usage (from the project folder): python tools/build_hero_lineup.py [--out art/heroes/lineup.png]

Korbin is frame 0 of `stand` in art/hero/hero_sheet.png (already processed). The other heroes are single figures on
#FF00FF in art/heroes/raw/<name>.png; each is keyed and scaled with prep_sheet.process to the height in HEIGHTS
(play pixels, Korbin = 180). The output is an RGBA PNG with real transparency, one 280 x 250 cell per hero, feet on
y = 230, plus art/heroes/lineup.json with the order and heights.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(__file__))
import prep_sheet

HEIGHTS = {
    'korbin': 180,
    'wicky': 176,
    'bruder-malz': 168,
    'nib': 135,
    'schwester-distel': 178,
    'grosse-berta': 200,
    'pip': 184,
    'sir-klapper': 182,
}


def korbin_frame():
    data = json.load(open('art/hero/hero_frames.json'))
    d = data['stand']
    w, h = d['size']
    with Image.open('art/hero/hero_sheet.png') as im:
        a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
    return a[d['row'] * h:(d['row'] + 1) * h, 0:w]


def hero_frame(name):
    cells = prep_sheet.load_cells(f'art/heroes/raw/{name}.png', (1, 1), 1)
    frames, _, _, _ = prep_sheet.process(cells, HEIGHTS[name])
    return frames[0]


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--out', default='art/heroes/lineup.png')
    out = p.parse_args().out
    names = [n for n in HEIGHTS if n == 'korbin' or os.path.exists(f'art/heroes/raw/{n}.png')]
    missing = [n for n in HEIGHTS if n not in names]
    if missing:
        print('missing raw, left out:', ', '.join(missing))
    frames = [korbin_frame() if n == 'korbin' else hero_frame(n) for n in names]
    sheet = np.concatenate(frames, axis=1)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    Image.fromarray((sheet * 255 + 0.5).astype(np.uint8), 'RGBA').save(out)
    json.dump({'order': names, 'height': HEIGHTS, 'size': list(prep_sheet.CELL), 'foot_y': prep_sheet.FOOT_Y},
              open(os.path.splitext(out)[0] + '.json', 'w'), indent=1)
    print(out, sheet.shape)


if __name__ == '__main__':
    main()
