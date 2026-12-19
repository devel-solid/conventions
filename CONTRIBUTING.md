# Contributing to Conventions

This guide is for developing and releasing the package. To use conventions in your own project, start with the [README](README.md) or the [usage guide](docs/usage.md).

- [Development setup and checks](#development)
- [Repository guide](#repository-guide)
- [Refresh local project resources](#refresh-local-project-resources)
- [Integrate without publishing](#integrate-without-publishing)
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

| Location                                     | Purpose                                                               |
| -------------------------------------------- | --------------------------------------------------------------------- |
| `src/`, `skills/`, `scripts/`, `tests/unit/` | Package source, canonical skills, build support, and unit tests       |
| `.conventions/`                              | Authored rules for working on this repository                         |
| `.agents/skills/`                            | Installed product skills and local integration and publication skills |

## Refresh local project resources

The three skills form a versioned installation. Build ships the shared Markdown and YAML engine and consolidated notices. Both script entrypoints verify the generated Build entry and runtime against the release they carry. If files are missing or mismatched, repair the set with `conventions install` in a consumer, or rebuild this checkout with the command below.

Edit packaged skills in `skills`. After changing the CLI, packaged resources, or package metadata:

```sh
pnpm run dogfood
pnpm run check
```

`dogfood` builds the local CLI, refreshes this repository's installed skills, and synchronizes its `AGENTS.md` index. Commit generated resources along with their source changes.

## Integrate without publishing

Both delivery skills are local to this repository. They require an authenticated GitHub CLI (`gh`) with access to `devel-solid/conventions`. They check access before changes and stop if a required GitHub operation is unavailable. All GitHub interactions use `gh`, including `gh api`. Native Git handles source control over SSH.

Ask `conventions-ci` to **“Integrate these changes into main without publishing.”** It removes only clearly related OpenSpec changes, prepares a scoped branch, runs dogfooding and checks, then commits, pushes and manages one protected PR. After merge it confirms the publication workflow skipped npm and cleans up the dedicated local and remote branches.

Both skills dogfood and run the full check once before committing the combined work. Focused tests belong to development. The pre-push hook reuses validation only for the intended commit tree and destination with a single-use reference valid for 15 minutes. If the candidate changes or the reference expires, validate again. Ordinary pushes still run the check, deletion-only pushes skip it and PR validation is independent.

The root `package.json` version must match current `main`. Other metadata can change. A version increase would trigger publication on merge, so the skill stops on a mismatch and leaves version decisions to an authorized release.

The local helpers check access and protections together and recheck mutable facts before merge. The agent manages PR decisions and monitors validation. After merge, a successful plan and a skipped npm job prove ordinary integration. A failed plan can also skip npm, so it leaves cleanup pending. The cleanup helper checks ownership, open PRs, worktrees, local edits and both branch tips. It preserves unexpected work and reports local and remote results separately.

For multiple changes, name the intended scope in one request. Both skills verify the whole selection before removing anything. They prefer one commit per separable change in one PR and preserve unrelated changes and staging. If two changes share inseparable edits, they can share a commit.

For local work, ask **“Prepare and validate these changes locally only.”** Preparation can remove the related change and refresh generated files. It stops before commit, push or PR creation. Ask for a preview to inspect the plan without writes.

## Publish a release

Ask `conventions-publish` to **“Publish a new version to npm.”** That single request covers the entire release. It reuses the integration steps from `conventions-ci`, removes only the clearly related OpenSpec change and sets the version before dogfooding. Version selection accounts for all changes since the last verified release, including work already merged without publication. It opens or reuses one PR to `main`, waits for current checks and merges as soon as permitted, using auto-merge when safe.

Before preparation the publisher reads main, public npm metadata, annotated tags and Git history together. It presents patch, minor, major and any explicit target with availability. The agent reviews the full impact, including breaking changes already integrated on main. Resume an existing candidate without a second bump and recheck its availability before merge. Resume a merged release at verification.

**Merging a version increase publishes to npm.** Make the version and effect clear in the PR. The [publication workflow](.github/workflows/publish.yml) compares the two push revisions on protected `main`, skips unchanged versions and requires a matching merged PR for a release. PRs and tag pushes cannot publish.

The [PR workflow](.github/workflows/node.yml) tests, builds, packs and inspects the package. For a version increase, use a branch in this repository. The required check waits for GitHub to store the inspected `.tgz` as an immutable artifact and for the upload digest to match. Each new push requires its own validation. The skills allow up to two minutes for the required check or main push workflow to appear, then follow the exact revision through completion. Slow uploads do not trigger registry checks. On timeout or disconnection, resume observation of that revision and reconcile any change of attempt.

After merge, Actions finds the successful PR attempt for the merged head. It checks the base, version and Git tree against the actual change to `main`, then downloads the artifact by ID and verifies GitHub's SHA-256 and the inspected SHA-512. It creates the annotated `conventions-v<version>` tag on the integrated SHA with one `Integrity: sha512-...` line and publishes the same bytes through Trusted Publishing. The shared verifier matches the selected artifact and PR inspection against the delivery log, annotated tag and successful npm byte verification. A normal release needs no additional local download. Use local read-only verification only to investigate incomplete delivery. Host upgrades and consumer migrations are separate operations.

Keep the artifact available through merge and any retries. Before merging a delayed PR, check retention and rerun the full PR workflow if its artifact expired. Missing, stale, ambiguous or conflicting evidence after merge blocks delivery. Never rebuild, switch attempts or substitute another tarball during deployment. If npm may have accepted an upload, use read-only verification with the original integrity.

One invocation verifies the outcome and checks branch safety again before deletion. After verifying npm delivery, the skill returns a clean release checkout to `main` and removes the dedicated release branch locally and on GitHub. It accepts a remote branch already deleted by GitHub. It preserves branches with new work or other users and reports pending cleanup separately. Resume cleanup without publishing again.

### Required controls

Activate these controls with repository and npm settings authorization. Workflow files alone cannot enforce protected integration.

1. Exercise [Node checks](.github/workflows/node.yml) on a PR first so GitHub can select its status. Protect `main` with an active [branch ruleset](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Require a PR, the unique `Conventions PR validation` check from GitHub Actions and an up-to-date branch. Block deletion and force pushes. Allow no bypass, including administrators. Keep existing review requirements without adding another reviewer.
2. Enable auto-merge where available. Verify a controlled PR cannot merge before validation starts, while pending, after a failure or cancellation, or after the head or base changes without fresh validation. Confirm success allows merge and closure without merge produces no push. GitHub can accept skipped or neutral checks, so require the final job that always evaluates the package job and accepts only success.
3. Protect `conventions-v*` tags against updates and deletion. Allow creation by the publishing workflow. Configure the GitHub environment `npm` for selected deployment branches with only the branch `main` and no tags. Bind [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) for `@devel-solid/conventions` to GitHub Actions, owner `devel-solid`, repository `conventions`, filename `publish.yml`, environment `npm`, with direct publishing enabled. Use OIDC without a stored npm token.

Verify effective restrictions and publisher identity before enabling automatic delivery. Treat missing controls as a rollout blocker. Once established, routine publication uses the configured trust without a browser or npm administrative login. Reconfirm the binding and direct publish permission on identity or permission changes and after publisher authentication failures. Always check GitHub protections and the environment restriction. Stop on missing controls and keep settings changes separate.

### Transition and recovery

1. Before switching triggers, compare remote `main`, tags, Actions and npm. At planning time `1.0.1` was already on main while npm was at `1.0.0`. If still pending, resolve that exact candidate under separate publication authorization using the existing tag workflow first. Never bump again or assume the new workflow detects a past increase.
2. Introduce PR checks first, verify the controls above, then switch to the protected main workflow in a no-bump PR. Coordinate the npm environment binding with that switch. Never leave two active upload triggers. Verify no release occurs on this merge. Confirm live delivery on the first authorized version increase.
3. For interrupted observation, reconnect to the same run first. Once terminal, inspect the PR, integrated SHA, run attempts, remote tag and npm before retrying. Eligible jobs [queue without replacing pending work](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) within GitHub's limit. Re-run the same commit only when safe. A matching tag permits resumption after a confirmed pre-upload interruption or rejection. If acceptance is possible, including an availability timeout, repeat only read-only verification. Preserve conflicting evidence and never move a tag or roll back `latest`.
4. To roll back, suspend new uploads, reconcile in-flight attempts and revert the workflow change through a protected PR. Keep all published bytes, history and tags intact. Restore the previous trust configuration only for the intended workflow before resuming.
