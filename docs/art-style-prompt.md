# Art style prompt

Use this file every time new art is generated (ChatGPT image generation, Codex CLI or any other image model), so that new pictures match the art we already have. Paste the **style block** into the prompt, add the block for the kind of asset, then describe the new thing. Always attach at least one reference image from the list below.

## Reference images

Attach the one closest to the new asset. The model copies an attached image much more reliably than words.

| Kind of asset | Attach |
|---|---|
| Night / indoor / monastery scenes | `docs/concept/art/chatgpt-concepts/01-moonlit-monastery.jpg` |
| Storm / outdoor / weather scenes | `docs/concept/art/chatgpt-concepts/05-storm-bridge.jpg` |
| The hero, or a new humanoid character | `prototypes/godot-2_5d/art/hero/raw/stand.png` |
| Object-like or "cursed item" monsters | `prototypes/godot-2_5d/art/enemies/raw/walk2.png` (candle monster) |
| Creature monsters | `prototypes/godot-2_5d/art/enemies/raw/fly.png` (toad gargoyle) |

## Style block (always paste)

```text
Art style: detailed painterly pixel art for a dark-fantasy 2D side-scrolling platformer, in the exact style of the attached reference. Visible chunky pixels with a soft painted finish (not flat retro 8-bit, not smooth digital painting, not 3D render). Every figure and object has a crisp dark near-black outline, 1-2 pixels thick. Shading is soft and painterly with a few hand-placed highlight pixels; no dithering patterns, no gradients that look airbrushed.
Mood: gothic and eerie but a little funny and cute, never gory. Night time. Old, mossy, crumbling medieval stone: monasteries, bell towers, arches, aqueducts, bridges, castles.
Palette: cool and dark overall - deep navy, slate blue, blue-grey stone, purple-grey shadows, desaturated teal. Warm accents only where there is fire or magic: torch orange, candle gold, ember yellow-orange glow with a soft halo. Accent colours used sparingly: blood-red cloth (banners, the hero's cape), crimson and wine-red ivy leaves, moss and olive green, small purple flowers. Cold white-blue moonlight and lightning as the only bright cool light.
Light: strong contrast between cold blue ambient light and small warm light sources; warm light spills onto nearby stone. Light mist and fog in the depths.
Characters and monsters: small, stocky, chibi-like proportions (head about one third of the body height), readable silhouettes, big simple shapes, glowing eyes (yellow or orange) for anything alive or cursed.
```

## Animation sheets ready for the game

The game needs every animation as frames with a real transparent background, the same scale in every frame and a common foot line. The image model does not deliver that directly. Asking it for a "transparent background" usually gives a painted grey checkerboard, or a soft halo that never comes out cleanly. So we never ask for transparency. We ask for a flat key colour, and our tools turn it into transparency:

- **Solid parts** (body, armour, wax, stone) on flat magenta `#FF00FF`. `tools/prep_sheet.py` removes the magenta, takes the pink tint off the edge pixels, trims the edge by 1 px, scales the frames to one height, aligns them on the foot line and writes the sheet plus a `*_frames.json`.
- **Glowing parts** (flames, magic, sparks, glow halos) on flat black `#000000`. `tools/prep_flame.py` turns black into transparency (brightness becomes alpha), so soft glows keep their soft edge and are drawn additively in the game.

This is why glow and body must **never be painted into the same picture**. A glow on magenta mixes with the pink, and no keying gets the fringe clean again. That is what makes the edges look "cut out with scissors". Every animation with glow is generated in two passes on the same grid: pass A without any glow, pass B only the glow.

### Pass A: body (always)

```text
<style block>

Use the attached image as the exact character and style reference: <name and every colour and part, e.g. "hooded knight, black face with two glowing yellow eyes, red cape, white/silver armour, brown belt with gold buckle, brown boots">. Match the rendering style of the reference exactly (same painterly pixel look, outlines, colours, shading, same body proportions), drawn crisp and large.
Create a NEW side-view sprite sheet of this exact <character/creature> doing <ANIMATION> for a 2D side-scrolling platformer.
Layout: a clean grid of <C> columns x <R> rows, read left to right, top to bottom, every cell the same size, on a flat pure magenta (#FF00FF) background with no gradient, no noise and no vignette. Identical scale in every frame, facing <RIGHT for the hero / LEFT for enemies>, feet on the same ground line in every frame, the figure takes about 70 % of the cell height, generous spacing so nothing touches a neighbour or the image edge. Unused cells stay plain magenta. No text, no frame lines, no ground, no ground shadow, no background objects.
Clean edges: every part of the figure ends in its crisp dark outline directly against the magenta. NO glow, NO light halo, NO sparks, NO smoke, NO motion blur, NO speed lines and NO semi-transparent parts outside the outline. Glowing eyes or runes are painted as bright solid pixels inside the outline only. Never use magenta, pink or purple-pink directly next to the outline.
Exactly <N> frames: <frame by frame, e.g. "1 contact, 2 down, 3 passing, 4 up, ..."; for a loop: "frame N leads smoothly back into frame 1">.
```

### Pass B: glow and effects (only if the animation has any)

Attach the pass-A sheet as the position reference.

