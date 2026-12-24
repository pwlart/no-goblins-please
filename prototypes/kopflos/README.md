# Kopflos

A short 2.5D playtest about Sir Klapper, the skeleton from the [hero concept](../../docs/concept/heroes.md). His skull is his weapon and also his lamp. Throw it and the light goes with it.

![The skull lights the graveyard while its owner jumps a gap without it.](docs/grave.jpg)

[Play online](https://www.pwl.art/no-goblins-please/kopflos/) or open [kopflos.html](kopflos.html) in a browser with WebGL2 on Windows, macOS or Linux. On GitHub, choose **Download raw file** first. The saved HTML works offline on its own. Press **Enter** or tap the title to take over from the demo. Press **L** to switch between English and German.

| Action | Keyboard | Gamepad |
|---|---|---|
| Run | Arrows or A/D | Stick or D-pad |
| Jump, hold for height | Space or K | Bottom button |
| Throw the head, press again to recall it | X, J or C | Left or right button |
| Aim the throw | Up or Down | Stick or D-pad |
| Sound, language, title | M, L, Esc | |

Touch screens get on-screen buttons.

## What happens

1. **Graveyard.** Learn the jump and the throw. The first hit costs the armour, the second one the bones.
2. **Crypt.** Almost dark. Roll the skull ahead (Down + X) to see spikes and beetles. Take the rubber chicken.
3. **Nib steals the skull.** Follow the light and throw the chicken (X) to lure him back. At the closed door he runs out of road, so the chase always ends.
4. **Bell tower.** Fight the Bell Warden. A hit on the bell counts double.

![Nib runs off with the glowing skull while the rubber chicken flies after him.](docs/nib.jpg)
![The Bell Warden sends shock waves along the tower.](docs/wave.jpg)

## Source and checks

| File | Job |
|---|---|
| `src/sim.js` | Level, rules and bot. No DOM, clock or `Math.random`, so a seed always repeats. |
| `src/gl.js` | WebGL2 renderer: moon and skull shadows, ray-marched fog, rain, bloom |
| `src/world.js`, `src/actors.js` | Scenery and characters built from five primitive shapes |
| `src/audio.js` | Synthesised music and effects |
| `src/main.js` | Input, camera, particles, text and frame loop |

From this directory, with Node.js 22:

```sh
node build.cjs                      # writes kopflos.html
node --test tests/sim.test.cjs      # rules, and the bot finishing the route with five seeds
```

For the browser checks, reuse the first level’s Playwright installation. In a POSIX shell, still in `prototypes/kopflos/`, run the following.

```sh
(cd ../first-level && npm ci && npx playwright install chromium)
export NODE_PATH="$PWD/../first-level/node_modules"
node tests/live.cjs                 # keyboard and touch in Chromium
mkdir -p ../../build/kopflos
node tests/shots.cjs ../../build/kopflos 960
```

Add `?q=mid` or `?q=low` to the address for slower graphics cards. The game also lowers its resolution by itself when frames take too long.

All art, music, text and code here were made for this project. No external assets or libraries are used.

## Open for a playtest

The checks ran with software rendering. Frame rate on a real graphics card, the feel of the jump and the sound mix still need a person. First question: **in the crypt, do you throw the skull to see, or only to hit?**
