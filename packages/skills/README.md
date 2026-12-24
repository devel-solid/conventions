# Product skills

Import `buildSkills` from `@devel-solid/conventions-skills` and pass the
public CLI's `{ name, version }`. The promise resolves to a map of skill
names, each containing relative file paths and their bytes. Assembly validates
the source trees, stamps provenance, bundles standalone Node.js runtimes
and produces dependency notices in memory.

Maintain each skill under `src/skills/<name>/` and mirror its tests under
`tests/skills/<name>/`. The package check in `src/scripts/check.mjs` requires
exactly the declared skill directories in `src/skills/` and a test suite for
each skill.

Keep a skill's executable support in its own `scripts/` directory. The CLI
receives complete trees keyed by name and installs them under
`.agents/skills/<name>/`. Each copy must work offline with its own support,
even when moved away from its siblings.

Keep local assembly utilities in `src/utils/` and their tests in
`tests/utils/`. For example, `src/index.mjs` imports `prepareSkills` from
`./utils/assemble.mjs` and shared I/O from `@devel-solid/conventions-utils`.

The two trees, `conventions-write` and `conventions-optimize`, each bundle
`validate` and `sync` from `@devel-solid/conventions-utils`. Their private
`scripts/validate.mjs` and `scripts/sync.mjs` entry points share argument
handling and verify the local skill and runtime before loading it.
Input checks work with handwritten root instructions. After authorized edits
the coordinator synchronizes the final collection once unless explicitly
excluded. Reviews and proposals leave the index untouched.

Run `pnpm --filter conventions-skills test` for the source suites or
`pnpm --filter conventions-skills run check` to check the canonical sources and
suite coverage. Run `pnpm --filter @devel-solid/conventions --fail-if-no-match run dogfood` at the workspace root to refresh managed copies.
