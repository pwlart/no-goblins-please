#!/usr/bin/env bash
# Run ONE image generation through the Codex CLI (owner's ChatGPT login, no API key)
# and copy the resulting image into art-src/raw/.
#
# Usage (from anywhere): bash art-src/tools/gen.sh <prompt-name> <raw-name> [reference.png]
#   <prompt-name>  file art-src/prompts/<prompt-name>.txt
#   <raw-name>     output file art-src/raw/<raw-name>.png
#   reference.png  optional single reference image (path relative to art-src/)
#
# Every run counts against the image budget: log it in art-src/generations.md.
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$HERE"
PROMPT_FILE="prompts/$1.txt"
OUT="raw/$2.png"
LOG="raw/logs/$2.log"
mkdir -p raw/logs
REF=()
if [ $# -ge 3 ]; then REF=(-i "$3"); fi

echo "[gen] $(date '+%Y-%m-%d %H:%M:%S') prompt=$PROMPT_FILE out=$OUT ref=${3:-none}" | tee "$LOG"
# (start-up errors of the local Codex connectors are filtered out of the log)
codex exec --enable image_generation -s read-only --skip-git-repo-check \
  "$(cat "$PROMPT_FILE")" "${REF[@]}" </dev/null 2>&1 | grep -v 'rmcp::' >>"$LOG"
STATUS=${PIPESTATUS[0]}
echo "[gen] codex exit status $STATUS" | tee -a "$LOG"

SID=$(grep -oiE 'session id: *[0-9a-f-]{36}' "$LOG" | head -1 | grep -oE '[0-9a-f-]{36}')
echo "[gen] session $SID" | tee -a "$LOG"
DIR="$HOME/.codex/generated_images/$SID"
if [ -n "$SID" ] && [ -d "$DIR" ]; then
  NEWEST=$(ls -t "$DIR"/* 2>/dev/null | head -1)
  if [ -n "$NEWEST" ]; then
    python -c "import sys; from PIL import Image; Image.open(sys.argv[1]).save(sys.argv[2])" "$NEWEST" "$OUT"
    python -c "import sys; from PIL import Image; im=Image.open(sys.argv[1]); print('[gen] wrote', sys.argv[1], im.size, im.mode)" "$OUT" | tee -a "$LOG"
    exit 0
  fi
fi
echo "[gen] NO IMAGE FOUND (see $LOG)" | tee -a "$LOG"
grep -iE 'limit|quota|rate|error' "$LOG" | tail -5
exit 1
