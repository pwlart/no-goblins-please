# Image generations (art spike)

Budget for this spike: 16 generations (project total: 40). Used: **9**. Every call of `tools/gen.sh` is one generation, whether it succeeds or not. No usage limit was reported.
Source: OpenAI image generation through the Codex CLI 0.160.1 (`codex exec --enable image_generation -s read-only`), owner's ChatGPT login, 2026-11-30. Start times are local time (CET). Full CLI output per generation: `raw/logs/<raw name>.log`.

| # | Date/time | Prompt file | Raw output | Verdict | Reason |
|---|---|---|---|---|---|
| 1 | 2026-11-30 20:10 | prompts/bg-monastery-far.txt | raw/bg-monastery-far-g01.png (2172x724) | accepted | Clean flat magenta sky, hazy low-contrast blue mountains, pine hills and monastery silhouette; edges already matched within 1 px. |
| 2 | 2026-11-30 20:11 | prompts/hero-armour.txt (+ ref/held-referenz.png) | raw/hero-armour-g02.png (1774x887) | accepted, then superseded by #9 | All 27 frames in the requested 8x4 layout, design matches the reference. But the spear tip points backward in both wind-up frames and the release frame shows the spear already flying. Its idle frame became the reference for the shirt sheet (#8). |
| 3 | 2026-11-30 20:12 | prompts/bg-monastery-mid.txt | raw/bg-monastery-mid-g03.png (2172x724) | accepted | Cloister arches with magenta openings, ruined chapel, graveyard, pines, dead tree; low walls at both edges. A bit brighter than the mood reference. |
| 4 | 2026-11-30 20:12 | prompts/bg-storm-far.txt | raw/bg-storm-far-g04.png (2172x724) | accepted | Teal-slate sea cliffs, far castle and viaduct, waterfalls, rough sea; low contrast. Big flat shapes with little detail (acceptable for the far layer). |
| 5 | 2026-11-30 20:13 | prompts/bg-monastery-near.txt | raw/bg-monastery-near-g05.png (2172x724) | accepted | Near-black gravestones, broken pillar, fence, cross, dead tree, hanging chain on a grass band; thin moonlit rim on the upper left; about 80 % magenta. |
| 6 | 2026-11-30 20:13 | prompts/bg-storm-mid.txt | raw/bg-storm-mid-g06.png (2172x724) | accepted | Long arched stone bridge with two towers and chains, pillars on sea rocks; deck at one height edge to edge. Tiled with a manual cut at two pillar centres. |
| 7 | 2026-11-30 20:15 | prompts/bg-storm-near.txt | raw/bg-storm-near-g07.png (2172x724) | accepted | Wet rocks and grass band, parapet block, rope post, mooring ring, pole with grey rag, rock spire, two hanging chains; dark teal-black. |
| 8 | 2026-11-30 20:15 | prompts/hero-shirt.txt (+ ref/hero-armour-idle-g02.png) | raw/hero-shirt-g08.png (1774x887) | accepted | Same layout and poses, armour fully replaced by off-white linen shirt and dark trousers; hood, scarf, cape, belt and boots kept. Spear tip forward in the wind-ups, spear in hand at release. |
| 9 | 2026-11-30 20:25 | prompts/hero-armour-v2.txt (+ ref/held-referenz.png) | raw/hero-armour-g09.png (1774x887) | accepted (used) | Same as #2 with the spear fixed: tip forward in both wind-ups, spear still in hand at release, so both variants share one hero.json. Slightly bulkier and greyer than #2. |
