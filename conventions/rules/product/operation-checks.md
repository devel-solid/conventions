---
trigger:
  - Read when assigning a check to a skill operation or defining when its failures block continuation.
  - Read when separating input validation, authorized input repair, and index-ownership checks.
  - Read when coordinating validation and a single final index sync after multiple authors finish.
reviewedHash: 'ac69ffef12c09a7101c99754960078c0ffc9a046cfbb8546d86fb3dad766cee2'
---

# Operation checks

Each installed product skill owns its checks and support, specifies when checks run and explains which failures block progress. Use the same installed skills as clients and check their exact contents against canonical package resources.

Build, Write and Optimize each bundle the same read-only input validation from the shared library. Each skill runs locally even when its siblings are missing. Handwritten `AGENTS.md` leaves input validation available. For example, Write can diagnose and apply an explicitly authorized input repair. Validation must pass again before prose edits.

Respect read-only requests. After all authors finish, coordinate one final sync through conventions-build. Build owns standalone validation and synchronization. Confirm the final inputs and index through that operation. If unavailable, report pending synchronization and recovery steps.
