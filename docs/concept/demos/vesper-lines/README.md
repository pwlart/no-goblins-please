# The Vesper Crossing

A short playable WebGL platformer and two 24-second films share the same luminous courier, faceted stonework and MAM sound library. [Open the crossing](index.html#play) from a checkout in a WebGL-capable browser. No installation or server is needed.

[Download the stable offline ZIP](https://nightly.link/pwlart/no-goblins-please/workflows/vesper-lines/main/the-vesper-crossing.zip) · [Compare the other playable prototypes](../../../../prototypes/README.md)

## Play the crossing

Cross two districts to ring the last bell. On the causeway, try a short hop, then hold Jump to reach the narrow shelf. Hold Down to crouch. While holding Down, tap Jump to drop through the boards. The lantern on the second span is your first checkpoint. On the following span, jump the candle or hit it with two knives. Pass the winged toad to reach the bell at the entrance to [Belfry Reach](#cross-belfry-reach). It saves your place while you continue east. Retries are unlimited.

| Action | Keyboard | Standard gamepad |
|---|---|---|
| Move | ← → or A D | D-pad or left stick |
| Jump | Space or Z, hold for height | Bottom face button |
| Throw the equipped weapon | X or J | Right or left face button |
| Toss a burning torch | F, or tap **Torch** | Right shoulder button |
| Throw low | Hold ↓ or S on the ground, then J or X | Hold down and throw |
| Aim straight up | Hold ↑ or W, then J or X | Hold up and throw |
| Sneak | Hold either Shift while moving | Hold the left shoulder button while moving |
| Swap knife and spear | K | Top face button |
| Jump and throw together | C, or press both actions | Hold both buttons |
| Drop through a shelf or spear shaft | Hold ↓ or S, then tap Jump | Hold down and tap Jump |

Click the scene for keyboard or gamepad control. **P** or **Escape** pauses. The touch buttons accept more than one finger. Opening the settings pauses play, and reduced motion starts the course paused. **Restart crossing** returns to the beginning. **Enable sound** adds the score and cues for your own steps, releases, hits, landings and the bell.

**Read the stone.** The pale top edges, broken ends and their shadows describe the surfaces your boots can reach. The courier, the knives, the candle and the lantern share this plane. Rats run on a smaller, fenced service ledge behind it. The ledge scrolls more slowly and has no collision surface. Try throwing through a rat’s silhouette or turning rear critter density down to zero. Neither changes the jump.

### When the crossing stops

**Gallery crossed** means you reached the end of the watch or torch practice. Even if the guard raised the alarm, finishing here costs no retry. Choose **Play the crossing** to start the full level. On that route there is a gap beyond the same gallery. Take a running jump from the timber towards the far bank.

An actual death flashes its cause on the playfield. After you respawn, open **Last death** below the scene and choose **Copy death report**. The JSON records the fatal tick, cause, courier’s feet and velocity, last grounded position, enemy position (if any), actions held on that tick, checkpoint and respawn position. Coordinates are world pixels, with Y increasing downwards. Velocity is in pixels per tick at 60 Hz. For a fall, compare `lastGrounded` with `position` to see where you left the ledge and where the fall became fatal. The report stays local and is replaced on the next death or cleared when you start a fresh run.

### Where these ideas come from

The [Godot prototype](../../../../prototypes/godot-2_5d/README.md) supplies the jump feel, the short grace period for a late take-off or an early landing press, the drop-through shelf and the candle patrol. The [first-level prototype](../../../../prototypes/first-level/README.md) supplies the checkpoint retry, the one-key jump-and-throw alternative and the [shorter crouched body and low throw](../../../../prototypes/first-level/src/sim/projectiles.ts). The vector course is a small JavaScript adaptation with a fixed 60 Hz simulation. It does not yet run the shared C++20 core.

### Try the torchlight

Choose [Practise torchlight](index.html#torch) in a checkout, or extract the [torchlight playtest ZIP](https://nightly.link/pwlart/no-goblins-please/workflows/vesper-lines/feature%2Fvesper-torchlight/the-vesper-crossing.zip) and open the HTML file. Face right and tap **F**. Follow the glow along the boards as the torch turns in flight. Wait until it hits the boards, then hold **Shift + Right** and sneak past while the guard investigates the landing. Retry from the same spot and hold **Shift + Right** immediately after throwing. Watch where the guard first sees you. The course status distinguishes being lit from being spotted.

The torch burns for six seconds after landing and fades in its final half-second. You can throw another once it goes out. F leaves the knife or spear in your hand. The flame also works on the full crossing. It draws attention and illuminates the courier. It does not spread fire through the level.

![A thrown torch lights the timber of the watch gallery.](../../../screenshots/vesper-torch.png)

**How the light works.** The flame tip carries one warm point light. Nearby foreground surfaces brighten according to their distance from it. Solid stone interrupts the light path. The sky and distant scenery keep their moonlight. The same source, falloff and stone silhouettes determine the courier’s exposure for the guard. Embers and smoke trail the moving flame. Switch off **Afterglow**, or turn **Torch particles** down to zero, to see the light on the boards without the extra effects. The arc and burn time follow the [Godot torch](../../../../prototypes/godot-2_5d/scripts/play/thrown_torch.gd).

### Ring the chime

Choose [Practise the candle watch](index.html#watch). Without moving from the starting boards, hold **Up** and tap **J**. On a PlayStation pad, hold **D-pad Up** and tap **Square**. Watch the little chime above the courier swing past the centre, return and settle. Strike it again on its return stroke to change the rhythm.

On the full crossing, the checkpoint lantern swings when it lights. The heavier Belfry bell returns more slowly, and the light on the paving follows the lamp. The loading crate’s iron ring rattles when struck, an embedded spear flexes at its free end and a blade striking masonry dislodges a few chips. The crate stops knives and spears. Its lid and the embedded spear still support the courier in exactly the same place throughout the motion.

### Pass the candle watch

Choose [Practise the candle watch](index.html#watch). Run right along the timber gallery, then choose **Retry the watch** and cross the same boards holding **Shift**. The first run lets you see the guard grow suspicious and raise the alarm. The quiet route lets you pass without a fight. On the full crossing, jump onto this gallery from the candle’s span. The guard can still see a slow traveller approaching on its own level. Running, landing, throwing and ringing the chime can give your position away. When it loses you, it searches the last place it noticed.

Try aiming before setting off. A bronze ring hangs directly above the practice start. Hold **W** or **↑** and tap **J** to hit it. Tap **K** and repeat with the spear. Both weapons travel straight up even if you keep moving. To throw low, hold **S** or **↓** and tap **J**. Your feet stay on the boards. To leave a narrow shelf or embedded shaft, hold Down and tap Jump. The broad drawbridge stays solid. The touch controls support holding Aim up or Crouch while tapping Throw.

![The courier and the candle patrol at the watch gallery.](../../../screenshots/vesper-watch.png)

### Try the optional spear niche

1. Light the checkpoint lantern on the second span. Hop onto the small casting step just to its right.
2. Face the stone to the right, press **K** to equip the spear, then tap **X**. Listen for the metal striking stone. You can make this throw standing still.
3. Jump straight up and land on the projecting shaft. Jump again, moving right onto the niche, to collect the gold pilgrim’s badge.

![The courier stands on a spear embedded in the niche wall, with the gold badge one jump above.](../../../screenshots/vesper-spear.png)

The spear holds for **two seconds from impact** and dims before it falls. A missed throw costs no ammunition. Try again from the step, or walk underneath and continue to the bell. The badge survives a checkpoint retry. The course resets with **Restart crossing**. The first-level prototype also uses embedded spears as temporary platforms. Player feedback on `607b7de` confirmed the two-second foothold felt right. Its timing is unchanged.

### Read the gargoyle’s dive

[Practise the dive](index.html#toad) starts on safe stone just before the encounter and finishes at the first bell. Walk right until the statue wakes. When its wings spread and hold, look for the mark on the paving. You have **0.9 seconds** before it launches. Move off the mark once it appears. The toad has already chosen where it will strike. On a near miss it skims low enough for a counterthrow. You can also carry on to the bell.

There is one gargoyle and at most one dive per attempt. **Retry the dive** resets the encounter. If hit in practice, you restart nearby. In the full crossing, the checkpoint lantern still handles retries. With sound enabled, a short MAM croak marks the start of the wind-up. The maintainer playtested the single-dive build and approved moving on. The 0.9-second warning and the dedicated practice route are unchanged.

![The gargoyle spreads its wings above a marked landing spot on the final span.](../../../screenshots/vesper-toad.png)

### Cross Belfry Reach

The current checkpoint shines green and lights the stone at its foot. Crossing it also puts **Checkpoint active** and its number on the playfield. Once you reach the next checkpoint, the previous one returns to gold. This light marks where you will respawn; it does not change the candle guard’s sight.

**Try the loading bay.** Choose **Start at Belfry Reach**. Just right of the checkpoint, jump onto the left end of the raised timber platform. Walk into the side of the crate to push it along its rails. Push it all the way right to cover the missing planks, then jump onto its lid. Walk across the lid and down onto the far sill, or jump again to reach the rigger’s loft. A lit torch that lands on the lid travels with the crate. An uncovered gap drops you safely to the road below. You can also walk underneath the entire puzzle. A checkpoint retry keeps the crate where you left it. **Restart Belfry Reach** puts it back.

![The courier stands on a crate beneath the rigger’s loft. The active Belfry bell casts green light onto the road below.](../../../screenshots/vesper-loading-bay.png)

Follow the causeway east or choose [Start at Belfry Reach](index.html#belfry) to begin at the second checkpoint. At the wide gap, look for a bronze chime hanging at throwing height. Face it and throw a knife or spear from solid ground. The deck unfolds from your bank and stays open, even after a fall. Its moving edge shows how far you can safely walk. With sound enabled, the impact and the mechanism use the existing MAM effects.

![The courier and the counterweighted bridge at Belfry Reach.](../../../screenshots/vesper-belfry.png)

Beyond the bridge, the paving leads to two running jumps and the last bell. For a different route, follow the rising platforms to the **ringer’s token**, then drop back to the paving. You can finish without collecting either the token or the earlier pilgrim’s badge. A fall keeps what you have found. **Restart Belfry Reach** begins a fresh attempt with the bridge closed.

## Read the frame meter

**FPS** in the top corner is the rate of the browser’s animation callbacks during play. Next to it, **ms/frame** is their mean interval and **ms JS** is the mean elapsed time spent in the game callback, including simulation, drawing commands and interface updates. Readings update about twice a second. Pause, hide the tab or restart and sampling starts afresh. The physics clock remains at 60 ticks per second on every display.

At 60 FPS the frame interval is about **16.7 ms**. At 120 FPS it is **8.3 ms**. Use these as budgets when comparing the same scene on your own machine. A low JS time leaves room in that callback, but GPU rendering and other browser work can still be the limiting factor. Select **FPS** to hide the display and stop sampling.

The separate **CPU pressure** button is off by default. Where supported, it shows the browser’s latest system-wide pressure category (nominal, fair, serious or critical). If no sample is available, the display says so. This API supplies no utilisation percentage. Readings stay on the page and observation stops when the game pauses or the meter is hidden.

## Watch the crossing

- **[Causeway run](index.html#action)** opens the action film. The courier sprints across the bridge, hurls spinning knives, casts a long spear and lobs a grenade. Airborne enemies break into fragments where each throw lands. The final blast catches more than one enemy.
- **[Evening greeting](index.html#greeting)** keeps the quiet encounter. The courier approaches with a forked staff and the bell-keeper raises a lantern.

In the run, **Hold a frame** has five buttons. Each pauses on a running pose, a weapon in flight or an impact. Press **Play** to continue, choose **¼ speed** to study a throw, or drag the timeline to rewind. **Space** pauses or resumes when the canvas has focus. **Parallax** changes how the scenery scrolls. **Afterglow** switches the light around bright strokes. With reduced motion enabled, both scenes open paused.

## Listen to the crossing

Choose **Enable sound**, then **Play** if the scene is paused. The run uses *The Missing Span*, the storm bridge score. The greeting uses *After Vespers*, with a lantern chain and a bell answering the original four-note call. **Effects** and **Music** have separate levels. To hear a sound without the score, open **Audition the MAM sound library**, choose a cue and select **Audition effect**.

Choose **Grenade** and press **Play**. The first scarab breaks at 17.85 seconds. Listen for two further reactions, then chips landing on the bridge. Impacts close together are grouped into a short rattle. The decal slider only changes what you see on the stone. At quarter speed the actions are further apart and each effect keeps its natural pitch. Music follows its own phrase across the 24-second picture loop. Scrubbing stays silent.

The browser plays lossless renders from the MAM C++20 core. [Sound recipes and reuse guide](../../../../audio/vesper/README.md) · [Score credits](../../music/README.md)

## Tune the sky and the paving

Open **Scene settings** beneath the timeline. Practice, the full crossing and both films share the same settings until the page is reloaded. You can make a change on a paused frame or use **Reset settings** to return to the original values.

| Dear ImGui slider | What to look for |
|---|---|
| Star density · 0–100%, initially 65% | Look above the crescent. At zero, the points of light disappear and the galactic dust lane remains. |
| Orbital drift · 0–100%, initially 55% | During playback, nearby stars describe wider arcs than the distant star clouds. Zero holds the starfield still while the courier runs. The orbit follows the 24-second scene clock. |
| Impact decal limit · 0–96, initially 24 | Choose **Impact**. At 18.40 seconds, 53 fragments have left marks on the paving. A limit of 8 keeps the eight newest marks. Zero clears the stone and leaves the airborne sparks intact. |
| Torch particles · 0–100%, initially 70% | Adjust the extra fire particles and smoke. Zero keeps the flame core, surface lighting and guard behaviour. |
| Prop motion · 0–100%, initially 75% | Scale swings, rattles, spear flex and stone chips. Zero keeps fixtures steady without changing hits, sound, checkpoints or bridge travel. With reduced motion enabled, the initial and reset value is zero. |
| Rear critter density · 0–100%, initially 50% | Sets the number of rats on the recessed arcades in both districts. At zero, the galleries are quiet. Existing rats keep their positions as their neighbours appear or disappear. |

On the settings canvas, use ↑ and ↓ to choose a slider, ← and → for fine adjustments, and Home or End to reach either limit. The **Numeric controls** work with a keyboard or screen reader. The scene and its settings panel work offline.

## Share an offline copy

To rebuild the single-file copy used for local playtests, run this from the repository root. Git ignores this generated HTML only. The editable sources are in this directory.

```sh
node docs/concept/tools/pack-vesper.cjs prototypes/vector/the-vesper-crossing.html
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

The settings panel uses Dear ImGui compiled to WebAssembly from [a pinned upstream revision](https://github.com/ocornut/imgui/tree/f5befd2d29e66809cd1110a152e375a7f1981f06). Its [C++ source](../../tools/vesper-panel/panel.cpp), [build script](../../tools/vesper-panel/build.sh) and [licence notices](../../tools/vesper-panel/NOTICES.txt) accompany the study. Only rebuilding the panel requires Emscripten. The compiled panel and its default font are included in the offline HTML.
