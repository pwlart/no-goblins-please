# Goals

Status: concept phase, 30 November 2026. **Decided** marks what is settled. **Candidates** marks ideas that are still open for discussion.

## What we are making

A hard 2D action platformer. Our starting point is Ghosts 'n Goblins as it played on the Commodore 64: our game plays like it and looks like a game made today. World, hero, enemies, levels, music and sound are our own. We build it for fun. For now we are a team of two, and AI coding assistants do much of the work. Later we want to open it up as a community project.

## Goals (Decided)

1. **Runs equally well on Windows, macOS and Linux.** No main platform with ports added later.
2. **Impressive by today's standards.** For us that means graphics and atmosphere first: modern lighting, fog, particles and several parallax layers.
3. **The feel of the era.** The game is tough, you die after few hits and often, and you want to try again straight away.
4. **Open source under the MIT licence**, public on GitHub and set up so others can join later.
5. **Start small.** First one playable section that is really good, then more.

## Not for now

- Mobile and consoles
- Stealth mechanics, see [Later, not now](#later-not-now)

## What would make it a failure

- **A copy of an existing game.** Characters, enemies, levels, music, look and name are our own. Only the genre and the feel are inspirations.
- **It only runs well on one platform.**
- **It never leaves the planning stage.**

## Visual style (Decided)

Pixel art with modern lighting.

- **Pixel art:** native resolution around 320×180 with a limited palette.
- **Effects:** code renders light, fog, rain, sparks and other effects at full resolution on top of the pixel art.
- **No hand-drawn art:** nobody on the team draws or animates. The art comes from code and from AI image generation, which a script converts to a real pixel grid. See the [feasibility test](art/feasibility/README.md).
- **Mood references:** the moonlit monastery and the storm bridge from the [concept art](README.md#concept-art).

## Easter eggs (Decided)

The game hides small nods to the games that shaped us (see [reference games](reference-games.md)). They stay subtle and understated, and we always make them ourselves. That rules out copied sprites, characters and logos.

## First playable section (Decided)

- One level that takes a practised player 3 to 5 minutes
- One checkpoint halfway
- Three or four enemy types and a boss
- Keyboard and gamepad

The [community design draft](../game-design-draft.md) starts smaller, with a single encounter. We chose a full level with a boss. We still need to align this with the draft.

## Core (Decided)

- **Armour as health.** The first hit knocks the armour off, the second one kills.
- **Throwing weapons as the main attack.** Picking up a weapon swaps it for the current one, even for a worse one.

## Small features borrowed from other games (Candidates)

The other [reference games](reference-games.md) only contribute small, fun features and easter eggs. Which of these go into the first level is still open.

- Thrown spears stick in walls for a moment, and you can stand on them.
- Dawdle too long and an invincible pursuer appears.
- Ledge grab: hang on to a ledge and pull yourself up.
- One nasty trap that you can't see coming the first time, and occasional dynamite that blasts through a wall.
- Jumping against a platform from below knocks over the enemy standing on it.
- A small thief runs past. Hit it and you get a weapon or your armour back.
- A hidden bonus room
- A secret switch in a wall opens a shortcut.
- If an enemy grabs you, you break free by pressing buttons quickly.
- The boss enters in a short cinematic moment without text, followed by a duel.
- Every death gets a short, dry line.

## Later, not now

- Light as a mechanic: darkness hides you, and torches burn down and can be put out
- Stealth
- A spell as a short melody
- Reshaping the terrain, and falling rocks
- Two players
- A magic meter that unleashes a screen-wide spell

## Open questions

- **Features for the first level:** which of the candidates above go in
- **Jumping:** a fixed jump arc as in the original, or control in the air
- **Hero source:** does the hero come from code or from AI sprite sheets? The [test scene](demos/test-scene.html) shows both.
- **Name:** "No Goblins Please" is a play on the name of an existing game. That works as a working title, but we may want our own name before a public release.
