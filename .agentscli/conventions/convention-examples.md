---
trigger:
  - Read when assessing whether a convention needs examples or whether its existing examples are sufficient.
  - Read when writing or reviewing examples that teach a convention's decision, boundaries, or exceptions.
  - Read when deciding whether an example adds useful evidence or merely repeats a rule.
  - Read when replacing project-specific incidents and identifiers with generic teaching situations.
reviewedHash: 'de5161ef20cf66031eec6d3ae36f92bcf6804d15112594c512fde1507fe9bcb7'
reviewPolicyVersion: '1'
---

# Convention examples

Use concrete examples to teach choices a reader could plausibly get wrong, especially responsibility boundaries, exceptions, precedence, transformations, and non-obvious technical rules. Show the situation or input, the compliant outcome, a plausible inadequate alternative, and why the difference matters. Complete before/after files are appropriate when the change is structural. Ground the rule and its exceptions in established project agreements; teach them through hypothetical, generic situations with enough stated facts to apply the same decision. Examples must not invent project policies.

Concrete examples need observable choices, not the project's current field, endpoint, table, class, or file names or a retelling of the motivating incident. Choose the situation for the ambiguity it resolves rather than reusing a fixed subject. Keep exact technical literals when they define the agreement itself, such as an extension or option spelling. Review examples for dependence on project implementation details and generalize incidental details without changing the rule.

For example, an agreement may require internal consumers to adopt the current contract while preserving stored data. Replaying a particular endpoint change with its real fields ties the example to that implementation. Instead, describe a producer changing a value's representation, consumers adopting that representation, and existing values being migrated without loss. Explain why retaining a fallback for the old representation violates the agreement while preserving data does not. The situation teaches the same boundary without depending on the original incident.

Before: "Use independent fixtures. For example, keep fixtures independent." The example repeats the aspiration and leaves shallow copies ambiguous. After: create two parcels with empty nested checkpoint arrays, append a checkpoint to the first, and observe that the second remains empty. Explain that copying only the outer object leaves the array shared, and cleanup after the test cannot make the factory results independent.

Before: "Use safe archive paths." After: with `/bundle` as the root, `images/../index.txt` resolves inside it, while `../bundle-old/index.txt` escapes despite a shared textual prefix. The examples expose the containment decision.

A simple literal choice such as lowercase `.snap` can remain short when no ambiguity remains. Concision must not excuse omitting evidence that teaches a real distinction. Choose the useful form without quotas, forced variety, mandatory sections, or a minimum length; several before/after examples are justified when they teach different decisions.
