# Vague advice

A reviewer calls a rename important. Does that make it required? This team bases labels on evidence of compliance. Holding the rename constant while varying what the reviewer knows exposes the difference between a violation, missing information and a preference.

## Before `review-comment-labels.md`

```markdown inadequate/review-comment-labels.md
---
trigger:
  - Read when labeling or revising a code review comment.
  - Read when interpreting required, question, or suggestion labels on received review feedback.
---

# Review comment labels

Prefix review comments with `required`, `question`, or `suggestion` so the author can understand their importance and respond appropriately.

Use `required` for important changes that should be addressed before the work is ready. Use `question` when something is unclear and needs discussion. Use `suggestion` for useful improvements that could make the change better.

Keep comments specific and constructive. Explain the concern and provide enough context for the author to act on it. Apply the labels consistently throughout the review so minor feedback does not distract from the main issues.
```

## After `review-comment-labels.md`

```markdown corrected/review-comment-labels.md
---
trigger:
  - Read when labeling or revising a code review comment.
  - Read when interpreting required, question, or suggestion labels on received review feedback.
---

# Review comment labels

Prefix each code review comment according to what is known about compliance:

| Label        | Use when                                                                    |
| ------------ | --------------------------------------------------------------------------- |
| `required`   | The change violates an established agreement or acceptance criterion.       |
| `question`   | Information is missing to determine whether the change complies.            |
| `suggestion` | You propose an optional alternative; no established requirement demands it. |

A `required` comment names the applicable agreement or criterion and the behavior that conflicts with it. Personal preference alone does not make a change required.

For a proposed variable rename:

- **`required`:** “The agreed vocabulary calls this value `batchId`; `groupId` identifies a different concept. Rename it to `batchId`.”
- **`question`:** “Is `groupId` the agreed name for this identifier? I cannot tell whether it represents a batch or a group.”
- **`suggestion`:** “Consider `batchId` to make the local name more descriptive. I found no naming agreement that requires the change.”

The first comment supplies a compliance reason. The last remains optional even if the reviewer strongly prefers it.
```
