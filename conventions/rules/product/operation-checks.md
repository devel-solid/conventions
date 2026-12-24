---
trigger:
  - Read when assigning a check to a skill operation or defining when its failures block continuation.
  - Read when classifying project health findings or setting command exit codes.
  - Read when separating input validation, authorized input repair, and index-ownership checks.
  - Read when deciding which operation may select, record, or invalidate convention review state.
reviewedHash: 'ac69ffef12c09a7101c99754960078c0ffc9a046cfbb8546d86fb3dad766cee2'
---

# Operation checks

Each installed product skill owns its checks and support, specifies when checks run and explains which failures block progress. Keep agent tasks out of the public CLI. Use the same installed skills as clients and check their exact contents against canonical package resources.

Write and Optimize each bundle Build's read-only input validator. Handwritten AGENTS.md leaves input validation available. For example, Write can diagnose and apply an explicitly authorized input repair. Validation must pass again before prose edits.

Respect read-only requests. After all authors finish, coordinate one final sync through conventions-build. It validates the final inputs, checks index ownership and verifies the resulting index. If unavailable, report pending synchronization and recovery steps.

Use the same health assessment for install and doctor. Check managed skill identities and versions, valid conventions, unique default identifiers, root index ownership and freshness, and exact product skill registrations in `skills-lock.json`. Preserve unrelated registrations. Report actionable findings even when no files change.

Doctor returns the highest applicable status. Healthy projects return 0. Missing defaults, outdated skills, absent, stale or protected indexes and product lockfile registrations yield warnings (1). Missing skills, invalid inputs and conflicts yield errors (2). Operational failures take precedence (3). For repairs assess the remaining findings. Both commands reject invalid usage and blocking ownership conflicts with 2.

For example, after refreshing skills in a project with an invalid convention, install exits 0 and reports the input error. Doctor exits 2. An I/O failure during the final assessment makes either command exit 3 even if all planned writes completed.

Only conventions-optimize selects reviews, records receipts or invalidates them.
