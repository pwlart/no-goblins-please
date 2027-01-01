# Laser show studies

Eight small sketches for one idea: the places look solid and old, and lasers draw the game onto them. They are mockups to look at and try, with no levels and no ending. They are here as a starting point for a real game.

Open [laser-studies.html](laser-studies.html) in a browser with WebGL2 on Windows, macOS or Linux. On GitHub, choose **Download raw file** first. No server, install or build needed. It works offline; only the two web fonts then fall back to fonts on your computer.

Each study plays itself until you press a key, and again after eight seconds without input. Sound is off until you press **Sound on**.

| | Study | Rule to try | Extra keys |
|---|---|---|---|
| ![](docs/concrete.webp) | **1 Burned into concrete** | A laser draws Sir Klapper on an old wall. Every pose burns in, glows and fades to soot. | |
| ![](docs/colours.webp) | **2 Three colours** | Red burns thorns, green grows a vine across a gap, blue freezes the axe. | X use, Up/Down switch |
| ![](docs/wall.webp) | **3 Wall of the dead** | Throw your skull, which is also your lamp. Hits stay on the wall as scorched outlines. | X or click |
| ![](docs/reaper.webp) | **4 The reaper** | The boss cuts trenches into the wall, and his cuts are your steps up. | X or click |
| ![](docs/snake.webp) | **5 The snake is the level** | The snake's body is the only ground. It grows at the head and crumbles at the tail. | |
| ![](docs/bell.webp) | **6 The time bell** | Three notes, three ages of one cathedral. The room changes where the sound wave arrives. | X ring, Up/Down choose |
| ![](docs/echo.webp) | **7 Bell echo** | It is dark. Each ring scans the room as points of light, and wakes what listens. | X or click |
| ![](docs/swarm.webp) | **8 Photon swarm** | Startle a swarm of light and it closes up to carry you. Once calm, it lets you fall. | Click |

Everywhere: arrows or A/D run, Space jumps, 1 to 8 switch study, P pauses, R restarts, M sound, F full screen. Touch screens get on-screen buttons. There is no gamepad support.

## Source

| File | Job |
|---|---|
| `src/engine.js` | WebGL2 renderer: glowing lines, lights, wall relief, fog, bloom, afterglow. Also sound and input. |
| `src/figure.js` | Sir Klapper and the other line drawings, the drawing laser, walking and jumping |
| `src/walls.js` | Studies 1 to 4 |
| `src/levels.js` | Studies 5 and 6 |
| `src/dark.js` | Studies 7 and 8 |
| `src/main.js` | Titles and texts, study switcher, frame loop |
| `src/shell.html` | The page around it |

After a change, run `node build.cjs` in this directory (Node.js 22, no packages). It writes `laser-studies.html` again with the code and all pictures inside.

Parts worth reusing:

- **Drawing laser:** `galvo()` in `figure.js`. One bright point races along all strokes and the eye holds the rest. It can burn while it draws.
- **Burn marks:** `burn()` and `stamp()`. Heat and soot live in one texture that wraps every 2560 pixels, so marks stay when the camera comes back soon, and are cleared as new wall scrolls in.
- **Fog:** a small fluid simulation. Anything that calls `push()` drags it along.
- **A study:** an object in `SCENES` with `look`, `reset()`, `step(dt)` and `draw()`. Add its text to `META` in `main.js`, in the same order.

The code is dense and was written to try ideas quickly. For a full game, take the ideas and the renderer, and give rules, levels and tests their own files, as [Totengeläut](../totengelaeut/README.md) does.

For a quick check in the browser console, `probe(0, 60)` runs the first study for 60 seconds without drawing and returns its number, falls and progress. The later studies follow as 1 to 7.

## Credits

Code written with Claude. Wall and cathedral pictures (`pictures/`) made with OpenAI Codex image generation; `city` and `ruins` are smaller copies from Totengeläut. All sounds are synthesised in the browser. The page loads the fonts Grenze Gotisch and Hanken Grotesk from Google Fonts (SIL Open Font License).
