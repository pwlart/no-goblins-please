# The Vesper Crossing

Two 24-second WebGL loops explore how fine luminous figures read against a faceted stone viaduct. They are animated studies with a timeline and no player-controlled combat.

## Watch the crossing

Open [index.html](index.html) from a checkout in a WebGL-capable browser. No installation or server is needed.

- **[Causeway run](index.html#action)** opens first. The courier sprints across the bridge, hurls spinning knives, casts a long spear and lobs a grenade. Airborne enemies break into fragments where each throw lands. The final blast catches more than one enemy.
- **[Evening greeting](index.html#greeting)** keeps the quiet encounter. The courier approaches with a forked staff and the bell-keeper raises a lantern.

In the run, **Hold a frame** has five buttons. Each pauses on a running pose, a weapon in flight or an impact. Press **Play** to continue, choose **¼ speed** to study a throw, or drag the timeline to rewind. **Space** pauses or resumes when the canvas has focus. **Parallax** changes how the scenery scrolls. **Afterglow** switches the light around bright strokes. With reduced motion enabled, both scenes open paused.

To send the study as one offline file, run this from the repository root.

```sh
node docs/concept/tools/pack-vesper.cjs build/vesper-lines/the-vesper-crossing.html
```

## Drawing the scene

- Give the bridge and belfry solid faces. Show just enough roof, paving and inner arch to suggest depth when the camera moves. Let the distant abbey travel more slowly than the near stonework.
- Draw the courier in cool, fine strokes. The long scarf and forked staff carry the stride. Give the keeper a broader stance, a bell-shaped mask and an amber lantern. Keep each gesture legible with the glow off.
- Use *N++* as a reference for how few marks a running figure needs and *Nidhogg* for how clearly two figures can face one another in profile. The drawings, poses and scenery here are original. No assets from either game are used.

- For the action scene, *Dropzone* is a reference for the way a small hit breaks into bright arcade particles. Give each throw its own silhouette and path. Let the enemy break at contact, then let its largest pieces travel far enough to trace with the eye. Keep the flash local to the impact.

**Review cue.** Select **Grenade**, switch off **Afterglow** and play at quarter speed. Can you follow the grenade from the top of its arc to the first enemy, then see the blast reach the next one? In the greeting, pause at ten seconds to compare the two silhouettes without the glow.

## A later C++20 experiment

`scene.js` takes time in seconds and the display options. The cast and scenery emit polygons, strokes and discs in a fixed 1280 × 560 coordinate system. A native experiment could feed those poses and camera offsets from the shared C++20 simulation, leaving browser controls and WebGL in the web build. This study does not change the game core.
