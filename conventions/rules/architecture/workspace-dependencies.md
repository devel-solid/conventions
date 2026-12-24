---
trigger:
  - Read when declaring package dependencies or pinning Node.js, pnpm or external versions.
reviewedHash: 'e188e74ccc9d60584ecaea86a265356ca6a4d70a9742c78588a19bd2352fc296'
---

# Workspace dependencies

Declare each dependency in the package that uses it. Resolve internal packages through `workspace:*`, reject cycles and use the strict root catalog for exact external versions. Pin checkout Node.js in `.nvmrc` and pnpm only in the private root's `engines.pnpm`. Keep the supported client range in the CLI's `engines.node`. Keep tool pins and platform support stable unless the change requires an update.
