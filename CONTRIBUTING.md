# Contributing to Conventions

This guide is for developing and releasing the package. To use conventions in your own project, start with the [README](README.md) or the [usage guide](docs/usage.md).

- [Development setup and checks](#development)
- [Repository guide](#repository-guide)
- [Refresh local project resources](#refresh-local-project-resources)
- [Publish a release](#publish-a-release)

## Development

Requires Git, a Node.js version supported by `package.json`, and the exact pnpm version declared there. Use the development Node.js version pinned in `.nvmrc`; CI and publication read the same file. Bootstrap the standalone package manager from the repository root with the [official installer](https://pnpm.io/installation), without npm or Corepack.

PowerShell:

```powershell
$env:PNPM_VERSION = (Get-Content -Raw -Encoding utf8 package.json | ConvertFrom-Json).packageManager.Substring(5)
Invoke-WebRequest https://get.pnpm.io/install.ps1 -OutFile "$env:TEMP/install-pnpm.ps1"
& "$env:TEMP/install-pnpm.ps1"
```

POSIX shell:

```sh
export PNPM_VERSION=$(node -p "require('./package.json').packageManager.slice('pnpm@'.length)")
curl --fail --silent --show-error --location https://get.pnpm.io/install.sh --output /tmp/install-pnpm.sh
sh /tmp/install-pnpm.sh
```

Open a new terminal after installation. If an older pnpm shadows the standalone executable, inspect its location before removing it; `corepack disable pnpm` removes Corepack's pnpm/pnpx shims while preserving its other managers. On Windows, `Get-Command pnpm -All` shows command precedence. Confirm `pnpm --version` matches the manifest pin.

After cloning, prepare the checkout with one command from the repository root:

```sh
node scripts/setup.mjs
```

Setup verifies Node, Git, the pinned pnpm version, and the existing hooks configuration. It then runs `pnpm ci --prod=false` to install dependencies including development tools from the frozen lockfile, configures the Git pre-push hook, and runs `pnpm run check`. Checks cover types, formatting, unit tests, and resources; pre-push and CI use the same gate. Setup stops at the first failure and reports which steps remain pending. Resolve the reported problem and rerun the same command; an existing custom `core.hooksPath` is preserved and must be resolved before setup can proceed.

Use the direct Node command for a new or stale checkout: it needs no installed project dependencies. The `pnpm run setup` alias runs the same script when dependencies are already current, but pnpm's `verifyDepsBeforeRun: error` can block that alias before the script starts. For everyday dependency installation, use `pnpm install`; checks and hooks fail on a stale installation instead of installing implicitly. Use `pnpm exec` for one-off local tools.

`pnpm-workspace.yaml` configures this single package; it declares no subpackages. Dependency versions are saved exactly, only esbuild may run an installation script, and the default store and supply-chain protections remain enabled. Review dependency changes in `pnpm-lock.yaml`; its generated formatting belongs to pnpm. The pnpm line was adopted with an explicit exception to the project's technology maturity period to provide a native release flow without starting on a line nearing end of support.

## Repository guide

| Location                                     | Purpose                                                               |
| -------------------------------------------- | --------------------------------------------------------------------- |
| `src/`, `skills/`, `scripts/`, `tests/unit/` | Package source, canonical skills, build support, and unit tests       |
| `.conventions/`                              | Authored rules for working on this repository                         |
| `.agents/skills/`                            | Installed product skills and the repository's local publication skill |

## Refresh local project resources

The three skills form a versioned installation. Build ships the shared Markdown and YAML engine and consolidated notices. Both script entrypoints verify the generated Build entry and runtime against the release they carry. If files are missing or mismatched, repair the set with `conventions install` in a consumer, or rebuild this checkout with the command below.

Edit packaged skills in `skills`. After changing the CLI, packaged resources, or package metadata:

```sh
pnpm run dogfood
pnpm run check
```

`dogfood` builds the local CLI, refreshes this repository's installed skills, and synchronizes its `AGENTS.md` index. Commit generated resources along with their source changes.

## Publish a release

The [Publish conventions workflow](https://github.com/devel-solid/conventions/blob/main/.github/workflows/publish.yml) publishes through npm Trusted Publishing without a stored npm publishing token. Configure GitHub Actions as a trusted publisher for `@devel-solid/conventions`, with owner `devel-solid`, repository `conventions`, workflow filename `publish.yml`, and direct publishing enabled.

Use the publication skill to prepare the version, refresh resources, run checks, and inspect a tarball with the workflow's exact Node version and the manifest's pinned pnpm. Commit the reviewed source and create an annotated `conventions-v<version>` tag containing one `Integrity: sha512-...` line with the reviewed tarball's integrity. Verify the npm trust configuration, then push the tag to start publication automatically. The workflow publishes only from a release tag, checks its version against package metadata, and requires the rebuilt archive to match the annotation's integrity. It publishes the inspected file with pnpm and OIDC and waits for registry availability. Success or the specific `ERR_PNPM_PUBLISH_AVAILABILITY_TIMEOUT` proceeds to read-only verification: `pnpm view` must match identity and integrity, and the downloaded tarball must match the reviewed SHA-512. Temporary metadata or tarball unavailability gets bounded read retries; other publication errors or mismatches fail. A timeout never retries the upload. If verification remains pending, inspect the same version without republishing it. Ordinary branch pushes do not publish, and no manual dispatch is configured. Verify the run and registry, then install and verify the exact published CLI version on the host with pnpm.

### First Conventions release

Rename the existing GitHub repository to `devel-solid/conventions` under delivery authorization and update the native Git remote. Confirm the availability of `@devel-solid/conventions@1.0.0`, the unused `conventions-v1.0.0` tag and the first-publication prerequisites for [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/). Verify the new package's publisher allows direct publication from this repository and `publish.yml`. If setup is unavailable, keep the reviewed candidate and report the missing step.

After confirming the registry archive, install and check the exact host CLI and command resolution. Retire only the confirmed old installation. With delivery authorization, deprecate `@devel-solid/agentscli` with a message pointing to the new package. Preserve old versions, tags and history. Migrate consumer checkouts separately using the [migration guide](docs/usage.md#migrate-from-agentscli).
