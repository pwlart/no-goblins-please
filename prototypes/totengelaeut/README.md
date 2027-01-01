# Totengeläut (working title)

A longer 2.5D prototype after [Kopflos](../kopflos/README.md). Sir Klapper, the skeleton, throws his own skull. It is his weapon and his lamp, and later it hangs on a chain. Three areas are playable: the cemetery with its vault, the Undertakers' Quarter and the Ossuary Works.

## Play

You need [Node.js 22](https://nodejs.org) and a browser with WebGL2. There is nothing to install or build.

- **Windows:** double-click [`game/start.cmd`](game/start.cmd). It opens the game in its own Edge window.
- **macOS, Linux:** `cd game && node serve.mjs --open`. If no browser opens, go to `http://localhost:8123/`.

Slow computer: add `?q=mid` or `?q=low` to the address.

| Action | Keyboard | Gamepad |
|---|---|---|
| Run | Arrows or A/D | Stick or D-pad |
| Jump | Space or K | Bottom button |
| Throw the head, press again to recall it | X, J or C | Left or right button |
| Aim the throw | Up or Down | Stick or D-pad |
| Bite the next ring; press again to haul down what hangs there, or with the chain to swing | the throw key | the throw button |
| Sound, language, full screen, title | M, L, F11, Esc | |

Start in a later area: `?area=quarter` or `?area=works`. Your saved game stays untouched.

## Leave notes

Press **G** for the test mode (nothing kills you), then **N** where something strikes you. The game takes a picture; draw and write on it and save. The notes land in the folder `notizen/` beside `game/`. They stay on your computer until you send them. In the test mode **B** opens sliders for the colours of the picture; they are not saved, "Copy values" puts them on the clipboard.

## Known

- Fourteen sounds, such as steps, throw and laugh, are synthesised stand-ins in this copy. Their recordings may not be passed on. The browser console lists them as missing; that is expected.
- Since 27 December the chain finds the nearest ring by itself. Since 31 December Sir Klapper hauls hung-up things down with his hand, with or without the chain. The new low note has not been judged by ear yet.
- New on 31 December: missing a roof in the Quarter is no longer always the end. The moment the chain is found has become a big one, and the picture is about a quarter darker, with richer colours. Nobody has judged the new sounds by ear yet.
- New on 1 January: two more things in the cemetery and its vault answer when you try them. Nobody has judged their sounds by ear yet.
- The cemetery hides more than before. If you know where something is, please keep it to yourself: it is meant to be found. A second and a third round were added on 27 December. Nobody has heard the new sounds yet.
- Not checked yet: macOS, Linux, gamepads and phones.

Rules, levels and the bot are in `game/src/sim`, the picture in `game/src/view` and `game/src/render`. `cd game && npm ci && npm test` runs the checks. Sources of sound, models and pictures: [`game/CREDITS.txt`](game/CREDITS.txt).
