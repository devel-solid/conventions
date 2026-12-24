# Repository tooling

Run repository operations from the workspace root. This private package supports internal maintenance, Git hooks and CI. It never ships with the CLI.

## Before installation

Use pnpm's exact package filter to select a script without relying on installed executables.

```sh
pnpm --config.verify-deps-before-run=false --filter @devel-solid/conventions-tooling --fail-if-no-match run dev:setup
```

Setup requires the exact Node.js version in `.nvmrc` and pnpm version in the root manifest's `engines.pnpm`. It checks prerequisites and hook conflicts before installing from the frozen lockfile, enabling the project hook and running the full check. Only setup and dependency-free operations may bypass dependency verification. Setup and content-bearing pushes restore verification before checking the repository.

Setup, tool verification and pre-push import `initializeCheckout` from `../../utils/bootstrap.mjs` and call it before resolving checkout paths. Importing the module alone leaves the working directory unchanged. Keep these local utilities in `src/utils/` and mirror their tests in `tests/utils/`.

The Git hook passes updates on stdin to `git:pre-push`. The shared CI action runs `dev:verify-tools` and then installs dependencies with `pnpm ci --prod=false --ignore-scripts` in each job.

## After installation

Run `pnpm exec tooling <group> <operation> [arguments...]` from the workspace root. Discover the groups and their operations without starting a command.

```sh
pnpm exec tooling --help
pnpm exec tooling ci --help
pnpm exec tooling publish --help
pnpm exec tooling repository --help
```

The executable loads only the selected operation and forwards the remaining arguments unchanged. Missing or unknown selectors exit with status 2. Keep group and operation names literal in scripts and workflows so the repository check can verify them. Use verb-first compound names such as `tooling publish check-merge`.

Run `pnpm check` for the full workspace check. Its final step invokes `tooling repository check` directly. Run `pnpm --filter @devel-solid/conventions-tooling --fail-if-no-match run test` for isolated tooling tests with controlled external commands.

The repository check verifies package manifests, module boundaries and command invocations. For example, `pnpm -r run build` needs a workspace member with a build task. The root wrapper alone cannot satisfy it.

Library entry points, utilities and fixtures are checked for shared instances and import-time effects. Static analysis follows direct references, aliases and re-exports within the workspace. Review callers for behavior that depends on dynamic inputs, external calls or nested mutable state returned by factories.

PR validation runs `pnpm exec tooling ci version` before checks and build. Then `pnpm exec tooling ci inspect` packs the selected CLI, invokes its inspection task and verifies the archive identity and integrity.

Publication runs `pnpm exec tooling ci plan` to select the approved artifact. The publishing job uses the same group for `prepare`, `upload`, `verify` and `confirm`. It reuses the inspected archive without rebuilding it.

Registry verification compares the executable with the CLI package's `publishConfig.bin` override. The workspace launcher runs the source entry point.

If only the final verification failed, version selection, PR validation and delivery checks can repeat that verification without uploading. They require a completed push attempt with successful planning, download, preparation and upload steps, plus a skipped rejection check. They use the original revision's manifest and match the merged PR, validation attempt, unexpired artifact, annotated tag and downloaded npm bytes. Missing or conflicting evidence blocks recovery. A recovered delivery reports `workflowConclusion: "failure"` and `npm: "reverified"`.

The local publishing procedure starts with `pnpm exec tooling publish start`. Use `pnpm --silent exec` when consuming JSON. Use `tooling publish verify` to confirm delivery or `tooling publish cleanup` to verify delivery and clean up an owned branch. Both leave installed CLI versions untouched.
