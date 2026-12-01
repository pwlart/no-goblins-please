# Background music studies

Two arrangements share a four-note call, D–F–E–A. Play either beside its artwork in the [concept gallery](../../index.html). Both loop on the downbeat.

| Scene | Cue | Listening question |
| --- | --- | --- |
| Moonlit monastery | [After Vespers](moonlit-monastery.flac) · 30 s · 6/8 | A bell sounds over low pipes, with an answer from the far side of the cloister. Does the space between calls leave room for the player's footsteps? |
| Storm bridge | [The Missing Span](storm-bridge.flac) · 26⅔ s · 4/4 | The same call enters off the beat over a running bass and a dry snare. Does it give the crossing momentum through a second lap? |

## Source

| Assets | Origin | Licence |
| --- | --- | --- |
| Both FLAC files | Original score and arrangements written for No Goblins Please. MAM synthesizes every note and drum hit. | [Project MIT licence](../../../LICENSE) |

Edit the two 16-bar scores in [score.cpp](../../../audio/music/score.cpp). The reference render uses MAM revision `655647d867c974477fefe0acd4fb8b6dfd3614a1` at 48 kHz stereo. Release tails and echoes wrap into the opening bar. The gallery copies are lossless 16-bit FLAC.

## Rebuild

From the game repository on macOS, point `mam_src` to the MAM checkout. Use a fresh output directory for each take. FFmpeg encodes the listening copies.

```sh
mam_src=../mam
out=build/music-take-01
(cd "$mam_src" && cmake --preset default && cmake --build --preset default --target mam_live_core mam_dsp mam_io)
mkdir -p "$out"
xcrun clang++ -std=c++20 -O2 -I"$mam_src/src" audio/music/score.cpp -L"$mam_src/build/default" \
  -lmam_live_core -lmam_dsp -lmam_io -framework AudioToolbox -framework CoreFoundation -o "$out/score"
"$out/score" monastery "$out/moonlit-monastery.wav"
"$out/score" bridge "$out/storm-bridge.wav"
for cue in moonlit-monastery storm-bridge; do
  ffmpeg -v error -n -i "$out/$cue.wav" -map_metadata -1 -c:a flac -sample_fmt s16 "$out/$cue.flac"
done
```
