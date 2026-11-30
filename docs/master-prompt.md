# Master prompt

Status: concept phase, 30 November 2026. Draft. In the concept phase, any technology and approach is allowed.

This prompt is what we give an AI coding agent to build our games. It has two parts. Part A applies to every game and rarely changes. Part B describes the current game and grows with it. It builds on [goals.md](concept/goals.md) and [reference-games.md](concept/reference-games.md). The visual style is still missing and is being worked out separately.

---

## Part A: How we build games

We build games for fun, as a small team. AI coding agents write most of the code. Every game should play like a classic and look like a game made today.

### Fixed rules

1. **Platforms:** The game runs equally well on Windows, macOS and Linux. There is no main platform with ports added later. Mobile and consoles are not targets. It runs full screen at the display's native resolution, up to 4K. Pixel art is drawn on a coarser grid and scaled up in whole steps. Light, fog and particles render at full resolution.
2. **Ambition:** The game is impressive by today's standards. Graphics and atmosphere come first. The style section in Part B defines what that means in detail.
3. **Everything is our own:** Genre and feel may come from other games. Characters, enemies, levels, graphics, music, sound and names are always our own.
4. **Easter eggs:** Nods to the games that shaped us are welcome. They stay subtle and are only hinted at, and we make them ourselves. Copied sprites, characters, music and logos are off limits.
5. **Open source:** Everything is released under the MIT licence. A table records where each asset comes from and under which licence. Anything we may not redistribute stays out of the repository.
6. **Start small:** First build one playable section that is really good. Only then expand. Build only what the current section needs.
7. **Technology:** In the concept phase, any technology and approach is allowed that helps us test ideas and get results quickly. You choose the language, engine and graphics API. Concepts must still be playable on Windows, macOS and Linux. Explain your choice briefly before you start. The final technology is decided later. C++ is a candidate.

### How we work

- **Testable from day one:** a fixed time step, a game loop that can be stepped from outside, and input that can be recorded and replayed. This makes movement and collision exactly testable and lets us compare frames with reference images.
- **Tools to look, check and measure:** stills and short videos, runs without a window, frame times and error reports.
- **Performance:** a fixed frame-time limit and a mode for weak hardware.
- **Small steps:** every version has a number, a clear commit message and a changelog entry.
- **Repository rules:** [AGENTS.md](../AGENTS.md) applies. Passwords, keys and personal data never go into Git.

### What makes a game fail

- It is a copy of an existing game.
- It only runs well on one platform.
- It never leaves the planning stage.

---

## Part B: No Goblins Please (working title)

### What we are making

A hard 2D action platformer. Our starting point is Ghosts 'n Goblins on the Commodore 64: our game plays like it and looks like a game made today. World, hero, enemies, levels, music and sound are our own.

### Feel

The game is hard. A few hits kill you, you die often, and you want to try again straight away.

### Visual style

*To be worked out separately.*

### Sound

- Music and sound effects are our own.
- Sound effects are recipes for the MAM synthesizer, kept in [`audio/`](../audio/README.md). The game owns the recipes and decides when each one plays.
- MAM currently builds only on macOS. The game therefore plays sound effects that were rendered to WAV files in advance. Where a rendered file is missing, use a clearly marked placeholder.
- The first two background music proposals are [MAM loops for the monastery and storm bridge](concept/music/README.md). The first level’s score is still open.

### First playable section

- One level that takes a practised player 3 to 5 minutes
- One checkpoint halfway
- Three or four enemy types and a boss
- Keyboard and gamepad

### Core

- **Armour as health:** The first hit knocks the armour off, the second one kills.
- **Throwing weapons as the main attack:** Picking up a weapon swaps it for the current one, even for a worse one.

### Small features borrowed from other games (candidates)

- Thrown spears stick in walls for a moment, and you can stand on them.
- Dawdle too long and an invincible pursuer appears.
- Ledge grab: hang on to a ledge and pull yourself up.
- One nasty trap that you can't see coming the first time. Plus occasional dynamite that blasts through a wall.
- Jumping against a platform from below knocks over the enemy standing on it.
- A small thief runs past. Hit it and you get a weapon or your armour back.
- A hidden bonus room
- A secret switch in a wall opens a shortcut.
- If an enemy grabs you, you break free by pressing buttons quickly.
- The boss enters in a short cinematic moment without text, followed by a duel.
- Every death gets a short, dry line.

### Easter eggs (candidates)

- A row of small creatures marches towards a cliff in the background.
- A wireframe shape slowly turns in the night sky.
- A rubber chicken lies around somewhere.
- The button after a death says "Just one more try".
- The game-over screen shows a blinking command line such as "> TAKE ARMOUR".
- The level ends with a medal ceremony on a podium.
- After the boss: "It was all an illusion. Start again." Then the credits roll anyway.

### Later, not now

- Light as a mechanic: darkness hides you, and torches burn down and can be put out
- Stealth
- A spell as a short melody
- Reshaping the terrain and falling rocks
- Two players
- A magic meter that unleashes a screen-wide spell

---

## Open (not part of the prompt)

**Proposed additions, not yet agreed.** An AI that builds the first level on its own in one run needs these three:

- **Acceptance:** A recorded replay or a bot finishes the level, boss included. Build and tests pass on Windows. The frame time stays below a fixed limit (number to be set).
- **Halt point:** The run stops after the first encounter (hero, one enemy type, one stretch of level) for a player test. Then it builds the rest of the level.
- **Selection:** At most two named features in the first run. Jump behaviour can be switched between a fixed arc and air control.

**Agreed in the team (30 November 2026)**

- In the concept phase, any technology and approach is allowed. The C++ and CMake rules in [CONTRIBUTING.md](../CONTRIBUTING.md) matter once the final technology is decided.

**Further open points**

- Sound on Windows and Linux, since MAM builds only on macOS
- Visual style and art sources, including where hero and enemy sprites come from
- Pixel-art grid: 320×180 is set and scaled up to full screen. Whether the grid is too coarse is tested in the concept phase against 640×360.
- CI for all three systems. Nobody on the team tests on Linux yet.
- Whether the first level is a throwaway prototype. If the final technology is C++ and the concept phase uses something else, the level gets rebuilt.
- Fixed jump arc as in the original, or air control
- Which features and easter eggs go into the first level
- Music
- A name of our own before a public release
