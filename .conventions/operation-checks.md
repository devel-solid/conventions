---
trigger:
  - Read when assigning a check to a skill operation or defining when its failures block continuation.
  - Read when separating input validation, authorized input repair, and index-ownership checks.
  - Read when deciding which operation may select, record, or invalidate convention review state.
---

# Operation checks

Keep product checks inside the installed skill responsible for the operation, with its declared support. The repository-local publisher invokes checks through registered package scripts. Each skill states when its checks run and how failures affect continuation. Another skill may own a distinct operation; do not expand the public CLI to host agent tasks. The repository uses the same installed product skills as clients and checks their exact derived contents against canonical package resources.

For example, convention authorship requests input validation from conventions-build, whose operation owns the deterministic validator. The authoring agent diagnoses and applies an explicitly authorized input repair; the checker itself stays read-only and must pass again before prose edits. Index ownership is checked only when planning synchronization. A handwritten AGENTS.md must not prevent input validation. Coordinate one final synchronization after all authors finish. It validates the final snapshot, checks ownership and verifies the resulting index. Respect explicit read-only requests.

Review selection, receipt recording, and invalidation belong to conventions-optimize. The other operations do not run this filter implicitly.
