---
trigger:
  - Read when implementing tooling that inspects Git repositories or publishes repository changes.
  - Read when deciding whether an operation needs native Git, authentication, or an injected Git adapter.
reviewedHash: '5e79c8ffebdb80f6307cee206a0c4a67adf91b395a37def3ce4532772cbab0fd'
---

# Git operations

Require native Git only for operations that actually inspect or publish repositories. Use existing native authentication, argument arrays, and injected adapters. Do not collect tokens, assume a hosting vendor, execute downloaded code, or add a publication service.

For example, an index generator reads versioned Markdown and needs no Git executable. A release operation inspecting the source commit uses native Git with its configured authentication. Its unit test supplies an adapter returning a candidate commit; collecting a provider token or cloning a remote repository would introduce unnecessary dependencies and side effects.
