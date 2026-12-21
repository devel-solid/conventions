# Contributing to Conventions

This guide is for developing and releasing the package. To use conventions in your own project, start with the [README](README.md) or the [usage guide](docs/usage.md).

- [Development setup and checks](#development)
- [Repository guide](#repository-guide)
- [Refresh local project resources](#refresh-local-project-resources)
- [Publish a release](#publish-a-release)

## Development

Use Linux or macOS with Git, the Node.js version in `.nvmrc` and the exact pnpm version in `package.json` under `engines.pnpm`. CI and publication use the same pins. Bootstrap the standalone package manager from the repository root with the [official installer](https://pnpm.io/installation).

```sh
PNPM_VERSION=$(node -p "require('./package.json').engines.pnpm")
export PNPM_VERSION
curl --fail --silent --show-error --location https://get.pnpm.io/install.sh --output /tmp/install-pnpm.sh
sh /tmp/install-pnpm.sh
```

Open a new terminal and check `command -v pnpm` and `pnpm --version`. If a Corepack shim shadows the standalone executable, `corepack disable pnpm` removes its pnpm and pnpx shims while preserving other managers.

After cloning, prepare the checkout with one command from the repository root:

```sh
node scripts/setup.mjs
```

Setup verifies Node, Git, the pinned pnpm version, and the existing hooks configuration. It then runs `pnpm ci --prod=false` to install dependencies including development tools from the frozen lockfile, configures the Git pre-push hook, and runs `pnpm run check`. Checks cover types, formatting, unit tests, and resources; pre-push and CI use the same gate. Setup stops at the first failure and reports which steps remain pending. Resolve the reported problem and rerun the same command; an existing custom `core.hooksPath` is preserved and must be resolved before setup can proceed.

Verify that `git rev-parse --git-path hooks/pre-push` resolves to the executable `.githooks/pre-push`. Setup preserves custom hook paths and refuses to displace other hooks. Delivery checks report inactive hooks before changing the checkout. For an otherwise prepared checkout with no custom path or hooks, an explicit local repair can use `git config --local core.hooksPath .githooks` followed by the same path and executable checks.

Use the direct Node command for a new or stale checkout: it needs no installed project dependencies. The `pnpm run setup` alias runs the same script when dependencies are already current, but pnpm's `verifyDepsBeforeRun: error` can block that alias before the script starts. For everyday dependency installation, use `pnpm install`; checks and hooks fail on a stale installation instead of installing implicitly. Use `pnpm exec` for one-off local tools.

`pnpm-workspace.yaml` configures this single package; it declares no subpackages. Dependency versions are saved exactly, only esbuild may run an installation script, and the default store and supply-chain protections remain enabled. The exact `engines.pnpm` requirement checks the installed tool without resolving a second copy into the lockfile. The optional dependency filters keep only Linux and macOS binaries for esbuild and TypeScript.

Regenerate dependency metadata with `pnpm install --lockfile-only` and verify with `pnpm ci --prod=false`. Review the generated `pnpm-lock.yaml` for both systems and commit it unchanged by the frozen install. The pnpm line was adopted with an explicit exception to the project's technology maturity period to provide a native release flow without starting on a line nearing end of support.

## Repository guide

| Location                                     | Purpose                                                         |
| -------------------------------------------- | --------------------------------------------------------------- |
| `src/`, `skills/`, `scripts/`, `tests/unit/` | Package source, canonical skills, build support, and unit tests |
| `.conventions/`                              | Authored rules for working on this repository                   |
| `.agents/skills/`                            | Installed product skills and the repository-local publisher     |

## Refresh local project resources

The three skills form a versioned installation. Build ships the shared Markdown and YAML engine and consolidated notices. Both script entrypoints verify the generated Build entry and runtime against the release they carry. If files are missing or mismatched, repair the set with `conventions install` in a consumer, or rebuild this checkout with the command below.

Edit packaged skills in `skills`. After changing the CLI, packaged resources, or package metadata:

```sh
pnpm run dogfood
pnpm run check
```

`dogfood` builds the local CLI, refreshes this repository's installed skills, and synchronizes its `AGENTS.md` index. Commit generated resources along with their source changes.

## Publish a release

**Every PR merged into `main` publishes one new npm version.** Ask the repository-local `conventions-publish` skill to deliver the intended changes. It uses authenticated `gh` for GitHub, Git over SSH for source control and pnpm for package operations. A request to merge while forbidding publication cannot proceed.

Local checks and commits stay local and require no version change. Ask for a read-only preview to inspect a release plan. Explicit local release preparation can remove related completed OpenSpec changes, set the version and refresh generated files. It stops after validation and a diff, before any commit, push or PR.

### Choose the version

The publisher and the required PR check verify that npm latest matches the current `main` version, that its annotated tag identifies this exact commit and package integrity, and that the publication workflow and npm job succeeded. Resolve any incomplete delivery before starting another.

Use the highest impact across the PR, regardless of commit count.

| Impact                                                                                  | Release |
| --------------------------------------------------------------------------------------- | ------- |
| Internal work such as documentation, tests, OpenSpec or automation, or a compatible fix | Patch   |
| Compatible addition to the product                                                      | Minor   |
| Breaking change to the product                                                          | Major   |

For example, documentation and a new optional CLI flag together receive one minor release. The target must be a numeric X.Y.Z above both main and npm latest, available on npm and unused by release tags. Resume an existing candidate at its prepared version.

### Validate and merge

1. Use a dedicated branch in this repository. The publisher checks the full selection before removing related completed OpenSpec changes. It preserves unrelated edits and staging, and makes separate commits for separable changes in one PR.
2. Set the version before running dogfood and the full local check once. The pre-push hook can reuse validation for the exact committed tree, branch and destination with a single-use reference valid for 15 minutes. Ordinary content pushes still run checks. Confirmed deletion-only pushes are exempt.
3. State the version and npm effect in the PR. The [PR workflow](.github/workflows/node.yml) independently checks the version, tests, builds, packs and inspects the package. An unchanged version fails validation. Every PR must store the inspected `.tgz` and confirm the artifact ID and digest.
4. Recheck the target and protections before merge. Require current validation and reviews. Refresh stale PRs against the new base and validate again whenever base or head moves. Check artifact retention on delayed PRs and rerun full validation before merge if the archive is missing or expired.

### Verify delivery

The [publication workflow](.github/workflows/publish.yml) runs on pushes to protected `main`. An unchanged version or missing matching merged PR fails the plan. PR events and tag pushes cannot publish.

Actions matches the merged PR to the successful validation attempt, base, version and integrated Git tree. It downloads the inspected artifact by ID and checks GitHub's SHA-256 and the inspected SHA-512. It creates the annotated `conventions-v<version>` tag on the integrated SHA with one `Integrity: sha512-...` line and publishes the same bytes through Trusted Publishing.

Delivery requires a successful publication job and matching evidence for the inspected archive, tag and bytes downloaded from npm. A skipped job fails verification.

After verification, `conventions-publish` automatically updates the publishing machine's global CLI through pnpm to the exact verified version. It checks `conventions --version` on the original PATH and preserves a current or newer installation. Previews, local preparation and verification alone leave the global CLI unchanged. Consumer projects remain untouched.

The publisher checks branch ownership, open PRs, worktrees, local edits and both tips. It returns the clean checkout to `main` and removes the dedicated branch locally and on GitHub when safe. It reports npm delivery, the active CLI path and version, and both branch results separately.

### Required controls

Activate these controls with repository and npm settings authorization. Workflow files alone cannot enforce protected integration.

1. Exercise [Node checks](.github/workflows/node.yml) on a PR first so GitHub can select its status. Protect `main` with an active [branch ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Require a PR, the unique `Conventions PR validation` check from GitHub Actions and an up-to-date branch. Block deletion and force pushes. Allow no bypass, including administrators. Keep existing review requirements without adding another reviewer.
2. Enable auto-merge where available. Verify a controlled PR cannot merge before validation starts, while pending, after a failure or cancellation, or after the head or base changes without fresh validation. Confirm success allows merge and closure without merge produces no push. GitHub can accept skipped or neutral checks, so require the final job that always evaluates the package job and accepts only success.
3. Protect `conventions-v*` tags against updates and deletion. Allow creation by the publishing workflow. Configure the GitHub environment `npm` for selected deployment branches with only the branch `main` and no tags. Bind [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) for `@devel-solid/conventions` to GitHub Actions, owner `devel-solid`, repository `conventions`, filename `publish.yml`, environment `npm`, with direct publishing enabled. Use OIDC without a stored npm token.

Verify effective restrictions and publisher identity before enabling automatic delivery. Treat missing controls as a rollout blocker. Once established, routine publication uses the configured trust without a browser or npm administrative login. Reconfirm the binding and direct publish permission on identity or permission changes and after publisher authentication failures. Always check GitHub protections and the environment restriction. Stop on missing controls and keep settings changes separate.

### Recover an interrupted release

- Discovery waits up to two minutes for PR checks or the main workflow to appear. Resume observation of the same revision, run and attempt after a timeout or disconnection. Avoid registry queries and reruns during an active upload.
- After merge, preserve the exact version, integrated commit, inspected archive and tag identity. Never rebuild, repeat PR validation, substitute an archive, move a tag or roll back `latest`.
- If npm may have accepted the upload, use read-only verification with the original integrity. A temporary 404 cannot establish rejection. Retry an upload only after confirming absence on npm and proving that every prior attempt either never uploaded or was explicitly rejected. Resolve any authentication failure first.
- Missing or conflicting evidence blocks both the host update and cleanup. A local update failure leaves npm delivery intact and allows safe cleanup to proceed. Resume only the CLI update with the skill's `host` mode using the original PR, base, head and version. If branch cleanup remains, use `apply` to recheck delivery and finish outstanding work. Preserve unexpected work and never republish to repair either step.
- To correct a faulty release, reconcile it first and deliver the correction through a new protected, versioned PR. Keep published bytes, tags and history intact.
