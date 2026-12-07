"""Draws an overview picture of the hero lineup: every hero at 2x on the dark game background, with name and weapon.

Usage (from the project folder): python tools/hero_overview.py [--out out/heroes-overview.png]
Reads art/heroes/lineup.png and lineup.json (from tools/build_hero_lineup.py). For viewing only, not a game asset.
"""
import argparse
import json

from PIL import Image, ImageDraw, ImageFont

LABELS = {
    'korbin': ('Korbin', 'short spear'),
    'wicky': ('Wicky', 'torch'),
    'bruder-malz': ('Bruder Malz', 'fire flask'),
    'nib': ('Nib', 'daggers'),
    'schwester-distel': ('Schwester Distel', 'sickle'),
    'grosse-berta': ('Große Berta', 'cast-iron pan'),
    'pip': ('Pip', 'sling'),
    'sir-klapper': ('Sir Klapper', 'his own skull'),
}
BG = (20, 22, 31)
SCALE = 2


def font(size, bold=False):
    for name in (('arialbd.ttf' if bold else 'arial.ttf'), 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--out', default='out/heroes-overview.png')
    out = p.parse_args().out
    meta = json.load(open('art/heroes/lineup.json'))
    cw, ch = meta['size']
    sheet = Image.open('art/heroes/lineup.png').convert('RGBA')
    n = len(meta['order'])
    cell_w, text_h = cw * SCALE, 90
    img = Image.new('RGB', (cell_w * n, ch * SCALE + text_h), BG)
    d = ImageDraw.Draw(img)
    big, small = font(34, True), font(24)
    foot = meta['foot_y'] * SCALE
    d.line([(0, foot), (img.width, foot)], fill=(60, 64, 80), width=2)
    for i, key in enumerate(meta['order']):
        cell = sheet.crop((i * cw, 0, (i + 1) * cw, ch)).resize((cell_w, ch * SCALE), Image.NEAREST)
        img.paste(cell, (i * cell_w, 0), cell)
        name, weapon = LABELS.get(key, (key, ''))
        h = meta['height'][key]
        cx = i * cell_w + cell_w // 2
        d.text((cx, ch * SCALE + 12), name, font=big, fill=(240, 230, 210), anchor='mt')
        d.text((cx, ch * SCALE + 54), f'{weapon} · {h} px', font=small, fill=(170, 175, 195), anchor='mt')
    img.save(out)
    print(out, img.size)


if __name__ == '__main__':
    main()
