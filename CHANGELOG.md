# No Goblins Please changelog

## Unreleased

- Vesper’s checkpoint lantern and bells swing from their mounts when activated or struck. Repeated hits change the swing. The crate ring rattles, embedded spears flex and weapons knock chips from stone. [Try the watch chime](docs/concept/demos/vesper-lines/README.md#ring-the-chime) or tune the **Prop motion** slider.

- The current Vesper checkpoint casts a green light onto the paving. In [Belfry Reach](docs/concept/demos/vesper-lines/README.md#cross-belfry-reach), push a timber crate over missing planks and use its lid to reach the optional rigger’s loft.

- Vesper now marks **Gallery crossed** on the playfield at the end of practice. A real fall or enemy hit leaves a [copyable death report](docs/concept/demos/vesper-lines/README.md#when-the-crossing-stops) with the fatal position, last footing and cause.

- A [throwable torch](docs/concept/demos/vesper-lines/README.md#try-the-torchlight) lights the watch gallery, leaves a trail of fire and smoke and draws the guard towards its landing. The courier is easier to see in that same pool of light. Press **F** to throw. The new **Torch particles** setting changes visual detail independently of stealth.

- [Practise the candle watch](docs/concept/demos/vesper-lines/README.md#pass-the-candle-watch) adds a short stealth route to the vector crossing. Running and throwing can alert the patrol. Shift gives you a quieter walk. Down crouches for low throws, Up aims knives and spears overhead, and Down + Jump drops through narrow shelves.

- [Belfry Reach](docs/concept/demos/vesper-lines/README.md#cross-belfry-reach) extends the playable vector level beyond the gargoyle. The first bell saves your place. Ring a bronze chime with either weapon to unfold the bridge, then take the low road or climb the gallery for a ringer’s token. Start at the new checkpoint or play both districts in one run.

- One [toad gargoyle](docs/concept/demos/vesper-lines/README.md#read-the-gargoyles-dive) guards the last span of the original causeway. Its wings and a fixed mark on the stone give 0.9 seconds’ warning, with an original MAM croak when sound is enabled. Choose **Practise the dive** to try the same encounter from nearby.

- A [wall-stuck spear](docs/concept/demos/vesper-lines/README.md#try-the-optional-spear-niche) opens an optional niche beside the checkpoint. Swap weapons with **K**, throw into stone and jump from the shaft to the pilgrim’s badge. The playable crossing also has a [frame meter](docs/concept/demos/vesper-lines/README.md#read-the-frame-meter) and optional CPU pressure readings on browsers that provide them.

- [The Vesper Crossing is playable](docs/concept/demos/vesper-lines/README.md#play-the-crossing). Run, jump and throw together, drop through the shelf, light the checkpoint and pass the candle patrol. A Dear ImGui slider sets the number of rats on the recessed ledge. They have no effect on hits or landings.

- The Vesper Crossing now pairs two original MAM scores with [twelve reusable sound effects](audio/vesper/README.md). Enable sound to hear throws, enemy breaks and loose fragments striking the causeway, or audition a cue in isolation. Study builds include the stereo film and a lossless WAV pack.

- A slowly orbiting starfield and a galactic dust lane light the sky in [The Vesper Crossing](docs/concept/demos/vesper-lines/README.md#tune-the-sky-and-the-paving). Open *Scene settings* to adjust the stars or limit the marks falling fragments leave on stone. The three Dear ImGui sliders work offline.

- [The Vesper Crossing](docs/concept/demos/vesper-lines/README.md) adds a sprint across the viaduct with throwing knives, a spear, a grenade and enemies that burst into fragments. Pause at five marked moments or watch at quarter speed. The run and the original greeting share one offline HTML export.

- The gate’s upper platform now holds throwing knives in the C++ playtest. Picking them up equips a three-blade spread and keeps the spear in reserve. Swap with K or the controller’s north button. Playtest recordings can show which weapon was equipped, thrown or swapped.

- In the WebAssembly playtest, a movement key works again on the first press after you release it outside the game canvas and return.

- The C++ gate ladder supports climbing, stopping and reversing on a rung. Press T or the left shoulder button for practice. Desktop builds can record inputs, engine state and events in an optional local playtest log. The offline browser build can export a replay. [Recording guide](native/PLAYTEST-LOG.md)

- The C++ playtest extends beyond the first gap to a raised stone ledge. Press L or the controller’s right shoulder button to practise the jump at the wall. The earlier rooms remain on keys 1–3.
- The C++ cloister room is playable on desktop and as a self-contained web page. Both share the room, input and drawing code. [Try the room](native/PLAYTEST.md).
- C combines jump and throw. Quick keyboard taps now survive until the next game tick in the browser prototype. K still swaps weapons.

## Highlights

- Browser version 1.1.0 adds thirteen optional hidden places. Carry a spare weapon and swap it into your hand, or try a found rubber chicken as a lure for the Bell Warden.
- Choose MAM in the music options to hear the monastery and storm bridge scores. Finish the level to see your time, score and discoveries.
- The C++20 test room matches the browser’s hero and spear positions across five recordings and all 715 simulation ticks. The command-line tool can save one JSON record per tick.

[Play the browser game](https://www.pwl.art/no-goblins-please/) · [Build the native development snapshot and trace a run](https://github.com/pwlart/no-goblins-please/blob/0acf981bac092e22d1096031a7d5c9d7927eaa60/native/README.md)

## Earlier milestones

| Version | What players gained |
| --- | --- |
| 1.0.1-rc.2 | This preview trialled a combined jump-and-throw key and buffered quick keyboard taps. |
| 1.0.1-rc.1 | The first community playtest packaged the level as a single offline HTML file, with controls, a tester’s guide and screenshots. |
| 1.0.0 | Moonlight in the cloister and lightning on the storm bridge made the hero easier to follow. The camera now frames the arena when the Bell Warden wakes. |
| 0.3–0.5 | The first complete level brought a shrine checkpoint and a boss fight, followed by two illustrated zones, reactive sound effects and an original score. |

[Detailed browser version history](prototypes/first-level/CHANGELOG.md) · [MAM concept music and listening notes](docs/concept/music/README.md)
