---
trigger:
  - Read when selecting conventions for refactoring review or deciding whether a receipt permits skipping one.
  - Read when changing review hash inputs, review criteria, or the policy version.
  - Read before recording a completed review or handling stale content and policy expectations.
  - Read when reopening a reviewed convention or invalidating a receipt for an unresolved review.
---

# Review receipts

Refactoring review uses an optional `reviewedHash` to avoid repeating a completed review of the same convention under the same criteria. Only the refactoring skill runs selection. It reads each valid convention and returns its path and expected digest. A matching receipt permits skipping a standalone review. Missing or mismatched receipts make the convention pending. Invalid input never justifies a skip.

Hash the UTF-8 JSON representation of the internal policy revision, normalized project-relative path, ordered trigger list and LF-normalized body including H1 and examples, in that order. Use lowercase SHA-256. Exclude the receipt, YAML presentation, UTF-8 BOM and package version. Advance the policy revision when the criteria or hash contract change.

For example, changing line endings preserves the digest. Changing a trigger, moving a convention or adopting new review criteria makes an earlier receipt stale. The digest alone cannot distinguish these causes.

For either recording or invalidation, provide a nonempty JSON array of `path` and `expectedHash` pairs on standard input. A single item uses the same contract. Preflight the whole batch for valid, unique, safe and current targets. Preview without writes when requested. Apply changes in deterministic order, rechecking original bytes before each replacement and preserving all unrelated bytes. Report completed and pending effects on failure.

Record only an actually completed review of the exact surviving version under the exact selected criteria. An unchanged convention may receive a receipt; selection, opening, parsing, interrupted review, a pending structural proposal, or an unresolved policy conflict does not justify one. A final user decision to retain the current agreement may complete review, but the receipt is not a certificate of correctness. A stale expected hash, including a change of policy, blocks recording until the changed content or criteria are reviewed. Do not replace the expectation blindly after a conflict.

For an approved split, the retired source receives no receipt. Each final retained target is reviewed and recorded for its own path and current content. Do not copy the source receipt or mark a still-pending split as complete: doing so could suppress the unfinished decision on the next invocation.

Skipped conventions remain available as context. A new Token logging candidate can duplicate a previously reviewed Diagnostic credentials agreement. Compare relevant bodies instead of treating the cached receipt as proof that no new overlap exists.

When new context reopens a convention with a matching receipt and its review remains unresolved, invalidate that receipt by removing `reviewedHash`. Merely refraining from recording cannot clear an existing receipt. Bind invalidation to the selected digest, preserve the agreement and unrelated metadata, and reject changed or unsafe targets. Repeating a matching invalidation with the field already absent is a no-op. The next selection must include that convention as pending.

For example, Job retries has a current receipt and requires three attempts. A new Worker retries convention requires two for the same jobs. If the decision remains open, invalidate the earlier Job retries receipt as well as leaving the new convention unrecorded; otherwise the earlier file would still be mechanically skipped. No content rule changes until the user resolves the conflict.

An ordinary review request permits its completed metadata-only recording and necessary invalidation of a reopened receipt without repeated approval. Explicit instructions to write no files prohibit both writes. Report findings and distinguish an unrecorded candidate from a reopened file whose old receipt remains and can still be skipped; do not claim invalidation was persisted. Authorship, installation, index generation, and ordinary validation never auto-select, stamp, or invalidate reviews.
