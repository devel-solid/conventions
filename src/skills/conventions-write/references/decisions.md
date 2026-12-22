# Writing and review decisions

## Delegate independent authorship

When subagents are available and permitted, use them for a substantial batch of independent conventions or an independent semantic review whose ambiguity warrants another reader. Handle a small local edit directly. Complete the input check before delegation. Give each worker this skill, exact target paths, verified agreements and exceptions, relevant project context, and any approved refactoring contents and preservation mapping. Assign disjoint write targets; review-only workers return findings without edits. Workers report changed files, unresolved choices, and actual checks without expanding into neighboring responsibilities, receipt management, or index synchronization.

The main agent reviews the combined text for consistency, contradictions, and useful examples, then runs the final checker and completes index synchronization after all writers finish, as described below. For example, fixture independence and fixed test clocks can be drafted separately once their boundaries are settled; competing edits to the same alias rule and exception should stay with one writer.

## Write applicable agreements

Identify the recurring situation and the choice that makes work consistent. State when the agreement applies, what to do, and any boundaries or exceptions needed to distinguish compliant work from plausible alternatives. Replace vague advice with criteria a reader can apply to the actual task. Use the request and verified project facts; surface material unresolved choices instead of inventing agreements, technologies, or exceptions merely to make the text concrete.

Give each convention one responsibility: a recurring decision with identifiable conditions of application. Choose a title and trigger that name that decision. Keep its rule, rationale, qualifying conditions, exceptions, and decision examples together. A shared technology or broad subject does not make independent decisions one responsibility.

For example, this proposed draft mixes independent agreements:

```text
Testing: factories return fresh nested state; elapsed-time tests supply a clock.
```

Write separate `Fixture independence` and `Fixed test clocks` conventions: fixing a mutation leak can require the first without the second. Two headings in a single `Testing` file would preserve the discovery problem. Conversely, canonical option spelling and the exception retaining an old spelling for supported callers belong together: both decide whether an alias may exist. See case 09 for complete split files and case 08 for a rule whose exception must remain attached.

During ordinary authorship, keep the requested convention focused and propose destinations for independent material. Discover conventions-optimize by identity when an existing collection needs a structural plan; do not silently rename, split, consolidate, or delete neighboring conventions during a local wording edit. An already approved concrete reorganization supplies the target scope for this skill.

Start from the concrete difficulty in applying the agreement: what question or decision remains ambiguous? Choose an example that resolves it, then choose how to present that information. Input and output can clarify a transformation, annotated code can explain an abstraction, an explained scenario can delimit an exception, and a table can compare alternatives or conditions. These are possible uses, not a mapping from subjects to required formats. Explain the relevant difference in positive and negative examples rather than leaving the reader to infer the rule from code. Keep examples consistent with the established agreement and limited to the detail needed to understand it.

Ground the rule and its exceptions in verified project agreements; teach them with hypothetical, generic situations. Concrete means enough detail to decide between plausible outcomes, not a reproduction of the project's implementation or the incident that prompted the convention. Avoid carrying project-specific field, endpoint, table, class, or file names into examples. Retain an exact technical literal when that literal is itself the agreed choice, such as an extension or option spelling. Choose each example for the decision it clarifies rather than reusing a fixed topic or stock scenario. Read the writing-problem index's guidance on generic situations when separating a project agreement from its motivating incident.

Teach the decision with concrete examples wherever the reader could plausibly choose incorrectly. For responsibility boundaries, exceptions, precedence, transformations, and non-obvious technical rules, include the relevant input or situation, the compliant outcome, a plausible inadequate alternative, and why the difference matters. Use complete before/after documents when a structural change is the point. Do not call an unexplained snippet or a restatement of the rule an example.

For example, "do not share fixture state" alone leaves shallow copies ambiguous. Show two factory results, mutate a nested array in the first, and show that the second remains empty; explain why copying only the outer object fails. This teaches the implementation boundary without prescribing a fixture library.

A literal choice such as the lowercase `.snap` extension can stay short when no decision ambiguity remains. Concision is not a reason to omit a useful example. Choose the presentation for the information: repeated before/after examples are welcome when each teaches a real distinction. Do not impose variety, quotas, minimum length, or a fixed outline, and do not expand conventions into generic tutorials or parallel code documentation.

## Review and validate

Review the prose semantically: does it describe a recurring agreement, use clear and precise language, give applicable criteria, and fit the actual subject and authorized scope? Check for contradictions and unsupported choices. Apply the document to a plausible task and a competing interpretation: can the reader distinguish the compliant outcome using the document alone? Saying that a technical rule is already clear does not demonstrate that it can be applied. For each added example, can the reader now make a decision that was ambiguous before? Does it add context rather than repeat the rule in other words? Does its presentation make the information easier to understand, or merely rearrange it? Revise or remove additions without an informative gain; check the accuracy of their details and keep the explanation proportional. In a batch, review those reasons across the files: repeated form alone is not a defect, and varied form alone is not evidence of quality. Keep rules that are already clear concise; enrich rules whose application remains ambiguous.

For responsibility, apply the convention to a task needing its main agreement and another needing only a suspected secondary agreement. Split independent decisions within the approved scope; retain conditions necessary to interpret the same rule. Check that examples distinguish actual alternatives and do not introduce unverified policies. Report unresolved contradictions instead of deciding them through wording changes.

Check that each example stands on its stated hypothetical situation without knowledge of the project's current implementation or incident history. Replace incidental project identifiers and details with a generic situation that still teaches the same decision. Preserve exact literals that define the agreement; generalizing the example must not weaken or change the rule.
