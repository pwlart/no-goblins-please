# Repository instructions for all agents

These ground rules apply to every human contributor and coding agent, including Claude Code, ChatGPT and Codex. Read this file before changing or staging files. When work crosses into another Git repository, read its instructions and review its changes separately. Use English for community-facing documentation and review notes.

## Artwork

When generating or reviewing game art, use the [art style and animation guide](docs/art-style-prompt.md) to find the rules for the chosen direction. The [art study](https://github.com/pwlart/no-goblins-please/tree/8b42da74b7b53a79352e4506856ec191b3c0ac31/prototypes/godot-2_5d) contains the guide’s candle and wisp examples and the matching processing and preview tools.

## Playtest handover

Finish every handover with the path to the latest playable executable, relative to the repository root. Check that the file exists and name its platform. If the work produced no new build, give the path to the last verified build. If none is available, say so.

## Keep sensitive material out of Git

- Keep passwords, tokens, private keys, signing material, session cookies and real environment values outside version control. Use a credential store or local environment variables. Use clearly fake placeholders in examples.
- Keep personal data, private recordings, machine-specific paths, raw device reports and private AI transcripts out of commits, issues, pull requests and attachments. Inspect generated output, logs and screenshots before sharing them.
- Stage intended paths explicitly. Before committing, review the staged file list with `git diff --cached --name-status` and inspect the staged changes locally. Credentials can appear inside ordinary source or documentation. Never force-add a sensitive file or paste suspected secret values into chat or review logs.
- If sensitive content is staged, stop and unstage the affected change while preserving the working copy. If a real credential has entered history, notify the maintainer privately using the path and revision, and coordinate revocation or rotation. Adding an ignore pattern leaves existing commits intact.

Follow the [contributor guide](CONTRIBUTING.md) for this repository. Point tool-specific instruction files to this file so the same rules apply across agents.
