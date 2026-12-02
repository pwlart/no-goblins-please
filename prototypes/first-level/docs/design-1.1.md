# First level 1.1: proposals and hidden places — design

Status: draft for the project lead's approval, 2 December 2026. Branch `prototypes/first-level-1.1`, cut from `main` at `00a12cf`. Target version 1.1.0.

## Intent

The project lead played the 1.0 prototype and wrote down what felt wrong and what was missing. Out of that came a list of proposals and a level map with thirteen hidden places. Version 1.1 builds both into the first level, so the level plays fairer, rewards exploring and carries more small nods to the games the team loves.

It is built in three stages. After each stage the project lead plays a build, and the feedback shapes the next stage.

## Sources

- **Proposals 1 to 9** from the proposals list (`docs/proposals.md` on branch `docs/first-level-proposals`, not merged yet). The parts this design needs are repeated below, so the builder does not have to open that branch.
- **The level map:** thirteen hidden places drawn on a map of level 1 (listed under Stage 2 with their tile coordinates). The project lead has not rejected any of them, so all thirteen are built, with one change noted below.
- **The reference-game picks:** 33 small ideas, one or two per game, that the project lead chose from the [reference games](../../../docs/concept/reference-games.md).

## Goals

1. **Fair fliers.** A missed throw against a Bellbat or the Spire Fiend no longer means certain death.
2. **Every weapon is worth carrying.** Each weapon besides the spear gets its own direction and a use as a tool, and the hero carries two weapons.
3. **A level worth exploring.** Thirteen hidden places with relics, chests and a few traps, off the main route.
4. **More nods** to the reference games, mostly in text, decoration and sound.
5. **Still the same game.** Hard, short and fair, with fixed jump arcs. The main route still takes 3 to 5 minutes, and the bot still beats it.

## Non-goals

- No second level and no new zone.
- No work on the C++20 port. The port follows later, after the repository owner has reviewed the changes.
- No new jump abilities: no double jump, no ledge grab, no claws, no bubbles or updrafts that carry the hero up. The spear stays the climbing tool.
- No save games, no stealth system beyond the rubber chicken lure, no new enemies on the main route besides the ones named here.

## Anti-goals

This would be a failure even if it works:

- **The spear loses its purpose as a climbing tool.** Nothing new may carry the hero upward.
- **A trap kills without a fair tell.** Every trap shows itself after the first time and has a way out: duck, wait or look.
- **A secret becomes required.** The main route must stay beatable without any hidden place.
- **The level gets noticeably longer** on the main route.
- **Something is copied.** We take the idea behind a mechanic, never names, characters, art, music or levels.
- **The simulation stops being deterministic,** or the renderer starts feeding the simulation.

## Constraints

