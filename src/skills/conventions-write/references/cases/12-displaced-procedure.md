# Displaced procedure

Naming a report and deciding when it expires are independent decisions. The team's existing export runbook already covers the three operational steps below. Removing the duplicate leaves both agreements discoverable. If nobody owns the displaced procedure, identify the gap and obtain approval before moving or removing it.

## Before `monthly-reports.md`

```markdown inadequate/monthly-reports.md
---
trigger:
  - Read when naming monthly reports.
  - Read when setting retention for monthly reports.
  - Read when exporting a monthly report.
---

# Monthly reports

Name each report using its reporting month in `YYYY-MM.csv` format. Keep it for 30 days from the time the export succeeds.

## Export a report

1. Select the reporting month.
2. Export the CSV and check the row count against the source.
3. Record the successful export time in UTC.
```

## After `report-filenames.md`

```markdown corrected/report-filenames.md
---
trigger:
  - Read when choosing or reviewing a monthly report filename.
---

# Report filenames

Use the reporting month in `YYYY-MM.csv` format. A June report exported on 2 July 2026 is `2026-06.csv`. Using `2026-07.csv` would put it in the wrong reporting period.
```

## After `report-retention.md`

```markdown corrected/report-retention.md
---
trigger:
  - Read when setting or checking the expiry of a monthly report.
---

# Report retention

Keep each monthly report for 30 days from the successful export time in UTC. A June report exported on 2 July at 10:00 UTC expires on 1 August at 10:00 UTC. Counting from the end of June would shorten its retention period.
```
