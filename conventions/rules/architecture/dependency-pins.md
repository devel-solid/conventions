---
trigger:
  - Read when declaring package dependencies or pinning Node.js, pnpm or external versions.
  - Read when updating external GitHub Actions or the standalone pnpm archive used in CI.
reviewedHash: 'a343a07176d8583edc4bb9c3a6f79e3cc3231ac0cd3554ee33597a7a5218ef21'
---

# Dependency pins

Pin direct external dependencies to exact versions in the root `devDependencies`. Keep one root importer in `pnpm-lock.yaml`. Use local imports for project code. Keep engine checks, exact saves, stale dependency detection and platform-specific build settings enabled.

Pin checkout Node.js in `.nvmrc` and pnpm in the root `engines.pnpm`. Keep the supported client range in `engines.node`. For example, updating the checkout's Node.js patch pin alone leaves the supported client range unchanged. Keep tool pins and platform support stable unless the change requires an update.

Pin external GitHub Actions to full commit SHAs in workflows and composite actions. A version tag in a comment can identify the release, but a tag alone can move.

When changing `engines.pnpm`, update the CI archive's SHA-256 in the same change using the digest published for that release and platform. Verify the download before extraction. Reject a digest mismatch even if the archive filename stays the same.
