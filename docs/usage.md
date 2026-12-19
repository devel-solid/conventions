# Usage guide

For installation and your first convention, start with the [README](../README.md). This guide covers advanced use of the installed project skills. Each skill keeps its own operational instructions and bundled support; discover its actual project location before running its private scripts.

- [Update conventions](#update-the-rules-as-your-project-changes)
- [Authoring format and examples](#authoring)
- [Refactor a collection and manage review state](#refactor-an-existing-collection)
- [Update or recover installed skills](#update-the-installed-skills)
- [Know which files to edit](#know-which-files-to-edit)
- [Adopt an existing project](#adopting-an-existing-project)
- [Offline agent workflow](#offline-agent-workflow)

## Update the rules as your project changes

Edit your conventions, then regenerate the index with `conventions-build`. Added conventions get new entries. Deleted conventions disappear from the next index.

For more topics, add files such as `api-errors.md` with the heading `# API errors`. Each convention requires a YAML `trigger` list with one or more nonempty strings, one H1, and its rules. The optional `reviewedHash` records completed review. Omitting it leaves a convention pending. Match the filename to the title, and keep the rules self-contained, without links to other conventions or skills. Subfolders and other content languages are supported.

The [authoring reference](#authoring) covers the complete format and naming rules.

## Authoring

Each convention governs one recurring decision with identifiable application conditions. Its rule, rationale, exceptions, and decision examples stay together. The title and trigger describe that decision; a shared technology alone does not justify grouping unrelated agreements.

### Before and after: choose the responsibility

Before, one broad convention:

```markdown
---
trigger:
  - Read when creating or changing reusable test fixture factories.
  - Read when testing behavior that depends on elapsed time.
---

# Testing

Fixture factories return fresh nested mutable state.
Elapsed-time tests supply a per-test clock without replacing global time.
```

After, two self-contained files. In `fixture-independence.md`:

```markdown
---
trigger:
  - Read when creating or changing reusable fixture factories.
  - Read when diagnosing shared mutable state between fixture results.
---

# Fixture independence

Each factory call returns fresh mutable objects, including nested collections.
Adding a checkpoint to one parcel leaves a second parcel's checkpoints empty.
A shallow copy that reuses the nested array fails this agreement; cleanup after
the test cannot make those factory results independent.
```

In `fixed-test-clocks.md`:

```markdown
---
trigger:
  - Read when testing behavior that depends on elapsed time.
  - Read when choosing how a test supplies a clock without changing global time.
---

# Fixed test clocks

Supply a fixed clock per test to the unit that depends on elapsed time.
Do not replace global time. An expiry test can supply a clock returning 5000;
a label-formatting test independent of time needs no clock.
```

A mutation-leak fix can need the first without the second. Two headings inside the broad file would still make either task load both decisions.

Keep a rule with its applicability exception: canonical public option spelling and a temporary alias for supported callers both decide whether an alias may exist. Separating the exception can lead a rename task to remove a spelling it must preserve. One responsibility does not mean one sentence, one case, or one bullet.

### Teach the actual choice

For non-obvious boundaries, exceptions, precedence, and transformations, show a concrete situation, compliant outcome, plausible inadequate alternative, and why they differ. "Keep fixture state independent" repeated as its own example leaves shallow copies ambiguous. Showing two factory results and the untouched second nested array teaches the boundary. The bundled authorship library contains 16 complete before/after case studies; the refactoring skill carries structural examples for splits, consolidation, exceptions, conflicts, and approval.

Use verified project agreements; teaching cases establish their hypothetical context explicitly. Concision must not remove useful decision examples. A simple literal choice can stay short without forced outlines, minimum lengths, or example quotas.

### File and discovery contract

The index is sorted by final convention paths. Each convention gets an H3 derived from its H1, a `File:` line containing its root-relative path in inline code, and a bullet for each trigger item in its original order. Blank lines separate the heading, file line, list, and next block; no additional separators are added. Titles and triggers retain the source language, while `File:` is fixed. For example:

```markdown
---
generatedBy: '@devel-solid/conventions'
---

# AGENTS.md

### Fixed test clocks

File: `.conventions/fixed-test-clocks.md`

- Read when testing behavior that depends on elapsed time.
- Read when choosing how a test supplies a clock without changing global time.

### Fixture independence

File: `.conventions/fixture-independence.md`

- Read when creating or changing reusable fixture factories.
- Read when diagnosing shared mutable state between fixture results.
```

The generated frontmatter and title are the Conventions output contract.

Derive each convention's `.md` basename from its H1: normalize with NFKD, remove combining marks, lowercase, and collapse runs other than Unicode letters or numbers to hyphens. Trim outer hyphens and normalize the result to NFC. For example, `日本語` becomes `日本語.md`. Nested directories are allowed. The YAML frontmatter, H1, and body remain in this final authored file. Conventions are self-contained: no links to other conventions, skills, or their support. Trigger links use root AGENTS as their base, and body links use the final convention location. Literal code examples stay literal.

Required convention metadata is `trigger`, a nonempty list of nonempty strings, even for one reading condition. Standalone strings from the former format are rejected with guidance to use a list; validation and index generation do not rewrite them. Read each agreement and redefine its conditions when upgrading, rather than assuming that wrapping its old sentence in a list provides adequate coverage. For example:

```yaml
trigger:
  - Read when adding or changing an application keyboard shortcut or its menu-command mapping.
  - Read when displaying or updating shortcut key hints beside menu items.
  - Read when changing whether application shortcuts run while an editable text field has focus.
```

These items cover different tasks that need the same shortcut agreement. An unrelated icon change should not activate it. A single item remains appropriate when it covers the agreement; no minimum beyond one is imposed.

The only optional field is `reviewedHash`, a 64-character lowercase hexadecimal SHA-256 digest. The index ignores this field. Conventions checks its own skill resources during packaging and installation. It never opens third-party skills to validate conventions.

## Refactor an existing collection

Ask your agent:

> Audit our conventions for mixed responsibilities. Show complete proposed files and a preservation mapping; do not edit yet.

The refactoring skill first runs its read-only selection script. It reviews conventions whose content/location or review criteria changed, or whose receipt is missing. It identifies independent decisions and overlapping ownership, then proposes exact target paths, titles, triggers, contents, removals, and index effects. You approve that concrete proposal before it changes agreements or file organization. Completed reviews normally record only their fingerprint; reopening an already cached review can remove that receipt to keep it pending. An explicit instruction to write no files forbids both metadata operations too. Approval of the proposal and index synchronization covers both operations without repeated per-file questions.

In the request above, "do not edit yet" also defers metadata receipt writes. The agent can show findings and metadata previews, but preserves every authored file until that restriction changes.

For example, a broad Testing file may mix fresh fixture state with fixed clocks. The plan can split it into Fixture independence and Fixed test clocks, each with its own reading condition and complete examples. It accounts for every original obligation and exception before retiring the source. A conflict such as two versus three retries for the same job requires a policy decision; refactoring must not silently choose one.

The skill can also recommend keeping a rule with its exception or consolidating duplicate ownership of the same decision. It does not maximize the number of files or create skills from displaced procedures without authorization.

An invalid baseline does not prevent diagnosis. The proposal identifies any necessary mechanical repair as its first phase. After approval, the authoring agent applies only that repair, repeats strict validation, and then continues the approved reorganization. For example, a valid Test focus document in `wrong-name.md` is renamed to `test-focus.md` with its bytes preserved. A collision or an unknown trigger remains an unresolved decision; the checker never invents values or repairs files automatically. Invalid or still-unresolved conventions receive no completed review receipt.

### Select, record, and invalidate review state

Optimize selects candidates without writing. Its digest covers the project-relative path, parsed trigger list, LF-normalized body and review policy. Changing the package version alone leaves reviews current. Use exact hashes from selection to record completed reviews or invalidate unresolved reopened ones.

Pass a JSON array of objects with `path` and `expectedHash` on standard input to `record` or `invalidate`. A one-item array covers individual reviews. `--dry-run` previews the entire request. A stale or unsafe item blocks the whole batch during preflight. For interrupted writes, inspect completed and pending items before retrying.

## Update the installed skills

After upgrading the CLI, run `conventions install --dry-run` to preview or `conventions install` to refresh the project. This also repairs missing resources. A matching skill identity, generator and semantic version establish ownership. A recognized sibling allows repair of a missing entrypoint. Preserve or move foreign or ambiguous contents before retrying.

## Know which files to edit

| Resource                                      | What conventions does                           | Where to make your changes                     |
| --------------------------------------------- | ----------------------------------------------- | ---------------------------------------------- |
| `.conventions/**/*.md`                        | Build validates; setup preserves authored bytes | Edit your rules here                           |
| Root `AGENTS.md`                              | Build skill generates the convention index      | Update its source conventions, then regenerate |
| The three installed product skill directories | `install` replaces complete contents            | Keep custom rules in conventions               |
| Other skills, unrelated files, and Git state  | Preserves them                                  | Continue managing them as usual                |

Installing again removes obsolete files inside the three managed skill directories and replaces local edits there. Commit your conventions, generated index, and all three complete installed skills so the project carries its own resources.

### Adopting an existing project

`install` preserves any existing root `AGENTS.md`. The build skill can replace it only if its frontmatter contains exactly:

```yaml
generatedBy: '@devel-solid/conventions'
```

Handwritten instructions, another generator's metadata, and invalid metadata block index generation. Move your existing rules into convention files and preserve the original document separately before generating the index.

Validation and collision checks run before writes. Application replaces files individually. If an operational failure interrupts it, inspect the reported completed and pending changes, fix the cause, and rerun the same command.

## Offline agent workflow

Ask the installed operational skills to author conventions, refactor responsibilities, or build the index. They share one versioned runtime. The build skill owns a self-contained Node engine. Discover its actual directory through project skills, then run its private entrypoint:

```sh
node <build-skill>/scripts/build-agents.mjs validate --repo-root <project> --json
node <build-skill>/scripts/build-agents.mjs sync --repo-root <project> --dry-run --json
node <build-skill>/scripts/build-agents.mjs sync --repo-root <project> --json
node <build-skill>/scripts/build-agents.mjs sync --repo-root <project> --check --json
```

These private entrypoints work offline with Node and versioned project files. Write requests baseline validation before editing, then one final sync validates the combined inputs, writes only the index and confirms the result. Use preview and freshness modes independently for read-only requests. Structural checks cannot determine the quality or scope of an agreement.

Input `validate` does not read or plan replacement of root AGENTS.md. Valid conventions beside handwritten root instructions therefore pass validation, while all `sync` modes reject that unowned index with DOCUMENT_CONFLICT. Resolve adoption explicitly before synchronizing; convention authorship does not require claiming ownership of root instructions.

Use POSIX paths with `/` as the only separator in resource links and review requests. Bundled local support links are checked from each referring file, including transitive examples, reference links, images, HTML, and blockquoted links. A present index with a missing linked corrected file blocks packaging and installation. Relative links keep working when a complete skill directory moves. Active `file:` links in skill documents are rejected for portability, including links that name apparent own support. Use relative bundled links instead. Split raw fragment/query delimiters before percent-decoding the path: `references/notes%23release.md#example` names file `notes#release.md` and fragment `example`. A trailing slash requires a directory: a file target such as `references/note.md/` is rejected even when `note.md` exists. These sample targets illustrate parsing, rather than naming resources to install. A blockquote remains ordinary active Markdown; use a fenced `markdown` block for a literal document example.

Executable workflow examples use Unix shell, console, JavaScript, TypeScript or Python fences, or command-shaped inline code or paragraph lines. Use a `text` fence to show an intentionally inadequate command. For example:

```text
node .agents/skills/other/scripts/check.mjs
```

This is literal teaching data. Putting the same command in a `sh` fence would make it an executable fixed foreign workflow, which is rejected. The valid procedure discovers the required skill by identity and uses its actual installed entrypoint.

**Starting without conventions?** With no conventions, generation produces only its frontmatter and title. See [adopting an existing project](#adopting-an-existing-project) before replacing handwritten root instructions.

Exit codes: 0 success, 1 freshness drift under private `sync --check`, 2 usage/validation/collision, 3 operational failure. JSON has `schemaVersion: 1`, `command`, `ok`, `changes`, and `diagnostics`; changes distinguish pending and completed effects. After partial failure fix its cause and repeat the same authorized operation.

## Migrate from agentscli

1. Preserve the previous checkout state, including any local edits. Verify that the old index matches the generated output and identify the old managed trees by their stamps. Resolve collisions and handwritten additions before retiring generated files.
2. Move the files from `.agentscli/conventions/` to `.conventions/`. Preserve their relative structure, triggers, content and language. Check relative links. Remove the old `reviewedHash` and `reviewPolicyVersion` fields during this one-time migration. Each migrated agreement awaits fresh review.
3. Install `@devel-solid/conventions` and run `conventions install`. Compare the inventory with the original. Retire only verified old product skills and the verified old generated index, then ask Build to synchronize and check the index. The installer leaves previous resources untouched.
4. Verify the new index covers every expected convention and other skills are unchanged. Update any tooling and Docker exclusions referring to the old directory. Commit the entire installed set with the authored files and index. If interrupted, compare against the preserved state before resuming.
