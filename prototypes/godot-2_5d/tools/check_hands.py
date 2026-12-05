"""Draws every hero frame (x2) on a grey ground with its hand point (red cross) and head box (green): out/hand-punkte.png.

Usage: python tools/check_hands.py [out.png]
"""
import json
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..', 'art', 'hero')
Z = 2


def main(out):
    data = json.load(open(os.path.join(ART, 'hero_frames.json')))
    sheet = Image.open(os.path.join(ART, 'hero_sheet.png')).convert('RGBA')
    w, h = next(iter(data.values()))['size']
    cols = max(d['frames'] for d in data.values())
    board = Image.new('RGBA', (cols * w * Z, len(data) * h * Z), (110, 125, 150, 255))
    dr = ImageDraw.Draw(board)
    for name, d in data.items():
        for i in range(d['frames']):
            cell = sheet.crop((i * w, d['row'] * h, (i + 1) * w, (d['row'] + 1) * h)).resize((w * Z, h * Z), Image.NEAREST)
            ox, oy = i * w * Z, d['row'] * h * Z
            board.alpha_composite(cell, (ox, oy))
            x, y = d['hand'][i]
            dr.line((ox + x * Z - 8, oy + y * Z, ox + x * Z + 8, oy + y * Z), fill=(255, 0, 0, 255), width=2)
            dr.line((ox + x * Z, oy + y * Z - 8, ox + x * Z, oy + y * Z + 8), fill=(255, 0, 0, 255), width=2)
            hx, hy, hw, hh = d['head'][i]
            dr.rectangle((ox + hx * Z, oy + hy * Z, ox + (hx + hw) * Z, oy + (hy + hh) * Z), outline=(0, 255, 0, 255))
            dr.text((ox + 4, oy + 4), f'{name} {i}', fill=(255, 255, 255, 255))
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    board.convert('RGB').save(out)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'out', 'hand-punkte.png'))
