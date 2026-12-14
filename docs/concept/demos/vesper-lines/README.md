# The Vesper Crossing

A short playable WebGL platformer and two 24-second films share the same luminous courier, faceted stonework and MAM sound library. [Open the crossing](index.html#play) from a checkout in a WebGL-capable browser. No installation or server is needed.

[Download the latest tested offline ZIP](https://nightly.link/pwlart/no-goblins-please/workflows/vesper-lines/main/the-vesper-crossing.zip) · [Compare the other playable prototypes](../../../../prototypes/README.md)

## Play the crossing

Cross two districts to ring the last bell. On the causeway, try a short hop, then hold Jump to reach the narrow shelf. Hold Down to crouch. While holding Down, tap Jump to drop through the boards. The lantern on the second span is your first checkpoint. On the following span, jump the candle or hit it with two knives. Pass the winged toad to reach the bell at the entrance to [Belfry Reach](#cross-belfry-reach). It saves your place while you continue east. Retries are unlimited.

| Action | Keyboard | Standard gamepad |
|---|---|---|
| Move | ← → or A D | D-pad or left stick |
| Jump | Space or Z, hold for height | Bottom face button |
| Throw the equipped weapon | X or J | Right or left face button |
| Throw low | Hold ↓ or S on the ground, then J or X | Hold down and throw |
| Aim straight up | Hold ↑ or W, then J or X | Hold up and throw |
| Sneak | Hold either Shift while moving | Hold the left shoulder button while moving |
| Swap knife and spear | K | Top face button |
| Jump and throw together | C, or press both actions | Hold both buttons |
| Drop through a shelf or spear shaft | Hold ↓ or S, then tap Jump | Hold down and tap Jump |

Click the scene for keyboard or gamepad control. **P** or **Escape** pauses (in [fullscreen](#fullscreen) only **P** does). The touch buttons accept more than one finger. Opening the settings pauses play, and reduced motion starts the course paused. **Restart crossing** returns to the beginning. **Enable sound** adds the score and cues for your own steps, releases, hits, landings and the bell.

### Fullscreen

Press **F** or choose **Fullscreen** in the bar under the scene to let the game fill the screen. The scene keeps its 16:7 shape, centred, with black above and below on a screen of another shape, and the bar (pause, restart, the **Fullscreen** button) runs along the bottom. The game goes on while you enter and leave, and a movement key you hold at that moment is let go.

![The crossing in fullscreen at 1920 by 1080: the scene centred between black bands and the bar along the bottom.](../../../screenshots/vesper-fullscreen.png)

- **Leave** with **F**, the button or **Escape**. In fullscreen **Escape** only leaves; it does not pause. **P** pauses and resumes there as it does anywhere. Outside fullscreen **Escape** pauses again. In window mode **Escape** also leaves when you press it inside a text field, as the browser's own **Escape** does in screen mode.
- **F** does nothing while you type in a text field, so a level name can contain the letter.
- If the browser refuses fullscreen, or has none, the game fills the browser window instead and says so under the button: "The browser did not allow fullscreen. The game fills the window instead." Everything else is the same; **Escape**, **F** and the button leave.
- The header and the scene row are hidden in fullscreen. Choosing another scene, or the link to one, needs leaving fullscreen first. **F2** is the only switch for the developer tools there (see below), and the touch buttons stay on a touch screen.

**Read the stone.** The pale top edges, broken ends and their shadows describe the surfaces your boots can reach. The courier, the knives, the candle and the lantern share this plane. Rats run on a smaller, fenced service ledge behind it. The ledge scrolls more slowly and has no collision surface. Try throwing through a rat’s silhouette or turning rear critter density down to zero. Neither changes the jump.

### Where these ideas come from

The [Godot prototype](../../../../prototypes/godot-2_5d/README.md) supplies the jump feel, the short grace period for a late take-off or an early landing press, the drop-through shelf and the candle patrol. The [first-level prototype](../../../../prototypes/first-level/README.md) supplies the checkpoint retry, the one-key jump-and-throw alternative and the [shorter crouched body and low throw](../../../../prototypes/first-level/src/sim/projectiles.ts). The vector course is a small JavaScript adaptation with a fixed 60 Hz simulation. It does not yet run the shared C++20 core.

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

Follow the causeway east or choose [Start at Belfry Reach](index.html#belfry) to begin at the second checkpoint. At the wide gap, look for a bronze chime hanging at throwing height. Face it and throw a knife or spear from solid ground. The deck unfolds from your bank and stays open, even after a fall. Its moving edge shows how far you can safely walk. With sound enabled, the impact and the mechanism use the existing MAM effects.

![The courier and the counterweighted bridge at Belfry Reach.](../../../screenshots/vesper-belfry.png)

Beyond the bridge, the paving leads to two running jumps and the last bell. For a different route, follow the rising platforms to the **ringer’s token**, then drop back to the paving. You can finish without collecting either the token or the earlier pilgrim’s badge. A fall keeps what you have found. **Restart Belfry Reach** begins a fresh attempt with the bridge closed.

## Build a level

**Developer tools.** The builder, level check, minimap, frame meter, scene settings and the two film studies are development tools. They are off on a first visit and their scripts are not loaded until you switch them on with the **Developer tools** button in the header or the `F2` key. The choice is kept in this browser (`localStorage['vesper-dev-tools']`). Switching off removes every listener and timer of the tools and leaves the game as a page that never had them: god mode, slow motion and a look-away view are gone, and a tool scene gives way to a fresh crossing. A link to `#builder`, `#action` or `#greeting` switches the tools on by itself. `node docs/concept/tools/vesper-game-check.cjs` proves all of this in a browser. How the page is divided, and how to add a tool of your own, is described in [Three layers: the game, the dock and the tools](#three-layers-the-game-the-dock-and-the-tools).

Open [the level builder](index.html#builder), the first tile in the scene row, to edit while you play. The keyboard still drives the courier and the mouse changes the level. Every edit applies at once, so you can draw a ledge, jump onto it and move it, all without a pause. Run a built level from the start with **Restart run**.

![The level builder: toolbar, the crossing with its layers tinted and one front block selected, the palette and the level check.](../../../screenshots/vesper-builder.png)

**The builder in fullscreen.** With the tools on, fullscreen puts the builder's bar on top (the level, tool and layer rows; the other rows wait behind **More**), the palette in a 240 px drawer on the left with a **Palette** tab that opens and closes it, and the level check as a strip at the bottom with its list behind **Check list**. The scene stays 16:7 in what is left, and a click still lands on the world position under the mouse with the drawer or a panel open. An open **More** panel covers the top of the stage and of the drawer, including the **Palette** tab; shut it to reach the palette or what lies beneath. A dot on **More** says the builder has a note (storage that does not keep your levels, or a formation note) you cannot see while the panel is shut. Leaving fullscreen, or switching the tools off with **F2**, closes every panel and brings the drawer back to its open state.

![The level builder in fullscreen at 1920 by 1080: the bar on top, the palette drawer on the left, the level check along the bottom.](../../../screenshots/vesper-fullscreen-builder.png)

| To do this | Use |
|---|---|
| Choose a level | **The crossing** is an editable copy of the course above. **Practice yard** is a short level with a lesson in every stretch, and **Monster yard** a long floor with one stretch for each monster (both below). **Bell tower** is a climb three stages high that ends in a fight with the Bell Warden (see [Climb the Bell tower](#climb-the-bell-tower)). **Crypt walk** shows the six newest monsters, one stretch each (see [Walk the Crypt](#walk-the-crypt)). **Beetle road** shows the scarab, the small scarab and their escort (see [Cross Beetle road](#cross-beetle-road)). **Reset level** asks once, in the bar, and then returns a built-in level to the way it ships, throwing away the edits kept for it. Your own levels have no Reset (see [Keep and share your levels](#keep-and-share-your-levels)). |
| Play with or without risk | **God mode** is on at first: the courier takes no damage, and edits apply at once. Switch it off and the level plays as it would for anyone else, with the edit tools locked. |
| Draw stone | **Ground** drags a horizontal line at any height, and stone fills down to the floor of the stage. **Shelf** draws a thin one-way board. **Block** drags a rectangle that is solid on every side and may float. Lines and corners snap to a 10 px grid. |
| Erase | **Eraser** trims what it passes over. A stroke along a line cuts one stretch out of it. A monster, badge or marker under the eraser goes first, and only it. |
| Move and resize | **Select** picks a part or item with a click. Drag it to move it, drag the right edge of a part to change its width and the bottom edge of a block to change its height. **Delete** or Backspace removes the selection. **Shift**-click a part, monster, badge or marker to add it to the selection, or to take it out again: a drag then moves all of them, and Delete removes all of them, each as one undo step. A drag on empty stage draws a box instead; see [Select an area, copy and paste](#select-an-area-copy-and-paste). The pieces of a formation such as the **Candle watch** move together until you select one and choose **Ungroup**. A few pieces of the crossing (the niche and the two galleries) can be moved and resized but not deleted. |
| Give a part a layer | **Path** is solid stone for the courier and the monsters, with a pale top edge. **Back** is darker scenery behind the path, and **Front** is partly transparent scenery over the courier. Neither blocks anyone. The buttons set the layer of new parts and of the selected part. **Tint layers** colours path blue, back grey and front violet. |
| Place things | Click an item in the palette, then click the stage. The **Candle guard**, **Pilgrim’s badge**, **Lantern** and **Finish bell** stand on the stone under the click, and the **Bronze ring** stays where you put it. The ring is a target marker for now: it is drawn, but nothing reacts to a throw at it yet. The **Bellbat** hangs from the underside of a block or shelf above the click. The **Thurible** and the **Moth** stay in the air where you put them, and so does the **Spire fiend** (its perch). The **Guardian**, **Mimic**, **Hollow** (its grave), **Thief**, **Ember censer**, **Scarab**, **Small scarab** and **Bell Warden** stand on the stone under the click. The **Candle watch**, **Moth trio**, **Bat ceiling** and **Escort** formations place two candles with opposite patrols, three moths in a loose arc, four bats in a row and a scarab with a moth above it and a small scarab behind, as one group each. Every item has a line of explanation. |
| Keep a group of your own | Shift-click two or more monsters, type a name if you like, and choose **Save as formation** (or press Enter in the name field). The group, with the distances between its members, appears under **Formations** in the palette with a **Remove** button, and you can place it as often as you like. It is kept in this browser, so it is there after a reload. If the browser blocks storage, the bar says that nothing is being saved. |
| See what a jump reaches | **Reach** is on at first. From the courier’s feet it shows where a jump can land and, as a dashed line, the highest point a spear thrown at the top of a jump gives a foothold. The game’s own rules work it out. |
| Check the level | The **Level check** under the stage lists a missing finish bell, a gap wider than a running jump, a standing item with no stone beneath it, a badge out of reach, and a note for a badge that needs a spear step. It also finds a bellbat with no stone above it, a thurible or moth inside stone, and (as a note) a thurible too high for any throw to reach. Each of the newest cards has its own rule too: a guardian with too little stone to patrol on, a mimic where the courier cannot come within its waking distance, a hollow grave or an ember censer with no ground under it, a spire fiend whose perch lies in stone or outside the level, and a thief boxed in by walls less than 500 px apart (a free badge), a scarab on a stone shorter than 120 px (a note), and a Bell Warden with no stone under it or stone in its body, with less than 600 px of floor, or with no finish bell east of it (the last two are notes). Every thief also adds a note that its badge does not count at the finish bell. **Show** moves the camera to a warning and rings the spot. **Back to courier**, or any move of the courier, returns the view. It does not see walls or ceilings in the way, and it says so. |
| Take an edit back | **Undo** or Ctrl+Z (Cmd+Z). A drag, an eraser stroke and a paste each count as one step. |
| Test from a spot | Right-click the stage. The courier stands on the stone below the click, and the run goes on. |
| Slow the game down | **Speed** in the bar cycles the game speed through 1, 1/2 and 1/4, so a jump or a monster can be watched. See [Slow motion](#slow-motion). |
| Build further | The world grows to the right. When the courier comes within about 350 px of its end, it widens by 600 px. A dashed line marks the current end. |

[The offline copy](#share-an-offline-copy) contains the builder. Open `the-vesper-crossing.html#builder` from the extracted ZIP.

### Keep and share your levels

**Autosave.** Every edit of the level you are building is kept in this browser a moment after you make it, and the builder opens the level you left when you come back. **Reset level** on a built-in level asks once and then throws away its saved edits. **My levels** appears under the level choice once you have one. **Save as** keeps a copy of the level you are on under a name you type (or a default), and opens the copy. Each own level can be opened, **Rename**d and **Delete**d (after one question). An edit of an own level goes into its own entry; the built-in level you saved it from stays as it was.

**Export and Import.** **Export** downloads the current level as one `.vesper.json` file, together with the formations and stamps saved in this browser. **Import** reads such a file and adds the level to My levels. The formations and stamps in it are added to the ones you have, and anything you already have is not added twice. A file that is damaged, over 2 MB or from a newer version is refused with a sentence that says why, and nothing changes. A file that names a monster this build does not know loads without it and says so. Only checked data is taken from a file, never code.

**Where your levels live.** Your own levels stay in your browser (its local storage) and in the files you export. They are not sent anywhere and are not part of this repository. Two points follow from how browsers keep storage:

- Two tabs on one address share the same storage. If you build in both, each one writes its own copy of a level over the other's, and the last write wins. Build in one tab at a time.
- Firefox keeps storage per file on pages opened from disk (`file://`), so the checkout copy and the offline copy of the page, and even two copies in different folders, do not see each other's levels. Export a level and import it where you need it.

Clearing the site data of the browser clears the saved levels, so export the ones you want to keep.

### Select an area, copy and paste

With **Select**, drag on empty stage to draw a box. Every part and item that lies fully inside it is selected. Shift-click adds or removes single things. The selection moves, changes layer and is deleted as one.

| Command | Keys |
|---|---|
| Copy the selection | Ctrl+C (Cmd+C), or **Copy** |
| Paste it | Ctrl+V (Cmd+V), or **Paste**: it lands where the pointer last was on the stage, or in the middle of the view, and becomes the selection |
| Duplicate it, 40 px to the right | Ctrl+D (Cmd+D), or **Duplicate** |
| Undo, remove | Ctrl+Z (Cmd+Z), Delete or Backspace |

Copy and paste work inside the builder page. They do not use the system clipboard, so a copy is gone when you reload. The keys do nothing while the cursor is in a name field.

### Stamps

A stamp is a piece of level, parts and monsters together, that you place like an item. The palette has a **Stamps** group with three built-in ones: **Stair** (three steps up), **Shelf ladder** (three shelves, each reached through the one below) and **Drop gap** (two banks, a gap and a shelf across it with a ledge to catch a drop). Placing a stamp sets its base line on the stone under the pointer. To make your own, select some parts and monsters, type a name if you like, and choose **Save as stamp**. Saved stamps stay in this browser, appear in the palette with a **Remove** button, and travel inside exported files.

### The minimap

The strip above the level check shows the whole level: path stone, monsters, markers, the finish bell, the courier and the part of the level the stage shows. Click or drag on it to look there. The view stays where you put it, even while the courier falls or runs. **Back to courier**, or a movement key, returns it.

### Building upwards

A level can be taller than the stage, up to five stages high. Draw a shelf, ground or block within 200 px of the top and the level grows by 280 px; once a level is taller than the stage, the courier’s head within 200 px of the top grows it too. A dashed **World top** line marks the top. Undo takes back the height that a drawn part gave; the height that the courier’s head gave stays. The camera follows the courier up and down, and a level taller than the stage shows on a taller minimap, at one scale in both directions, where a click looks at that height too. The level check says **This ledge cannot be reached** for a stone that no jump or spear step from any other stone gets to; a ceiling that hangs over a stone, like the bats’ lintel, is not a ledge. A level file may carry `top`, a number from -2240 to 0; without it the level is one stage high.

### Enhance level

**Enhance level** in the bar dresses the level by fixed rules, in this order. Lanterns: one before each monster group and one on the first stone at least 200 px wide after every 900 px of path without one. Badges: on every stone that needs a spear step and on the highest stone of each 1200 px, at most six in the level. Candle guards on flat stretches of at least 320 px; a Bellbat under each path ceiling that hangs 120 to 240 px over a stone; a Thurible 180 px above a flat stretch of at least 260 px with no ceiling; a Moth above each wide gap. It places none of the nine newest cards. A monster is never put within 300 px after the start or a lantern, so a respawn is never an ambush, and never within 400 px of another monster. A monster it adds always has a lantern (or the start) 300 to 900 px behind it. A lantern stays out of the sight of a scarab, its leash plus its sight (about 440 px, 370 for the small one) away, so a courier who idles by a lantern is not rolled at. Each rule skips what already stands nearby. The button only adds, never moves or removes, and the note line says how many of each it added. Every thing it adds is put in like a click on the palette and kept only if the level check has nothing new to say. It is one undo step, and a second press adds nothing. The same level always gives the same result (no random numbers), and the Gargoyle is not part of the rules.

### Slow motion

**Speed** in the bar cycles the game speed 1, 1/2, 1/4. At 1/2 the game steps every second frame and at 1/4 every fourth, so a jump or a swooping bat can be watched. The simulation itself is the same fixed 60 Hz step at any speed. Slow motion works only in the builder: leaving it sets the speed back to 1, and the other scenes never change speed.

### Try the practice yard

Choose **Practice yard** in the builder, or look at its [level data](level-data.js). It is built from plain parts and entities, with none of the crossing’s set pieces, so every piece of it can be moved, resized and deleted. From west to east:

1. **The gate.** Jump up onto the shelf, then hold Down and tap Jump to drop through it. Run and jump across the gap beyond.
2. **The court.** The lantern is the checkpoint. A low block stands across the way: a standing courier cannot pass it, a crouched one can. A candle patrols in a pocket behind it. Stand before the block, crouch and throw low underneath it to put the candle out. A standing throw hits the block. A back-layer arcade and a front-layer column dress the court.
3. **The rise.** Hold Jump to climb the step.
4. **The watch.** A bronze ring marker hangs above the end of the rise. It is only a marker for now: nothing reacts to a throw at it yet. Beyond, a gallery crosses above two candles with opposite patrols. Walk it slowly (hold Shift) and neither notices. Running along it gives your position away.
5. **The spear yard.** Hop onto the casting step, press **K** and throw the spear at the wall. Jump onto the shaft, then jump again to the pilgrim’s badge on top. The level check marks this badge as a note, because only a spear step reaches it.
6. **The last bank.** Leap the gap and ring the bell.

### Try the monster yard

Choose **Monster yard** in the builder, or look at its [level data](level-data.js). It is one long floor, built from plain parts and entities like the practice yard, with one stretch for each monster and a lantern before every stretch, so a catch sends you back to the start of the stretch you are trying. Switch **God mode** off to play it as anyone else would, and ring the bell at the east end. From west to east:

1. **The lintel.** A **Bellbat** hangs under a block over the way. It sleeps until you come within about 320 px, drops in a third of a second and then swoops after you on a swing. At the lowest point of the swing it is 45 px above your feet, which a crouched courier clears and a standing one does not. Hold **Down** as it passes. Hovering over you, it is easy prey for a knife thrown straight up (**Up** and **X**), even from the crouch. One hit kills it. If you get more than about 800 px away, it flies home and hangs again.
2. **The censer.** A **Thurible** hovers over the flat floor and sways a few pixels. Every two and a half seconds it opens for under a second, and half a second after it opens a cloud of smoke falls from it and catches you if you are in its way until it lands. Watch one cloud come down, then walk under it while it is closed: it never follows you. A throw straight up from below breaks it in two hits.
3. **The moth.** A **Moth** sits in the air over a long, empty stretch. When you come within about 260 px of it, it flutters after you in a zigzag, through stone if need be, but at 95 px a second against your 330. Back off, turn and throw as it comes. One hit kills it. If you get more than about 520 px from its place, it drifts home and sits again.
4. **The ceiling.** The **Bat ceiling** formation: four bellbats in a row under one stretch of stone. They wake one after another, the nearest to you first. Duck, let them gather overhead and throw straight up.
5. **The trio.** The **Moth trio** formation: three moths in a loose arc that wake 0, 0.45 and 0.75 seconds after the trigger and follow you together. There is room to back off, and every moth is one hit.
6. **The last bank.** Ring the bell.

![The courier crouches under a swooping bellbat, a throw away from putting it out.](../../../screenshots/vesper-bellbat-swooping.png)

![A thurible with its crescents parted, the courier waiting out its cloud.](../../../screenshots/vesper-thurible-opening.png)

![A moth with open wings fluttering after the courier along the floor.](../../../screenshots/vesper-moth-chasing.png)

The level passes its own level check, and a recorded run with God mode off ducks the first bellbat, passes the thurible while it is closed, puts out the moth, the bats and moths of the formations and rings the bell. The same run is played with real key events in the browser, from the checkout and from the single-file copy. Further pictures in `docs/screenshots` show the bellbat hanging and dropping, the thurible closed and with its cloud falling, and the moth sitting.

### Walk the Crypt

Choose **Crypt walk** in the builder, or look at its [level data](level-data.js). It is one long floor of plain parts and entities with the six newest monsters, one stretch each, easiest first, and a lantern before every stretch. Switch **God mode** off to play it as anyone else would. From west to east:

1. **The guardian.** A **Guardian** (6 hits) paces a short beat under an arch. It never wakes and never chases, but it turns only at walls, ledges and the end of its beat, so it cannot be slipped past on the floor: touching it catches you. Throw six knives from a distance.
2. **The mimic.** A **Mimic** (3 hits) is a chest, harmless and out of reach of a throw, until you come within 120 px. Then it hops after you for good, resting 40 ticks between hops. A standing throw flies over its lid: back off, duck (**Down**) and throw while it rests on the floor.
3. **The hollow.** A **Hollow** rises from its grave when you come within 400 px, after a short, fixed wait. Harmless for the first third of a second, it then shuffles the way you were, turns at walls and walks off ledges. One hit lays it down, and the grave rises again after two seconds.
4. **The thief.** A **Thief** is harmless and bolts from you, faster than you can walk. It turns only at walls, so the stone stub close behind it is what lets a knife catch it as it runs back. A hit leaves a Pilgrim's badge on the floor to pick up; it does not count at the finish bell. If it gets 500 px away it is gone until you respawn.
5. **The censer.** An **Ember censer** (3 hits) keeps a beat of shut, opening, open and closing while you are within 800 px. Its body is harmless. An ember aimed at you while you are closer than about 250 px lands where you stood; one aimed farther out is cut short by the speed cap and lands about 250 px in front of the urn, which is exactly where someone walking up to it arrives. The urn's mouth is dangerous while the lid is open, because a fresh ember leaves it there. A knife against a shut lid is stopped. Hit it while it is open, then step away before the first ember lands.
6. **The fiend.** A **Spire fiend** (5 hits) sits on a perch in the air over the last stretch. Within 400 px it hovers over your head, marks where you stand and dives there, flying through stone. Step aside as it winds up and throw while it hangs dazed. A knife thrown sideways is sidestepped, one thrown straight up is not.
7. **The last bank.** Ring the bell.

The level passes its own level check without a warning (the thief's note about its badge is the one note). The golden test replays one scenario per monster, each from the lantern before its stretch (`crypt-guardian`, `crypt-mimic`, `crypt-hollow`, `crypt-thief`, `crypt-censer` and `crypt-fiend`, the last ringing the bell), and `vesper-monster-check.cjs` places each card from the palette on a fresh Monster yard in a browser, ticks the game until it wakes or acts, sees where it catches the courier, puts it out the way its text says and looks at its drawing.

### Cross Beetle road

Choose **Beetle road** in the builder, or look at its [level data](level-data.js). It is a flat road of plain parts and entities, about 4000 px long, with a lantern before each of its four stretches and the finish bell at the end. A respawn rebuilds every monster at its place, so a catch sends you back to the lantern of the stretch you are trying, with that stretch as it was. Switch **God mode** off to play it as anyone else would.

**The Scarab.** A beetle in a hard shell, 2 hits, 46 px wide and 36 px high. It patrols a short beat and turns at walls, at the end of its stone and at 140 px from where it was put. When you come within 300 px in front of it (200 px if you are crouched or sneaking; 90 px behind it either way), at about its height and with no stone between you, it faces you and curls up for half a second: that is the tell. Then it rolls straight at you at 7 px per tick, up to 420 px, and never turns or rolls off its stone. Throws glance off it while it is curled, rolling or getting up. A tapped jump does not clear it; **a full jump held does, if you time it**: standing back, jump about a quarter second after it starts to roll; walking toward it, jump while it is curled or the moment it rolls. Touching it while it walks, curls or rolls catches you. A roll ends at a wall (it hops back), at the end of its stone or at its longest distance, and the scarab then lies on its back for 1.5 seconds, harmless and open to a standing throw: two hits break it. Walking, it is lower than a standing throw, so only a crouched throw reaches it.

**The Small scarab.** The same card, smaller and quicker: 1 hit, 34 px wide and 27 px high, sight 260 px (170 px crouched), a curl of 0.4 seconds, a roll at 8 px per tick for up to 360 px and 70 ticks on its back. One hit breaks it when it walks or lies on its back.

**The Escort.** A formation of a scarab, a moth 90 px above the click and a small scarab, all facing left, the way you come from. It is a plain formation: each member does what it does alone, and nothing links them. The scarab rolls first and the small scarab follows 15 to 20 ticks behind when you walk on (15 to 46, depending on where you stop). The moth wakes when you come within 260 px of the spot and flutters at you slowly, so it is best shot while you are still on your feet.

![The escort on Beetle road: the scarab, a moth above it and the small scarab behind, with the courier on the road.](../../../screenshots/vesper-escort.png)

From west to east:

1. **A scarab alone.** A long flat stretch to learn the jump: wait for the tell, jump when it starts to roll, turn round and throw twice at it on its back.
2. **A small scarab between two walls.** Two walls 40 px high, one 350 px west of the small scarab and one 150 px east of it. Jump the west wall into the pocket, stand, and jump as it rolls under you into the wall it faces. One throw breaks it. Jump the east wall to leave.
3. **A scarab at a gap.** A gap of 100 px, and a scarab on the far bank that sees you across it. It rolls to the edge and stops there on its back: it never rolls off. Jump the gap over it while it lies there.
4. **The escort.** Stop out of range of the moth, jump the first roll, break the scarab on its back, let the moth come and shoot it, then walk up to the small scarab and jump its roll.
5. **The bell.** Ring it.

The level passes its own level check with nothing to say. The golden test replays one scenario per lantern (`beetle-scarab`, `beetle-small`, `beetle-gap` and `beetle-escort`, the last ringing the bell), and `vesper-beetle-road.test.cjs` plays the same walks, checks that the first scarab is cleared by one full jump held from the start of its roll and caught when the jump comes 12 ticks late, and checks that the escort places as one group.

## Tools B: build upwards, place a gargoyle, dress a level, read a run

These four tools and one showcase level extend the builder. They are described where they belong above (see [Building upwards](#building-upwards) and [Enhance level](#enhance-level)); this section is the short tour.

- **Building upwards.** A level can be up to five stages high. Draw within 200 px of the top and it grows by 280 px; the camera follows the courier up and snaps at every jump of its target, and the walk, the jump, the reach overlay, the Show buttons, the minimap and Test from here work at every height. Ledges above the base stage are ground parts with a negative `y`; the builder draws them as ledges 160 px deep.
- **The gargoyle card.** **Gargoyle** is in the Monsters palette. A placed gargoyle sleeps on its stone, wakes when the courier stands on the nearest stone 60 to 400 px below it (within 360 px either side), marks the spot, dives once and settles again. Three hits break it. The level check says so when it has nothing below it to watch.
- **Enhance level.** One button dresses a level by fixed rules, as one undo step, and adds nothing on a second press.
- **Trail and marks.** The **Trail** switch shows a dotted trail of the courier's last run and a cross where he fell or was caught; **Clear marks** takes the crosses away. They are builder aids only and are never saved or exported.

![The practice yard after Enhance level, with the note line saying what it added.](../../../screenshots/vesper-enhanced.png)

![The dotted trail of a run and the cross where the courier fell.](../../../screenshots/vesper-trail.png)

### Climb the Bell tower

Choose **Bell tower** in the builder, or look at its [level data](level-data.js). It is a climb three stages high (`top` -1120), built from ledges, shelves and blocks, with every step one jump from the one below it and a lantern at each stage, so a respawn never sends the courier back to the start. From bottom to top:

1. **The floor.** A lantern, then a **Thurible** hovering over the flat floor. Walk under it while it is closed.
2. **Stage one.** A shelf, a ledge and a block step up to a second lantern.
3. **Stage two.** A long gallery under a stone ceiling with the **Bat ceiling** hanging from it. Crouch, let the bats gather overhead and throw straight up. The top of the ceiling leads on to a ledge with the third lantern.
4. **Stage three.** A terrace, then a **Gargoyle** asleep on the block above the next step. It wakes when you stand on the stone below it, marks your spot and dives once, so keep climbing. Two more lanterns and a few more steps lead up to the loft, where the **Bell Warden** keeps the finish bell (see [Fell the Bell Warden](#fell-the-bell-warden)). A sixth lantern stands at its west end, so a courier who is caught on the loft comes back to the foot of the arena.

![The Bell tower: the terrace, the sleeping gargoyle on its block, a lantern on each ledge and the loft above.](../../../screenshots/vesper-bell-tower.png)

![The gargoyle of the tower in its wind-up, the mark closing on the shelf the courier has just left.](../../../screenshots/vesper-gargoyle-card.png)

The level passes its own level check with no warning and every stone is reachable on foot. The loft is 1370 px long and runs to the east edge of the level (2800 px), so there is no drop behind the bell: the sixth lantern stands at x 1735, the Warden sleeps at x 2410 and the bell stands behind it at x 2660. The game rings the first bell the courier stands at or past, at any height, so the bell is on the highest stone and east of every other; the Warden keeps it from ringing until it has fallen (below). A recorded run with God mode off (the `bell-tower` scenario of the golden test, replayed with real key presses by `vesper-tower-check.cjs`) passes the thurible, puts out the four bats, outruns the gargoyle's dive and stops at the sixth lantern with the Warden still asleep. The fight is the golden scenario `bell-tower-warden`, which starts at that lantern and is the key presses of a small test bot written out. The tower check also walks to the bell in God mode and sees that it does not ring while the Warden lives.

The Bat ceiling wakes by the courier's distance along the floor only, not by height, so a courier who comes back to lantern 3, 4 or 5 after a fall finds its four bats waiting for him. Lantern 6 stands 5 px east of their reach, and the Warden's west leash ends at x 1960, so a courier who keeps about 200 px from it stays east of x 1760 and the bats sleep; backing away west of x 1730 during the fight would wake them.

### Fell the Bell Warden

The **Bell Warden** is the keeper of the finish bell: a giant of ink with a great bell for a head, 100 px wide and 240 px tall, asleep like a statue at x 2410 until you come within 620 px of it. It is also a card in the builder's **Monsters** palette (the **Bell Warden** button), where it stands on the stone under the click.

![The Bell Warden on the flat floor: bell head, the glowing light in its chest and the bar over its head, the courier in a jump with a knife.](../../../screenshots/vesper-bell-warden.png)

![The Warden's slam: its bell cracked, the glow red in the second phase, a wave of dust running out along the floor to each side.](../../../screenshots/vesper-bell-warden-slam.png)

**How to hurt it.** Twenty hits. Only a level throw that meets the light in its chest counts, and that light is so high that you must be in the air: the knife is at the right height on the rise and on the fall of a held jump (ticks 9 to 18 and 29 to 39), and the spear from further back (a knife reaches about 336 px from its middle, a spear about 800). A standing or crouched throw, an overhead throw and anything while it wakes (the first second) is blocked and sparks off its body. Every fifth hit staggers it for half a second, and the tenth also breaks it into its second phase: the glow turns red and its pauses, tells and recoveries are a quarter shorter. The Warden walks toward you to within 120 px, and at that distance a slam wave reaches you only 2 to 3 ticks after the bell hits the floor: jump on the raised arms, not on the wave. A bar over its head shows what is left, and cracks run across its bell as the hits add up. A catch sends you back to the sixth lantern and sets it back to full.

**Its three attacks**, each with a tell:
1. **The slam.** It raises its arms and the bell (two thirds of a second), then strikes the floor and a low wave of dust runs out along the floor to each side. A tapped jump clears a wave; hold the jump to clear it comfortably, then throw.
2. **The shards.** It tilts the bell back (half a second) and three shards leave it, one close, one in the middle and one far, and fall to the floor with gaps between them. Stand still in a gap (about 190 px from it is one) or step into one; do not jump into a shard.
3. **The bats.** In the second phase every second round starts with a ring of light around it and two bats that come from behind you, the first low and the second high. Crouch for the low one and stand for the high one, and do not jump while they are out: it starts no other attack until both are gone, and your knives pass through them.

**The lock on the bell.** While the Warden lives, the bell behind it is drawn dark and bound with a chain, and standing at it does nothing (also in God mode). When the Warden falls, the chain falls with it, the bell glows and the first step to it rings it. The finish bell is the only part of the level the Warden changes: the rule is recomputed on every tick, so a respawn leaves no leftover state.

The golden scenario `bell-tower-warden` and `vesper-bell-tower.test.cjs` fell it with a bot that must win from lantern 6 with God mode off, also with every decision 6 ticks late. `vesper-warden.test.cjs` pins each attack and the lock, and `vesper-monster-check.cjs` looks at its drawing.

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
| Rear critter density · 0–100%, initially 50% | Sets the number of rats on the recessed arcades in both districts. At zero, the galleries are quiet. Existing rats keep their positions as their neighbours appear or disappear. |

On the settings canvas, use ↑ and ↓ to choose a slider, ← and → for fine adjustments, and Home or End to reach either limit. The **Numeric controls** work with a keyboard or screen reader. The scene and its settings panel work offline.

## Three layers: the game, the dock and the tools

The page is built in three layers, and the arrows only point down.

| Layer | Files | Knows |
|---|---|---|
| The game | `app.js` (the shell), `play.js`, `level-data.js`, `monsters.js`, `play-art.js`, `play-input.js`, `renderer.js`, `scene.js`, `scenery.js`, `cast.js`, `action.js`, `sound.js`, `soundevents.js`, `soundbank.js` | No tool: no name, no global, no element id of a tool |
| The dock | `shell-dock.js` | Only that tools exist: a registry, `register` and the hooks below. It never touches the page |
| The tools | `reach.js`, `level-file.js`, `minimap.js`, `builder.js`, `enhance.js`, `builder-ui.js`, `frame-meter.js`, `frame-hud.js`, `imguiwasm.js`, `panel.js`, `dev-studies.js`, `dev-kit.js` | The game, through the dock's services only |

`vesper-boundary.test.cjs` checks the line as text (no game file names a tool global, `app.js` names no id inside a tool block); `vesper-game-check.cjs` proves it in a browser. The list of tool scripts and tool globals lives in one place, [`vesper-tool-list.cjs`](../../tools/vesper-tool-list.cjs), which the test and the pack script share.

**The switch.** The tools are off on a first visit. Their scripts are inert tags in `index.html` (`<script type="text/plain" data-dev src="...">`): the browser neither fetches nor runs them. The **Developer tools** button in the header, or `F2`, loads them once, in page order, and the dock starts them. A link to a tool scene (`#builder`, `#action`, `#greeting`) switches them on by itself for that visit. The state is `data-dev-tools` on `<html>`: `off`, `loading`, `on` or `failed` (a script that could not load or threw: the game goes on and a notice says so). Only a switch by hand writes `localStorage['vesper-dev-tools']`; switching off removes it. Storage that throws counts as off.

**Tools can be switched off at run time.** Switching off aborts every signal the dock gave the tools and calls each `stop()` in reverse order. Nothing of a tool may be left behind: no listener, no timer, no cursor, no god mode or look-away view on the running world, no pending write (the builder flushes its autosave once, then no more). The scene of a tool gives way to a fresh crossing. A switch-on after that starts everything again, so a tool must be restartable: `start` runs once per switch-on, never twice in a row.

**Tool markup.** Every element a tool needs sits in `index.html`, carries the attribute `data-dev` (hidden by one rule while the tools are not on) and lies between `<!--dev-->` and `<!--/dev-->` comments, so the pack script can cut it out. Never wrap tool markup in a new element: it would change the layout. A tool element that takes the Space key itself carries `data-own-keys`.

**Tool markup in fullscreen.** In fullscreen `main` becomes a grid and the page never moves an element: the style sheet places it. A tool says where its element goes with an attribute on a direct child of `main`:

| Attribute | Meaning |
|---|---|
| `data-fs="top"` | Across the top, above the stage. Up to three such elements stack downwards in document order |
| `data-fs="bottom"` | Across the bottom, above the game's bar. Up to three, stacked in document order |
| `data-fs="left"` | A column left of the stage. Up to three, stacked from the edge inwards in document order. Its height is the stage's row, so give it its own scroll |
| `data-fs-only` | Shown in fullscreen only (a toggle for something the compact layout folds away); a single shell rule hides it otherwise |
| `data-fs-keep` | A marker for the tool's own style rules, such as the builder's bar rows that stay visible while the others fold behind **More**. The shell attaches no rule to it |

Every other child of `main` is hidden in fullscreen, except the stage, the bar and, on a coarse pointer, the touch pad (`#field-controls`), so an element without `data-fs` is gone there. The stage takes what is left, at 16:7; the page watches `main` and each of its children, so an element that grows or shuts (a drawer, a panel) re-fits the stage and repaints it. An area that holds no element has no size. Where areas overlap, top lies over bottom and bottom over left, so a panel that opens from the bar lies over the top of a drawer and over the stage, and takes no room from them. Keep the tool's rules for fullscreen under `html:is([data-fullscreen=screen],[data-fullscreen=window])` so that they cost nothing otherwise. `app.js` and the shell rules name no id of a tool.

**The `layout(mode)` hook.** `mode` is `'off'`, `'screen'` (the Fullscreen API) or `'window'` (the browser refused). The dock calls it on every change of mode and once right after the tool starts, so a tool started in fullscreen (by `F2`) learns of it. Collapse or expand there: the builder resets its drawer, **More** and the check list. A tool must restore in `stop()` everything its `layout` set (a class, an inline size, an attribute, a mark): the page can be switched off while fullscreen is on, and nothing of the tool may stay behind in the grid. A throw in `layout` stops that tool only, as with any hook. `services.fullscreen()` returns the mode when a tool needs it later.

### The dock contract

A tool registers once, at the top level of its script, and does nothing else until the dock starts it:

```js
globalThis.VesperShell?.register({
  name: 'my-tool',                      // unique
  scenes: {mine: {kind: 'play', track: 'action', restart: '...', hint: '...', intro: '...', stage: '...', opponent: '...', world: from => newWorld()}},   // optional
  start(services, signal) {             // called on every switch-on; `signal` aborts on switch-off
    document.addEventListener('keydown', onKey, {signal});
    return {enter(key) {}, tick(world) {}, stop() {}};   // the hooks, all optional
  }
});
```

`services` (frozen, filled by `app.js`): `id`, `canvas`, `fullscreen()`, `world()`, `scene()`, `run`, `redraw`, `snapCamera`, `setRunning`, `running()`, `focusStage`, `seek`, `time()`, `select`, `schedule`, `repaint`, and `sound` (`enable`, `audition`, `enabled`). A scene of a tool has `kind: 'play'` (a world stepped at 60 Hz; `world(from)` makes a new one) or `kind: 'film'` (a 24 s clock; `start()` gives its first second); its mode button is `#mode-<key>` and its score `#music-<track>`.

| Hook | Called | With | Used for |
|---|---|---|---|
| `enter(key)` | A scene of this tool is chosen, after its world exists | The scene key | Show the tool's controls |
| `leave(key, world)` | The scene of this tool is left | The key and the world it had | Hide the controls, drop the state tied to the world |
| `tick(world)` | Once per animation frame of a play scene, after the simulation steps | The world | Edit the world, count, record |
| `speed()` | Every frame, to scale the clock | Nothing; return a number above 0 and up to 1 | Slow motion (the dock multiplies the answers of all tools) |
| `view(options)` | Every draw, before the picture is made | The draw options | Return what to change (`depth`, `glow`, `settings`, `tint`, ...); the dock merges the answers |
| `draw(cameraY)` | After the picture is drawn | The vertical camera offset | Draw on the overlay canvas |
| `marks(count)` | After the picture is drawn | How many impact marks it used | Show the count |
| `show(status)` | The shell changed what it shows | `{scene, kind, time, running, finished}` | Update a clock, a button label |
| `reset(status)` | The clock restarts, or the page is hidden | `{kind, renderable, running, hidden}` | Restart a meter |
| `frame({now, workMs})` | After each frame | The frame time and the work in it | Frame meter |
| `available(ok)` | The renderer started, or could not | `true` or `false` | Disable controls that need WebGL |
| `layout(mode)` | The fullscreen mode changed, and once after the tool starts | `'off'`, `'screen'` or `'window'` | Fold or unfold the tool's controls |
| `stop()` | Switch-off, after the signal is aborted | Nothing | Undo everything the tool did to the page, including what `layout` set |

A hook that throws is reported once and the dock stops that tool; the game goes on. A `start` that throws gets only its signal aborted. Scene keys and tool names must be unique; `register` throws otherwise.

### Write a new tool

1. Write `my-tool.js` in this directory as a classic script. Wrap it in an IIFE, create no global (or add the one global to the list below), and end with `VesperShell?.register(...)` as above. Reach the game only through `services` and the hooks.
2. Put its markup into `index.html` with `data-dev` on every element, between `<!--dev-->` and `<!--/dev-->`, and its CSS into the style block.
3. Add `<script type="text/plain" data-dev src="my-tool.js"></script>` after the last game script and before `app.js`, in the order the tools should load.
4. Add the file name to `toolScripts` and a global it publishes to `toolGlobals` in `docs/concept/tools/vesper-tool-list.cjs`. `vesper-boundary.test.cjs` and the pack script now keep it out of the game.
5. Use `{signal}` for every listener, clear every timer and restore every page change in `stop()`, and make `start` safe to run again. Test it as the builder is tested: start, stop, start in Node (`vesper-shell-dock.test.cjs` shows how), and a browser case in `vesper-game-check.cjs` that counts what is left after off.
6. Run `node --test docs/concept/tools/tests/vesper-*.test.cjs`, then the game check on all three forms (see the [tools README](../../tools/README.md)).

### The known limit

The game-only page still carries the drawing code of the two film studies. `cast.js` and `action.js` stay in the game set: the game draws the courier with `VesperRunner` from `cast.js` and the thrown weapons with `VesperAction.weapon`, and `soundevents.js` collects cue names from both. The code is unreachable there but present (roughly 600 lines). Moving the shared drawing into its own file is a later, separate cut. Unused tool rules also stay in the page's style block of the game-only page.

## Share an offline copy

To rebuild the single-file copies used for local playtests, run these from the repository root. Git ignores this generated HTML only. The editable sources are in this directory. There are two forms:

```sh
# The whole page: the game and the developer tools (the tool scripts sit inside it, inert until they are switched on), both scores
node docs/concept/tools/pack-vesper.cjs prototypes/vector/the-vesper-crossing.html
# The game alone: no tool script, no tool markup, no switch, one score
node docs/concept/tools/pack-vesper.cjs --game prototypes/vector/the-vesper-crossing-game.html
```

The game-only page is the one to hand to someone who only wants to play: it is about half the size, it has no **Developer tools** button, `F2` does nothing, and `#builder`, `#action` and `#greeting` show the crossing. The script checks its own output and fails if a tool script name, a tool global name, a `data-dev` element or a marker comment is left in it, or if the markers in `index.html` do not come in balanced pairs. [`vesper-game-check.cjs --game --file`](../../tools/vesper-game-check.cjs) plays that page in a browser.

The [study build](https://github.com/pwlart/no-goblins-please/actions/workflows/vesper-lines.yml) builds both forms, runs the game check on the checkout, the whole page and the game-only page, and also contains the action film with stereo sound and **vesper-sfx.zip**, a standalone WAV library for other games.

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
