# The Vesper Crossing sound effects

Original one-shots for footsteps, thrown weapons, creatures and stone. The blade is short and bright, the spear rushes past more slowly, and the grenade has a loose latch before its low, broad impact. Each sound has a different tail so the next action can still be heard.

| Cue ID | Duration | Sound and intended use |
|---|---:|---|
| `step-stone` | 174 ms | A heel thud followed by a toe scuff. Trigger once per planted foot. |
| `throw-knife` | 182 ms | Two overlapping bands of air and a brief steel glint at release. |
| `throw-spear` | 335 ms | A wooden snap gives way to air passing the fletching. |
| `throw-grenade` | 248 ms | A latch clicks and the rounded shell turns over in the hand. |
| `hit-moth` | 302 ms | Papery wings fold into fine, high glass flecks. |
| `hit-censer` | 684 ms | The struck brass shell rings briefly against the stonework. |
| `blast-grenade` | 1,130 ms | An initial crack, a descending low body and short reflections from the bridge. The midrange carries the attack on small speakers. |
| `break-scarab` | 425 ms | An armoured plate snaps. Two loose plates knock together on the way out. |
| `debris-stone` | 123 ms | A chip ticks and skips against the paving. Use a quieter gain for small fragments. |
| `bell-greeting` | 1,630 ms | A D bell with a beating pair of partials, tuned to the monastery score. |
| `lantern-lift` | 333 ms | Three loose chain links of different sizes strike as the keeper raises the lantern. |
| `enemy-wake` | 408 ms | A rising metallic breath as an airborne creature enters. |
| `toad-windup` | 432 ms | A double croak, with a lower second call, when the gargoyle draws back its wings. Trigger once at the start of the wind-up. |
| `torch-crackle` | 228 ms | A soft fire bed under two dry snaps and a smaller ember. Reuse at irregular intervals while the grounded torch burns. Give louder warnings priority. |

The [Godot torch’s sound recipe](../../prototypes/godot-2_5d/audio/sfx-src/torch_crackle.json) supplies the fire bed and ember idea. This short variation uses the MAM voices below.

## Reuse in another game

The masters are mono, 48 kHz, signed 16-bit PCM WAV. The cue ID is its filename without the extension. Import the clips as one-shots, pan at the point of action and keep the authored level differences. The blast is the loudest. Debris and footsteps sit lower so that a busy encounter has room to breathe. The same WAVs can be played in Godot, a C++ engine or a browser without a MAM installation.

The [render recipes](sfx.cpp) use `KickSynth` for pitched sweeps and the partials of ringing objects, and seeded `ClapSynth` for friction, air and brittle edges. The game layers, filters and mixes those voices. All sound is synthesised. No recordings or third-party sample packs are used. The recipes and masters are covered by the [project MIT licence](../../LICENSE). MAM has its own [MIT licence](https://github.com/pwlart/mam/blob/655647d867c974477fefe0acd4fb8b6dfd3614a1/LICENSE).

To use the shipped sounds, unpack **vesper-sfx.zip** from the [WebGL study build](https://github.com/pwlart/no-goblins-please/actions/workflows/vesper-lines.yml), or extract the identical WAVs from a checkout. The manifest lists the length in frames and SHA-256 of each PCM payload.

```sh
node audio/vesper/pack-bank.cjs extract docs/concept/demos/vesper-lines/soundbank.js build/vesper-sfx
```

The [scene cue sheet](../../docs/concept/demos/vesper-lines/soundevents.js) maps animation events to cue IDs, gain, stereo pan, pitch and priority. A new game can trigger the same IDs from its own contacts, launches and hits. In Vesper, the footsteps follow planted feet, the blast follows the collision and the quieter chips follow ground contact. Lower-priority fragments yield to foreground hits when the 16 available voices are busy.

## Rebuild

Use Python 3, Git, a C++20 compiler and a checkout of [MAM at the reference revision](https://github.com/pwlart/mam/tree/655647d867c974477fefe0acd4fb8b6dfd3614a1). The small offline renderer compiles the original DSP sources from that checkout. It opens no audio device. From the game repository root, choose a fresh destination.

```sh
python3 audio/vesper/render.py ../mam build/vesper-audio/sfx
```

Set `CXX` to choose another GCC-compatible compiler driver. To retune an effect, edit its layers in `sfx.cpp`, render into a new directory and compare the old and new WAVs at the same playback gain. Two fresh builds of the reference recipes produced byte-identical WAVs on Apple silicon. The loudest reference effect peaks at −2.4 dBFS.

To publish a retuned set, pack the freshly rendered WAVs into the browser bank and rebuild the [portable HTML](../../docs/concept/demos/vesper-lines/README.md#share-an-offline-copy). To render a 24-second stereo mix for comparison, run the second command with FFmpeg on the path.

```sh
node audio/vesper/pack-bank.cjs pack build/vesper-audio/sfx docs/concept/demos/vesper-lines/soundbank.js
node docs/concept/tools/vesper-mix.cjs build/vesper-audio/causeway-mix.wav action
```

**Listening check.** Play the knife, spear and grenade throws in an unexpected order with the picture hidden. Can a listener name all three? Then play the grenade sequence with the score on. The small returns from the stone should stay audible after the louder initial blast.
