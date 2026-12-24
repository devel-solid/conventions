# Displaced procedure

Naming a migration and deciding whether to edit an applied file need separate entries. The existing runbook owns backups, deployment and verification. Adding a file grants no authority to deploy. If a real project lacks an owner for displaced steps, flag them and obtain approval before relocating or removing them.

## Before `migration-history.md`

````markdown inadequate/migration-history.md
---
trigger:
  - Read when naming a new SQL migration file.
  - Read when deciding whether to edit a migration already applied to a shared environment.
  - Read when applying migrations to a shared environment or checking the deployed schema.
---

# Migration history

Name SQL migration files with a UTC creation identifier in `YYYYMMDDHHmmss` form, followed by a hyphen, a lowercase hyphenated description, and `.sql`. For example, use `20260714093000-add-shelf-code.sql`.

Do not change a migration after it has been applied to a shared environment. A later database change needs a new migration so environments share the same history.

## Apply the migration

1. Select the shared environment for the deployment and take its database backup.
2. Inspect the pending migrations:

   ```sh
   db-step plan --environment staging
   ```

3. Apply the inspected plan:

   ```sh
   db-step apply --environment staging
   ```

4. Check the application's health page and compare the resulting schema with the deployment's expected schema.

Run these steps whenever a change adds a migration, so the file and the deployed database stay aligned.
````

## After `migration-identifiers.md`

```markdown corrected/migration-identifiers.md
---
trigger:
  - Read when choosing or reviewing a new SQL migration filename.
---

# Migration identifiers

Name SQL migration files with a UTC creation identifier in `YYYYMMDDHHmmss` form, followed by a hyphen, a lowercase hyphenated description, and `.sql`.

A migration created at 09:30:00 UTC on 14 July 2026 can be named `20260714093000-add-shelf-code.sql`. `add_shelf_code.sql` omits the identifier and uses another description convention. The agreed name does not depend on the creator's local timezone.
```

## After `migration-immutability.md`

```markdown corrected/migration-immutability.md
---
trigger:
  - Read before editing a migration already applied to a shared environment.
  - Read when correcting the database effect of a migration already applied to a shared environment.
---

# Migration immutability

Once a migration has been applied to a shared environment, keep that file unchanged. Express a later database change in a new migration.

Suppose `20260714093000-add-shelf-code.sql` has already added a column that now needs a wider type. Preserve that file and add a later widening migration. Editing the original would give a fresh database a different history from the environment that already applied it.

This agreement decides whether a file can change. It does not authorize executing a deployment.
```
