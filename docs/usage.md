# Usage guide

See the [README](../README.md) for installation and a complete convention example.

## Authoring

Edit `.conventions/**/*.md`. Give each file one H1 and a YAML `trigger` list with at least one reading condition. Match the filename to the heading, as in `# API errors` and `api-errors.md`. Subdirectories and other languages are supported.

Keep one decision per file. A fix for shared test fixtures can ignore clock settings, so give those rules separate files. Keep a temporary alias with the naming rule it qualifies so a rename preserves compatibility.

Keep conventions self-contained. Avoid links to other conventions or skills. Use a `text` fence to show an invalid command literally. After manual edits, ask `conventions-build` to regenerate `AGENTS.md`.

## Refactor an existing collection

> Audit our conventions for overlapping rules. Show the proposed files and where each rule and exception would go. Do not write files yet.

`conventions-optimize` waits for approval before reorganizing files. A read-only request also prevents updates to `reviewedHash`, the optional record of a completed review. Changes to the path, triggers, body or review criteria reopen the review.

## Adopting an existing project

`conventions install` preserves an existing `AGENTS.md`. If Build reports `DOCUMENT_CONFLICT`, back up the original, migrate its rules into conventions and move the original out of the way before generating the index. You can validate conventions before migrating.

## Update the installed skills

Preview with `conventions install --dry-run`, then run `conventions install` to refresh or repair all three skills. This replaces local edits inside managed skill directories. If installation stops, check completed and pending changes, resolve the reported conflict and rerun the command.

## Offline agent workflow

From the project root, use Node.js to validate conventions and check index freshness without writing files.

```sh
build=.agents/skills/conventions-build/scripts/build-agents.mjs
node "$build" validate --repo-root . --json
node "$build" sync --repo-root . --check --json
```

Exit code `1` means the index is stale. Replace `--check` with `--dry-run` to preview changes or omit it to update the index. To test any installed skill offline, run `node --test scripts/tests/*.test.mjs` from its directory.

## Migrate from agentscli

1. Back up local edits and identify the old generated index and skills by their metadata.
2. Move `.agentscli/conventions/` to `.conventions/`, preserving subdirectories and checking relative links. Remove legacy `reviewedHash` and `reviewPolicyVersion` fields for a fresh review.
3. Follow the [installation steps](../README.md#1-install-the-cli). Retire only verified old generated files, regenerate the index and confirm it covers every convention. Update tooling and Docker exclusions that reference the old directory.
