# Goals

Status: concept phase, 30 November 2026. **Decided** marks what is settled. **Proposal** marks what is still open for discussion.

## What we are making

A hard 2D action platformer that plays like an arcade game from the 1980s and looks like a game from today. We build it for fun. For now we are a team of two, and AI coding assistants do much of the work. Later we want to open it up as a community project.

## Goals (Decided)

1. **Runs equally well on Windows, macOS and Linux.** No main platform with ports added later.
2. **Impressive by today's standards.** For us that means graphics and atmosphere first: modern lighting, fog, particles and several parallax layers.
3. **The feel of the era.** The game is tough, you die after few hits and often, and you want to try again straight away.
4. **Open source under the MIT licence**, public on GitHub and set up so others can join later.
5. **Start small.** First one playable section that is really good, then more.

## Not for now

- Mobile and consoles
- Stealth mechanics. They are a candidate for a later extension.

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

## First playable section (Proposal)

- One level that takes a practised player 3 to 5 minutes
- One checkpoint halfway
- Three or four enemy types and a boss
- Keyboard and gamepad

The [community design draft](../game-design-draft.md) proposes an even smaller first step: a single encounter. We should agree on one of the two.

## Core mechanics for the first section (Proposal)

1. **Armour as health.** The first hit knocks the armour off, the second one kills. Throwing weapons lie around to pick up, and some are worse than the one you hold.
2. **Directional melee.** Each direction triggers a different strike or kick.
3. **Ledge grab.** The hero can grab a ledge and pull up.
4. **Funny deaths** and a few understated easter eggs.

Next candidate after that is light as a game mechanic: darkness hides you, and you can put torches out.

## Open questions

- **Hero source:** does the hero come from code or from AI sprite sheets? The [test scene](demos/test-scene.html) shows both.
- **Name:** "No Goblins Please" is a play on the name of an existing game. That works as a working title, but we may want our own name before a public release.
