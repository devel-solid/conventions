---
trigger:
  - Read when changing workflow job or step names or checking evidence from past publication attempts.
reviewedHash: '4f946efadd257ce3a5fa417304b866b3cd4293a7087f8238f939efbfb8a53195'
---

# Publication workflow evidence

Treat workflow labels as evidence for recovery. Share the names as primitive constants and test them against the actual workflow YAML. Require one matching job for each of PR validation, planning and publication in its workflow. Within the publication job, require one matching step each for download, tag preparation, upload, rejection and verification.

Preserve historical names when interpreting past attempts. For example, renaming `Upload if authorized` while leaving the command intact can hide a previous upload. Reject missing, renamed or duplicate evidence and block another upload while the outcome remains ambiguous.