- The simulation runs at a fixed 60 ticks per second, is deterministic and is hashed. The renderer and the sound read it and never write it. Decoration letters in the level file stay invisible to the simulation.
- Every rule change alters the stored replays (`replays/*.json`) and the expected winning ticks. The replays, the bot and the tests of the browser game are updated on this branch.
- **`native/` stays untouched** *(project lead's decision)*. The C++ checks hard-code the frame counts of the three stored replays (1310, 6126 and 10641 in `native/tests/check_replays.py`), and the C++ reader rejects every input bit above 127 (`native/src/replay.cpp`, with a test that expects it). On this branch the native check will therefore fail. The pull request lists exactly what the repository owner needs to change: the new frame counts and the Swap bit (128). The repository owner is working on these files and owns the port's contract.
- New input bits stay compatible with replay v1 in the browser: old replays never set them.
- Replays that only serve the tests of the hidden places live under `tests/`, not in `replays/`, because the native parity check reads every file in `replays/`. The bot does not use Swap.
- All three browsers and all three desktop systems, as before. The single-file build keeps working.
- English for repository documentation. Repository files name roles, never people.
- Art: new objects are drawn in code, like the tiles and the decoration. New characters (mimic, treasure guardian, thief, goblin) may use the existing image pipeline within the remaining budget of 23 generations. A code-drawn fallback is always acceptable.
- Nothing is pushed and no pull request is opened without the project lead's OK.

## Approaches

| Approach | Trade-off |
|---|---|
| **A. Everything in one run**, like the first prototype | The fastest way to the end, but the first playtest comes only at the end. If a basic rule feels wrong, much is already built on it. |
| **B. Three stages, a playtest after each** *(chosen by the project lead)* | Slower overall. The project lead plays three times, and each stage builds on confirmed rules. It also matches the contributor guide: close the loop with a player for every change to feel. |
| **C. The level first, then the rules** | Shows the hidden places soonest, but several places depend on stage-1 rules (the fire flask as a tool, the extra armour), so work would be done twice. |

---

## Stage 1: hero and weapons

### 1.1 Two weapon slots *(project lead's rule)*

- The hero carries an **active** weapon and a **spare** slot, which starts empty.
- A pickup of a new kind becomes active. The previous active weapon moves to the spare slot, and the old spare is lost. A pickup always replaces the spare.
- A pickup of the kind in the spare slot swaps the two, so nothing is lost. A pickup of the active kind changes nothing and gives 100 points *(Claude's call)*.
- A new input bit **Swap** (value 128) switches active and spare. It does nothing while the spare is empty, and while the hero is dead or hurt. On the keyboard it is **K**, which stops being a jump key (Z and Space remain). On a standard gamepad it is button 3 (Y or triangle) *(Claude's call)*.
- Projectiles already in flight are not affected.
- A respawn restores both slots as they were at the checkpoint.
- HUD: the active weapon name as today, and the spare name next to it, smaller and dimmed.
- Sound: a short swap sound.

### 1.2 Turning in mid-air *(project lead: important)*

- With fixed jumps, left and right during a jump or fall turn the hero round. The horizontal speed and the arc do not change.
- A throw goes the way the hero faces at that tick. This is what lets the hero climb a shaft on spears, throwing at the left and the right wall in turn.
- Air-control mode is unchanged.

### 1.3 Armour layers *(project lead's choice)*

- The armour becomes a count from 0 to 2 *(the maximum is Claude's call)*: 0 means the shirt, 1 the armour, 2 the armour with an extra layer.
- A hit takes one layer, with the knockback and invulnerability of today. At 0 the hero dies.
- An armour pickup adds a layer up to 2. At 2 it gives 500 points instead *(Claude's call)*, so it is never useless.
- The hero's art stays the same. The HUD shows a second shield when the extra layer is on.
- A respawn gives one layer, as today.

### 1.4 Fliers on the throwing line *(Claude's suggestion, based on the project lead's diagnosis)*

The project lead's diagnosis: the fliers come at the hero from above or below, where level throws cannot reach. The rule: **every flier crosses the throwing line on a beat the player can read.**

- **Bellbat:** when it wakes, it drops a little with a squeak for about a third of a second, then swoops. Its wave is shifted so that the lowest point of each swing passes through the hero's chest height, measured when it wakes, about once a second. It keeps its speed and its chase.
- **Spire Fiend:** the wind-up before a dive lasts longer (about 0.6 s instead of 0.4 s), with a sound and glowing eyes. After each dive it is **dazed for 1 s** at the end point. It does not move and does not dodge, so it can be hit with level throws. Its five hits stay.

The playtest after stage 1 asks exactly whether this is enough. Further options stay open: a Bellbat that passes once, fewer hits for the Spire Fiend.

### 1.5 Weapons with a direction *(Claude's shapes of the project lead's idea)*

The spear stays as it is. The other three each get a direction the spear does not cover. Their uses as tools come in stage 2, together with the objects they act on.

- **Sickle, upwards:** it flies diagonally up and forward, then turns and flies back along the same line like a boomerang, until it reaches the hero or leaves the screen. It pierces, and hits each enemy at most once per way.
- **Fire flask, downwards and across:** thrown on the ground it arcs as today. Thrown in the air, it drops steeply. It also bursts on enemies in the air. The fire on the ground spreads to about twice its width while it burns, and **burning fire no longer counts** towards the limit of two projectiles.
- **Knives, in a fan:** each throw sends three knives, one straight, one slightly up and one slightly down. They vanish after about 80 px. One throw of three counts as one towards the limit of two.

The bot must still beat the level. It may learn to swap weapons, but it does not need to.

### Stage 1 done when

- Unit tests cover every rule above, including the edge cases: the pickup of the spare kind, swapping with an empty spare, turning in mid-air without changing the arc, the third armour pickup, the dazed Fiend, a fan of knives against the limit.
- The bot beats the level in 2:30 to 4:30. The golden replays are regenerated and the end-to-end tests pass in all three browsers.
- A single-file build goes to the project lead with one question: **"Can you now deal with the Bellbats and the Spire Fiend after a missed throw?"**

---

## Stage 2: the level

### 2.1 The level grows

The map places some secrets above the current top row (down to row −3) and below the current bottom row (down to row 19). The level grows by four rows at the top and three at the bottom; all coordinates below are in the map's rows, where row 0 is today's top row. Pits must still kill: a fall below the new bottom row is death, as today.

### 2.2 New building blocks

The builder picks the level-file letters and documents them in the header of `src/sim/level.ts`.

**Tiles and objects in the simulation:**

| Block | Behaviour |
|---|---|
| Climbing chain | Climbed like a ladder, drawn as a chain. |
| Breaking floor | Gives way when the hero crouches on it for about half a second. A fine crack marks it. Walking or jumping over it is safe, so the main route never drops into a secret. |
| Crumbling ledge | Falls half a second after the hero first stands on it. Comes back at a respawn. |
| False wall | Looks solid, is empty. A decoration letter on an empty tile. |
| Cracked wall | Solid until three hits of any weapon or one explosion. |
| Barricade | Solid until fire touches it. |
| Door and key | The door is solid until the hero touches it while carrying the key. The key shows in the HUD. |
| Lever and portcullis | Up at the lever opens the linked portcullis for good. |
| Spikes | Shoot out of the floor on a beat, out for about 0.7 s of every 2 s, and hurt while out. |
| Arrow trap | A loose floor slab fires an arrow from a wall shooter along the row at head height. A crouching hero ducks under it: the arrow flies more than 20 px above the floor, and the crouching hero is 20 px tall. It re-arms after 2 s. After the first shot a fine gap marks the slab. |
| Dynamite barrel | Explodes when fire touches it. The blast of about 32 px breaks cracked walls and hurts enemies and the hero. |
| Falling rock | Wobbles for a third of a second when the hero passes beneath, then falls and shatters. It hurts on the way down. |
| Hidden ladder | Ladder tiles that appear once every Hollow spawner of the graveyard gate is spent and its Hollows are dead. |
| Wall switch | Hidden in a wall. Any projectile that hits it opens its linked tiles. |
| Niche | A wall niche. A weapon thrown into it opens its linked door. The projectile is spent, the hero keeps the weapon. |
| Dark room | An area that is black on screen unless fire burns inside it. Only the renderer reads it. |

**New things to pick up or fight:**

| Thing | Behaviour |
|---|---|
| Relic | Five in the level, 1000 points each. The ending counts them. |
| Coin | 50 points. Used for coin trails that show a way. |
| Chest | Opens on touch. Its content is set per chest in the level header: points, armour, a relic or a weapon. |
| Golden spear | A fifth weapon. It flies and sticks like the spear, but pierces up to three enemies and stays stuck twice as long. |
| Second rubber chicken | Like the first, with a squeak an octave higher. Counted on its own. |
| Mimic | Looks like a chest. When the hero comes near, it wakes and hops at him. Three hits. |
| Treasure guardian | A heavy walker with six hits that never leaves its room. |
| Thief | Runs once through the cloister. Hit, he drops a weapon or an armour pickup. |
| Bell | Counts tolls: a hit by a projectile, or a climb up its rope. At the 13th toll six Bellbats burst out, and the last one drops a relic. |

**Render only:** a statue that turns when the hero's back is towards it and, the third time, points at the cracked wall next to it. A window whose picture shows only in torchlight. Fireflies.

| Cuttable rope | A rope, drawn as rope and never as chain, that holds something up. A sickle hit cuts it. Climbing chains can never be cut. |

**Weapons as tools** (from 1.5): fire lights dark rooms, burns barricades and sets off dynamite barrels. The sickle cuts ropes: in the chapel (place 6) a chandelier hangs on a rope above the treasure guardian, and when it falls it takes four of the guardian's six hits. Knives hit wall switches and the bell from afar. Every hidden place that needs a tool must also be reachable some other way, or the tool must lie nearby, so a secret never depends on the weapon the player happens to carry.

**Hidden places stay optional.** Nothing on the main route forces the hero into a secret or needs one:

- The breaking floors of places 1 and 7 give way only to a crouching hero (see the table).
- The cracked wall of place 2 is the low block on the main route. The hero can still jump over it, and breaking it is optional. If the bot breaks it by chance and takes the relic, that is fine.
- The cage of place 11 stands next to or below the bridge walkway, never on it. The main route never needs the lever.
- Every room below the floor has a way back to the main route ahead of its entrance. The dark cellar (place 7) gets one through the wall switch in 2.4, which opens a shortcut up into the hall beyond the hole. Its chain at column 149 leads back the way the hero came.

### 2.3 The thirteen hidden places

Coordinates in map tiles (x column, y row; row 0 is today's top row). The builder may shift them to make them work with fixed jumps, but keeps the idea.

| # | Place | Zone | What happens | Map items |
|---|---|---|---|---|
| 1 | Crypt under the graveyard | gate | The ground between the graves gives way. Below lies a crypt with a relic and a chest that is a mimic. A chain leads up to a trapdoor that opens only from below. | room 6,16 17×4; breaking floor 12,15 3×1; chain 22,15 1×5; relic 8,19; mimic 18,19 |
| 2 | The statue at the gate | gate | A monk statue next to the last graves turns slightly when the hero's back is towards it. The third time it points at the wall block next to it, which is cracked and holds a relic. | cracked wall 54,13 4×2; statue 51,14; relic 55,14 |
| 3 | Bell on the high column | cloister | A small bell in a bell frame on the high column at the cloister entrance. Its rope hangs to just above the roof. The hero jumps onto it from the roof and climbs, ringing it as he goes, or hits it from below with a throw. At the 13th toll Bellbats burst out, and the last drops a relic. | rope (chain) 78,2 1×7; ledge 74,1 6×1; bell 76,−1 |
| 4 | Roof gallery over the cloister | cloister | Four ledges lead up above the cloister roof, each 2 tiles above the last, with a coin trail. At the top lies an armour pickup. | ledges 84,9 5×1, 91,7 6×1, 99,5 6×1, 106,3 6×1; coins 82,10 86,8 93,6 101,4 107,2; armour 110,2 |
| 5 | Picture window in the hall | cloister | A window whose picture shows only in torchlight: a monk walking through a wall. A quiet hint at the false wall further on. | window 95,12 |
| 6 | Chapel in the wall block | cloister | The big wall block in the hall is hollow. At its right end one spot looks slightly different, with fireflies in front of it. The hero walks right through. Inside, a treasure guardian guards the golden spear. | room 125,12 12×3; false wall 137,13 1×2; fireflies 138,12 3×2; golden spear 127,14; guardian 132,14 |
| 7 | Dark cellar under the hall | cloister | The floor in the middle of the hall breaks. Below is a pitch-dark cellar. Only a thrown fire flask lights it for a moment and burns away a wooden barricade, behind which lies a key. A fire flask lies near the hole. | dark 148,16 29×4; breaking floor 160,15 3×1; chain 149,15 1×5; barricade 168,16 1×4; key 173,19 |
| 8 | Treasure on the stone beam | cloister | On the stone beam above the tower, where the Bellbats circle, a chain hangs from a hatch. Up there are a chest and a relic. | chain 190,3 1×3; relic 194,1; chest 199,1 |
| 9 | Vault under the shrine | shrine | Below the shrine lies a small vault behind a locked trapdoor. The key comes from the dark cellar. Down there is the fifth relic, and in the corner the same monk statue as at the gate, already looking at the hero. | room 207,16 16×4; door 216,15 2×1; relic 209,19; statue 220,19 |
| 10 | Spear stairs out of the gorge | cliff | *Changed:* the map had an updraft here, but nothing may carry the hero upward. Instead, wall stones in the gorge where spears stick lead up to a high rock ledge with a chest in the rain. | (was updraft 252,3 2×15); ledge 247,2 11×1; chest 250,1 |
| 11 | Lever on the cliff path, cage on the bridge | cliff and bridge | A rusty lever stands on the rock tower of the cliff path. Pulling it seems to do nothing. Only on the bridge does it show: the cage under the stone arch stands open, with armour inside, just before the boss. | lever 275,6; portcullis 395,8 3×2; armour 396,9 |
| 12 | Ledge under the bridge | bridge | One of the chains under the bridge leads down to a narrow ledge over the abyss, with a chest. | chain 352,11 1×6; ledge 347,17 12×1; chest 355,16 |
| 13 | The second rubber chicken | bridge | Above the stone arch, crumbling ledges lead into the storm, beyond today's top edge, each 2 tiles above the last. At the very top sits a second rubber chicken. | crumbling 399,4 2×1, 402,2 2×1, 399,0 2×1; ledge 403,−2 3×1; chicken 404,−3 |

Map items with only one coordinate are a single tile. "room" means an empty area cut into the rock.

### 2.4 What a death undoes, and what counts as found *(Claude's call)*

Today a respawn returns the level to the checkpoint: pickups taken after it come back, and the score stays. The only checkpoint is the shrine, so without a new rule a death on the bridge would undo every secret before it. The new rule: **what the hero has discovered stays discovered.**

- **Kept through deaths and "Just one more try":** relics, rubber chickens, the key and the door it opened, levers and their portcullis, broken cracked walls, burnt barricades, opened chests, the bell's tolls and its swarm once released, the hidden ladder once it appeared, triggered wall switches and niches, and the hidden places marked as found. Relics and chests give their points only once.
- **Reset at a respawn, as today:** enemies (with today's rule for placed enemies), armour, weapon and coin pickups taken after the checkpoint, crumbling ledges and breaking floors, which close again, and traps, which re-arm.
- **Found:** each hidden place has a trigger area in the level file. The place counts as found the first time the hero's body overlaps it. For the picture window (place 5) the area is the floor in front of it, inside the torchlight, so the simulation does not depend on what the renderer shows.

### 2.5 Traps and rule nods

These come from the reference-game picks. The builder places them near the hidden places and off the main route, or at most as a single, clearly marked danger on it:

- **Arrow trap** (Rick Dangerous): one in the cloister. Its death line is one of the trap lines below.
- **Spikes** (Rick Dangerous): in the crypt (place 1) or the vault (place 9).
- **Dynamite barrel** (Rick Dangerous): in the dark cellar (place 7), next to a cracked wall with a coin cache behind it.
- **Crumbling floor** (Prince of Persia): the ledges of place 13 and one more in the cloister.
- **False wall** (Giana Sisters): the chapel, place 6.
- **Hidden ladder** (Lode Runner): at the graveyard gate, leading to the crypt's upper exit or to a coin cache.
- **Falling rock** (Boulder Dash): in the crypt or the cellar.
- **Wall switch** (Dungeon Master): opens a shortcut from the cellar back up to the hall.
- **Niche** (Eye of the Beholder): opens a side door in the vault.
- **Thief** (Golden Axe): once through the cloister.
- **Death lines for traps** (Rick Dangerous): three or more dry lines of our own, used only for deaths by trap.

### Stage 2 done when

- Unit tests cover every building block, with its edge case, for example a crumbling ledge after a respawn or a door touched without the key.
- Each of the thirteen places has a test that reaches it from the main route with a short scripted replay and checks what it holds.
- The bot still beats the level along the main route in 2:30 to 4:30 without needing any hidden place. The replays are regenerated.
- Tests check the rules of 2.4: a relic taken before a death is still taken after the respawn, and a crumbling ledge is back.
- A single-file build goes to the project lead with one question: **"Which hidden place did you find first, and where did you have to guess?"**

---

## Stage 3: nods, lure, music and the ending

### 3.1 Text, decoration and sound nods

All render-only, so they never touch the simulation, except the trap death lines from stage 2. Placed with the building blocks from stage 2 where they need a spot.

- **Rick Dangerous:** see the trap death lines in stage 2.
- **Barbarian:** after a Hollow dies, a small goblin scurries in and drags it away. In a game called No Goblins Please, that is a double joke.
- **Barbarian:** after ten seconds standing still, the hero swings his weapon impatiently, using the existing throw frames.
- **Golden Axe:** while the hero rests at the shrine, a small thief with a sack sneaks through the background.
- **Shadow of the Beast:** in the storm, a giant creature walks past far behind, seen only as an outline in the lightning.
- **Shadow of the Beast:** the title screen gets many extra parallax layers.
- **Prince of Persia:** a mirror in a niche, where the hero's reflection moves a moment too late.
- **Another World:** small black slugs crawl at the graveyard gate and pull back when the hero comes near.
- **Another World:** at the start, lightning flashes and the hero suddenly stands in the level.
- **Mario Bros.:** now and then a coin tumbles out of a drainpipe in the monastery wall and disappears.
- **Giana Sisters:** an owl on a gravestone at the gate turns its head with the hero.
- **Lode Runner:** gold behind bars, visible but out of reach.
- **Boulder Dash:** a hidden cave with gems under rocks that wobble when the hero comes near.
- **Lemmings:** one of the marching creatures opens an umbrella and floats down instead of falling.
- **Spy vs. Spy:** a bucket on a door left ajar in the cloister splashes the hero, without damage.
- **The Sentinel:** a tall statue on a distant peak slowly turns towards the hero while he stands still.
- **Thief:** a thrown knife puts out candles and torches. Only the light changes.
- **Dungeon Master:** runes on a cloister wall light up as the hero walks past.
- **Eye of the Beholder:** a cryptic inscription on a wall, shown while the hero stands in front of it.
- **The Bard's Tale:** a statue in the cloister crumbles and a Hollow rises from it, over an existing Hollow spawner.
- **Monkey Island:** a pulley next to the rubber chicken.
- **Monkey Island:** after ten minutes on the pause screen, a line says the hero can hold his breath for ten minutes.

Two shared building blocks make most of these cheap: an **inscription** (text that shows while the hero stands at a spot) and a **background figure** (a small figure that acts in a far layer, like the marchers).

### 3.2 The rubber chicken as a lure *(project lead's choice)*

- Once found, the hero carries the chicken. **Up + Throw** throws it, when he is not at a ladder *(Claude's call: Down + Throw is the crouching throw)*.
- It bounces and squeaks, then lies on the ground until the hero picks it up again.
- Enemies within about 96 px turn towards it shortly after. Hollows walk to it for about 3 s.
- Once per fight the Bell Warden stops and stares at it for about 2 s.
- The second chicken from place 13 is a trophy only and cannot be thrown.

### 3.3 The repository owner's MAM music

- A new option **Music: own / MAM**. With MAM, the graveyard gate and the cloister play "After Vespers", and the cliff path and the bridge play "The Missing Span". Title, boss, game over and victory keep their own music.
- The pieces come from `docs/concept/music/` and loop seamlessly. The single-file build grows by about 3.5 MB.
- The MAM landing sound stays out. The port roadmap plans it as its first MAM cue.

### 3.4 The ending shows the run

- The ending shows the time, the score, relics found (of 5), hidden places found (of 13) and the rubber chickens.
- The credits say "Rubber chicken: found" or "Rubber chicken: still waiting", and list "Rubber chicken ... as itself".

### Stage 3 done when

- Unit tests cover the lure, the music option and the ending numbers. Render-only nods are covered by the existing kind of pixel checks where it is cheap, and otherwise by a still from `npm run look`.
- The bot still wins, all tests pass, the README, `ASSETS.md` and the changelog describe 1.1.0.
- A single-file build goes to the project lead with one question: **"Which nod did you notice without being told?"**

---

## Calls made in this document

**By the project lead:** stages instead of one run; `native/` stays untouched; the weapon-slot rule; mid-air turning; the extra armour layer shown only in the HUD; the lure for the chicken, also on the boss; all thirteen hidden places; the 33 reference-game picks without the soap bubbles; no double jump, no claws.

**By Claude** (open to correction): the maximum of two armour layers and the 500 points at the maximum; 100 points for a pickup of the active weapon; K and gamepad button 3 for swapping; the shape of the flier changes; the shapes of sickle, flask and knives; spear stairs instead of the updraft; breaking floors that need a crouch, and hidden places that stay optional; what a death keeps and what it resets; the chandelier rope as the sickle's tool; Up + Throw for the lure; the content of the ending; the MAM music as an option, with own music for the boss.

## Left to the builder

Level-file letters, exact tuning values, the exact placement of traps and nods, the chest contents, art and sound details, and how the tests reach the hidden places.

## Open for later

- Whether the armour can develop along different paths.
- The remaining reference games (the later adventures, strategy and sports games).
- Which of these rules the C++ port takes over, and when.
