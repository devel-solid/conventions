---
trigger:
  - Read when defining the public package identity or selecting CLI assembly dependencies.
  - Read when deciding which package and resources clients install.
reviewedHash: '2e17e747bd6ff8c6c321de964b4a75b4d0e5b5c9f6ba19d774a6c8da7d8af454'
---

# Published package

Publish only `@devel-solid/conventions` with the `conventions` binary. Keep skills, default conventions, utils and tooling private. Bundle product dependencies during assembly. Exclude checkout sources, installed copies, tests and repository tooling from the archive.

For example, a private library used during CLI assembly belongs in the CLI's development dependencies. Listing it as a runtime dependency would require clients to retrieve an unpublished package.
