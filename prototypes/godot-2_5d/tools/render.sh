#!/bin/bash
# Renders frames of the project and keeps the last one as out/<name>.png.
# Usage: tools/render.sh <name> <frames> [t=.. freeze=.. pan=.. pan1=.. dur=.. exp=.. torch=..]
# Needs $GODOT (path to the Godot 4.7 console binary). Fails if Godot fails or no frame is written.
[ -n "$GODOT" ] || { echo "Set GODOT to the Godot 4.7 binary" >&2; exit 2; }
name=$1; frames=$2; shift 2
proj=$(cd "$(dirname "$0")/.." && (pwd -W 2>/dev/null || pwd))
mkdir -p "$proj/out"
tmp="$proj/out/frames-$name"
rm -rf "$tmp"; mkdir -p "$tmp"
if [ ! -d "$proj/.godot" ]; then
  "$GODOT" --headless --path "$proj" --import >/dev/null 2>&1 || { echo "render.sh: Godot import failed" >&2; exit 1; }
fi
log="$tmp/godot.log"
"$GODOT" --path "$proj" --write-movie "$tmp/f.png" --fixed-fps 60 --quit-after "$frames" \
  --resolution 1920x1080 -- "$@" >"$log" 2>&1
status=$?
grep -E "ERROR|WARNING|SCRIPT" "$log" >&2
last=$(ls "$tmp"/*.png 2>/dev/null | tail -1)
if [ $status -ne 0 ] || [ -z "$last" ]; then
  echo "render.sh: render '$name' failed (Godot exit $status, frames: ${last:-none})" >&2
  rm -rf "$tmp"; exit 1
fi
cp "$last" "$proj/out/$name.png"
rm -rf "$tmp"
