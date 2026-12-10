#!/bin/sh
# Use Emscripten 7.0.1 and an unmodified v1.91.9b checkout of ocornut/imgui.
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
src=${IMGUI_SOURCE:?Set IMGUI_SOURCE to the pinned Dear ImGui checkout}
emxx=${EMXX:-em++}
rev=f5befd2d29e66809cd1110a152e375a7f1981f06
test "$(git -C "$src" rev-parse HEAD)" = "$rev"
git -C "$src" diff --quiet "$rev" -- imgui.cpp imgui_widgets.cpp imgui_tables.cpp imgui_draw.cpp 'imgui*.h' imconfig.h 'imstb*' backends/imgui_impl_opengl3.cpp backends/imgui_impl_opengl3.h
"$emxx" --version | grep -q '7\.0\.1 '
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
out="$here/../../demos/vesper-lines/imguiwasm.js"
"$emxx" -std=c++20 -Oz -flto -DNDEBUG -DIMGUI_IMPL_OPENGL_ES2 -DIMGUI_DISABLE_DEBUG_TOOLS \
    -DIMGUI_DISABLE_DEMO_WINDOWS -DIMGUI_DISABLE_FILE_FUNCTIONS -fno-exceptions -fno-rtti \
    -I"$src" "$here/panel.cpp" "$src"/imgui.cpp "$src"/imgui_draw.cpp "$src"/imgui_widgets.cpp \
    "$src"/imgui_tables.cpp "$src"/backends/imgui_impl_opengl3.cpp --no-entry \
    -sFILESYSTEM=0 -sENVIRONMENT=web -sMODULARIZE=1 -sEXPORT_NAME=createVesperImGui \
    -sSINGLE_FILE=1 -sSINGLE_FILE_BINARY_ENCODE=0 -sINITIAL_MEMORY=8388608 -sMALLOC=emmalloc \
    -sEXPORTED_FUNCTIONS=_panel_init,_panel_shutdown,_panel_frame,_panel_set,_panel_value,_panel_bound,_panel_move,_panel_press,_panel_key,_panel_focus \
    -o "$tmp/imguiwasm.js"
{ sed -e 's/[[:space:]]*$//' -e 's|^|// |' -e 's|^// $|//|' "$here/NOTICES.txt"; cat "$tmp/imguiwasm.js"; } > "$out"
