# Game audio with MAM

The [Vesper sound library](vesper/README.md) contains twelve reusable MAM effects, their C++ recipes and instructions for extracting the WAV masters. Play them individually in [The Vesper Crossing](../docs/concept/demos/vesper-lines/README.md#listen-to-the-crossing).

For the background score, listen to the [two concept loops and see how to render them](../docs/concept/music/README.md).

The first cue is a boot landing on solid ground. A short pitch drop from 176 Hz to 74 Hz gives the impact weight and leaves room for the next action. The game owns the recipe and the rule for playing it. MAM supplies the synthesizer. [Landing rack](landing.json) · [MAM repository](https://github.com/pwlart/mam)

## Render the landing cue

The reference render uses MAM commit `655647d867c974477fefe0acd4fb8b6dfd3614a1`. Its native build requires macOS, a C++20 compiler, CMake and Ninja. Start in the game repository and set `mam_src` to your MAM checkout. The example uses sibling checkouts. [MAM build guide](https://github.com/pwlart/mam/blob/655647d867c974477fefe0acd4fb8b6dfd3614a1/docs/GETTING-STARTED.md)

```sh
mam_src=../mam
(cd "$mam_src" && cmake --preset default && cmake --build --preset default --target mam)
mkdir -p build/audio
"$mam_src/build/default/mam" --rack audio/landing.json \
  --wav build/audio/landing.wav --sr 48000 --bitdepth 16 --duration 0.55 --tail-ms 0
```

Open `build/audio/landing.wav` to hear the cue. Use a fresh output filename when trying another take. Two renders with the reference build produced identical PCM samples across 26,400 stereo frames. The 16-bit sample peak was 11,693 and the final 10 ms were silent.

## Use MAM during play

The greybox can play the rendered WAV when it receives the landing event. The design draft defines the event and its playtest. [First playable section](../docs/game-design-draft.md#the-first-playable-section)

For variable impacts, the game can link the C++20 `mam_dsp` library, pass a normalized impact strength to `KickSynth::trigger(velocity)` and mix the samples returned by `process()`. A standalone macOS caller linked this library and rendered the same patch at velocities 0.25 and 1.0. Its sample peaks were 0.117 and 0.467 respectively, before mixing. In-game playback and runtime synthesis on other platforms remain open. [MAM percussion API](https://github.com/pwlart/mam/blob/655647d867c974477fefe0acd4fb8b6dfd3614a1/src/instruments/kick/KickSynth.hpp)

## Contribute across the two projects

Keep cue recipes, gameplay timing and mix decisions in No Goblins Please. When the game needs a reusable synth feature or exposes an audio bug, open a topic branch in MAM with a small audio-only example or regression test. Link the MAM pull request from the game change so contributors can try both revisions together.

When a MAM improvement is ready, update the reference revision in the game, render the same cue on both revisions and describe any audible change in the game pull request. Improvements that start in MAM can follow the same route into the game. Each repository keeps its own review and release history.
