# Feasibility test: art without an artist

Status: 30 November 2026. This is a throwaway test, not game code. Nobody on the team draws or animates, so we tested what code and AI image generation can deliver on their own.

## Results

- **AI backgrounds work.** Once converted, they sit on a real pixel grid: we measured 100% of the edges on the 4× grid, against 0% before conversion.
- **Small characters and glow effects don't survive the conversion.** Light, flames and characters therefore have to come from code.
- **The AI sprite sheet was consistent across all 18 frames.** After conversion it works as an animation. We have not yet tested whether further sheets keep the same look, for example the hero without armour or the enemies.
- **The hero built in code** looks simpler. In return, every pose and the switch between armour and no armour come without extra images.

## Files

| File | What it is |
|---|---|
| `favourite-*-320x180.png`, `*-x4.png` | The two favourite concept images, converted to real pixel art (320×180, 32 colours) |
| `chatgpt-background-*.jpg` | AI backgrounds without characters, original |
| `background-*-pixelized-x3.png` | The same backgrounds converted (400×180, 32 colours) |
| `chatgpt-sprite-sheet.png` | AI sprite sheet of the hero, original: 8 run frames, 4 idle frames, 6 attack frames |
| `chatgpt-sprites-pixelized-x6.png`, `chatgpt-run-cycle-pixelized.gif` | The same sheet converted to 30 pixels high and 16 colours |
| `still-*.png` | Stills from the [test scene](../../demos/test-scene.html) |

The conversion scripts are in [../../tools](../../tools/README.md).
