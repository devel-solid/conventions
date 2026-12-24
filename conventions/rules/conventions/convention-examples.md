---
trigger:
  - Read when assessing whether a convention needs examples or whether its existing examples are sufficient.
  - Read when writing or reviewing examples that teach a convention's decision, boundaries, or exceptions.
  - Read when deciding whether an example adds useful evidence or merely repeats a rule.
  - Read when replacing project-specific incidents and identifiers with generic teaching situations.
reviewedHash: '5c8cd74125b0eaf1baf33f5851fff863107e488d65fa22826135af5e843933f1'
---

# Convention examples

Use examples wherever readers could plausibly misapply an agreement, especially at responsibility boundaries or when handling exceptions, precedence, transformations and technical subtleties. Show the situation, the correct choice, a plausible mistake and why it matters.

Base rules and exceptions on established project agreements. Choose a hypothetical situation that exposes the specific ambiguity. Replace incident details and project identifiers with enough generic facts to decide the case. Preserve the policy and any literals that define it, such as option spellings.

- Suppose internal consumers must adopt the current contract and preserve stored data. When a producer changes a value's representation, update consumers and migrate existing values without loss. A fallback would keep the retired contract alive. The original endpoint and field names add nothing to that decision.
- “Keep fixtures independent” leaves shallow copies ambiguous. Create two parcels with empty checkpoint arrays. Append a checkpoint to one and verify the other stays empty. Copying only the outer object shares the array, a defect that cleanup after the test cannot fix.
- “Use safe archive paths” leaves containment unclear. Under `/bundle`, `images/../index.txt` resolves inside the root. A prefix check would also accept `../bundle-old/index.txt` because `/bundle-old/index.txt` starts with `/bundle` even though it escapes the root.

A literal choice like lowercase `.snap` can stand alone. Keep every example that clarifies a distinct decision, including complete before/after files for structural changes where useful. Avoid quotas, forced variety, mandatory sections and minimum lengths.