```text
Use the attached sprite sheet only as the position and timing reference. Paint ONLY the light effects of this animation on the SAME grid: <C> columns x <R> rows, same cell size, same positions, so that each effect sits exactly where it belongs on the figure in that frame: <list the effects, e.g. "the glow around the eyes", "the torch flame and its sparks", "a purple magic swirl around the hands in frames 3-5">.
Do NOT paint the figure itself: no body, no outline, no silhouette. Background pure flat black (#000000) everywhere, no gradients, no vignette, no frame lines, no text.
Painted pixel-art style matching the reference: soft glow that fades smoothly into the black, bright core, a few single sparks. NO white: the brightest pixel stays a saturated light colour (light yellow for fire, light violet for magic, light cyan for lightning).
```

### Size in the game

The game screen is 1920 x 1080 play pixels. The size of a figure in the game is set only by `--height` in `prep_sheet.py` (the figure height in play pixels after processing), not by the size of the generated picture. Pick it from this table, so new figures fit next to the existing ones:

| Figure | `--height` | Share of the screen height |
|---|---|---|
| Hero (reference) | 180 (run 172, hurt 165) | 1/6 |
| Candle monster | 170 (dead 124) | a bit smaller than the hero |
| Toad gargoyle | 140 sitting, 150 flying, up to 170 for wide poses | about 0.8 x hero |
| New small monster (rat, wisp, bat) | 90 to 120 | half to two thirds of the hero |
| New hero-sized monster | 160 to 190 | like the hero |
| New big monster or mini-boss | 220 to 240 | fits the 250 px cell; bigger needs a larger cell in `prep_sheet.py` |

Rules:
- Within one figure, give every animation a height that keeps the **body** the same size (a crouching or lying pose gets a smaller `--height`, a pose with spread wings a larger one). Use `--ref-frame` to scale on a neutral frame.
- Write the height into the prompt as a relation too ("about as tall as the hero", "half the hero's height"), and attach the hero next to a new monster, so the model draws matching detail and outline thickness for that size.
- Check every new figure next to the hero at game size before keeping it.

### Frames and sizes the game expects

- Hero: 4 to 8 frames per animation, 4 x 2 grid. Enemies: 6 frames, 3 x 2 grid. One animation per sheet; a second animation on the same sheet only if the grid has room (it is cut with `--skip`).
- After processing, every frame is a 280 x 250 px cell, feet at y = 230, figure about 170 to 180 px tall. Generate large (1024 px or more per side) so the frames are scaled down, never up.
- Loops (walk, run, fly, idle) need frame N to lead back into frame 1. One-shot animations (hurt, throw, death) end on a held pose.
- The figure must not move across the cell: the tool centres on the head (or the whole silhouette for lying poses), so a jump or lunge is drawn in place and the game moves the sprite.

### Processing

Body pass (one line per animation, see `tools/build_candle_sheet.sh` as the example):

```sh
python tools/prep_sheet.py art/enemies/raw/<raw>.png --grid 3x2 --frames 6 --anim walk --height 170 --fps 8 \
  --out-png art/enemies/<name>_sheet.png --out-json art/enemies/<name>_frames.json [--append]
```

Glow pass: `python tools/prep_flame.py <raw-glow>.png <out>.png <cols> <rows>`. Note: `prep_flame.py` aligns every frame on the base of the flame, not on the figure, so it only fits effects that sit in one place (like a torch flame). An effect that has to follow the body frame by frame needs the same scaling and alignment as the body pass. `prep_sheet.py` cannot do that yet.

### Check before keeping it

- Look at the processed sheet on a dark and on a light background at 100 % and 200 %: no pink rim, no stray pixels, no hard cut-off at the end of a glow.
- Play the loop in the game (or as a GIF): no jumping in size or position, the feet stay on the line.
- Keep both raw images and both prompts as `prompt-<anim>.txt` and `prompt-<anim>-glow.txt` next to them in `art/<group>/raw/`.

## Add for background layers

```text
This is one depth layer for a parallax game background, 16:9. Same painting style, colours and lighting as the attached painting. Show ONLY <the layer content>. Everything else is flat pure magenta (#FF00FF). No characters, no text, no rain streaks (rain is added in the game).
```

When cutting a layer out of an existing painting, also say: "Output the SAME scene at the SAME aspect ratio, same composition, same positions and scale of everything; trace it, do not recompose."

## Add for props, items and effects

```text
A single <object> as a game prop, side view, centred on a flat pure magenta (#FF00FF) background, crisp dark outline, same painterly pixel style and palette as the reference. No text, no ground, no shadow. <For animated effects: N frames in one row, identical scale, loopable.>
```

## Avoid

- Clean vector or cartoon look, anime faces, photo-realism, 3D look.
- Bright saturated daylight colours, pastel colours, neon (except magic or lightning).
- Blood and gore; monsters are grumpy or creepy, not disgusting.
- Visible faces on the hero: the hood stays black with only two glowing yellow eyes.
- Lettering, logos, UI or watermarks in the image.

## Check before keeping a picture

Put the new picture next to the reference at the same size and check: outline thickness, pixel size, how dark the scene is, warm-versus-cold light, and the figure's proportions. If one of them is off, regenerate rather than fixing it in the game. Keep the final prompt as `prompt-<name>.txt` next to the raw image, like the existing ones in `prototypes/godot-2_5d/art/*/raw/`.
