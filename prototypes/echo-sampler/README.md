# Echo sampler

One dark channel, five ways to play with an echo. It follows *Bell echo* from the [laser show studies](../laser-studies/README.md): you see only what your ping touches, and the ping costs energy. This is a throwaway to pick from: keep the parts that feel good, drop the rest.

Open [echo-sampler.html](echo-sampler.html) in a browser with WebGL2 on Windows, macOS or Linux. On GitHub, choose **Download raw file** first. No server, install or build needed, and it works offline.

Sir Klapper has fallen in from the level above. Go left to the golden ladder. The page plays itself until you press a key. Sound is off until you press **Sound on**.

| | Version | How the echo works |
|---|---|---|
| ![](docs/measure.webp) | **1 Measure** | Tap for a small circle, hold for a larger and dearer one. |
| ![](docs/reserve.webp) | **2 Reserve** | The more energy you have, the further a ping reaches. |
| ![](docs/heartbeat.webp) | **3 Heartbeat** | The bell rings by itself every two seconds. Hold the echo key for silence, which recovers energy. |
| ![](docs/throw.webp) | **4 Thrown echo** | The ping starts where your skull lands, and the monsters walk there. |
| ![](docs/colours.webp) | **5 Coloured echo** | Red burns thorns, green grows a vine across a gap, blue freezes the axe. Up and Down pick the colour. |

Arrows or A/D run, Space jumps, X or J is the echo, C or K throws the skull, Up throws upwards. 1 to 5 switch version, R repeats the channel, N makes a new one, P pauses, F is full screen.

Shared rules: dark monsters cannot hurt you while you don't see them, but a ping makes them real after a short flicker and calls them. Orange laser monsters are always there. Golden sparks and monsters you hit give energy. The gaps move with every new channel. Sliders under the picture change reach, how long things stay visible, cost and monster speed.

## Source

| File | Job |
|---|---|
| `src/rules.js` | All rules and a bot that plays them. No drawing, so it also runs in Node.js. |
| `src/draw.js` | The channel as a cloud of points, monsters, rings, energy bar |
| `src/main.js`, `src/shell.html` | Version texts, input, sliders, page |
| `src/engine.js`, `src/figure.js` | Unchanged copies from the laser show studies |

Run these in this directory with Node.js 22, no packages needed:

- `node build.cjs` writes `echo-sampler.html` again after a change.
- `node test.cjs` lets the bot play every version in 60 channels at two monster speeds and checks the shared rules. It takes about 20 seconds.

Code written with Claude. All sounds are synthesised in the browser.
