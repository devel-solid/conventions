---
trigger:
  - Read when assessing the release impact of a completed contract or resource-inventory change.
  - Read when choosing the CLI package version or deciding whether to promote a beta to production.
  - Read when deciding which workspace packages need a version change.
reviewedHash: '4c1afac13ca8fba9949f7ad0efd20eb9cc4d6ae28a921ccd8bd2e3d89645ab41'
---

# Versioning

Each PR merged into `main` releases one new version of `@devel-solid/conventions` to npm. Select the CLI by package name. Keep the workspace root private and version private packages independently. Individual commits and local checks require no version change.

Choose the highest completed impact across the PR. Internal work and compatible fixes take a patch, compatible additions a minor and breaking product changes a major in production. Major zero means beta. Choose beta releases by completed impact and decide promotion to production separately. Production starts at `1.0.0`.

Documentation or tooling changes alone take a CLI patch even when a filter for affected packages skips the CLI. Adding an optional CLI flag in the same PR takes one minor release. Removing a supported flag in that PR raises the production release to major.
