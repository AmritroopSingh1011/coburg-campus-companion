# Database Design

PostgreSQL. Conventions come from `.claude/rules/database.md`. Requirement IDs refer to `SRS.md`.

Rules applied throughout:

- Tables are snake_case and plural. Columns are snake_case.
- Primary key is `id`. Foreign keys are `<singular>_id`.
- Every table has `created_at` and `updated_at` (`timestamptz`, default `now()`).
- Columns are `NOT NULL` unless "unknown" is a genuine state, which is then documented.
- Money is integer cents (NFR-25). Days are `date`. Points in time are `timestamptz`.
- Constraints live in the database, not only in application code.

## Entities

```mermaid
erDiagram
    MENSA_LOCATIONS  ||--o{ MENUS : "serves"
    MENUS            ||--o{ MENU_ITEMS : "contains"
    MENU_ITEMS       ||--o{ MENU_ITEM_PRICES : "costs"
    MENU_ITEMS       }o--o{ ALLERGENS : "via menu_item_allergens"
    MENU_ITEMS       }o--o{ DIETARY_TAGS : "via menu_item_dietary_tags"
    IMPORT_RUNS      }o--|| MENSA_LOCATIONS : "imports for"

    USERS            ||--o{ USER_EXCLUDED_ALLERGENS : "excludes"
    USERS            ||--o{ STUDY_GROUPS : "creates"
    USERS            ||--o{ STUDY_GROUP_MEMBERS : "joins"
    COURSES          ||--o{ STUDY_GROUPS : "groups for"
    STUDY_GROUPS     ||--o{ STUDY_GROUP_MEMBERS : "has"
    STUDY_GROUPS     ||--o{ STUDY_GROUP_REPORTS : "reported by"

    BUILDINGS        ||--o{ BUILDING_OPENING_HOURS : "opens"
```

Release staging: menu tables in v1, user and study group tables in v2, building tables in v3.

## Menu tables (v1)

### `mensa_locations`

One row per canteen or cafeteria (FR-6).

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `slug` | `text` | NOT NULL, UNIQUE | Stable identifier used in URLs |
| `name` | `text` | NOT NULL | |
| `address` | `text` | NOT NULL | |
| `external_id` | `text` | NULL allowed, UNIQUE | Identifier at the upstream source; NULL until known |
| `is_active` | `boolean` | NOT NULL, default `true` | Hides a closed location without deleting history |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

> TODO: Fill in the real locations once the data source is confirmed. Seed data, not a migration.

### `menus`

One row per location per day (FR-1, FR-3).

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `mensa_location_id` | `bigint` | NOT NULL, FK → `mensa_locations(id)` ON DELETE CASCADE | |
| `served_on` | `date` | NOT NULL | The day itself, not a timestamp |
| `imported_at` | `timestamptz` | NOT NULL | Drives the staleness notice in FR-9 |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

Constraints and indexes:

- `UNIQUE (mensa_location_id, served_on)` — makes the import idempotent (FR-7).
- `INDEX (served_on)` — every menu read filters on the date.

A day the Mensa is closed has no `menus` row. The API reports that as closed (FR-5); it is not an error.

### `menu_items`

One dish on one menu (FR-2).

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `menu_id` | `bigint` | NOT NULL, FK → `menus(id)` ON DELETE CASCADE | |
| `name` | `text` | NOT NULL | |
| `description` | `text` | NULL allowed | Not every dish has one |
| `category` | `text` | NOT NULL | |
| `position` | `integer` | NOT NULL, default 0 | Preserves the source's display order |
| `has_allergen_data` | `boolean` | NOT NULL, default `false` | False means unknown, never safe (FR-15) |
| `source_hash` | `text` | NOT NULL | Hash of the source fields; lets the import skip unchanged dishes |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

Constraints and indexes:

- `UNIQUE (menu_id, position, name)` — blocks duplicate dishes on re-import (FR-7).
- `INDEX (menu_id)` — the join from `menus`.
- `CHECK (position >= 0)`.

`has_allergen_data` is the safety switch behind FR-15. A dish with no allergen rows and `has_allergen_data = false` is unknown. The API must never present it as free of an allergen.

> TODO: Confirm the category values the source uses before adding a CHECK constraint on `category`.

### `menu_item_prices`

One row per dish per price tier (FR-4). A separate table because the number of tiers is not yet confirmed.

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `menu_item_id` | `bigint` | NOT NULL, FK → `menu_items(id)` ON DELETE CASCADE | |
| `tier` | `text` | NOT NULL, CHECK in (`student`, `staff`, `guest`) | |
| `amount_cents` | `integer` | NOT NULL, CHECK `amount_cents >= 0` | Integer cents, never float |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `UNIQUE (menu_item_id, tier)`.

