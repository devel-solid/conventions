---
trigger:
  - Read when choosing a location for temporary reports, session files, or other disposable work.
  - Read when adding a resource dependency that could rely on a cache, local machine path, or unshipped module.
reviewedHash: 'e0f337828f0763020d0db3434e74d1ba28929fdeb672d3b1ee7d58636852c354'
---

# Temporary artifacts

- Keep temporary work in ignored locations. Versioned resources must not depend on session artifacts, cached checkouts, local machine paths, or unshipped modules.

For example, put a local package-inspection report in ignored `.tmp/`. Keep the actual skill reference in its versioned canonical resource tree. A SKILL.md that requires the report from a previous session fails this agreement even if it works on the author's machine.
