---
trigger:
  - Read when assessing the release impact of a completed contract or resource-inventory change.
  - Read when choosing the CLI package version or deciding whether to promote a beta to production.
reviewedHash: 'c59d634d60fbe0a51c2b9cd8c2d6980433e455692ef574c742251804247bcf6d'
---

# Versioning

Each PR merged into `main` releases one new version of `@devel-solid/conventions` to npm. Version the root package once for the complete PR. Individual commits and local checks require no version change.

Choose the highest completed impact across the PR. Internal work and compatible fixes take a patch, compatible additions a minor and breaking product changes a major in production. Major zero means beta. Choose beta releases by completed impact and decide promotion to production separately. Production starts at `1.0.0`.

Changes to documentation or internal automation alone take a CLI patch. Adding an optional CLI flag in the same PR takes one minor release. Removing a supported flag in that PR raises the production release to major.
