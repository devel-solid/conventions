# Conventions

Install project skills for writing, reviewing and organizing Markdown conventions. A generated `AGENTS.md` tells coding agents when to read each rule.

Use Linux or macOS with Node.js 22, 24 or 26 and an agent that supports project skills under `.agents/skills/`.

## Get started

Install the CLI globally, then run the project commands from your repository root.

```sh
pnpm add --global @devel-solid/conventions
conventions install
conventions doctor
```

The first installation adds missing defaults and synchronizes the index when safe. Handwritten root instructions stay intact. After upgrading the CLI, rerun `conventions install` to refresh managed skills. This replaces local edits inside those skills.

Ask your agent to create a convention with `conventions-write`, check the index with `conventions-build` or review overlapping rules with `conventions-optimize`. Keep project agreements in `conventions/rules/<topic>/<unique-name>.md`.

Use `conventions doctor --fix --dry-run` to preview repairs and `conventions doctor --fix` to apply them.

[Complete example](https://github.com/devel-solid/conventions#readme) · [Usage and recovery](https://github.com/devel-solid/conventions/blob/main/docs/usage.md) · [MIT license](https://github.com/devel-solid/conventions/blob/main/LICENSE)
