---
trigger:
  - Read when changing review hash inputs, review criteria, or the policy version.
reviewedHash: '70b08a90ce2df13767274e8c9f9df0b2142a9b31d3979ef73cd24bc99d573ec3'
---

# Review fingerprint

Compute lowercase SHA-256 over UTF-8 `JSON.stringify({ policy, path, trigger, body })` in that order. Use the internal policy revision, normalized project-relative path, ordered trigger list and LF-normalized body including H1 and examples. Exclude the receipt, YAML presentation, UTF-8 BOM and package version. Advance the revision whenever criteria or the hash contract change.

Changing line endings preserves the digest. Editing a trigger, moving a convention or changing review criteria invalidates the receipt. The digest alone cannot identify the cause.
