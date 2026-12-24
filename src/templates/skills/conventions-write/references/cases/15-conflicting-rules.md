# Conflicting rules

The recovery paragraph conflicts with the worker's established cancellation rule. Test both conditions together after a transient failure. Cancellation blocks a new attempt even with capacity left. The in-flight example explains why the worker still records effects already underway. If precedence is unknown, ask before rewriting either rule.

## Before `job-retries.md`

```markdown inadequate/job-retries.md
---
trigger:
  - Read when changing which background-job failures may be retried or how many attempts are allowed.
  - Read when scheduling recovery of unfinished jobs or handling cancellation before another attempt.
  - Read when assigning or preserving a job's deduplication token across attempts.
  - Read when recording the outcome of an attempt that was already running when cancellation arrived.
---

# Job retries

Retry transient failures up to three total attempts. Use the same deduplication token for every attempt of one job, so retrying does not create a second logical operation. Do not retry permanent failures.

Stop scheduling attempts when a cancellation request is observed. An attempt already in flight may finish; record its actual outcome because cancellation does not roll back completed effects.

## Recover unfinished jobs

Keep unfinished work recoverable while attempt capacity remains. A cancelled job that has not completed its operation remains eligible for retry, provided it has used fewer than three attempts. This allows a temporary interruption to use the same recovery path as other transient failures.
```

## After `job-retries.md`

```markdown corrected/job-retries.md
---
trigger:
  - Read when changing which background-job failures may be retried or how many attempts are allowed.
  - Read when scheduling recovery of unfinished jobs or handling cancellation before another attempt.
  - Read when assigning or preserving a job's deduplication token across attempts.
  - Read when recording the outcome of an attempt that was already running when cancellation arrived.
---

# Job retries

Retry transient failures up to three total attempts: the original attempt and at most two retries. Keep one deduplication token across all attempts of the same job.

Observed cancellation takes precedence over retry eligibility. Before starting another attempt, apply these decisions:

| Condition                                           | Start another attempt? |
| --------------------------------------------------- | ---------------------- |
| A cancellation request has been observed            | No                     |
| No cancellation; the failure is permanent           | No                     |
| No cancellation; three attempts have already run    | No                     |
| No cancellation; transient failure; attempts remain | Yes                    |

For example, the first attempt fails transiently and the worker then observes cancellation before starting the second. Do not start the second attempt, even though two attempts remain available. Cancellation is not another transient failure.

An attempt already in flight may finish. Record its actual outcome; cancellation does not roll back effects that have completed. This preserves the executed result without authorizing another attempt.
```
