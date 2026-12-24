# Usage guide

See the [README](../README.md) for installation and a complete convention example.

## Authoring

Use `conventions-write` to create, review or edit one convention. Each rule lives at `conventions/rules/<topic>/<unique-name>.md`. Choose any topic without registering it. Exactly one directory must separate `rules/` from the file.

Give the file one H1 and a YAML `trigger` list with at least one reading condition. The H1 determines the filename. For example, `# API errors` in the `backend` topic gives `conventions/rules/backend/api-errors.md`. A second `api-errors.md` in another topic would fail validation. Filenames must be unique across the collection, including the defaults.

Keep one decision per file. A fix for shared test fixtures can ignore clock settings, so give those rules separate files. Keep a temporary alias with the naming rule it qualifies so a rename preserves compatibility.

Keep conventions self-contained. Avoid links to other conventions or skills. Use a `text` fence to show an invalid command literally. Use `conventions-build` to validate rules and generate or check `AGENTS.md`. Never bypass the skills by editing rules or the generated index by hand.

## Default conventions

Preview with `conventions install --dry-run`. The first `conventions install` adds missing defaults without prompting. In a new project it creates both files and indexes their reading triggers in the root `AGENTS.md` immediately.

| File                                                 | What the agent learns                                                                                    |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `conventions/rules/conventions/conventions-cli.md`   | Use the CLI to install, refresh and repair the product's skills.                                         |
| `conventions/rules/conventions/conventions-usage.md` | Use Write for individual rules, Optimize for structural reviews and Build for validation and index work. |

When editing or moving a default, preserve its `defaultConvention` value (`conventions-cli` or `conventions-usage`). The CLI recognizes that identity in any topic. Each identifier must be a unique nonempty string. Ordinary conventions need no identifier. The index omits this metadata.

## Refactor an existing collection

> Audit our conventions for overlapping rules. Show the proposed files and where each rule and exception would go. Do not write files yet.

`conventions-optimize` waits for approval before reorganizing files. A read-only request also prevents updates to `reviewedHash`, the optional record of a completed review. Changes to the path, triggers, body or review criteria reopen the review.

## Adopting an existing project

Every `conventions install` checks the final convention collection. With valid inputs it creates a missing `AGENTS.md` or refreshes an existing index whose YAML header contains only `generatedBy: "@devel-solid/conventions"`. Store project rules in conventions because regeneration replaces the entire managed index.

If the project has a handwritten or foreign `AGENTS.md`, the first installation still adds the skills and missing defaults. It preserves the existing file and reports a warning. To adopt a generated index, preserve the original separately and ask your agent to capture its rules using `conventions-write`. Once the root path is free and conventions are valid, use `conventions-build` to generate the index.

## Update the installed skills

After updating `@devel-solid/conventions`, preview with `conventions install --dry-run`, then run `conventions install` to refresh all skills distributed by that package. Never edit managed skills by hand. Installation replaces their entire contents. Never use skills.sh for these skills, even with `--no-lockfile`, or register them in `skills-lock.json`. Other skills keep their own management workflow.

One recognized product skill is enough to identify an existing installation. Reinstallation restores missing skills, preserves edited conventions and reports missing defaults without recreating them. If all product entrypoints are gone and their directories are absent or empty, the CLI treats the project as a first installation. A foreign skill at a managed destination blocks writes.

## Check project health

Run `conventions doctor` from the project root for a read-only check. For CI, point the CLI at the checkout and use the exit code to detect outstanding findings.

```sh
conventions doctor --repo-root . --json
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
conventions doctor --fix --dry-run
conventions doctor --fix
```

The preview shows current findings, pending effects and projected health without writing files. JSON previews separate `initialDiagnostics` from projected `diagnostics`. Repair uses the built-in installer for missing, incomplete or outdated skills, restores absent defaults and synchronizes the index when safe. It checks the result on disk and returns the remaining health status.

For example, if only the usage rule is missing, repair restores the CLI package's complete template at `conventions/rules/conventions/conventions-usage.md` and preserves the CLI rule, even if customized or moved. If the destination is occupied or any topic already uses the filename for another rule, repair reports the conflict and leaves that file intact. Recover deleted customizations from version control or a backup.

Resolve invalid conventions, duplicate identifiers, occupied destinations, protected root instructions and product lockfile registrations separately. The CLI never edits the lockfile. If an operation stops, check completed and pending changes, fix the cause and repeat the command.

## Offline agent workflow

Ask your agent to use `conventions-build` offline with Node.js and the project files. Choose the check that matches your goal.

- **Validate conventions only.** This works even with a handwritten or foreign `AGENTS.md`.
- **Check index freshness.** This also validates the conventions. Exit code `1` indicates drift. A protected index prevents synchronization and returns `2`.

Both checks leave files unchanged. Ask for a preview to see pending changes or request synchronization to apply them. Build never restores missing defaults.
