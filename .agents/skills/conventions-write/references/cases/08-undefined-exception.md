# Undefined exception

This team exempts generated reports only when the export service can verify their signature. The first draft leaves reviewers guessing whether a filename is enough. Keep the verification condition beside the limit so a reviewer can decide from one file.

## Before `file-size-limit.md`

```markdown inadequate/file-size-limit.md
---
trigger:
  - Read when checking the size of a file submitted for review.
  - Read when deciding whether a generated report qualifies for an exemption.
---

# File size limit

Keep files at or below 5 MiB. Allow larger generated reports when appropriate.
```

## After `file-size-limit.md`

```markdown corrected/file-size-limit.md
---
trigger:
  - Read when checking the size of a file submitted for review.
  - Read when deciding whether a generated report qualifies for an exemption.
---

# File size limit

Accept files up to and including 5 MiB. For a larger file, accept only a generated report whose signature the export service verifies.

Two 8 MiB reports arrive for review. The service verifies the first report's signature, so accept it. The second has the same filename but a reviewer edited one row after signing. Verification fails, so reject it. The name alone cannot establish that the reviewed bytes came from the service.
```
