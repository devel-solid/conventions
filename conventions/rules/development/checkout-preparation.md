---
trigger:
  - Read before preparing a fresh checkout or reinstalling workspace dependencies.
  - Read when changing the frozen install, pinned tool checks or native Git hook setup.
  - Read when deciding which operations can run with absent or stale dependencies.
reviewedHash: '5374e51eeee96ad90ae813051b79269b0518440da2ada711f19d19732a749ba9'
---

# Checkout preparation

Use Git, the exact Node.js version from `.nvmrc` and the exact pnpm version from `engines.pnpm` in the private root manifest. Reject even a Node.js patch mismatch before installing dependencies or changing hooks, including versions supported by the published CLI.

From the repository root, run the dependency-free setup task.

```sh
pnpm --config.verify-deps-before-run=false --filter @devel-solid/conventions-tooling --fail-if-no-match run dev:setup
```

Setup checks prerequisites, installs development dependencies from the frozen lockfile, enables the native pre-push hook and runs `pnpm check`. Verify the executable hook and its effective Git path. Preserve custom hook paths and existing hooks that activation would displace. Delivery preflight reports inactive hooks. Only explicit setup or authorized local repair can change the configuration.

Keep installation explicit. Limit dependency verification overrides to checkout setup, pinned tool verification and push classification. Restore normal verification before running the shared checks.

Each CI job uses the shared setup action to verify the pinned tools through the filtered `dev:verify-tools` script and then run `pnpm ci --prod=false --ignore-scripts`. Scope the verification override to the tool check alone. Run `pnpm exec tooling ci <operation>` only after this frozen install. Even version validation and publication planning need the installed executable.

For example, deleting a remote branch needs no installed tests. A push that also updates a branch requires the full check. Stale dependencies block that push until explicit setup restores them. Installing during a push would change the checkout under review.
