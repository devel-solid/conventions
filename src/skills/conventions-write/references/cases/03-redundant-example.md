# Example repeats the rule

The report already specifies both sort keys. Repeating them hides a common error when scores tie. Send R14 before R09 with equal scores and show the whole result. Readers can now distinguish ascending identifiers from provider order or a sort that reverses both keys.

## Before `ranked-row-order.md`

```markdown inadequate/ranked-row-order.md
---
trigger:
  - Read when implementing or changing the sort order of ranked report rows.
  - Read when resolving equal-score ordering or provider-dependent differences in ranked row order.
---

# Ranked row order

Render ranked report rows by descending numeric score. Resolve equal scores by ascending stable record identifier. Record identifiers use fixed-width uppercase ASCII strings.

For example, when producing a ranked report, sort its rows by score and use the identifier to put tied rows into the agreed order. This gives reports a consistent sequence even when rows come from different providers.

Use the scores supplied by the report; presentation code does not calculate a different ranking.
```

## After `ranked-row-order.md`

````markdown corrected/ranked-row-order.md
---
trigger:
  - Read when implementing or changing the sort order of ranked report rows.
  - Read when resolving equal-score ordering or provider-dependent differences in ranked row order.
---

# Ranked row order

Render ranked report rows by descending numeric score, then ascending stable record identifier for equal scores. Identifiers use fixed-width uppercase ASCII strings. Use the supplied scores without recalculating the ranking.

For rows received in this order:

```text
record  score
R14     0.88
R20     0.95
R09     0.88
```

Render:

```text
record  score
R20     0.95
R09     0.88
R14     0.88
```

`R20` leads because its score is higher. Among the tied rows, `R09` precedes `R14` even though it arrived later. Preserving provider order would leave the tie unresolved; reversing identifiers along with scores would apply the wrong secondary order.
````
