# Prototypes

Status: concept phase, 30 November 2026.

This folder holds the prototypes from the concept phase. They let us test ideas quickly. None of them is the final game.

## Rules

- **Any technology:** As agreed in the team on 30 November 2026, prototypes may use any technology and approach. The C++ and CMake rules in [CONTRIBUTING.md](../CONTRIBUTING.md) apply once the final technology is decided. They do not apply to this folder.
- **All three platforms:** Every prototype must be playable on Windows, macOS and Linux.
- **One folder each:** Every prototype lives in its own subfolder. Its README says what it tests, which technology it uses, how to run it and where its assets come from.
- **Repository rules:** [AGENTS.md](../AGENTS.md) applies here as everywhere else. Passwords, keys and personal data never go into Git.

## Overview

| Folder | What it tests | Technology |
|---|---|---|
| [first-level](first-level/README.md) | The first level of the game as a browser prototype: one level with a boss, art, light, sound and music, a deterministic simulation and a bot that beats it. | TypeScript and WebGL2 |
| [godot-2_5d](godot-2_5d/README.md) | Whether AI-generated layers of the concept art, placed in a 3D scene, keep its look while adding parallax, fog and light: the monastery and the storm bridge as one playable area with a hero, two enemies, weather, music and sound. | Godot 4.7 (GDScript, Forward+) and Python tools |
