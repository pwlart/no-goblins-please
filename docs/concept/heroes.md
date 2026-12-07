# Playable heroes

Status: concept, 7 December 2026. **Decided** marks what the project lead settled. **Open** marks what still needs an answer. Nothing here is drawn yet: the heroes are designed on paper first, then drawn as lineups (several design proposals on one image) and picked in the Godot 2.5D look.

The heroes extend items from [goals.md](goals.md) that were listed under "Later, not now": two players, light as a mechanic and stealth. Once this concept is accepted, goals.md should move them up.

## Rules (Decided)

- **Every hero starts with a signature weapon.** All weapons can still be found and picked up in the levels, as today. The hero carries an active weapon and a spare slot.
- **Sir Klapper's skull** cannot be picked up by anyone and cannot be lost. He still picks up other weapons into his spare slot.
- **Friendly fire:** a direct hit by a player's weapon never hurts the other player. Effects hurt everyone, friend and foe: fire on the ground, explosions, burning debris. Example: a bat carrying an incendiary is shot down, its fire lands on the floor, and both players and enemies have to avoid it.
- **Climbing stays with the spear.** Nothing else carries a hero upward, not even an upgrade.
- **The flask** holds alchemical fire.

## The eight heroes

Each hero covers a throwing direction of their own, so two players complement each other instead of doubling up. Inspirations name the idea behind a mechanic, never art, characters or names (see [reference-games.md](reference-games.md)).

| Hero | Signature weapon | What it does | Look (rough) | Idea from |
|---|---|---|---|---|
| **Korbin** | Short spear | Flies straight and sticks in walls; the hero can stand on it and climb. The current spear is too big. | Today's hero: grey hood, silver armour, red scarf and cape | Ghosts 'n Goblins, Rainbow Islands |
| **Wicky** | Torch | Flies in a high arc, so it reaches enemies in the air. Lights things: barricades, candles, barrels. Wicky carries light: in dark rooms she is the lamp. | Night watchwoman: sooty leather apron, braids, lantern hook on the belt | Thief, Shadowgate |
| **Bruder Malz** | Fire flask | Drops steeply and leaves a patch of alchemical fire. Explosions break cracked walls. | Round monastery brewer: habit, spectacles, a belt of clinking flasks; the comic one | Golden Axe, Rick Dangerous |
| **Nib** *(name open)* | Daggers | Three in a fan, short range. A dagger puts out candles and torches; in the dark, enemies lose track of him. Wicky's opposite: she makes light, he takes it away. | Small green goblin in a stolen monk's habit far too big for him, the goblin nobody wants | Thief |
| **Schwester Distel** | Sickle | Flies diagonally upward and returns like a boomerang. Hits fliers above and cuts ropes and vines. | Nun with rolled-up sleeves, straw hat over the veil, soil on her boots | Sickle as a tool (design notes) |
| **Große Berta** | Cast-iron pan | Short, heavy throw that stuns and rings bells and gongs. Held in front of her, the pan blocks shots from the front: the protector in two-player games. | Monastery cook: tall and broad, apron, cook's cap | Barbarian, The Way of the Exploding Fist |
| **Pip** | Sling | Stones bounce off walls and hit around corners. Three notes open "singing doors". | Thin minstrel: lute on the back, feathered hat, patched trousers | Loom |
| **Sir Klapper** | His own skull | Rolls along the floor, follows steps and drops over edges: the weapon against everything that crawls. | Skeleton in rusty armour that rattles with every step; a spare skull while his own is away | Boulder Dash |

The first pair to draw and test: **Korbin and Wicky** (climbing and light).

## Weapon upgrades (Decided where marked)

The order matters. The **active** weapon decides the throw; the **spare** weapon upgrades it. No extra button: the upgrade applies whenever the matching pair is in the two slots. The other way round nothing special happens. Fire from an upgrade is an effect and hurts the other player too.

| Active | Spare | Result | Status |
|---|---|---|---|
| Sling | Flask | The sling fires flasks of alchemical fire **farther**. They do not bounce or go around corners. | Decided |
| Pan | Sling | Berta **bats stones** forward with the pan: hard, straight shots. | Decided |
| Pan | Flask | The pan strikes the flask: a **short burst of flame** right in front of her. | Decided |
| Daggers | Flask | Smoke bomb: a cloud that hides the hero. | Open |

Dropped: daggers with sling, and every upgrade for the spear and the sickle (for now).

## Open questions

1. "No upgrades for the *Stich*, the spear and the sickle": does *Stich* mean the torch or the daggers?
2. Does the goblin keep the name **Nib**?
3. Smoke bomb (daggers with flask): keep or drop?
4. The names were chosen in German (Bruder Malz, Schwester Distel, Große Berta, Sir Klapper). Keep them in an English release, or translate them? Korbin, Wicky, Nib and Pip work in both languages.

## Next steps

1. Answer the open questions.
2. Write a short style sheet for the Godot look from the existing hero and enemy art (painting style, light from the upper left, outline, colour world, size relative to Korbin).
3. One lineup per hero: 8 to 16 design proposals on one image with a transparent or flat key background, rated in a lineup scene under the game's light, with notes on what works and why.
4. Animation sheets for the winners, then polish and a playtest.
