# The Vesper Crossing

Two 24-second WebGL loops explore how fine luminous figures read against a faceted stone viaduct. They are animated studies with a timeline and no player-controlled combat.

## Watch the crossing

Open [index.html](index.html) from a checkout in a WebGL-capable browser. No installation or server is needed.

- **[Causeway run](index.html#action)** opens first. The courier sprints across the bridge, hurls spinning knives, casts a long spear and lobs a grenade. Airborne enemies break into fragments where each throw lands. The final blast catches more than one enemy.
- **[Evening greeting](index.html#greeting)** keeps the quiet encounter. The courier approaches with a forked staff and the bell-keeper raises a lantern.

In the run, **Hold a frame** has five buttons. Each pauses on a running pose, a weapon in flight or an impact. Press **Play** to continue, choose **¼ speed** to study a throw, or drag the timeline to rewind. **Space** pauses or resumes when the canvas has focus. **Parallax** changes how the scenery scrolls. **Afterglow** switches the light around bright strokes. With reduced motion enabled, both scenes open paused.

## Listen to the crossing

Choose **Enable sound**, then **Play** if the scene is paused. The run uses *The Missing Span*, the storm bridge score. The greeting uses *After Vespers*, with a lantern chain and a bell answering the original four-note call. **Effects** and **Music** have separate levels. To hear a sound without the score, open **Audition the MAM sound library**, choose a cue and select **Audition effect**.

Choose **Grenade** and press **Play**. The first scarab breaks at 17.85 seconds. Listen for two further reactions, then chips landing on the bridge. Impacts close together are grouped into a short rattle. The decal slider only changes what you see on the stone. At quarter speed the actions are further apart and each effect keeps its natural pitch. Music follows its own phrase across the 24-second picture loop. Scrubbing stays silent.

The browser plays lossless renders from the MAM C++20 core. [Sound recipes and reuse guide](../../../../audio/vesper/README.md) · [Score credits](../../music/README.md)

## Tune the sky and the paving

Open **Scene settings** beneath the timeline. Both scenes share the same settings until the page is reloaded. You can make a change on a paused frame or use **Reset settings** to return to the original values.

| Dear ImGui slider | What to look for |
|---|---|
| Star density · 0–100%, initially 65% | Look above the crescent. At zero, the points of light disappear and the galactic dust lane remains. |
| Orbital drift · 0–100%, initially 55% | During playback, nearby stars describe wider arcs than the distant star clouds. Zero holds the starfield still while the courier runs. The orbit follows the 24-second scene clock. |
| Impact decal limit · 0–96, initially 24 | Choose **Impact**. At 18.40 seconds, 53 fragments have left marks on the paving. A limit of 8 keeps the eight newest marks. Zero clears the stone and leaves the airborne sparks intact. |

On the settings canvas, use ↑ and ↓ to choose a slider, ← and → for fine adjustments, and Home or End to reach either limit. The **Numeric controls** work with a keyboard or screen reader. The scene and its settings panel work offline.

## Share an offline copy

To send the study as one offline file, run this from the repository root.

```sh
node docs/concept/tools/pack-vesper.cjs build/vesper-lines/the-vesper-crossing.html
```

The [study build](https://github.com/pwlart/no-goblins-please/actions/workflows/vesper-lines.yml) also contains the action film with stereo sound and **vesper-sfx.zip**, a standalone WAV library for other games.

## Drawing the scene

- Give the bridge and belfry solid faces. Show just enough roof, paving and inner arch to suggest depth when the camera moves. Let the distant abbey travel more slowly than the near stonework.
- Draw the courier in cool, fine strokes. The long scarf and forked staff carry the stride. Give the keeper a broader stance, a bell-shaped mask and an amber lantern. Keep each gesture legible with the glow off.
- Use *N++* as a reference for how few marks a running figure needs and *Nidhogg* for how clearly two figures can face one another in profile. The drawings, poses and scenery here are original. No assets from either game are used.

- For the action scene, *Dropzone* is a reference for the way a small hit breaks into bright arcade particles. Give each throw its own silhouette and path. Let the enemy break at contact, then let its largest pieces travel far enough to trace with the eye. Keep the flash local to the impact.

**Review cue.** Select **Grenade**, switch off **Afterglow** and play at quarter speed. Can you follow the grenade from the top of its arc to the first enemy, then see the blast reach the next one? In the greeting, pause at ten seconds to compare the two silhouettes without the glow.

The starfield is an imagined view from within the Milky Way. The moon hides stars behind its disc. Keep the brightest parts of the galactic band clear of the figures.

## A later C++20 experiment

`scene.js` takes time in seconds and the display options. The cast and scenery emit polygons, strokes and discs in a fixed 1280 × 560 coordinate system. A native experiment could feed those poses and camera offsets from the shared C++20 simulation, leaving browser controls and WebGL in the web build. This study does not change the game core.

The settings panel already uses Dear ImGui compiled to WebAssembly from [a pinned upstream revision](https://github.com/ocornut/imgui/tree/f5befd2d29e66809cd1110a152e375a7f1981f06). Its [C++ source](../../tools/vesper-panel/panel.cpp), [build script](../../tools/vesper-panel/build.sh) and [licence notices](../../tools/vesper-panel/NOTICES.txt) accompany the study. Only rebuilding the panel requires Emscripten. The compiled panel and its default font are included in the offline HTML.
