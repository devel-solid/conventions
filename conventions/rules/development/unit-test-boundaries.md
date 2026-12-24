---
trigger:
  - Read when naming, moving or discovering tests and fixtures within a workspace package.
  - Read when assigning cases to their owning suites or removing duplicate coverage.
  - Read when checking test coverage for individual product skills.
  - Read when sharing fixture factories or testing import behavior and isolation between callers.
  - Read when selecting test boundaries, injected adapters or fixtures for filesystem, Git, npm and archive behavior.
  - Read when considering subprocess, installation, network, integration or end-to-end coverage.
reviewedHash: '107702e44b66945e5cecf59e48c12836416a1f93784078a45bdab50f19c6db22'
---

# Unit test boundaries

For each tested JavaScript module in a package's `src/`, put its cases in one `*.test.mjs` file under that package's `tests/`. Mirror the relative directories and basename. This does not require tests for every module.

For example, in the CLI package, test argument parsing in `tests/cli.test.mjs` even when an argument names a command. Test `src/commands/install.mjs` in `tests/commands/install.test.mjs` and `src/utils/assembly.mjs` in `tests/utils/assembly.test.mjs`. Grouping them in `commands.test.mjs` hides their owners. In tooling, test `src/utils/modules.mjs` in `tests/utils/modules.test.mjs` even when the repository check calls it.

Test shared behavior in the package that owns it. Keep cases for distinct consumer decisions. For example, exercise standalone validation and synchronization in utils. In the CLI, test which changes install plans and how doctor reports findings.

Use descriptive names for resource tests such as Markdown examples and workflow files. Identify the resource with a leading `// Resource test: …` comment when there is no matching JavaScript module. Give fixture modules plain `.mjs` names. Keep fixtures local or use a declared testing interface. Never reach into another package's tests. Keep tests and fixtures out of bundles, installed skills and published archives.

Keep fixture setup explicit in each test. Use fresh literals for simple options such as `{ dryRun: true }` or `{ check: true }` and factories for reusable data. To test isolation, change a nested argument list and overwrite a byte in one result. Check that a second result and a subsequent call both retain the original arguments and bytes. A shallow copy would still share the list and buffer.

In the skills package, require at least one `*.test.mjs` under `tests/skills/<name>/` for each product skill. For example, test `src/skills/conventions-build/scripts/build-agents.mjs` in `tests/skills/conventions-build/scripts/build-agents.test.mjs`. A passing suite in `tests/utils/` cannot establish coverage for Build.

Run each authored suite once from source with `pnpm test`. Limit discovery to the package's own tests. Use small inputs and injected adapters, such as supplying bytes to an archive parser.

Only isolated tooling command tests may run subprocesses. Exercise the registered interface with controlled inputs, environment and fake external tools. Assert status, streams and side effects. For example, simulate failed validation and check that a push sending content fails. Never import executable commands, recurse into the full check or touch the developer's checkout.

Exclude live CLI, Git and npm operations, network, installation, delivery, integration and end-to-end suites, including opt-in variants.
