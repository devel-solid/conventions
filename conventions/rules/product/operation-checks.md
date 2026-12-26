---
trigger:
  - Read when assigning a check to a skill operation or defining when its failures block continuation.
  - Read when separating input validation, authorized input repair, and index-ownership checks.
  - Read when coordinating validation and a single final index sync after multiple authors finish.
reviewedHash: 'e44b17527e798c9ee36a204899f1cdb375cd652ae2f7865571cbf0b1949664ac'
---

# Operation checks

Each installed product skill owns its checks and support, specifies when checks run and explains which failures block progress. Use the same installed skills as clients and check their exact contents against canonical package resources.

Write and Optimize each bundle the shared input validation and index synchronization operations. Validate locally before editing. Handwritten `AGENTS.md` leaves input validation available. For example, Write can diagnose and apply an explicitly authorized input repair. Validation must pass again before prose edits.

After all authors finish authorized edits, the coordinator runs the editing skill's own synchronization once. It validates the final inputs and verifies the index. If synchronization is excluded, validate the final inputs without writing. Report pending work and recovery steps separately from completed edits.

Keep read-only requests free of writes. Reviews, proposals and receipt updates alone never trigger synchronization. For example, after several authors split a rule, only the coordinator synchronizes the final collection. Synchronizing each draft could expose an incomplete split.
