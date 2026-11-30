# Contributing to No Goblins Please

Read the [shared ground rules](AGENTS.md) before making a change. They apply to people and agents working in a standalone game checkout.

Keep C++ sources, shared CMake presets, original game assets approved for sharing, and editable audio recipes in Git. Render previews and local test output under `build/`. Keep real credentials in your local environment or credential store. A tracked `.env.example` may document the variable names with fake values.

Run `git check-ignore -v -- path/to/file` to see which rule applies to an untracked path. Before committing, inspect `git status --short`, stage the intended files by name, then review `git diff --cached` locally. Ignore rules match paths. Files already tracked by Git and secrets embedded in ordinary files still need review. [Git ignore rules](https://git-scm.com/docs/gitignore)

For changes to a sound effect, share the recipe and the MAM revision so another contributor can reproduce it. [Game design draft](docs/game-design-draft.md) · [Game audio with MAM](audio/README.md)
