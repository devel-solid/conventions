# Usage guide

See the [README](../README.md) for installation and a complete convention example.

## Switch from a global CLI

Run `pnpm add -D @devel-solid/conventions` in the project that owns the rules. To add the dependency to the root of a pnpm workspace, use `pnpm add -Dw @devel-solid/conventions`. Commit the manifest and lockfile. Install development dependencies in each checkout before using the CLI. An existing global installation can stay in place.

Check the selected version with `pnpm exec conventions --version`. If upgrading from 3.x, [migrate the rules](#migrate-rules-from-3x) before refreshing skills. Otherwise [refresh the installed skills](#update-the-installed-skills). Replace bare CLI calls in scripts and CI with project-local commands.

Reinstallation preserves authored rules. Ask the agent to update old instructions too.

> Use conventions-write to update the conventions-cli and conventions-usage rules to use the project's development dependency. Run the CLI with `pnpm exec conventions`. Keep each defaultConvention identifier and all project-specific guidance.

## Authoring

Use `conventions-write` to create, review or edit one convention. Each rule lives at `conventions/rules/<topic>/<unique-name>.md`. Choose any topic without registering it. Exactly one directory must separate `rules/` from the file.

Give the file one H1 and a YAML `trigger` list with at least one reading condition. The H1 determines the filename. For example, `# API errors` in the `backend` topic gives `conventions/rules/backend/api-errors.md`. A second `api-errors.md` in another topic would fail validation. Filenames must be unique across the collection, including the defaults.

Keep one decision per file. A fix for shared test fixtures can ignore clock settings, so give those rules separate files. Keep a temporary alias with the naming rule it qualifies so a rename preserves compatibility.

Keep conventions self-contained. Avoid links to other conventions or skills. Use a `text` fence to show an invalid command literally. Never bypass the skills by editing rules or the generated index by hand.

## Offline agent workflow

Write and Optimize each work offline with Node.js, their own installed files and the project rules. They validate the collection before editing. After all approved edits, the coordinating skill validates the final collection and synchronizes `AGENTS.md` once. A read-only review leaves all files untouched. You can also explicitly skip synchronization.

For example, changing a trigger through Write updates the corresponding index entry. Changing only the rule body leaves a current index untouched. If invalid inputs or protected root instructions block synchronization, the agent reports the saved edits and the pending index update separately.

## Default conventions

Preview with `pnpm exec conventions install --dry-run`. The first `pnpm exec conventions install` adds missing defaults without prompting. In a new project it creates both files and indexes their reading triggers in the root `AGENTS.md` immediately.

| File                                                 | What the agent learns                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `conventions/rules/conventions/conventions-cli.md`   | Use the CLI to install, refresh and repair the product's skills.                                        |
| `conventions/rules/conventions/conventions-usage.md` | Use Write for individual rules and Optimize for reorganizations. Both maintain the index automatically. |

When editing or moving a default, preserve its `defaultConvention` value (`conventions-cli` or `conventions-usage`). The CLI recognizes that identity in any topic. Each identifier must be a unique nonempty string. Ordinary conventions need no identifier. The index omits this metadata.

## Refactor an existing collection

> Audit our conventions for overlapping rules. Show the proposed files and where each rule and exception would go. Do not write files yet.

`conventions-optimize` waits for approval before reorganizing files. A read-only request also prevents updates to `reviewedHash`, the optional record of a completed review. Changes to the path, triggers, body or review criteria reopen the review.

## Adopting an existing project

Every `pnpm exec conventions install` checks the final convention collection. With valid inputs it creates a missing `AGENTS.md` or refreshes an existing index whose YAML header contains only `generatedBy: "@devel-solid/conventions"`. Store project rules in conventions because regeneration replaces the entire managed index.

If the project has a handwritten or foreign `AGENTS.md`, the first installation still adds the skills and missing defaults. It preserves the existing file and reports a warning. To adopt a generated index, move the original to a safe location and ask `conventions-write` to capture its rules as conventions. With the root path free, Write generates the index after those edits.

## Migrate rules from 3.x

Version 4 reads only `conventions/rules/<topic>/<unique-name>.md`. Running `pnpm exec conventions install` or `pnpm exec conventions doctor --fix` can replace the generated index even if every rule is still in `.conventions/`. Those files stay on disk, but agents lose their index entries.

1. Save a copy of the old rules and index. Before refreshing the skills, ask your agent to move each Markdown rule into one topic without changing its contents. For example, move `.conventions/test-focus.md` to `conventions/rules/testing/test-focus.md`. Resolve duplicate filenames without overwriting either rule. Each filename must match its heading.
2. Preview with `pnpm exec conventions install --dry-run`. Check any input errors, then run `pnpm exec conventions install` and compare the new index with the saved one. If you already upgraded, recover the rules from `.conventions/` and repeat this step.
3. Run `pnpm exec conventions doctor`. A recognized installation keeps missing defaults absent, including defaults introduced in version 4. To add them, review `pnpm exec conventions doctor --fix --dry-run` and apply `pnpm exec conventions doctor --fix`. Check that all migrated rules and both defaults appear in the generated index.

## Update the installed skills

For projects that still use `.conventions/`, [migrate the rules first](#migrate-rules-from-3x).

After updating the development dependency with `pnpm update @devel-solid/conventions`, preview with `pnpm exec conventions install --dry-run`, then run `pnpm exec conventions install` to refresh all skills distributed by that package. Never edit managed skills by hand. Installation replaces their entire contents. Never use skills.sh for these skills, even with `--no-lockfile`, or register them in `skills-lock.json`. Other skills keep their own management workflow.

One recognized product skill is enough to identify an existing installation. Reinstallation restores missing skills, preserves edited conventions and reports missing defaults without recreating them. If all product entrypoints are gone and their directories are absent or empty, the CLI treats the project as a first installation. A foreign skill at a managed destination blocks writes.

### Migrate from conventions-build

Only `pnpm exec conventions install` removes the retired `.agents/skills/conventions-build` tree. Review the planned deletions with `pnpm exec conventions install --dry-run` and save any local edits before applying them. Installation verifies ownership and path safety before removal. Even if Build is the only recognized skill left, installation treats this as an upgrade. Doctor neither requires nor restores Build.

Installation preserves existing conventions, including older usage instructions. After upgrading, ask your agent to update the rule in place.

> Use `conventions-write` to update the rule with `defaultConvention: conventions-usage`. Preserve its identifier and our custom guidance. Remove the Build steps. Explain that Write and Optimize automatically update the index after edits and that `pnpm exec conventions doctor` checks project health.

Remove standalone Build steps from automation. There is no index-only CLI command. For CI, use the project check below and account for findings beyond index freshness. Avoid substituting `doctor --fix` for an index update because it can also restore deleted defaults and replace skills.

## Check project health

Run `pnpm exec conventions doctor` from the project root for a read-only check of managed skills, conventions, defaults, index ownership and freshness, and lockfile registrations. In CI, install development dependencies from the lockfile first. Use the exit code to detect outstanding findings.

```sh
pnpm exec conventions doctor --repo-root . --json
```

| Exit | Meaning                   | Examples                                                                                                                                                   |
| ---- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Healthy                   | Current skills, valid conventions, defaults present and index current                                                                                      |
| 1    | Warning                   | Outdated skill version, missing default, absent, stale or protected index, or product registration in `skills-lock.json`                                   |
| 2    | Invalid input or conflict | Missing or incomplete skill, invalid convention, duplicate identity, occupied default destination, malformed lockfile, ownership conflict or invalid flags |
| 3    | Operational failure       | A read or write could not complete                                                                                                                         |

The highest applicable status wins. A lockfile containing only unrelated skills is fine. A successful `install` exits 0 even when its final health check reports findings. Invalid usage or blocking conflicts return 2 and operational failures return 3.

Both commands accept `--repo-root` and `--json`. JSON mode writes a single result to stdout. Inspect `changes` for pending or completed effects and `diagnostics` for findings and guidance. When an assessment completes, `health.exitCode` gives the health status and `health.projected` distinguishes a preview from an actual check.

## Repair project health

Preview explicit repairs before applying them.

```sh
pnpm exec conventions doctor --fix --dry-run
pnpm exec conventions doctor --fix
```

The preview shows current findings, pending effects and projected health without writing files. JSON previews separate `initialDiagnostics` from projected `diagnostics`. Repair uses the built-in installer for missing, incomplete or outdated skills, restores absent defaults and synchronizes the index when safe. It checks the result on disk and returns the remaining health status.

For example, if only the usage rule is missing, repair restores the CLI package's complete template at `conventions/rules/conventions/conventions-usage.md` and preserves the CLI rule, even if customized or moved. If the destination is occupied or any topic already uses the filename for another rule, repair reports the conflict and leaves that file intact. Recover deleted customizations from version control or a backup.

Resolve invalid conventions, duplicate identifiers, occupied destinations, protected root instructions and product lockfile registrations separately. The CLI never edits the lockfile. If an operation stops, check completed and pending changes, fix the cause and repeat the command.
