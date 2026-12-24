---
name: conventions-write
description: Create, review, or update a convention governing one recurring
  decision, with precise triggers and concrete decision examples. Use for
  ordinary convention authorship; use conventions-optimize for structural audits
  and reorganization of an existing collection.
license: MIT
metadata:
  generatedBy: "@devel-solid/conventions"
  generatorVersion: 4.0.1
---

# Maintain project conventions

> A convention is an agreement that chooses a standard among possible ways of working to make work consistent and predictable. For example, a team might adopt Conventional Commits among the commit message formats accepted by Git.
>
> Conventions record choices for recurring situations in how we work. Product descriptions, feature requirements, and solutions limited to an isolated case belong in specifications and code.

Identify the project root from the request and project instructions. Before edits, run this skill's [read-only input check](scripts/validate.mjs) with Node.js unless coordinated validation already covers the same inputs. It requires no ownership of root AGENTS.md.

```sh
node <this-skill>/scripts/validate.mjs --repo-root <root> --json
```

If validation fails, stop ordinary edits. Read [input repair examples](references/input-repair.md) before a minimal, explicitly authorized repair. Check destinations, protect unrelated work and repeat strict validation after repair.

## Write and review

Use the requested or existing language. Identify one recurring decision, its scope, exceptions and the tasks that need it. Ground agreements in verified evidence. Ask about unresolved choices. Discover conventions-optimize for structural reorganization. Follow an approved mapping without expanding its scope.

Read the [writing examples](references/writing-examples.md) when a decision is unclear. Compare the complete original with every correction in each relevant case. Use generic examples that show how to choose between plausible outcomes. Retain exact technical literals when they define the agreement. Avoid quotas and redundant examples. Consult [decision guidance](references/decisions.md) for ambiguous boundaries, example selection, independent review or delegation. Assign disjoint targets for substantial independent work when delegation is available and permitted.

## Preserve the file contract

Each convention starts with YAML containing required `trigger`, a nonempty list of nonempty strings. Only `reviewedHash`, a lowercase 64-character SHA-256 digest, and `defaultConvention`, a nonempty string unique across the collection, are optional. Keep other keys out. Preserve the exact default identifier when translating, renaming, moving or editing an agreement. Never infer one from a title or copy it to a second file.

Use exactly one H1 outside examples. Derive its `.md` basename from the H1: normalize with NFKD, remove combining marks, lowercase, collapse runs other than Unicode letters or numbers to hyphens, trim outer hyphens, then normalize to NFC. For example, `日本語` becomes `日本語.md`. Keep the body self-contained: no links to conventions or skill entrypoints, directories, or support files. Ordinary non-resource links and own fragments are allowed. Links in each trigger item resolve from root AGENTS; body links resolve from the convention's actual location. Skills have their own activation description: move misplaced procedural content only through a separately authorized skill-authoring request.

Read the entire agreement before writing its trigger. Give each distinct reason to consult it a precise list item. A single item may suffice. Check coverage even when converting an old trigger to a list. For an example of narrowing discovery while preserving the body, see [the shortcut case](references/cases/16-imprecise-trigger.md).

Write to `conventions/rules/<topic>/<unique-name>.md`. Choose exactly one topic directory that fits the project. Check the title-derived filename across all topics before creating or renaming a rule. For example, if `api/errors.md` exists, a second `ui/errors.md` would collide. Choose a distinct title such as "UI errors" and use `ui/ui-errors.md`.

Keep existing receipts unchanged during ordinary edits. Only conventions-optimize manages review state. New conventions start without a receipt. Include necessary reference repairs when an authorized title change changes the filename.

## Finish

Check that each agreement resolves a realistic decision and preserves established exceptions. Check each example for clarity, unsupported policy and unnecessary implementation detail. Report unresolved issues.

Review and proposal requests leave files unchanged. An authorized edit or repair includes index synchronization unless the user explicitly excludes it. If excluded, validate the final inputs read-only and report the pending index update. Otherwise, once all writers finish, the coordinator runs this skill's [index synchronization](scripts/sync.mjs) exactly once. Delegated authors return their results without syncing.

```sh
node <this-skill>/scripts/sync.mjs --repo-root <root> --json
```

Sync validates the actual collection, checks ownership and verifies the index. It writes only an absent or Conventions-generated root AGENTS.md and leaves missing defaults absent. For example, confirm a changed trigger appears in its path-ordered entry. A body-only edit leaves a current index unchanged.

Report completed edits separately from index changes and verification. On `DOCUMENT_CONFLICT`, preserve handwritten or foreign instructions until adoption is resolved. On invalid inputs or operational failure, report diagnostics, completed effects and pending work. Fix only authorized causes and retry from current files. For missing or mismatched support, report the path and recommend `pnpm exec conventions install`.
