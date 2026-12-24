---
trigger:
  - Read when changing the health assessment shared by install and doctor.
  - Read when classifying project health findings or setting command exit codes.
reviewedHash: '12712fc995c28872d81de7dfbe47ad0f93703f438daddffc99b1f0c7a0796ce8'
---

# Project health

For example, doctor can verify a default's identifier, structure and index entry. Determining whether a translation preserves all the original obligations requires semantic review. A wording difference alone never justifies a warning or replacement.

Use the same health assessment for install and doctor. Check managed skill identities, versions and required support, valid conventions, unique default identifiers, root index ownership and freshness, and exact product skill registrations in `skills-lock.json`. Preserve unrelated registrations. Report actionable findings even when no files change.

Doctor returns the highest applicable status. Healthy projects return 0. Missing defaults, outdated skills, absent, stale or protected indexes and product lockfile registrations yield warnings (1). Missing or incomplete skills, invalid inputs and conflicts yield errors (2). Operational failures take precedence (3). For repairs assess the remaining findings. Both commands reject invalid usage and blocking ownership conflicts with 2.

For example, after refreshing skills in a project with an invalid convention, install exits 0 and reports the input error. Doctor exits 2. An I/O failure during the final assessment makes either command exit 3 even if all planned writes completed.
