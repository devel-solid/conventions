# Missing context

The library serves two audiences. A large parser rewrite can affect only maintainers, while a one-line fix can change what consumers receive. Classify changes by observable effect. Someone rewriting an entry already placed in the right log needs only the wording agreement, so each decision gets its own file.

## Before `change-note-scope.md`

```markdown inadequate/change-note-scope.md
---
trigger:
  - Read when deciding where to record a completed change.
  - Read when writing or revising public release notes or internal change-log entries.
---

# Change note scope

Record relevant changes in the change notes. Focus on what changed and why it matters, using concise language that makes the result easy to understand.

Public release notes should emphasize useful information and avoid unnecessary implementation detail. Keep the internal change log up to date with technical context that helps maintainers understand the work.

Describe fixes as well as new capabilities. Keep each entry focused on one change, and avoid copying a long development discussion into either log.
```

## After `change-note-content.md`

```markdown corrected/change-note-content.md
---
trigger:
  - Read when writing or revising a public release-note entry for consumers.
  - Read when writing or revising an internal change-log entry for maintainers.
---

# Change note content

Public entries state what consumers now receive or need to change. Internal entries explain the implementation change and technical context useful to maintainers. Focus each entry on one change; do not copy the development discussion into either log.

For a fix restoring a documented empty result, a public entry could read:

> An empty selection now returns an empty list, as documented, instead of reporting an invalid-selection error.

“Replace the selection branch in the parser” describes the implementation but leaves consumers to infer its effect. That technical explanation can serve an internal entry about a parser refactor; it does not describe the consumer-visible correction.

An entry combining the empty-result fix with an unrelated logging change mixes two changes. Give them separate entries so a reader can identify the effect relevant to their work without reconstructing the development discussion.
```

## After `change-note-scope.md`

```markdown corrected/change-note-scope.md
---
trigger:
  - Read when deciding whether an observable change to a supported interface needs a public release-note entry.
  - Read when deciding where to record an implementation change that leaves supported behavior unchanged.
---

# Change note scope

Public release notes are for consumers of the library's supported interfaces. Include observable changes to those interfaces, including fixes that restore documented behavior. Put implementation-only changes in the internal change log for maintainers.

A parser rewrite that returns the same supported results and errors belongs in the internal log. Its size does not make it a public change. A one-line fix that restores a documented empty result belongs in public notes because consumers can observe the correction.
```
