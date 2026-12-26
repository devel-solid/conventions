# Refactoring examples

These fictional agreements teach structural decisions. They are not client defaults to install. Choose a case by the problem being diagnosed; transfer the reasoning to verified project agreements. Paths below are basenames relative to the project's discovered convention location.

## Split independent decisions

The fictional team requires fresh nested fixture state and per-test clocks for elapsed-time tests. Before, `testing.md` mixes them:

```markdown
---
trigger:
  - Read when creating or changing reusable test fixture factories.
  - Read when testing behavior that depends on elapsed time.
---

# Testing

Each fixture factory returns fresh mutable state, including nested collections.
Elapsed-time tests supply a fixed clock to the unit under test, without replacing global time.
```

A fixture mutation leak and a flaky expiry calculation can be fixed independently. Two sections under `Testing` would still make both tasks load both agreements. The proposed replacement is two complete files.

After, `fixture-independence.md`:

```markdown
---
trigger:
  - Read when creating or changing reusable test fixture factories.
  - Read when diagnosing shared mutable state between fixture results.
---

# Fixture independence

Each factory call returns fresh mutable objects, including nested collections.
If two parcels start with empty `checkpoints`, adding a checkpoint to the first
leaves the second empty. Copying the outer object while reusing its array fails
this agreement; clearing a shared array after the test does not repair it.
```

After, `fixed-test-clocks.md`:

```markdown
---
trigger:
  - Read when testing behavior that depends on elapsed time.
  - Read when choosing how a test supplies a clock without changing global time.
---

# Fixed test clocks

Supply a fixed clock per test to the unit whose result depends on elapsed time.
Do not replace global time. An expiry test can supply a clock returning 5000;
a label-formatting test whose result is independent of time needs no clock.
```

Preservation map: fresh outer and nested objects stay in `fixture-independence.md`; fixed clocks, per-test scope, and the global-time restriction stay in `fixed-test-clocks.md`. The old file is removed after approval and replacement verification. The index gains two precise entries and loses the broad one. The examples explain how to distinguish compliant behavior, rather than merely repeating "keep tests deterministic."

## Keep a rule with its exception

A team keeps its limit and exemption together in `file-size-limit.md`.

```markdown
---
trigger:
  - Read when checking the size of a file submitted for review.
  - Read when deciding whether a generated report qualifies for an exemption.
---

# File size limit

Accept files up to and including 5 MiB. For a larger file, accept only a generated report whose signature the export service verifies.
```

Splitting this into separate size and signature rules could lead a reviewer to reject every large file after reading only the size rule. Keep the same file and show where the exception ends.

```markdown
---
trigger:
  - Read when checking the size of a file submitted for review.
  - Read when deciding whether a generated report qualifies for an exemption.
---

# File size limit

Accept files up to and including 5 MiB. For a larger file, accept only a generated report whose signature the export service verifies.

Accept an 8 MiB report when its signature verifies. Reject a copy edited after signing because the service cannot verify the changed bytes. A 4 MiB file already meets the limit and needs no exemption.
```

Both conditions answer the same question about a single file. The additional example makes the boundary explicit without changing the policy.

## Consolidate duplicate ownership

Two fictional sources say the same thing with compatible scope. Before:

```markdown
---
trigger:
  - Read when writing diagnostic logs.
---

# Token logging

Never include access token values in diagnostic logs. Identify the option instead.
```

```markdown
---
trigger:
  - Read when writing diagnostic logs.
---

# Diagnostic credentials

Never include access token values in diagnostic logs, including failure details.
For an unreadable token file, name the option and report that the file is unreadable.
```

After, one `token-logging.md` owns the decision:

```markdown
---
trigger:
  - Read when writing diagnostic logs.
---

# Token logging

Never include access token values in diagnostic logs, including failure details.
Identify the option and failed condition instead. For an unreadable token file,
report that its option points to an unreadable file; do not print the token.
```

The retained content covers both originals, including the failure case and useful example. Remove `diagnostic-credentials.md` only as approved. A general "Security" file collecting unrelated permissions and cryptography decisions would recreate mixed responsibility.

## Preserve an unresolved contradiction

Before, one source requires three total attempts for transient job failures; another requires two for the same jobs and conditions. "Use two to be safer" and "take the larger number to preserve both" each introduce an unapproved policy choice.

After the audit: show both source passages and ask which limit controls. Leave those passages unchanged until the user resolves the conflict. A structural proposal can proceed for independent, approved portions. Do not claim complete preservation or a fully reconciled collection while the contradiction remains.

## Separate a convention from a procedure

A fictional `report-retention.md` mixes a retention decision with the steps to produce a report.

```markdown
---
trigger:
  - Read when setting retention for monthly reports.
  - Read when exporting a monthly report.
---

# Report retention

Keep each report for 30 days from the successful export time in UTC.

Select the month, export the CSV, verify the row count and record the successful export time in UTC.
```

Someone changing the expiry calculation needs the start time and duration. The export operator also needs the steps for producing and checking the CSV. Propose keeping the following rule and assigning those steps to the export runbook.

```markdown
---
trigger:
  - Read when setting or checking the expiry of a monthly report.
---

# Report retention

Keep each monthly report for 30 days from the successful export time in UTC. A June report exported on 2 July at 10:00 UTC expires on 1 August at 10:00 UTC. Counting from the end of June would shorten its retention period.
```

Verify that the runbook covers month selection, export, row counts and timestamp recording. If a step lacks an owner or permission to move it, retain the original and report the unresolved step.

## Approval is about concrete effects

"Audit our testing conventions" authorizes review and reporting, including normal metadata-only recording of completed reviews and invalidation of reopened unresolved receipts. It does not authorize replacing agreements or reorganizing files. Present the full target documents, preservation mapping, removal list, and index effects first. A convention awaiting that structural decision remains pending rather than receiving a receipt that would suppress the unresolved work. If it already had a matching receipt, explicitly invalidate it; omitting a new recording does not clear the old one.

"Audit our testing conventions without changing files" forbids recording and invalidation writes too. Selection stays read-only and findings are reported. Metadata dry runs can show the pending effect without applying it. Report a reopened cached receipt that remains persisted rather than claiming it was cleared.

"Apply the two-file proposal above and regenerate the index" approves those effects. Continue without asking again for each file or for the already approved synchronization. If the user adds a global-clock exception before application, reconcile that changed input and present the affected revision; the old proposal did not decide its destination.

## Repair an invalid baseline before structural edits

Before, a file named `wrong-name.md` has the H1 `Test focus`, a valid trigger, and a useful body. Strict validation reports SOURCE_FILENAME. A review-only request reports that issue and proposes a rename without writing.

After approval of that specific repair, the authoring agent renames it to `test-focus.md`, preserving all bytes, and repeats strict validation. Only a successful result allows the approved structural or prose changes to begin. The checker never renames the file itself. A pre-existing target or an unknown trigger is an unresolved input decision, not a reason to overwrite content or invent metadata.

With valid conventions and handwritten AGENTS.md, input validation succeeds. The final sync reports `DOCUMENT_CONFLICT` because generation requires an absent file or a YAML header containing exactly `generatedBy: "@devel-solid/conventions"`. Report the completed rename and pending index update. Do not rename or restamp those root instructions as an input repair.
