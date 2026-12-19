# Writing examples

This library contains 16 before/after case studies with complete convention files. A correction may produce multiple conventions when the draft mixes independent decisions; read every resulting file linked by that case. The agreements are fictional teaching contexts, not conventions policies, client defaults, templates, or resources to install as project conventions. Each case establishes its hypothetical agreements in the analysis; missing evidence in a real project must be resolved from the request and verified facts, not invented from these examples.

## Find a writing problem

Choose cases by the reader's unresolved decision, then read the analysis, complete original, and all resulting convention files. A case can help with a different subject; transfer the concept without copying its technology, names, agreements, or document structure. Read additional cases when they address another difficulty in the draft; there is no requirement to reproduce the library in a batch.

| Case                                                | Writing problem                               | Question the case resolves                                                      |
| --------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| [01](cases/01-vagueness/analysis.md)                | Vague advice                                  | What observable choice replaces an aspiration?                                  |
| [02](cases/02-missing-context/analysis.md)          | Missing context                               | Where does this agreement apply, and why does that boundary matter?             |
| [03](cases/03-redundant-example/analysis.md)        | Example repeats the rule                      | Can the example distinguish plausible competing outcomes?                       |
| [04](cases/04-excessive-prose/analysis.md)          | Excessive prose                               | Can the reader find the controlling decision without reconstructing an essay?   |
| [05](cases/05-unhelpful-table/analysis.md)          | Unhelpful table                               | Does splitting information into rows hide the thing being explained?            |
| [06](cases/06-opaque-snippet/analysis.md)           | Opaque snippet                                | What behavior does the helper call leave invisible?                             |
| [07](cases/07-unshown-transformation/analysis.md)   | Unshown transformation                        | What changes in the actual representation, and what is preserved?               |
| [08](cases/08-undefined-exception/analysis.md)      | Undefined exception                           | Which fact makes the exception applicable?                                      |
| [09](cases/09-mixed-decisions/analysis.md)          | Mixed decisions                               | Which choices have different conditions and need separate treatment?            |
| [10](cases/10-implementation-inventory/analysis.md) | Implementation inventory                      | What agreement guides the next change after today's code moves?                 |
| [11](cases/11-product-requirement/analysis.md)      | Product requirement disguised as a convention | What established recurring agreement remains after the feature rule is removed? |
| [12](cases/12-displaced-procedure/analysis.md)      | Displaced procedure                           | Which agreement remains useful without an operational runbook?                  |
| [13](cases/13-abstract-technical-rule/analysis.md)  | Abstract technical rule                       | Can the reader apply the boundary rather than repeat its name?                  |
| [14](cases/14-unnecessary-detail/analysis.md)       | Unnecessary detail                            | When does a short decision already supply enough information?                   |
| [15](cases/15-conflicting-rules/analysis.md)        | Conflicting rules                             | Which agreement controls when two conditions coincide?                          |
| [16](cases/16-imprecise-trigger/analysis.md)        | Imprecise trigger                             | Will the right task discover the convention at the right time?                  |

## Use the information gained

Start with a concrete doubt, choose an example that answers it, then choose a presentation that exposes the answer. Apply the draft to a plausible task: can the reader distinguish compliant work from a reasonable alternative using the document alone? An author's claim that a technical rule is already clear does not demonstrate that application.

Read each trigger against the whole hypothetical agreement. For example, queue ownership in case 04 controls assigning an owner, keeping status current, and completing a handoff. A trigger that mentions only taking ownership would miss a status-only update. Give those distinct entry points their own items. In case 14, the single decision is the literal extension for text snapshots, so one precise item is enough. The number of items follows the agreement's reading conditions; converting an old sentence into a one-item list does not demonstrate that review. In inadequate examples, retain the deliberate defect explained by the analysis, including the overly broad trigger in case 16.

### Choose generic situations

The project's verified agreements determine the rule, its scope, and its exceptions. Examples use hypothetical situations to teach that rule without reproducing project-specific identifiers, implementation inventories, or incident history. Establish the hypothetical facts needed to apply the real agreement; do not invent a new project policy to make an example work. Choose a situation that exposes the draft's particular ambiguity rather than making every convention reuse one subject.

For example, suppose a prototype's established agreement requires internal consumers to move together to the current contract, while preserving stored data. Retelling a recent endpoint change with its real route, database table, and field names ties the convention to that implementation. A generic situation can instead describe an internal producer changing a value's representation: update its consumers to the current representation and migrate existing values without losing them. Keeping a fallback for the retired representation is the inadequate alternative because it preserves an old contract that the agreement excludes. This teaches the distinction between preserving data and preserving compatibility without requiring knowledge of the motivating incident.

Generalization preserves the decision's substance. If the agreement chooses the literal `.snap` extension, retain `.snap`; replacing it with “the chosen extension” would hide the very choice the convention records. Exact literals that define the rule differ from incidental names used only to illustrate it.

The analyses explain why their particular presentations help. Their comparison structure is teaching material, not an outline for final conventions. Repeating useful before/after examples is appropriate when they teach distinct decisions. For non-obvious boundaries, exceptions, precedence, and transformations, supply concrete situations, compliant outcomes, inadequate alternatives, and explanations. Do not use brevity as a reason to omit that teaching evidence. Avoid format quotas, minimum length, or a ban on tables. A simple unambiguous literal agreement can remain short. Case 02 separates destination from wording; case 09 separates fixture independence from clocks; case 08 keeps an exception with its rule; case 12 separates independent agreements and an operational procedure.
