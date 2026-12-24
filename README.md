# Conventions

Keep team conventions in Markdown and give coding agents an `AGENTS.md` index that tells them when to read each one. The installed skills keep the index current as they edit your conventions.

[npm package](https://www.npmjs.com/package/@devel-solid/conventions) · Node.js 22, 24 or 26 · [MIT](https://github.com/devel-solid/conventions/blob/main/LICENSE)

![Install both skills and default conventions. Ask Write to create a testing rule and it updates AGENTS.md automatically. Run pnpm exec conventions doctor to check project health.](https://raw.githubusercontent.com/devel-solid/conventions/main/docs/assets/conventions-flow.svg)

## Create your first convention and index

Use **Linux or macOS** with **Node.js 22, 24, or 26**, [pnpm](https://pnpm.io/installation), and a coding agent that can use project skills under `.agents/skills/`.

**Already have an `AGENTS.md`?** Installation refreshes a Conventions-generated index. It preserves handwritten instructions and files owned by another generator. See [adopting an existing project](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#adopting-an-existing-project).

**Upgrading from 3.x?** [Move your rules out of `.conventions/`](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#migrate-rules-from-3x) before running `pnpm exec conventions install`. The new index includes only rules under `conventions/rules/`.

### 1. Add the CLI as a development dependency

Run this command from your project root.

```sh
pnpm add -D @devel-solid/conventions
```

Commit the updated manifest and lockfile so the team uses the same CLI version. If you previously used a global CLI, [switch existing instructions to local commands](docs/usage.md#switch-from-a-global-cli).

### 2. Install the skills and default conventions

Preview setup before applying it.

```sh
pnpm exec conventions install --dry-run
pnpm exec conventions install
```

`install` puts `conventions-write` and `conventions-optimize` in `.agents/skills/`. In a new project it creates two rules under `conventions/rules/conventions/` and adds their reading triggers to `AGENTS.md` in the same run.

- `conventions-cli.md` requires the Conventions CLI to install, refresh and repair managed skills. Never edit them by hand, use skills.sh for them or register them in `skills-lock.json`.
- `conventions-usage.md` explains when to use each skill, how the index stays current and how to check project health.

Every installation preserves existing conventions, synchronizes the index when safe and reports project health. A successful installation can still report issues that need attention.

### 3. Create a convention

Ask your agent to add a rule.

> Create a convention called Test focus in the testing topic. Require one behavior per test.

The agent uses `conventions-write` to create `conventions/rules/testing/test-focus.md`.

```markdown
---
trigger:
  - Read when defining test cases.
  - Read when grouping assertions about different behaviors in one test.
---

# Test focus

Test one behavior at a time. Give invalid-input rejection and successful
creation separate tests so either failure identifies the behavior that regressed.
Several assertions describing the same rejection can stay together.
```

Every rule follows `conventions/rules/<topic>/<unique-name>.md`. Choose exactly one topic directory. The heading determines the filename, which must be unique across all topics.

Each item in the `trigger` list tells agents when to read the rule. Use a list even for one condition. Put distinct reading conditions in separate items. The body holds the agreement and examples.

### 4. Check the index

Write automatically adds the new entry to the generated index. Never edit the index by hand. To check the whole project, including index freshness, run this read-only command.

```sh
pnpm exec conventions doctor
```

Each convention has its own block in the root `AGENTS.md`.

```markdown
### Test focus

File: `conventions/rules/testing/test-focus.md`

- Read when defining test cases.
- Read when grouping assertions about different behaviors in one test.
```

Use the `File:` path to open the convention. The index carries its title, file path and trigger items. The rules stay in the convention file.

## Use the installed skills

| Skill                  | Use it to                                                    |
| ---------------------- | ------------------------------------------------------------ |
| `conventions-write`    | Create, review, or edit conventions                          |
| `conventions-optimize` | Audit overlapping rules and apply an approved reorganization |

Each skill validates conventions offline with Node.js and project files. After all approved edits, the coordinating skill synchronizes `AGENTS.md` once unless you ask it to skip that step.

> Update our testing convention to cover the new integration tests.

For a read-only review, ask the agent to leave all files untouched.

> Identify overlapping testing rules without changing files.

## Project files and existing installations

After updating the development dependency with `pnpm update @devel-solid/conventions`, preview with `pnpm exec conventions install --dry-run`, then run `pnpm exec conventions install`. Only installation removes a verified managed copy of the retired `conventions-build` skill. Existing conventions stay intact. If your usage rule still mentions Build, [ask Write to update it](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#migrate-from-conventions-build).

Reinstallation reports missing defaults and leaves them absent. Preview repairs with `pnpm exec conventions doctor --fix --dry-run` before applying them with `pnpm exec conventions doctor --fix`. Repairs can restore missing defaults, replace skills and update the index.

- Use the installed skills for all convention changes. The next index includes added rules and drops deleted ones.
- `install` replaces the complete contents of managed skill directories, including local edits, and removes obsolete files there. Keep custom rules in conventions.
- Commit the conventions, generated index, and complete installed skills so the project carries its own resources.
- Other skills, unrelated files, Git state and handwritten or foreign `AGENTS.md` files are preserved.

If setup is incomplete, repeat `install`. For a damaged existing installation, see [updating and recovering skills](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#update-the-installed-skills).

## Documentation

- [Check project health](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#check-project-health) covers diagnostics, CI exit codes and repairs.
- [Usage guide](https://github.com/devel-solid/conventions/blob/main/docs/usage.md) covers convention format, authoring examples, installation recovery and offline editing.
- [Refactor an existing collection](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#refactor-an-existing-collection) covers proposed reorganizations and review state.
- [MIT License](https://github.com/devel-solid/conventions/blob/main/LICENSE).
