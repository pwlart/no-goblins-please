# Concept

Status: concept phase, 30 November 2026. Everything in this folder is a draft for discussion. None of it is game code.

To browse the images and try the demos, open the [concept gallery](../index.html). Once GitHub Pages is enabled for this repository, the gallery is also available online.

For a first visit, [choose a playable prototype](../../README.md#choose-your-first-playtest) or open the [vector gargoyle practice](demos/vesper-lines/index.html#toad) from your checkout.

## Documents

| Document | Content |
|---|---|
| [goals.md](goals.md) | What we are making, goals, visual style, first playable section, open questions |
| [reference-games.md](reference-games.md) | The games that inspire us, and which ideas a platformer could borrow |
| [phase-2-small-magic.md](phase-2-small-magic.md) | Research on how another game was built with AI assistance, kept for later |
| [Art style and animation guide](../art-style-prompt.md) | References, prompts and checks for new sprites, scenery and effects |
| [art/feasibility](art/feasibility/README.md) | Test: what art we can get without anyone drawing |
| [Background music](music/README.md) | Original MAM loops for the moonlit monastery and storm bridge. Play them beside the corresponding artwork in the gallery. |

## Concept art

Six AI-generated design proposals. All of them use the style we decided on: pixel art with modern lighting. The monastery and the storm bridge are the team's favourites. The images are mood references, not game assets, because they don't sit on a real pixel grid.

| | |
|---|---|
| ![Moonlit monastery](art/chatgpt-concepts/01-moonlit-monastery.jpg) **Moonlit monastery** (favourite) | ![Haunted swamp](art/chatgpt-concepts/02-haunted-swamp.jpg) **Haunted swamp** |
| ![Burning village](art/chatgpt-concepts/03-burning-village.jpg) **Burning village** | ![Crystal crypt](art/chatgpt-concepts/04-crystal-crypt.jpg) **Crystal crypt** |
| ![Storm bridge](art/chatgpt-concepts/05-storm-bridge.jpg) **Storm bridge** (favourite) | ![Mountain pass](art/chatgpt-concepts/06-mountain-pass.jpg) **Mountain pass** |

Claude drew the first style draft in code. It sits on a real 4× pixel grid, with light, fog and sparks rendered on top:

![Pixel art draft drawn in code](art/claude-pixel-draft/pixel-draft.png)

The animated version is in [demos/pixel-draft.html](demos/pixel-draft.html).

## Demos

| Demo | What it shows |
|---|---|
| [demos/test-scene.html](demos/test-scene.html) | A playable throwaway scene. Hero, enemy, tiles, light and weather come from code, and the far background is a converted AI image. You can switch between two scenes, two hero versions, light on and off, and armour on and off. |
| [demos/pixel-draft.html](demos/pixel-draft.html) | The first animated style draft |
| [The Vesper Crossing](demos/vesper-lines/index.html) | A playable vector crossing with a candle patrol, rear-ledge rats and one [gargoyle dive](demos/vesper-lines/README.md#read-the-gargoyles-dive), plus two animated WebGL loops. Compare the [grenade impact](../screenshots/vesper-action.png) with the [evening greeting](../screenshots/vesper-crossing.png). [Drawing rules, controls and offline export](demos/vesper-lines/README.md) |

On github.com, HTML files appear as source code. To try these demos offline, open their HTML files from a checkout. For a single-file copy of the vector study, see its export instructions above.

## Where the images come from

| Files | Made by | Notes |
|---|---|---|
| `art/chatgpt-concepts/*` | OpenAI image generation (ChatGPT, via the Codex CLI), 30 Nov 2026 | Generated from our own prompts, with original characters only and no existing franchise. Reduced to JPEG. |
| `art/feasibility/chatgpt-*` | OpenAI image generation, 30 Nov 2026 | Backgrounds and sprite sheet for the feasibility test |
| `art/feasibility/favourite-*`, `*-pixelized-*` | Converted by our scripts in `tools/` | Derived from the AI images above |
| `art/claude-pixel-draft/*`, `demos/pixel-draft.html`, `demos/test-scene.html` | Drawn in code by Claude (Anthropic), 30 Nov 2026 | No external assets. The test scene embeds the converted AI images listed above. |
| `demos/vesper-lines/` | Original geometry and movement drawn in code with Codex | All three scenes use original geometry. The gameplay stills come from fixed-tick input replays rendered with OpenGL. The two film stills are browser captures. |

We publish these files under the same terms as the rest of the repository, as far as we hold rights in them. The legal status of AI-generated images is not settled everywhere. Before anything from here becomes a real game asset, we review it again.
