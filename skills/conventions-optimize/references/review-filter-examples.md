# Review filter examples

These fictional cases teach review selection and completion. They are not conventions to install. The complete worked example uses project-relative path `.conventions/fixture-independence.md` and exactly the displayed document with one final LF after the last sentence. Its displayed digest was computed for those inputs. Actual recording always uses the hash returned for the exact final path and content by `select`; a teaching example's receipt must not be copied to other content or locations.

## First review: absent metadata is pending

Before, the fictional `fixture-independence.md` contains:

```markdown
---
trigger:
  - Read when creating or changing reusable fixture factories.
  - Read when diagnosing shared mutable state between fixture results.
---

# Fixture independence

Each factory call returns fresh mutable objects, including nested collections.
Adding a checkpoint to the first of two parcels leaves the second parcel's
checkpoints empty. Reusing one array fails this agreement even if cleanup clears
it after each test.
```

It is a valid convention with no recorded review. `select` includes it in `candidates` with its current `hash`; merely returning that hash does not change the file. The agent reads it, compares relevant neighboring agreements, and concludes that its responsibility and examples need no change.

After that completed review, `record` writes only the receipt. The complete after-document is:

```markdown
---
trigger:
  - Read when creating or changing reusable fixture factories.
  - Read when diagnosing shared mutable state between fixture results.
reviewedHash: '6bbc0d581ca35589643eefb6d388503c26d493ee2367f9a0a6c7f2084b828828'
---

# Fixture independence

Each factory call returns fresh mutable objects, including nested collections.
Adding a checkpoint to the first of two parcels leaves the second parcel's
checkpoints empty. Reusing one array fails this agreement even if cleanup clears
it after each test.
```

The fingerprint excludes the receipt itself. A matching receipt moves this file to `skipped`. Missing or stale receipts leave it pending. An invalid digest blocks recording.

## Changes invalidate the receipt

Assume a real receipt matches the current path, trigger, and body under policy `'2'`.

| Subsequent change                                             | Selection result | Why                                                     |
| ------------------------------------------------------------- | ---------------- | ------------------------------------------------------- |
| Add a new exception to the body                               | Candidate        | The reviewed agreement changed.                         |
| Narrow the trigger or change the H1                           | Candidate        | Discovery or identity changed.                          |
| Replace or edit an example                                    | Candidate        | The evidence supporting the decision changed.           |
| Copy the same file to another project-relative path           | Candidate        | The receipt is bound to the original path.              |
| Reformat only YAML quoting without changing its parsed values | Skipped          | Presentation is not the agreement.                      |
| Convert LF to CRLF or add/remove a UTF-8 BOM                  | Skipped          | The hash normalizes those representations.              |
| Convert line endings to bare CR without changing the text     | Skipped          | CR-only representation is normalized too.               |
| Rewrite only the receipt with the same value                  | Skipped          | The receipt is excluded from the hash.                  |
| Rebuild npm package assets with unchanged review criteria     | Skipped          | Package provenance is not the review policy version.    |
| Change the current review policy to `'3'`                     | Candidate        | The previous review did not cover the current criteria. |

Body whitespace is still content: reformatting Markdown can change the hash. Do not refresh a receipt merely to silence that difference. Review the final body, then record its current hash.

## Recording after an approved change

Before, a selected convention mixes fixture independence with fixed clocks. The agent proposes complete replacements and waits for approval before changing their content or organization. The source remains pending while that proposal is unresolved; recording it now would make the next invocation ignore unfinished work.

After approval, the agent writes and verifies `fixture-independence.md` and `fixed-test-clocks.md`, repairs the discovery entries, and removes the retired source. It runs `select` again, reviews each exact final replacement, and submits both path/hash pairs in one array on standard input. Set each `expectedHash` to the hash from selection for that exact path. A request with two reviewed targets has this shape (replace the illustrative hashes).

```json
[
  {
    "path": ".conventions/fixture-independence.md",
    "expectedHash": "<first-selected-hash>"
  },
  {
    "path": ".conventions/fixed-test-clocks.md",
    "expectedHash": "<second-selected-hash>"
  }
]
```

A stale path, content or policy blocks the entire request before writes. Review the changed inputs before selecting again. Do not substitute fresh expectations blindly. A late failure reports completed and pending effects. Recheck actual files before retrying.

## An incomplete review must stay pending

The agent opens a candidate, then is interrupted before checking its exceptions. It does not call `record`. Opening, selecting, parsing, or passing structural validation proves no completed semantic review.

Likewise, a contradiction between two versus three retries remains unresolved while the user decides which agreement controls. Keep the affected conventions pending. If the user explicitly resolves the issue by retaining an existing agreement, its review can then be completed and recorded; report that decision rather than claiming the receipt proves the convention is objectively correct.

Recording is metadata-only, but can still suppress future review. That is why it follows actual completion, including when the decision is to keep the convention unchanged.

## A skipped convention can still be relevant

An existing `Token logging` convention has a current receipt. A newly added `Diagnostic credentials` candidate repeats its rule. If the agent reads only candidate bodies and ignores the collection inventory, it can miss the duplicate.

Keep the full title/trigger inventory available, read the skipped token convention as relevant context, and propose a consolidation if appropriate. A receipt certifies only that a particular path/content was reviewed under particular criteria; it does not prove compatibility with every future addition. If the comparison reopens the earlier decision, substantively review that convention too.

## Reopen an existing receipt explicitly

This worked example uses project-relative path `.conventions/job-retries.md` and one final LF. Before, the convention has a valid current receipt:

```markdown
---
trigger:
  - Read when defining retry limits.
reviewedHash: 'ed3fdf303d08b6aa4e5d7c72ca55c25a0442c1c7796fee21b88e0d433a25b2f8'
---

# Job retries

Retry transient failures up to three total attempts.
```

A new `worker-retries.md` is pending:

```markdown
---
trigger:
  - Read when defining worker retry limits.
---

# Worker retries

Retry the same jobs up to two total attempts.
```

The first selection returns Job retries in `skipped` and Worker retries in `candidates`. The agent compares them and discovers a conflict that requires a user decision. Merely avoiding `record` leaves the already valid Job retries receipt untouched; the next selection would still skip that file.

Pass one item for Job retries to `invalidate`, using its exact path and `skipped[].hash`. Do not include Worker retries because it has no current receipt.

After invalidation, the complete Job retries document is:

```markdown
---
trigger:
  - Read when defining retry limits.
---

# Job retries

Retry transient failures up to three total attempts.
```

The rule is unchanged, the receipt is gone, and the next selection includes both conventions as candidates. Invalidation does not decide between two and three attempts. The usual review request permits this metadata-only invalidation without an extra per-file approval. If the user forbids writes, use only a dry run and report that the old receipt remains; do not claim the file was made persistently pending.

Invalidation rejects stale content or criteria and unsafe targets just like recording. If the field is already absent, a repeated invalidation with matching expectations is a no-op. It cannot authorize the next record: after resolution, review the exact final content under the current criteria before recording a completed review again.

## Read-only work and policy changes

An explicit no-write request prevents both receipt operations. Use selection and optionally a batch preview. Report unresolved findings and any current receipt left in place.

The policy revision is internal to Optimize. Advance it when review criteria or the fingerprint contract change. This makes prior hashes stale even with unchanged convention bytes. Changing only the npm version leaves the fingerprint unchanged. Preserve BOM and line endings during all receipt changes.
