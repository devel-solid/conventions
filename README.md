# Conventions

Keep team conventions in Markdown and give coding agents an `AGENTS.md` index that tells them when to read each one. Conventions installs skills to write, review, and organize those agreements and generate the index.

[npm package](https://www.npmjs.com/package/@devel-solid/conventions) · Node.js 22, 24 or 26 · [MIT](https://github.com/devel-solid/conventions/blob/main/LICENSE)

![Install skills and two default conventions, ask an agent to create a testing rule, run conventions doctor and inspect the new entry in AGENTS.md.](https://raw.githubusercontent.com/devel-solid/conventions/main/docs/assets/conventions-flow.svg)

## Create your first convention and index

Use **Linux or macOS** with **Node.js 22, 24, or 26**, [pnpm](https://pnpm.io/installation), and a coding agent that can use project skills under `.agents/skills/`.

**Already have an `AGENTS.md`?** Installation refreshes a Conventions-generated index. It preserves handwritten instructions and files owned by another generator. See [adopting an existing project](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#adopting-an-existing-project).

### 1. Install the CLI

```sh
pnpm add --global @devel-solid/conventions
```

Run the remaining commands from your project root.

### 2. Install the skills and default conventions

Preview setup before applying it.

```sh
conventions install --dry-run
conventions install
```

`install` puts the three skills in `.agents/skills/`. In a new project it creates two rules under `conventions/rules/conventions/` and adds their reading triggers to `AGENTS.md` in the same run.

- `conventions-cli.md` requires the Conventions CLI to install, refresh and repair managed skills. Never edit them by hand, use skills.sh for them or register them in `skills-lock.json`.
- `conventions-usage.md` tells agents which skill to use for writing, reviewing and organizing conventions, validating them and generating the index.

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

Creating or editing a convention through Write includes synchronizing the index with `conventions-build`. Never edit the generated index by hand. Run a read-only project check at any time.

```sh
conventions doctor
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
| `conventions-build`    | Validate conventions, generate the index, or check freshness |
| `conventions-optimize` | Audit responsibilities and propose a reviewed reorganization |

As the project changes, ask your agent:

> Update our testing convention from the current tests, then regenerate AGENTS.md.

For a check without edits:

> Check our conventions and AGENTS.md without changing files.

Each installed skill runs its own checks offline with Node.js and project files. Use Build for standalone index updates.

## Project files and existing installations

After upgrading the CLI, rerun `conventions install` to refresh all managed skills. If a default is missing from an existing installation, the command reports it and leaves it absent. Preview explicit repairs with `conventions doctor --fix --dry-run`, then use `conventions doctor --fix` to apply them. A restored default contains the complete template from the installed CLI. Recover deleted customizations from your own backup.

- Use the installed skills for all convention changes. The next index includes added rules and drops deleted ones.
- `install` replaces the complete contents of managed skill directories, including local edits, and removes obsolete files there. Keep custom rules in conventions.
- Commit the conventions, generated index, and complete installed skills so the project carries its own resources.
- Other skills, unrelated files, and Git state are preserved. The build skill protects handwritten `AGENTS.md` files and indexes owned by another generator.

If setup is incomplete, repeat `install`. For a damaged existing installation, see [updating and recovering skills](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#update-the-installed-skills).

## Documentation

- [Check project health](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#check-project-health) covers diagnostics, CI exit codes and repairs.
- [Usage guide](https://github.com/devel-solid/conventions/blob/main/docs/usage.md) covers convention format, authoring examples, installation recovery and offline scripts.
- [Refactor an existing collection](https://github.com/devel-solid/conventions/blob/main/docs/usage.md#refactor-an-existing-collection): proposed reorganizations and review state.
- [MIT License](https://github.com/devel-solid/conventions/blob/main/LICENSE).
