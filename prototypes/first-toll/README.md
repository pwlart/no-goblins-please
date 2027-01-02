# The First Toll

Open [first-toll.html](first-toll.html) in a WebGL2 browser on Windows, macOS or Linux. The file contains the tutorial and the full [Colour Bell](../colour-bell/README.md) channel. It works offline. On GitHub, choose **Download raw file** first.

Hold **A** or **←** to walk Sir Klapper into the golden arch. Each room shows the next action below the picture and marks its target in the chapel. The arch opens when the lesson is complete.

## Inside the chapel

| Chapter | Room | What to try |
| --- | --- | --- |
| I · Finding your bones | 01 Awakening | Walk left to the ladder. |
| | 02 Broken stairs | Jump onto the high step, then jump again at the gold marks. |
| | 03 Losing your head | Throw at the brass target. Recall your skull after the flash. |
| | 04 The first gargoyle | Hit a moving gargoyle with your skull. |
| II · Discovering colour | 05 The red lantern | Take red light and throw the skull at the thorns. |
| | 06 The green garden | Grow a vine with a green pulse. Cross before it withers. |
| | 07 The frozen axe | Freeze the swinging blade with blue and run past it. |
| | 08 The treasury | Carry red and blue together. Switch to red for the thorns, then blue for the blade. |
| III · The great bell | 09 The great bell | Ring the bell in three colours to cross the chapel. |

At the bell, **red** brings back the old stone bridge. Walk onto the island before ringing **green**. The bridge vanishes as the gate rusts away. Pass through the gate and ring **blue** to have the dead carry you to the ladder. Each new lamp is a checkpoint. Watch the wave reach the crossing before stepping out.

Choose **Play Colour Bell** at the end or from the Lessons menu to start the full channel. The channel plays itself until you press a gameplay key. **Back to The First Toll** returns to the tutorial. The embedded channel runs in its own sandbox, so its settings and notes last only for that visit. Open the [standalone channel](../colour-bell/colour-bell.html) to use its normal saves.

## Controls and help

| Input | Action |
| --- | --- |
| A / D or ← / → | Move left or right |
| Space | Jump |
| K | Throw or recall your skull. Hold W / S or ↑ / ↓ to aim high or low. |
| L | Take one charge from a lamp. Release between lamps. |
| J | Send a pulse of the selected colour. Near the great bell, the pulse changes the age. |
| Q / E | Cycle through white and the colours in your tank |
| G or **Show me** | Watch the room from the beginning. Press G again or move to return to your attempt. |
| R | Retry this room or the latest bell checkpoint |
| P or Escape | Pause and review the controls |
| M / F | Toggle sound or full screen. Sound starts off. |

The buttons below the chapel also accept mouse and touch input. After eight idle seconds, a faint figure shows the next move where an example is available. The figure stays hidden when the device requests reduced motion. Watching a demonstration leaves your progress and charges intact.

Falls and hits give an immediate local retry. Practice lamps refill quickly. The treasury holds one charge per colour. There is no Reaper, underworld or burn-mark attack in the lesson rooms. The full channel has its own rules.

**Lessons** lets you jump to any room or revisit a completed one. Where browser storage is available, the tutorial remembers your current room and completed lessons under `first-toll.progress.1`. Bell checkpoints last for the current attempt.

## Build and verify

The editable tutorial is in [src](src/). [course.js](src/course.js) defines the rooms, cues, checkpoints and demonstrations. [chapel.js](src/chapel.js) draws the chapel with the original laser renderer. [main.js](src/main.js) handles input, progress and the transition to the full game.

From this directory, with a recent Node.js installation, run the following commands. No packages are required.

```sh
node build.cjs
node --test test.cjs
node test-page.cjs
```

[build.cjs](build.cjs) reads the sibling Colour Bell sources and pictures and writes only `first-toll.html` here. The tests check the lesson rules, retries, demonstrations and equality of the reconstructed channel with the original release. The page test sends key and button events to the bundled scripts using a simulated browser. It checks geometry and progression. Check shader rendering, sound, touch input and full screen in a real browser.

For a first playtest, try the great bell without **Show me**. Was it clear when to leave the red bridge and switch to green?
