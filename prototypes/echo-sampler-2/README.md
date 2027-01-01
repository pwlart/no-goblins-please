# Echo sampler, round 2

The dark channel of the [first echo sampler](../echo-sampler/README.md) again, this time with the thrown skull, the chain and the force from [Totengeläut](../totengelaeut/README.md). Five ways to ring the bell, to compare and pick from. This is a throwaway: keep the parts that feel good, drop the rest.

Open [echo-sampler-2.html](echo-sampler-2.html) in a browser with WebGL2 on Windows, macOS or Linux. On GitHub, choose **Download raw file** first. No server, install or build needed, and it works offline.

Go left to the golden ladder. The page plays itself until you press a key. Sound is off until you press **Sound on**.

| | Version | How the echo works |
|---|---|---|
| ![](docs/skull-bell.webp) | **1 Skull bell** | The ping starts where your skull is: on your neck, rolling along or hanging on a ring. Hard bounces give a short glimmer for free. |
| ![](docs/heart.webp) | **2 Heart in the skull** | The bell beats by itself about every two seconds. J stops it: nothing sees you, and energy refills. |
| ![](docs/drain-light.webp) | **3 Drain the light** | Hold L and the circle of light collapses into your skull and returns energy. Lit monsters nearby are drained dry. |
| ![](docs/colours.webp) | **4 Colours on Q and E** | Red burns thorns, green grows a vine across a gap, blue freezes the axe. |
| ![](docs/drain-colour.webp) | **5 Drain the colour** | The same three colours, but you take them from lamps and coloured monsters. |

## Keys

| Key | Does |
|---|---|
| A D | Run, or swing on the chain |
| W S | Aim the throw up or low, or climb the chain |
| Space | Jump, also off the chain |
| J | Ping (version 2: stop and start the heart) |
| K | Throw the skull, press again to call it back |
| L | Pull sparks closer; in versions 3 and 5 also drain |
| Q E | Pick the colour in version 4 |

The arrow keys work like A D W S. 1 to 5 switch version, R repeats the channel, N makes a new one, P pauses, M is sound, F is full screen.

Throw the skull at a ring and it bites: now you hang on the chain. A bridge hangs from the red ring. Throw the skull in, stand still and press K or L to tear it down.

Shared rules: the more energy you have, the further a ping reaches. Unseen monsters cannot hurt you, but a ping lights them up, makes them dangerous after a short flicker and calls them. Orange laser monsters are always there. The skull kills both, and their energy streams into it. Standing still recharges up to 3. The gaps move with every new channel. Sliders and switches under the picture change all this.

The throws, the bounce, the chain and the force use Totengeläut's numbers, so they should feel the same. Two things differ: the straight throw flies flatter, and running and jumping are this sampler's own. The channel is its own too and shows nothing from Totengeläut's levels.

## Source

| File | Job |
|---|---|
| `src/rules.js` | All rules. No drawing, so it also runs in Node.js. |
| `src/bot.js` | Plays the channel by itself, for the demo and for the test |
| `src/draw.js` | The channel as a cloud of points, monsters, rings, chain, energy bar |
| `src/main.js`, `src/shell.html` | Version texts, input, sliders, page |
| `src/engine.js`, `src/figure.js` | Unchanged copies from the first echo sampler |

Run these in this directory with Node.js 22, no packages needed:

- `node build.cjs` writes `echo-sampler-2.html` again after a change.
- `node test.cjs` lets the bot play every version in 60 channels at two monster speeds and checks single rules. To save time, run the parts side by side: `node test.cjs 1` to `5` for one version each, `node test.cjs 9` for the single rules.

Code written with Claude. All sounds are synthesised in the browser.
