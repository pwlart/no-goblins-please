# No Goblins Please

**Community design draft · Open for discussion**

No Goblins Please is a side-scrolling action platformer inspired by *Ghosts ’n Goblins*. Picture a patrolling enemy just beyond a gap. From the near ledge, the player can see both the landing spot and the patrol. They can jump now and attack on landing, or wait for the enemy to turn. That encounter gives us a first test of the whole game. Can players read the danger, commit to a move and understand what happened when they miss?

## The first playable section

| Element | Proposal | What to look for in a playtest |
| --- | --- | --- |
| Movement and combat | Run, jump and use one attack. Build one short route with a gap, a patrolling enemy and a visible exit. | A new player can spot the landing, get past the enemy and recognize the end of the section. |
| Failure and retry | A fall or enemy hit restarts the encounter for this prototype. | The player can tell what ended the attempt and can try a different approach immediately. |
| Camera and art | Scroll horizontally. Use simple shapes for the first build. Give the foreground clear silhouettes and move two background layers at different speeds. | The camera reveals the far ledge before takeoff. The enemy stays easy to follow as the scenery moves. These are the cues to preserve when original artwork, lighting and animation replace the placeholders. |
| Player input | Map keyboard keys, gamepad controls and joystick axes and buttons to the same movement, jump and attack actions. | A tester can finish the same route and restart on each device. |
| Sound | Give the first landing after a jump a short MAM-generated impact. Trigger it when the player goes from airborne to grounded. | Each landing produces one cue, including when the player keeps walking. A muted or headless run reports the same landing event and game outcome. |
| AI playtest mode | Let an agent observe the player, nearby hazards, the enemy and the exit, then choose from the same actions a person has. Support runs without a window or attached controller. | The agent can finish the encounter on its own. A failed run records the starting seed, actions and outcome so a contributor can replay the failure in the same build. |

## Development phases

We propose the review practices used by MAM for this project. Each milestone has an observable outcome, each change gets a focused pull request, and each handover records the tested revision and the next open question.

1. **Agree on the encounter.** Sketch the route and choose the first jump and attack rules. The sketch should show what the player can see at takeoff and where they can land safely.
2. **Build a greybox.** Make the section playable from start to exit with placeholder art and keyboard controls. Try two jump settings on the same gap and record which one players prefer and why.
3. **Test input and replay.** Run the same encounter on a gamepad and a joystick. Have the agent attempt it independently. Keep a successful replay and a repeatable failure as regression cases.
4. **Review a community build.** Add a first pass of original art and parallax. Ask someone on a second desktop platform to build, play and report their OS, input device and any point where the action was hard to read.

C++20 is the proposed baseline. CMake and CTest are candidates for the portable build and automated checks. The rendering and windowing choices are open. We can evaluate openFrameworks or an OpenGL-based renderer against the greybox, and consider Dear ImGui for developer controls such as stepping through a replay.

MAM supplies the first sound effect as a WAV. The game can also use its C++ libraries for sounds that respond to play, such as an impact whose strength follows the player's fall speed. Contributors can develop reusable audio improvements on MAM branches and bring them back into the game. [Render the landing cue and work with MAM](../audio/README.md)

## Questions for the first review

- How much control should the player have in midair? Which jump should a first-time player be able to recover from?
- Should the first attack reach across the gap, or should the player have to land near the enemy?
- Which two desktop platforms and which physical controllers can contributors test for the first community build?

English is the primary language for project descriptions, documentation, issues, pull requests and release notes. For this review, a sketch or a comment describing how you would play the encounter is enough.
