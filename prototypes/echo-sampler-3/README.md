# Echo sampler, round 3

The dark channel of the [first echo sampler](../echo-sampler/README.md) once more. Three things are now in every version: you drain colours with your skull, you switch between them with Q and E, and the skull is the bell, with the throw, chain and force from [Totengeläut](../totengelaeut/README.md). The five versions differ in how you spend the colours. This is a throwaway: keep the parts that feel good, drop the rest.

Open [echo-sampler-3.html](echo-sampler-3.html) in a browser with WebGL2 on Windows, macOS or Linux. On GitHub, choose **Download raw file** first. No server, install or build needed, and it works offline.

Go left to the golden ladder. The page plays itself until you press a key. Sound is off until you press **Sound on**.

| | Version | How the colours work |
|---|---|---|
| ![](docs/three-tanks.webp) | **1 Three tanks** | Each colour has its own stock of 3. A coloured ping uses 1. |
| ![](docs/fetch-it-back.webp) | **2 Fetch it back** | One charge per colour. Drain the circle while it glows and the charge returns. |
| ![](docs/colour-in-the-throw.webp) | **3 Colour in the throw** | Pings stay white. The thrown skull carries the colour and bursts where it hits, or in the air when you press K again. |
| ![](docs/colour-sees-colour.webp) | **4 Colour sees colour** | Coloured monsters and steps of light show only in their own colour. The steps carry you only while it shines. |
| ![](docs/heart-with-colours.webp) | **5 Heart with colours** | The bell beats by itself in the chosen colour. Switching brings the next beat at once. |

Red burns thorns, green grows a vine across a gap, blue freezes the axe and monsters. Colours come from lamps, which refill after about 8 seconds, and from coloured monsters: a throw gives 1 charge, draining gives 2. When a colour is empty you are back to white.

## Keys

| Key | Does |
|---|---|
| A D | Run, or swing on the chain |
| W S | Aim the throw up or low, or climb the chain |
| Space | Jump, also off the chain |
| J | Ping (version 5: stop and start the heart) |
| K | Throw the skull, press again to call it back |
| L | Hold to drain lamps, lit monsters and your own circle of light; also pulls sparks and the hanging bridge |
| Q E | Switch between white and the colours you have |

The arrow keys work like A D W S. 1 to 5 switch version, R repeats the channel, N makes a new one, P pauses, M is sound, F is full screen.

Throw the skull at a ring and it bites: now you hang on the chain. A bridge hangs from the red ring. Throw the skull in, stand still and press K or L to tear it down.

Shared rules: the more energy you have, the further a ping reaches. Unseen monsters cannot hurt you, but a ping lights them up, makes them dangerous after a short flicker and calls them. Orange laser monsters are always there. The skull kills both, and their energy streams into it. Standing still recharges up to 3. The gaps move with every new channel. Sliders and switches under the picture change reach, duration, cost and monsters.

## Source

| File | Job |
|---|---|
| `src/rules.js` | All rules. No drawing, so it also runs in Node.js. |
| `src/bot.js` | Plays the channel by itself, for the demo and for the test |
| `src/draw.js` | The channel as a cloud of points, monsters, rings, lamps, colour stock, energy bar |
| `src/main.js`, `src/shell.html` | Version texts, input, sliders, page |
| `src/engine.js`, `src/figure.js` | Unchanged copies from the first echo sampler |

Run these in this directory with Node.js 22, no packages needed:

- `node build.cjs` writes `echo-sampler-3.html` again after a change.
- `node test.cjs 1` to `5` lets the bot play that version in 60 channels at two monster speeds, `node test.cjs 9` checks single rules. They don't depend on each other, so run them side by side. `node test.cjs` runs everything in turn.

Code written with Claude. All sounds are synthesised in the browser.
