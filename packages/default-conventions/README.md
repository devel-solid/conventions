# Default conventions

`getDefaultConventions()` from `@devel-solid/conventions-default-conventions` returns the declared `id`, project-relative rule `path` under `rules/` and original `bytes` of each template. The CLI validates the resulting collection and installs it under `conventions/`.

Add a default in `src/rules/<topic>/<unique-name>.md` with a unique `defaultConvention` in its frontmatter. No additional registration is needed. The package rejects linked resources, ambiguous names and duplicate identities. Run `pnpm --filter conventions-default-conventions test` from the workspace.

Discovery uses the shared UTF-8, frontmatter and portable filename rules from `@devel-solid/conventions-utils`. Parsing normalizes line endings for validation while the original template bytes and declared topic determine what the CLI installs.
