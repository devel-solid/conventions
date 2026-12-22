---
trigger:
  - Read when assessing the release impact of a completed contract or resource-inventory change.
  - Read when choosing the CLI package version or deciding whether to promote a beta to production.
  - Read when preparing release identities and preserving existing published versions, tags, and history.
---

# Versioning

- A package with major version zero is beta. Production versions begin at `1.0.0`.

- Choose beta releases by completed impact while keeping production promotion a separate release decision.

- Every PR merged into `main` releases one new version of the root CLI package to npm. Before advancing, verify that the current base matches the latest published version, annotated tag and package integrity. Recover an incomplete release with its original version and archive.

- Choose the highest impact across the PR. Internal work and compatible fixes receive a patch, compatible product additions receive a minor and breaking product changes receive a major in production. Local checks and individual commits require no version change.

- Preserve immutable published package versions, tags, and history. Beta status does not permit overwriting an existing release or deleting authored inputs. Choose unused release identities from actual current state. Bind annotated `conventions-v<version>` tags to the integrated commit, archive integrity, PR revisions, validation attempt and artifact identity. Confirm the published bytes before updating the global CLI. Preserve a current or newer installation. A local update failure leaves the verified release intact.

For example, a documentation update alone takes a patch. Delivering it together with a new optional CLI flag takes one minor release. If the same PR also removes a supported flag, the removal determines the major release even if the other commits are internal.