> TODO: Confirm the real tier names. If the source publishes a single price, drop the CHECK to one value and narrow FR-4.

### `allergens`

Reference list, seeded, not imported per day.

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `code` | `text` | NOT NULL, UNIQUE | The source's code |
| `name_de` | `text` | NOT NULL | |
| `name_en` | `text` | NOT NULL | Needed for NFR-24 |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

> TODO: Seed from the source's official allergen list. Do not write these codes from memory — a wrong allergen code is a safety defect.

### `menu_item_allergens`

| Column | Type | Constraints |
| :- | :- | :- |
| `menu_item_id` | `bigint` | NOT NULL, FK → `menu_items(id)` ON DELETE CASCADE |
| `allergen_id` | `bigint` | NOT NULL, FK → `allergens(id)` ON DELETE RESTRICT |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

- `PRIMARY KEY (menu_item_id, allergen_id)`.
- `INDEX (allergen_id)` — exclusion filters start from the allergen (FR-11).
- `ON DELETE RESTRICT` on `allergens`: deleting an allergen still referenced by a dish must fail rather than silently make dishes look safe.

This table has no `updated_at`; a link either exists or does not.

### `dietary_tags` and `menu_item_dietary_tags`

`dietary_tags` mirrors `allergens`: `id`, `code` (NOT NULL, UNIQUE), `name_de`, `name_en`, timestamps. Seeded with at least `vegan` and `vegetarian` (FR-10).

`menu_item_dietary_tags` mirrors `menu_item_allergens`: composite primary key, `INDEX (dietary_tag_id)`, `ON DELETE RESTRICT` on the tag.

### `import_runs`

Audit trail for FR-8.

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `mensa_location_id` | `bigint` | NOT NULL, FK → `mensa_locations(id)` ON DELETE CASCADE | |
| `source_url` | `text` | NOT NULL | |
| `started_at` | `timestamptz` | NOT NULL | |
| `finished_at` | `timestamptz` | NULL allowed | NULL while running or if the process died |
| `status` | `text` | NOT NULL, CHECK in (`running`, `success`, `failed`) | |
| `items_written` | `integer` | NOT NULL, default 0, CHECK `>= 0` | |
| `error_message` | `text` | NULL allowed | NULL on success |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `INDEX (mensa_location_id, started_at DESC)` — "show the last run" is the only common query.

A failed run writes a row and changes nothing else (FR-8).

## User tables (v2)

### `users`

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `email` | `text` | NOT NULL, UNIQUE | Stored lowercased |
| `display_name` | `text` | NOT NULL | Shown to other students in groups |
| `password_hash` | `text` | NULL allowed | NULL if authentication is external (SSO) |
| `diet_preference` | `text` | NULL allowed, CHECK in (`vegan`, `vegetarian`) | NULL means no diet filter |
| `email_verified_at` | `timestamptz` | NULL allowed | NULL until verified |
| `deleted_at` | `timestamptz` | NULL allowed | Set on deletion request; purged within 30 days (NFR-12) |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `UNIQUE (email)`.
- `INDEX (deleted_at)` — the purge job scans it.

Only fields a requirement needs are stored (NFR-14). No name, address, matriculation number, course of study or date of birth.

> TODO: This table assumes email and password. If authentication becomes university SSO, `password_hash` goes away and an external subject identifier replaces it. Settle FR-16 before writing the migration.

### `user_excluded_allergens`

Server-side copy of the exclusions in FR-11, synced across devices by FR-17.

| Column | Type | Constraints |
| :- | :- | :- |
| `user_id` | `bigint` | NOT NULL, FK → `users(id)` ON DELETE CASCADE |
| `allergen_id` | `bigint` | NOT NULL, FK → `allergens(id)` ON DELETE RESTRICT |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

- `PRIMARY KEY (user_id, allergen_id)`.

## Study group tables (v2)

### `courses`

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `code` | `text` | NOT NULL, UNIQUE | |
| `name` | `text` | NOT NULL | |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

> TODO: FR-22 depends on where courses come from. If there is no catalogue to import, this table is seeded manually and students pick from it rather than typing free text.

