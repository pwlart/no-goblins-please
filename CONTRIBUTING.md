# Contributing to No Goblins Please

New here? [Choose a prototype to play and find its source](prototypes/README.md). People and coding agents follow the same [repository ground rules](AGENTS.md).

## Intent-driven development

`main` is the stable branch. Start each change on a short-lived branch from `main`. This cycle adapts [MAM’s review practices](https://github.com/pwlart/mam/blob/655647d867c974477fefe0acd4fb8b6dfd3614a1/CONTRIBUTING.md).

1. **Start at the API.** Name the player’s goal and the layer that owns it. Show the caller’s input and expected result, including one edge case.
2. **Write the tests first.** A test agent derives expectations from that contract. Use small offline fixtures and fixed seeds where randomness matters. Reproduce a bug before fixing it. Capture passing behavior on `main` before a refactor.
3. **Refactor before inventing.** The implementation agent reuses or simplifies existing game and MAM code first. Keep behavior-preserving moves in their own commits. Add only what the contract still needs.
4. **Verify independently.** A review agent exercises the public API, reruns the relevant tests and challenges the edge case. Record the revision, commands, results and gaps in the pull request. Fix and recheck discrepancies.
5. **Close the loop with a player.** For changes to feel, visuals, controls or sound, give someone a build, replay or clip and ask one concrete question. Record their verdict on that revision. Revise and retest until it meets the intent.

Merge when the checks pass and any applicable playtest confirms the intent. If a regression reaches `main`, restore the last good behavior first.

## What belongs in Git

Track C++ sources, shared CMake presets, approved game assets and editable audio recipes. Put generated previews and test output under `build/`. A tracked `.env.example` may use fake values. To inspect an ignore rule, run `git check-ignore -v -- path/to/file`.

[Game design draft](docs/game-design-draft.md) · [Audio recipes and MAM revision](audio/README.md)

For playtest evidence, native milestones and the release handover, see the [test plan](docs/playtest-plan.md) and [release guide](docs/releasing.md).
