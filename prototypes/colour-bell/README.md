# Colour bell

One channel in one HTML file, and the version we keep refining. Lasers burn it into an old wall, as in the [laser show studies](../laser-studies/README.md) “Burned into concrete”, “Wall of the dead” and “The reaper”. You drain colours and switch them, throw your skull, and a great bell rung in a colour changes the age of the whole channel. Below lies a dark underworld where you see only what your ping touches, as in the [echo samplers](../echo-sampler-3/README.md). Above is a sky that only the snake can reach. Now and then the Reaper cuts the lasers, and the channel goes dark too.

Open [colour-bell.html](colour-bell.html) in a browser with WebGL2 on Windows, macOS or Linux. On GitHub, choose **Download raw file** first. No server, install or build needed, and it works offline.

Go left to the golden ladder. The page plays itself until you press a key. Sound is off until you press **Sound on**.

## Three colours, three ages

| | Colour | Age | What changes |
|---|---|---|---|
| ![](docs/then.webp) | **Red** | **Then** | A golden cathedral. The stone bridge stands, monsters are still statues, there are no thorns. The gate is shut. |
| ![](docs/now.webp) | **Green** | **Now** (start) | Bare concrete. The gate has rusted open. The bridge has collapsed and thorns grow. |
| ![](docs/witching-hour.webp) | **Blue** | **Witching hour** | A violet crypt. The dead carry you across the gap, monsters are faster. The gate is shut. |

Let a colour reach a great bell. A wave rolls out from it, and behind the wave the new age begins. You need all three to get through.

Each colour has a tank of 3. One press of L at a lamp gives 1 point, and the lamp refills after about 6 seconds. Away from the bells, red burns thorns and, when thrown, monsters; green grows a vine across a gap; blue freezes the axe and monsters.

## Burn marks and energy

![Three burned poses strike again](docs/marks.webp)

In the channel you see everything, and everything sees you. Every throw burns your pose into the wall. Away from the great bells, **J** makes the last three poses strike again for 3 energy. Dots above them show the order, red corners show who gets hit. Choose a colour first and the marks strike in that colour.

Walking gives energy, but only on ground you have not walked on yet: the bright dashes. Whether energy makes sense up here is still an open question. A switch under the picture turns the marks off, so that energy is only a reserve for the dark.

## The Reaper

![The Reaper in the dark channel](docs/reaper.webp)

In about every second run the Reaper cuts the lasers. Now the rules of the underworld apply in the channel: J lights up what is around you and costs energy. Hit him three times with the skull and the light returns. If you leave him alone, he goes after a while. Golden arrows warn you to jump, blue arrows to stay down. Press **T** to call him.

## Three layers

| | Layer | What happens |
|---|---|---|
| ![](docs/snake.webp) | **Sky** | On the cliff a bell strikes three times. Jump on the third stroke and you land on the snake. Its head draws the way, its tail erases it. The sky bell at the end gives every tank one point more and fills them all. |
| ![](docs/now.webp) | **Channel** | The main way, in three ages, fully visible until the Reaper comes. |
| ![](docs/underworld.webp) | **Underworld** | Every fall leads here. It is always the witching hour, ghouls hunt you and sound fades faster. Die here and you stay below. |

- **The way up** from the underworld is always on the right, where the lights rise. Stand under the ring, press W and K, hold W until you stand on your skull, then jump twice. It needs no colour and no energy.
- **The snake** comes once per run. You have about three quarters of a second to catch it. If you miss it, the channel still leads to the ladder.
- **The seed** on the way to the cliff sprouts in green. Sown Now it withers. Sown Then, a tree stands there in the later ages.
- **The island** has the old bridge on its right and the dead on its left, so you change the age while standing on it.

## Keys

| Key | Does |
|---|---|
| A D | Run, or swing on the chain |
| W S | Aim the throw up or low, or climb the chain |
| Space | Jump, also off the chain |
| J | Near a great bell or in the dark: ring the skull in the chosen colour. Elsewhere in the channel: call the burn marks |
| K | Throw the skull with the colour; press again to call it back |
| L | Drain a lamp, a lit monster or your own circle of light; also pulls sparks and the hanging bridge |
| Q E | Switch between white and the colours you have |

The arrow keys work like A D W S. R repeats the channel, N makes a new one, P pauses, T calls the Reaper, M is sound, F is full screen.

Throw the skull at a ring and it bites: now you hang on the chain. A bridge hangs from the red ring. Throw the skull in, stand still and press K or L to tear it down.

In the dark, the more energy you have, the further a ping reaches. Unseen monsters cannot hurt you there, but a ping lights them up and makes them dangerous. Standing still recharges up to 3. The gaps move with every new channel. Sliders and switches under the picture change tank size, reach, duration, cost and monsters.

## Source

| File | Job |
|---|---|
| `src/rules.js` | All rules. No drawing, so it also runs in Node.js. |
| `src/bot.js` | Plays the channel by itself, for the demo and for the test |
| `src/draw.js` | The dark layers as a cloud of points, the ages, snake, bells, monsters, lamps, energy bar |
| `src/wall.js`, `pictures/` | The channel as a laser wall: one wall picture per age, beams, burn marks, fog |
| `src/main.js`, `src/shell.html` | Texts, input, sliders, page |
| `src/engine.js`, `src/figure.js` | The glow renderer and Sir Klapper, from the laser show studies |

Run these in this directory with Node.js 22, no packages needed:

- `node build.cjs` writes `colour-bell.html` again after a change.
- `node test.cjs` runs every check side by side and takes about a minute. To run a single one:
  - `node test.cjs bot` plays 60 channels, `bot1.8` plays them with faster monsters.
  - `node test.cjs stock` plays them with energy as a reserve only.
  - `node test.cjs doom0` calls the Reaper and drives him off, `doom1` leaves him alone.
  - `node test.cjs dive` falls into every gap on purpose and climbs out again.
  - `node test.cjs snake` catches the snake, misses it, and lets go half way.
  - `node test.cjs empty` starts at every checkpoint, below every gap and out of the sky, in every age with empty tanks, to check that nobody gets stuck. `empty0` to `empty3` run a quarter each.
  - `node test.cjs spoil` keeps changing the age and emptying the tanks.
  - `node test.cjs rules` checks single rules.

Code written with Claude. The wall pictures (`pictures/`) come from the laser show studies and were made with OpenAI Codex image generation; `then` is a detail of the cathedral. All sounds are synthesised in the browser.
