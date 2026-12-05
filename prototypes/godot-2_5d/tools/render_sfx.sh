#!/bin/bash
# Renders every recipe in audio/sfx-src to audio/sfx/<name>.ogg: the first-level rack renderer makes a WAV
# (npm run wav, 48 kHz stereo, exactly the recipe's durationMs), ffmpeg encodes it with libvorbis (-q:a 5).
# Needs node (npm ci once in prototypes/first-level) and ffmpeg on PATH. Usage: tools/render_sfx.sh [name ...]
set -e
proj=$(cd "$(dirname "$0")/.." && pwd)
first="$proj/../first-level"
[ -d "$first/node_modules" ] || { echo "render_sfx.sh: run 'npm ci' in prototypes/first-level first" >&2; exit 2; }
command -v ffmpeg >/dev/null || { echo "render_sfx.sh: ffmpeg is not on PATH" >&2; exit 2; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$proj/audio/sfx"
if [ $# -gt 0 ]; then names=("$@"); else names=(); for f in "$proj"/audio/sfx-src/*.json; do names+=("$(basename "$f" .json)"); done; fi
for name in "${names[@]}"; do
  recipe="$proj/audio/sfx-src/$name.json"
  [ -f "$recipe" ] || { echo "render_sfx.sh: no recipe $recipe" >&2; exit 1; }
  ms=$(python -c "import json,sys; print(json.load(open(sys.argv[1]))['durationMs'])" "$recipe")
  (cd "$first" && npm run wav --silent -- "$(cd "$(dirname "$recipe")" && (pwd -W 2>/dev/null || pwd))/$name.json" "$(cd "$tmp" && (pwd -W 2>/dev/null || pwd))/$name.wav" "$ms") >/dev/null
  ffmpeg -hide_banner -loglevel error -y -i "$tmp/$name.wav" -c:a libvorbis -q:a 5 "$proj/audio/sfx/$name.ogg"
  echo "rendered $name"
done
