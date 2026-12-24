# Conventions

Install project skills for writing, reviewing and organizing Markdown conventions. A generated `AGENTS.md` tells coding agents when to read each rule.

Use Linux or macOS with Node.js 22, 24 or 26 and an agent that supports project skills under `.agents/skills/`.

## Get started

**Upgrading from 3.x?** [Migrate your rules](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#migrate-rules-from-3x) before running `pnpm exec conventions install`. Rules left in `.conventions/` disappear from the generated index.

Add the CLI as a development dependency and run it from your project root. Commit the manifest and lockfile with your project resources.

```sh
pnpm add -D @devel-solid/conventions
pnpm exec conventions install
pnpm exec conventions doctor
```

The first installation adds missing defaults and synchronizes the index when safe. Handwritten root instructions stay intact. Keep project agreements in `conventions/rules/<topic>/<unique-name>.md`.

Ask your agent to create or edit a rule with `conventions-write` or reorganize overlapping rules with `conventions-optimize`. Each skill validates conventions offline and automatically synchronizes `AGENTS.md` once after approved edits.

`pnpm exec conventions doctor` checks the whole project, including index freshness, without writing files. Preview repairs with `pnpm exec conventions doctor --fix --dry-run`. Running `pnpm exec conventions doctor --fix` can update the index, repair skills and restore missing defaults.

## Upgrade

If you previously used a global CLI, [switch to local commands](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#switch-from-a-global-cli).

After running `pnpm update @devel-solid/conventions`, preview with `pnpm exec conventions install --dry-run`, then run `pnpm exec conventions install`. This replaces local edits in managed skills. Only installation removes a verified managed copy of the retired `conventions-build` skill. Existing conventions stay intact. If your usage rule still mentions Build, [ask Write to update it](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#migrate-from-conventions-build).

[Complete example](https://github.com/devel-solid/conventions#readme) · [Usage and recovery](https://github.com/devel-solid/conventions/blob/main/docs/usage.md) · [MIT license](https://github.com/devel-solid/conventions/blob/main/LICENSE)
