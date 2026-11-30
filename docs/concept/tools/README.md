# Concept tools

Small Python scripts from the [feasibility test](../art/feasibility/README.md). They need Python 3 with Pillow and NumPy.

| Script | What it does |
|---|---|
| `pixelize.py` | Converts an AI image with a pixel look into real pixel art: area downsampling, fixed palette without dithering and a nearest-neighbour preview |
| `sprites.py` | Slices an AI sprite sheet into frames, removes the magenta background and converts all frames to one shared pixel grid and palette |
| `pixel_grid_check.py` | Measures whether an image sits on a real pixel grid |

Example:

```sh
python pixelize.py ../art/chatgpt-concepts/05-storm-bridge.jpg storm-320.png storm-320-x4.png 320 32
python pixel_grid_check.py storm-320-x4.png
```

These scripts are throwaway tools for the concept phase, not part of the game build.
