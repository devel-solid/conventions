# Usage guide

See the [README](../README.md) for installation and a complete convention example.

## Authoring

Edit `.conventions/**/*.md`. Give each file one H1 and a YAML `trigger` list with at least one reading condition. Match the filename to the heading, as in `# API errors` and `api-errors.md`. Subdirectories and other languages are supported.

The first installation creates missing defaults without prompting. You can edit, translate or move the supplied CLI agreement. Keep `defaultConvention: conventions-cli` in its frontmatter so the CLI recognizes it wherever it lives in the collection. Each identifier must be a unique nonempty string. Ordinary conventions need no identifier. The index omits this metadata.

Keep one decision per file. A fix for shared test fixtures can ignore clock settings, so give those rules separate files. Keep a temporary alias with the naming rule it qualifies so a rename preserves compatibility.

Keep conventions self-contained. Avoid links to other conventions or skills. Use a `text` fence to show an invalid command literally. After manual edits, ask `conventions-build` to regenerate `AGENTS.md`.

## Refactor an existing collection

> Audit our conventions for overlapping rules. Show the proposed files and where each rule and exception would go. Do not write files yet.

`conventions-optimize` waits for approval before reorganizing files. A read-only request also prevents updates to `reviewedHash`, the optional record of a completed review. Changes to the path, triggers, body or review criteria reopen the review.

## Adopting an existing project

Every `conventions install` checks the final convention collection. With valid inputs it creates a missing `AGENTS.md` or refreshes an existing index whose YAML header contains only `generatedBy: "@devel-solid/conventions"`. Store project rules in conventions because regeneration replaces the entire managed index.

Handwritten or foreign instructions remain untouched and produce a warning. To switch to a generated index, preserve the original separately, move its rules into conventions and move the original out of the way before generating the index. Invalid conventions also prevent index generation. Either way you can still install the skills.

## Update the installed skills

After updating `@devel-solid/conventions`, preview with `conventions install --dry-run`, then run `conventions install` to refresh all skills distributed by that package. This replaces local edits inside managed skill directories. Never use skills.sh for these skills, even with `--no-lockfile`, or register them in `skills-lock.json`. Other skills keep their own management workflow.

One recognized product skill is enough to identify an existing installation. Reinstallation repairs missing siblings but leaves missing defaults absent. If all product entrypoints are gone and their directories are absent or empty, the CLI treats the project as a first installation. A foreign skill at a managed destination blocks writes.

## Check project health

Run `conventions doctor` from the project root for a read-only check. For CI, point the CLI at the checkout and use the exit code to detect outstanding findings.

```sh
conventions doctor --repo-root . --json
```

| Exit | Meaning                   | Examples                                                                                                                                     |
| ---- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Healthy                   | Current skills, valid conventions, defaults present and index current                                                                        |
| 1    | Warning                   | Outdated skill version, missing default, absent, stale or protected index, or product registration in `skills-lock.json`                     |
| 2    | Invalid input or conflict | Missing skill, invalid convention, duplicate identity, occupied default destination, malformed lockfile, ownership conflict or invalid flags |
| 3    | Operational failure       | A read or write could not complete                                                                                                           |

The highest applicable status wins. A lockfile containing only unrelated skills is fine. A successful `install` exits 0 even when its final health check reports findings. Invalid usage or blocking conflicts return 2 and operational failures return 3.

Both commands accept `--repo-root` and `--json`. JSON mode writes a single result to stdout. Inspect `changes` for pending or completed effects and `diagnostics` for findings and guidance. When an assessment completes, `health.exitCode` gives the health status and `health.projected` distinguishes a preview from an actual check.

## Repair project health

Preview explicit repairs before applying them.

```sh
conventions doctor --fix --dry-run
conventions doctor --fix
```

The preview shows current findings, pending effects and projected health without writing files. JSON previews separate `initialDiagnostics` from projected `diagnostics`. Repair uses the built-in installer for missing or outdated skills, restores absent defaults and synchronizes the index when safe. It checks the result on disk and returns the remaining health status.

For example, if an older installation lacks the default, repair writes the complete current template to `.conventions/conventions-cli.md` when the path is free. The template cannot recover deleted edits. Use version control or a backup for those. Repair preserves customized copies even when a newer template exists.

Resolve invalid conventions, duplicate identifiers, occupied destinations, protected root instructions and product lockfile registrations separately. The CLI never edits the lockfile. If an operation stops, check completed and pending changes, fix the cause and repeat the command.

## Offline agent workflow

From the project root, use Node.js to validate conventions and check index freshness without writing files.

```sh
build=.agents/skills/conventions-build/scripts/build-agents.mjs
node "$build" validate --repo-root . --json
node "$build" sync --repo-root . --check --json
```

Exit code `1` means the index is stale. Replace `--check` with `--dry-run` to preview changes or omit it to update the index.

## Migrate from agentscli

1. Back up local edits and identify the old generated index and skills by their metadata.
2. Move `.agentscli/conventions/` to `.conventions/`, preserving subdirectories and checking relative links. Remove legacy `reviewedHash` and `reviewPolicyVersion` fields for a fresh review.
3. Follow the [installation steps](../README.md#1-install-the-cli). Retire only verified old generated files, regenerate the index and confirm it covers every convention. Update tooling and Docker exclusions that reference the old directory.
