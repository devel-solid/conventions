---
trigger:
  - Read when declaring package dependencies or pinning Node.js, pnpm or external versions.
reviewedHash: 'e188e74ccc9d60584ecaea86a265356ca6a4d70a9742c78588a19bd2352fc296'
---

# Dependency pins

Pin direct external dependencies to exact versions in the root `devDependencies`. Keep one root importer in `pnpm-lock.yaml`. Use local imports for project code. Keep engine checks, exact saves, stale dependency detection and platform-specific build settings enabled.

Pin checkout Node.js in `.nvmrc` and pnpm in the root `engines.pnpm`. Keep the supported client range in `engines.node`. For example, updating the checkout's Node.js patch pin alone leaves the supported client range unchanged. Keep tool pins and platform support stable unless the change requires an update.
