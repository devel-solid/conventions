---
trigger:
  - Read when implementing tooling that inspects Git repositories or publishes repository changes.
  - Read when deciding whether an operation needs native Git, authentication, or an injected Git adapter.
reviewedHash: 'cffe29ce041a99a14c1ceb637fdf08e3cf782d9f10e82ded0c5f2e47b248fd69'
---

# Git operations

Require native Git only for operations that actually inspect or publish repositories. Use existing native authentication, argument arrays, and injected adapters. Do not collect tokens, assume a hosting vendor, execute downloaded code, or add a publication service.

For example, an index generator reads versioned Markdown and needs no Git executable. A release operation inspecting the source commit uses native Git with its configured authentication. Its unit test supplies an adapter returning a candidate commit; collecting a provider token or cloning a remote repository would introduce unnecessary dependencies and side effects.
