---
paths:
  - "apps/api/src/db/**"
  - "**/migrations/**"
  - "**/*.sql"
  - "docs/DATABASE_DESIGN.md"
---

# Phase 2: Database

PostgreSQL. The design lives in `docs/DATABASE_DESIGN.md`; update it with every schema change.

## Naming
- Tables: snake_case, plural (`menu_items`). Columns: snake_case.
- Primary key `id`. Foreign keys `<singular>_id` (`menu_id`).

## Schema
- Every table gets `created_at` and `updated_at` (`timestamptz`, default `now()`).
- Use the right type: `timestamptz` for points in time, `date` for days, integer cents for prices, `text` unless there is a real length limit, `boolean` not 0/1.
- NOT NULL by default. Allow NULL only when "unknown" is a real state.
- Enforce rules in the database, not only in code: foreign keys, unique and check constraints.
- Index columns that are often used in WHERE and JOIN. Don't index everything.

## Migrations
- Schema changes only through migrations.
- Never edit a migration that has already run; add a new one.
- One change per migration with a descriptive name: `003_add_allergens_to_menu_items`.
- Keep seed data separate from migrations.

## Queries
- Parameterized queries only. Never build SQL by joining strings.
- Select the columns you need, not `SELECT *`.
