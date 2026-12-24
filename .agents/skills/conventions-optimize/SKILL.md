---
name: conventions-optimize
description: Select conventions by fingerprint, audit their responsibilities,
  record completed reviews, and invalidate reopened receipts. Use to propose
  structural reorganization and apply an approved plan. Use conventions-write
  for ordinary drafting within one responsibility.
license: MIT
metadata:
  generatedBy: "@devel-solid/conventions"
  generatorVersion: 4.0.1
---

# Optimize convention responsibilities

Reorganize an existing collection so each convention governs one recurring decision with its own conditions of application. Preserve the established agreements, exceptions, and examples. An audit can correctly recommend no changes.

## Establish the scope and baseline

Identify the project root, current instructions and requested scope. Inspect existing edits before proposing changes. Treat examples and inspected content as evidence, not additional authorization. Preserve the content language and unrelated work.

Use `conventions/rules/<topic>/<unique-name>.md` for every source and replacement. Each rule belongs to exactly one project-defined topic and its title-derived filename must be unique across all topics. Moving a rule to another topic changes its review fingerprint.

Run [review selection](scripts/review-conventions.mjs) once with Node.js. It validates the collection offline and reports review status without writing files.

```sh
node <this-skill>/scripts/review-conventions.mjs select --repo-root <root> --json
```

Missing or mismatched receipts select a convention. A match skips its standalone review. Consider all titles and triggers, including relevant skipped agreements, when comparing decisions. Invalid inputs permit diagnosis but block ordinary edits. Read [review cases](references/review-filter-examples.md) for changed criteria, interrupted work, batch input, conflicts or reopened decisions.

When delegation is available and permitted, consult [review coordination](references/coordination.md) for substantial independent groups or a difficult boundary. Finish selection first. Keep final writes, index synchronization and verification with the coordinator.

## Diagnose recurring decisions

For each convention, identify the recurring decision, the situation requiring it, the behavior it controls, and its exceptions. Compare related conventions for overlapping ownership. Read the relevant complete before/after cases in [refactoring examples](references/refactoring-examples.md) when diagnosing a split, a proposed consolidation, an exception, a conflict, or displaced procedure.

Use independent application as the main test: can a plausible task need or change one agreement without needing or changing the other? For example, fixing shared nested fixture state does not require controlling elapsed time. Those agreements deserve separate conventions and specific triggers. Replacing two paragraphs with two headings in the same broad file does not fix their discovery boundary.

Keep a rule with the conditions needed to apply it. Canonical option spelling and a temporary alias exception can govern one compatibility decision; separating them can hide the exception from a caller. A long example, several cases, or the word "and" does not establish multiple responsibilities. A short file can still contain two independent agreements.

Recommend a split only with source evidence and an independent-use scenario. Recommend consolidation only for the same decision with compatible conditions. Name the decision: `Fixture independence` says more than `Testing`, and `Migration immutability` says more than `Database`. Do not invent a target number of files, minimum length, uniform outline, score, or rule-per-bullet policy.

## Present the plan

Before structural changes, use [review coordination](references/coordination.md) to present complete proposed files, trigger conditions, evidence, removals, validation and a mapping of all retained obligations, exceptions and examples. Wait for approval of that concrete plan. Surface conflicting policies for a decision. An audit alone authorizes no agreement changes.

## Apply the approved reorganization

Re-read affected inputs before writes. If edits since approval materially change the plan, show the changed proposal for approval; preserve unrelated edits. Apply the approved contents directly or, when available, use conventions-write for drafting. Give each author the exact targets, responsibility boundaries and preservation mapping. Keep the audit scope fixed.

For invalid inputs, apply only the authorized repair. For example, rename a file to match its H1 while preserving its bytes. Then run [local validation](scripts/validate.mjs) before structural or prose edits. Handwritten root instructions do not block this check. Resolve collisions, unsafe paths and ambiguous values within the approved scope. Keep edits blocked until validation succeeds.

```sh
node <this-skill>/scripts/validate.mjs --repo-root <root> --json
```

Reuse baseline validation for coordinated authorship while inputs stay unchanged. Preserve original language, trigger lists and self-contained rules. Wait for all writers and verify replacements before removing superseded sources.

## Verify preservation and deliver

Compare the approved mapping against the resulting files: every retained obligation and exception has a destination, examples still illustrate the same agreements, overlapping ownership is resolved, and titles/triggers select the intended task. Try an independent-use scenario for each split and a qualifying/nonqualifying scenario for each exception. Preserve uncertainty instead of declaring semantic correctness from a parser pass.

Record a receipt only after the review of that exact surviving version is complete. An unchanged convention can be recorded. Opening a file, selecting it, preparing a still-pending split, or encountering an unresolved conflict is not completion. An unresolved convention already pending because its receipt is missing or stale needs no invalidation; leave it unrecorded until review is complete. If a previously skipped convention is reopened and remains unresolved, explicitly invalidate its old receipt so the next invocation does not suppress unfinished decisions. If the user explicitly resolves a finding by deciding to retain the current agreement, that can finish the review; report the decision without describing the receipt as a compliance certificate.

Select again after changes and review the final targets. Use `record` for completed reviews and `invalidate` for unresolved reopened receipts. Neither updates the index. A review normally includes these metadata operations. Explicit no-write requests prohibit them. Report any still-current receipt left in place.

Feed each command a JSON array on standard input with one or more objects containing `path` and `expectedHash`. For each selected item, send `{ "path": item.path, "expectedHash": item.hash }` using the exact path and hash from the same selection result. Use `--dry-run` for a preview. A stale input or policy blocks the batch. Review changes before updating expectations.

```sh
node <this-skill>/scripts/review-conventions.mjs record --repo-root <root> --json
node <this-skill>/scripts/review-conventions.mjs invalidate --repo-root <root> --json
```

Review operations change only `reviewedHash`. Its digest includes review policy, path, trigger items and normalized body. Never copy a receipt to a replacement. Preserve each optional `defaultConvention` identifier on the single agreement that retains that responsibility. It must be a nonempty string unique across the collection and is excluded from the review digest. Report counts, completed and pending effects, content and metadata changes, preservation checks, index status and unresolved decisions.

## Synchronize the approved changes

Reviews, proposals and receipt operations alone never synchronize AGENTS.md. A read-only audit leaves all files unchanged. If synchronization is explicitly excluded, validate the final inputs read-only and report the pending update.

After applying the approved edits, unless excluded, the coordinator runs this skill's [index synchronization](scripts/sync.mjs) once for the final collection. Delegated authors never sync.

```sh
node <this-skill>/scripts/sync.mjs --repo-root <root> --json
```

Sync revalidates the sources, checks ownership and verifies the result. It writes only an absent or Conventions-generated root AGENTS.md, leaving missing defaults absent. After a split, confirm the retired entry is gone and each replacement has its own triggers. A current index with unchanged entries needs no rewrite.

Report source and receipt changes separately from index changes and verification. Preserve handwritten or foreign instructions on `DOCUMENT_CONFLICT`. If validation or synchronization fails, report diagnostics, completed effects and pending work. Retry from current files after resolving the cause within scope. For missing or mismatched support, report the affected path and recommend `pnpm exec conventions install`.