### `study_groups`

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `course_id` | `bigint` | NOT NULL, FK → `courses(id)` ON DELETE RESTRICT | |
| `created_by_user_id` | `bigint` | NOT NULL, FK → `users(id)` ON DELETE CASCADE | |
| `title` | `text` | NOT NULL, CHECK length between 3 and 120 | |
| `description` | `text` | NULL allowed | |
| `meeting_mode` | `text` | NOT NULL, CHECK in (`online`, `in_person`, `hybrid`) | |
| `member_limit` | `integer` | NOT NULL, CHECK between 2 and 50 | Enforces FR-24 at the schema level |
| `is_hidden` | `boolean` | NOT NULL, default `false` | Set when reports pass the threshold (FR-27) |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `INDEX (course_id)` — browsing by course is the main query (FR-22).
- `INDEX (created_by_user_id)`.

### `study_group_members`

| Column | Type | Constraints |
| :- | :- | :- |
| `study_group_id` | `bigint` | NOT NULL, FK → `study_groups(id)` ON DELETE CASCADE |
| `user_id` | `bigint` | NOT NULL, FK → `users(id)` ON DELETE CASCADE |
| `role` | `text` | NOT NULL, default `member`, CHECK in (`owner`, `member`) |
| `joined_at` | `timestamptz` | NOT NULL, default `now()` |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

- `PRIMARY KEY (study_group_id, user_id)` — a user cannot join twice.
- `INDEX (user_id)` — "my groups".

The member limit cannot be expressed as a table constraint. Joining must run inside a transaction that locks the group row, counts members, and rejects the join when the count has reached `member_limit` (FR-24). A plain count-then-insert allows two concurrent joins to exceed the limit.

### `study_group_reports`

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `study_group_id` | `bigint` | NOT NULL, FK → `study_groups(id)` ON DELETE CASCADE | |
| `reported_by_user_id` | `bigint` | NOT NULL, FK → `users(id)` ON DELETE CASCADE | |
| `reason` | `text` | NOT NULL | |
| `reviewed_at` | `timestamptz` | NULL allowed | NULL until reviewed |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `UNIQUE (study_group_id, reported_by_user_id)` — one report per user per group.

## Campus tables (v3)

### `buildings`

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `slug` | `text` | NOT NULL, UNIQUE | |
| `name` | `text` | NOT NULL | |
| `address` | `text` | NOT NULL | |
| `latitude` | `numeric(9,6)` | NULL allowed | NULL until confirmed; `numeric`, not float |
| `longitude` | `numeric(9,6)` | NULL allowed | |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

### `building_opening_hours`

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `building_id` | `bigint` | NOT NULL, FK → `buildings(id)` ON DELETE CASCADE | |
| `weekday` | `smallint` | NOT NULL, CHECK between 1 and 7 | ISO-8601: 1 = Monday |
| `opens_at` | `time` | NOT NULL | |
| `closes_at` | `time` | NOT NULL, CHECK `closes_at > opens_at` | |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `INDEX (building_id, weekday)` — FR-30 asks what is open now.

> TODO: Seed from real building data. Do not write addresses, coordinates or hours from memory.

## Index summary

| Table | Index | Serves |
| :- | :- | :- |
| `menus` | `UNIQUE (mensa_location_id, served_on)` | FR-7 idempotent import |
| `menus` | `(served_on)` | FR-1, FR-3 date lookup |
| `menu_items` | `(menu_id)` | menu join |
| `menu_items` | `UNIQUE (menu_id, position, name)` | FR-7 duplicate guard |
| `menu_item_prices` | `UNIQUE (menu_item_id, tier)` | FR-4 |
| `menu_item_allergens` | `(allergen_id)` | FR-11 exclusion |
| `menu_item_dietary_tags` | `(dietary_tag_id)` | FR-10 |
| `import_runs` | `(mensa_location_id, started_at DESC)` | FR-8 last run |
| `users` | `UNIQUE (email)`, `(deleted_at)` | FR-16, NFR-12 purge |
| `study_groups` | `(course_id)` | FR-22 |
| `study_group_members` | `(user_id)` | "my groups" |
| `building_opening_hours` | `(building_id, weekday)` | FR-30 |

Nothing else is indexed until a slow query justifies it.

## Migrations

Numbered, one change each, never edited after running:

1. `001_create_mensa_locations`
2. `002_create_menus`
3. `003_create_menu_items`
4. `004_create_allergens_and_dietary_tags`
5. `005_create_menu_item_prices`
6. `006_create_import_runs`

Later milestones add the user, study group and building tables. Seed data (locations, allergens, dietary tags, courses) stays in separate seed files, never inside a migration.

`updated_at` does not maintain itself. Either a shared trigger sets it on update, or every update statement sets it explicitly. Pick one in migration `001` and apply it consistently.
