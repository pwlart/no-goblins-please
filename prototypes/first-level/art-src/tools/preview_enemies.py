"""Review composite: hero, enemies, boss and items at x1 on the monastery mid layer, x3 nearest.

Usage (from art-src/): python tools/preview_enemies.py
Writes previews/enemies-mockup-x3.png. The night gradient and the dark ground strip are
only stand-ins for the code-drawn sky and tiles; feet stand on y = 166.
"""
import json
import os

import numpy as np
from PIL import Image

SP = os.path.join("..", "assets", "sprites")
W, H, S, GROUND = 478, 180, 3, 166


def frame(name, anim, k=0):
    """(image of one frame, anchor) from assets/sprites/<name>.json."""
    meta = json.load(open(os.path.join(SP, f"{name}.json"), encoding="utf-8"))
    cw, ch = meta["cell"]["x1"]
    idx = meta["animations"][anim]["frames"][k]
    row, col = divmod(idx, meta["grid"]["columns"])
    sheet = Image.open(os.path.join(SP, f"{name}-x1.png")).convert("RGBA")
    return sheet.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch)), meta["anchor"]["x1"]


t = np.linspace(0, 1, H)[:, None, None]
sky = (np.array((8, 12, 30)) * (1 - t) + np.array((44, 62, 104)) * t).repeat(W, 1).astype(np.uint8)
canvas = Image.fromarray(np.dstack([sky, np.full((H, W), 255, np.uint8)]), "RGBA")
canvas.alpha_composite(Image.open(os.path.join("..", "assets", "bg", "monastery-mid-x1.png")).convert("RGBA"))
g = np.asarray(canvas).copy()
g[GROUND:, :, :3] = (24, 26, 40)
g[GROUND, :, :3] = (52, 58, 74)
canvas = Image.fromarray(g, "RGBA")

# hero idle (48x48 cell, anchor 24,46)
hero = Image.open(os.path.join("..", "assets", "hero", "hero-armour-x1.png")).convert("RGBA").crop((0, 48, 48, 96))
canvas.alpha_composite(hero, (26 - 24, GROUND - 46))

placed = [  # name, animation, frame, anchor x, anchor y
    ("hollow", "walk", 0, 62, GROUND),
    ("censer", "open", 0, 100, GROUND),
    ("fiend", "perch", 0, 138, GROUND),
    ("bellbat", "fly", 1, 72, 100),
    ("fiend", "hover", 1, 150, 92),
    ("bellbat", "hang", 0, 112, 60),
    ("warden", "idle", 0, 228, GROUND),
]
for name, anim, k, x, y in placed:
    im, (ax, ay) = frame(name, anim, k)
    canvas.alpha_composite(im, (x - ax, y - ay))

items = ["armour", "knives", "flask", "sickle", "chicken", "candles", "chest-closed", "chest-open",
         "grave-1", "grave-2", "torch"]
for k, name in enumerate(items):
    im, (ax, ay) = frame("items", name)
    x = 296 + k * 16
    y = GROUND if name not in ("torch",) else GROUND - 30
    canvas.alpha_composite(im, (x - ax, y - ay))

os.makedirs("previews", exist_ok=True)
canvas.resize((W * S, H * S), Image.NEAREST).convert("RGB").save(os.path.join("previews", "enemies-mockup-x3.png"))
print("written previews/enemies-mockup-x3.png")
