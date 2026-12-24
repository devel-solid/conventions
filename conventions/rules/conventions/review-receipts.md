---
trigger:
  - Read when deciding which operation may select, record or invalidate convention reviews.
  - Read when selecting conventions for refactoring review or deciding whether a receipt permits skipping one.
  - Read when changing review hash inputs, review criteria, or the policy version.
  - Read before recording a completed review or handling stale content and policy expectations.
  - Read when reopening a reviewed convention or invalidating a receipt for an unresolved review.
reviewedHash: '1710217ed12b6c305723802e8fbaa62899e58e348dd8dc00720f2701ebd9998c'
---

# Review receipts

Only `conventions-optimize` selects conventions for review, records receipts or invalidates them. Selection returns each valid convention's path and current `hash`. Use that value as `expectedHash` for the same path. A matching optional `reviewedHash` permits skipping standalone review. Missing or stale receipts mean review is pending. Invalid input never permits a skip.

Compute lowercase SHA-256 over UTF-8 `JSON.stringify({ policy, path, trigger, body })` in that order. Use the internal policy revision, normalized project-relative path, ordered trigger list and LF-normalized body including H1 and examples. Exclude the receipt, YAML presentation, UTF-8 BOM and package version. Advance the revision whenever criteria or the hash contract change.

Changing line endings preserves the digest. Editing a trigger, moving a convention or changing review criteria invalidates the receipt. The digest alone cannot identify the cause.

To record or invalidate, supply a nonempty JSON array of `path` and `expectedHash` pairs on stdin, even for one item. Preflight the entire batch for valid, unique, safe and current targets. Preview without writes when requested. Apply in deterministic order, recheck original bytes before each replacement and preserve unrelated bytes. Report completed and pending effects on failure.

Record only completed reviews of the exact surviving version under the selected criteria. An unchanged agreement qualifies after review, including a final user decision to retain it. A receipt never certifies correctness. Selection, opening, parsing, interrupted reviews, pending structural proposals and unresolved policy conflicts never qualify. A stale expected hash blocks recording. Review changed content or policy before updating the expectation.

After an approved split, review and record each surviving target at its own path with its current content. Never record the retired source or copy its receipt. Recording a pending split could hide unfinished work on the next run.

Keep skipped conventions available as context. A new Token logging candidate may duplicate a reviewed Diagnostic credentials agreement. Compare their bodies because a receipt cannot rule out new overlap.

If new context reopens a convention with a matching receipt and review remains unresolved, remove `reviewedHash`. Bind invalidation to the selected digest and preserve the agreement and unrelated metadata. Reject changed or unsafe targets. Repeating a matching invalidation with the field absent does nothing. The next selection must include the convention as pending.

Suppose Job retries has a current receipt and requires three attempts. A new Worker retries rule requires two for the same jobs. Until the user resolves the conflict, leave both rules intact, invalidate Job retries and leave Worker retries unrecorded. Without invalidation, the next review could skip Job retries.

An ordinary review request authorizes metadata-only recording of completed reviews and necessary invalidations without further approval. Explicit read-only instructions forbid both writes. Report findings and distinguish unrecorded candidates from reopened files whose receipts still permit skipping. Never claim an unwritten invalidation succeeded. Authorship, installation, index generation and ordinary validation never automatically select, record or invalidate reviews.
