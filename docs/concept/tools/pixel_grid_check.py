"""Check whether images sit on a consistent integer pixel grid (true upscaled pixel art).

Usage: python pixel_grid_check.py IMAGE [IMAGE ...]

For each candidate block size k, measure how much of the strong horizontal and
vertical edge energy falls on grid lines (best offset). True k-times upscaled pixel
art gives a share close to 1.0 at the right k. Images without a grid give roughly
1/k for every k. Also counts distinct colours, since true pixel art usually uses a
small palette.
"""
import sys
from PIL import Image
import numpy as np


def edge_profile(a, axis):
    d = np.abs(np.diff(a.astype(np.int32), axis=axis)).sum(axis=2)
    strong = d > 60
    return strong.sum(axis=0 if axis == 1 else 1).astype(float)


def grid_share(profile, k):
    total = profile.sum()
    if total == 0:
        return 0.0
    return max(profile[np.arange(off, len(profile), k)].sum() / total for off in range(k))


for path in sys.argv[1:]:
    img = Image.open(path).convert("RGB")
    a = np.asarray(img)
    px, py = edge_profile(a, 1), edge_profile(a, 0)
    colours = len(np.unique(a.reshape(-1, 3), axis=0))
    print(f"{path}: {img.width}x{img.height}, {colours} colours")
    print("   k : share of edges on the grid (no grid = 1/k)")
    for k in range(2, 13):
        s = (grid_share(px, k) + grid_share(py, k)) / 2
        print(f"  {k:2d} : {s:.2f}  ({s * k:.1f}x chance)")
