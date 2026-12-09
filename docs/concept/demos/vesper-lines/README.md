# The Vesper Crossing

A 24-second WebGL art study for *No Goblins Please*. A courier with a forked staff crosses the monastery viaduct. The bell-keeper raises a lantern in greeting. The scene tests a visual direction and has no player controls or combat.

## Watch the crossing

Open [index.html](index.html) from a checkout in a WebGL-capable browser. No installation or server is needed. Press **Space** to pause or resume, or drag the timeline to stop on a pose. **Parallax** changes how the scenery scrolls. **Afterglow** switches the halos around the bright strokes. With reduced motion enabled, the scene opens paused at six seconds.

To send the study as one offline file, run this from the repository root.

```sh
node docs/concept/tools/pack-vesper.cjs build/vesper-lines/the-vesper-crossing.html
```

## Drawing the scene

- Give the bridge and belfry solid faces. Show just enough roof, paving and inner arch to suggest depth when the camera moves. Let the distant abbey travel more slowly than the near stonework.
- Draw the courier in cool, fine strokes. The long scarf and forked staff carry the stride. Give the keeper a broader stance, a bell-shaped mask and an amber lantern. Keep each gesture legible with the glow off.
- Use *N++* as a reference for how few marks a running figure needs and *Nidhogg* for how clearly two figures can face one another in profile. The drawings, poses and scenery here are original. No assets from either game are used.

**Review cue.** Pause at ten seconds. Can you tell who offers the greeting and who lifts the lantern, even with line glow switched off? Resume and toggle parallax while looking through a bridge arch to judge the sense of depth.

## A later C++20 experiment

`scene.js` takes time in seconds and the display options. The cast and scenery emit polygons, strokes and discs in a fixed 1280 × 560 coordinate system. A native experiment could feed those poses and camera offsets from the shared C++20 simulation, leaving browser controls and WebGL in the web build. This study does not change the game core.
