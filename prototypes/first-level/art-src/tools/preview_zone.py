"""Review mock-ups: x1 parallax layers over a simple vertical night gradient, x3 nearest.

Usage (from art-src/): python tools/preview_zone.py
Writes previews/<zone>-mockup-x3.png (960x540) for every zone, and
previews/<zone>-mockup-hero-x3.png with the armour hero (idle frame) for scale.
The sky gradient here is only a stand-in for the code-drawn sky.
"""
import os
import numpy as np
from PIL import Image

BG = os.path.join("..", "assets", "bg")
HERO = os.path.join("..", "assets", "hero")
W, H, S = 320, 180, 3
ZONES = {
    # zone: (sky top, sky bottom), parallax offsets (far, mid, near) in x1 pixels, hero x
    "monastery": (((8, 12, 30), (44, 62, 104)), (40, 150, 260), 206),
    "storm": (((10, 16, 22), (46, 66, 76)), (30, 120, 330), 150),
}


def tiled(layer, off):
    """A 320-wide window of a horizontally tiling layer starting at offset off."""
    w = layer.width
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    x = -(off % w)
    while x < W:
        out.alpha_composite(layer, (x, 0)) if x >= 0 else out.alpha_composite(layer.crop((-x, 0, w, H)), (0, 0))
        x += w
    return out


hero = None
hp = os.path.join(HERO, "hero-armour-x1.png")
if os.path.exists(hp):
    hero = Image.open(hp).crop((0, 48, 48, 96))  # idle frame 8

for zone, ((top, bot), offs, hx) in ZONES.items():
    t = np.linspace(0, 1, H)[:, None]
    sky = (np.array(top)[None, None] * (1 - t[..., None]) + np.array(bot)[None, None] * t[..., None])
    sky = np.repeat(sky, W, axis=1).astype(np.uint8)
    canvas = Image.fromarray(np.dstack([sky, np.full((H, W), 255, np.uint8)]), "RGBA")
    for name, off in zip(("far", "mid", "near"), offs):
        p = os.path.join(BG, f"{zone}-{name}-x1.png")
        if not os.path.exists(p):
            continue
        layer = Image.open(p).convert("RGBA")
        if name == "near" and hero is not None:
            with_hero = canvas.copy()
            with_hero.alpha_composite(hero, (hx - 24, 172 - 46))  # feet on y = 172
        canvas.alpha_composite(tiled(layer, off))
        if name == "near" and hero is not None:
            with_hero.alpha_composite(tiled(layer, off))
    canvas.resize((W * S, H * S), Image.NEAREST).convert("RGB").save(f"previews/{zone}-mockup-x3.png")
    if hero is not None:
        with_hero.resize((W * S, H * S), Image.NEAREST).convert("RGB").save(f"previews/{zone}-mockup-hero-x3.png")
    print("written", zone)
