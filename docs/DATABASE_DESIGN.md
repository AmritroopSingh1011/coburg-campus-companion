# Database Design

PostgreSQL. Requirement IDs refer to `SRS.md`.

Source confirmed 07.12.2026. The menu comes from the Studierendenwerk Oberfranken menu service at `https://sls.swo.bayern`, not from the old `studentenwerk-oberfranken.de` domain, which now redirects to `swo.bayern` and returns 404 for the old menu path. See `PROJECT_OVERVIEW.md` for the source details.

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
    MENU_ITEMS       }o--o{ ADDITIVES : "via menu_item_additives"
    MENU_ITEMS       }o--o{ DIETARY_TAGS : "via menu_item_dietary_tags"
    ALLERGENS        ||--o{ ALLERGENS : "parent_code"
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
| `external_id` | `text` | NULL allowed, UNIQUE | Numeric location id at the source (`320`, `390`); NULL only for a location the source does not carry |
| `is_active` | `boolean` | NOT NULL, default `true` | Hides a closed location without deleting history |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

Seed values. Ids and slugs confirmed 07.12.2026 from `GET https://sls.swo.bayern/api/locations`; names and addresses confirmed 12.12.2026 from the operator's own pages, `swo.bayern/mensen-und-cafeterien/hauptmensa-coburg/` and `swo.bayern/mensen-und-cafeterien/mensa-campus-design/`:

| `slug` | `external_id` | `name` | `address` |
| :- | :- | :- | :- |
| `hauptmensa-coburg` | `320` | Hauptmensa Coburg | Eisenacherstraße 7, 96450 Coburg |
| `campus-design-coburg` | `390` | Mensa Campus Design | Am Hofbräuhaus 1, 96450 Coburg |

Older sources list the Hauptmensa at Friedrich-Streib-Straße 2. That is the campus address from the retired domain, not the Mensa's, and must not be seeded.

v1 ships with `hauptmensa-coburg` only. `campus-design-coburg` is seeded but inactive until the import is proven against one location (FR-6).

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
| `name_en` | `text` | NULL allowed | English name from the source's `title_eng`; NULL if not sent |
| `description` | `text` | NULL allowed | Not every dish has one |
| `category` | `text` | NOT NULL, CHECK in (`main`, `vegan`, `night`, `side`, `dessert`, `salad`, `pasta_counter`, `food_truck`) | The source's category key, stored as sent. Display labels are the client's job |
| `price_unit` | `text` | NOT NULL, default `portion`, CHECK in (`portion`, `per_100g`) | The Snack/Salat line is priced per 100 g, not per portion |
| `position` | `integer` | NOT NULL, default 0 | Preserves the source's display order |
| `source_recipe_id` | `integer` | NULL allowed | The source's `rezeptur_id`. Stable across days; helps the import recognise a dish again |
| `has_allergen_data` | `boolean` | NOT NULL, default `false` | False means unknown, never safe (FR-15) |
| `unknown_codes` | `text[]` | NOT NULL, default `'{}'` | Codes the source sent that are not in `allergens` or `additives` |
| `source_hash` | `text` | NOT NULL | Hash of the source fields; lets the import skip unchanged dishes |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

Constraints and indexes:

- `UNIQUE (menu_id, position, name)` — blocks duplicate dishes on re-import (FR-7).
- `INDEX (menu_id)` — the join from `menus`.
- `CHECK (position >= 0)`.

`has_allergen_data` is the safety switch behind FR-15. A dish with no allergen rows and `has_allergen_data = false` is unknown. The API must never present it as free of an allergen.

`unknown_codes` is the second half of that switch. The source sends codes as a comma-separated string such as `1, 14, 16, i, a1`. The import splits on commas, trims, and keeps each code exactly as sent — codes are case-sensitive. A code that matches no seeded row is **not** discarded: it goes in `unknown_codes`, and the dish counts as having incomplete allergen information (FR-33). Dropping an unrecognised code would present a dish as safe on data nobody has checked.

`price_unit` sits on `menu_items`, not on `menu_item_prices`, because the unit is a property of the dish: all four tier prices for a Snack/Salat entry are per 100 g. Putting it on the price row would allow four rows to disagree about what they measure.

`category` stores the source's key, not a German label, for the same reason the price tiers do: the key never changes and works in both languages. The client maps keys to labels (`main` → Hauptgericht, `salad` → Snack, Salat). `price_unit` follows from it: `per_100g` for `salad`, `portion` for everything else.

> TODO: Many dish names arrive prefixed `Sale: `. It is not yet known whether this marks a discount or a serving counter. Store the raw name unchanged until the JSON shows which; do not strip the prefix.

Deferred, not modelled yet: the source also carries a CO2 value per portion and nutrition data. Add columns when a requirement needs them, not before.

### `menu_item_prices`

One row per dish per price tier (FR-4). Four tiers, confirmed 07.12.2026.

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `menu_item_id` | `bigint` | NOT NULL, FK → `menu_items(id)` ON DELETE CASCADE | |
| `tier` | `text` | NOT NULL, CHECK in (`student`, `staff`, `guests`, `special_price`) | The source's own keys, stored verbatim |
| `amount_cents` | `integer` | NOT NULL, CHECK `amount_cents >= 0` | Integer cents, never float |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `UNIQUE (menu_item_id, tier)`.

The tier keys are the ones the source's web page uses in its price selector and URL (`#/2026-12-10/student`). The JSON from `/api/meals` names the same prices `student`, `bedienstete`, `gaeste` and `sonder`; the import maps them (see `API_SPECIFICATION.md`). German display labels are the client's business and are not stored:

| `tier` | Display label |
| :- | :- |
| `student` | Student |
| `staff` | Bedienstete |
| `guests` | Gäste |
| `special_price` | Sondertarif |

The label is `Student`, not `Studierende`. `guests` is plural while the others are singular; that is the page's spelling and is kept rather than normalised.

All four prices are stored per dish, straight from the source. They must **not** be derived from the student price. On 07.12.2026 the observed offsets happened to be uniform (+0.70 / +1.90 / +0.30 €), but that is an observation about one day, not a rule, and a pricing change would silently corrupt three tiers out of four.

The sample dishes recorded in `SRS.md` are fixtures for tests, not seed data. Nothing in `menu_items` or `menu_item_prices` is ever seeded; every row comes from an import.

### `allergens`

Reference list, seeded, not imported per day. Letter codes only.

**Allergens and additives are different things and live in separate tables.** The source sends both in one comma-separated list — `1, 14, 16, i, a1` is three additives and two allergens. Numbers are additives (`mit Farbstoff`, `coffeinhaltig`). Letters are allergens. Merging them would seed "contains colouring" as an allergen and let an allergy filter act on it.

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `code` | `text` | NOT NULL, UNIQUE | The source's code, case-sensitive, verbatim |
| `parent_code` | `text` | NULL allowed, FK → `allergens(code)` | `a` for `a1`–`a5`, `h` for `h1`–`h8`; NULL for a top-level code |
| `name_de` | `text` | NOT NULL | Verbatim from the legend |
| `name_en` | `text` | NULL allowed | Annex II wording; seeded for all 27 codes since 16.12.2026 |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

- `UNIQUE (code)`.
- `INDEX (parent_code)` — every allergen filter resolves children through it.
- `CHECK (parent_code IS NULL OR parent_code <> code)` — a code cannot be its own parent.

#### Seed: allergens (letter codes)

Copied from the site's *Legende → Allergene/Zusatzstoffe* popup on 07.12.2026. Seed character for character; do not correct spelling or expand abbreviations.

| `code` | `parent_code` | `name_de` |
| :- | :- | :- |
| `a` | — | Glutenhaltige Getreide |
| `b` | — | Krebstiere und daraus hergestellte Erzeugnisse |
| `c` | — | Eier und daraus hergestellte Erzeugnisse |
| `d` | — | Fisch und daraus hergestellte Erzeugnisse |
| `e` | — | Erdnüsse und daraus hergestellte Erzeugnisse |
| `f` | — | Sojabohnen und daraus hergestellte Erzeugnisse |
| `g` | — | Milch und daraus hergestellte Erzeugnisse |
| `h` | — | Schalenfrüchte |
| `i` | — | Sellerie und daraus hergestellte Erzeugnisse |
| `j` | — | Senf und daraus hergestellte Erzeugnisse |
| `k` | — | Sesamsamen und daraus hergestellte Erzeugnisse |
| `l` | — | Schwefeldioxid und Sulphite |
| `m` | — | Lupinen und daraus hergestellte Erzeugnisse |
| `n` | — | Weichtiere und daraus hergestellte Erzeugnisse |
| `a1` | `a` | Weizengluten |
| `a2` | `a` | Roggengluten |
| `a3` | `a` | Gerstengluten |
| `a4` | `a` | Hafergluten |
| `a5` | `a` | Dinkelgluten |
| `h1` | `h` | Mandeln |
| `h2` | `h` | Haselnüsse |
| `h3` | `h` | Walnüsse |
| `h4` | `h` | Cashewnüsse |
| `h5` | `h` | Pecannüsse |
| `h6` | `h` | Paranüsse |
| `h7` | `h` | Pistazien |
| `h8` | `h` | Macadamianüsse |

The legend carries the footer `Änderungen vorbehalten`. The seed is therefore a snapshot, not a contract — which is why an unrecognised code must be recorded rather than dropped (FR-33).

`name_en` was filled on 16.12.2026 from Annex II of Regulation (EU) No 1169/2011, Official Journal L 304/43 of 22.11.2011. The fourteen top-level names are quoted from it. The thirteen sub-code names are not in the regulation under these names: the eight nut words are Annex II's own, while `a1`–`a5` read "<cereal> gluten" after the German legend, because the regulation names the cereals on their own.

The German stays the Studierendenwerk's legend wording and is **not** aligned with the regulation, which says `daraus gewonnene Erzeugnisse` where the legend says `daraus hergestellte Erzeugnisse`. The legend is what the operator publishes beside the food, so it is what the seed records.

Entry 7 is the one place the two languages differ in substance: Annex II reads "Milk and products thereof (including lactose)" and the legend omits the parenthesis. The English keeps it.

#### Parent and child codes

A dish usually carries only the sub-code. *Rote Linsenbolognese* is tagged `a1` with no `a`. A filter that matched only exact codes would show it as gluten-free.

Resolution rule, applied wherever allergens are filtered:

> Excluding code `X` excludes every dish carrying `X` **or** any code whose `parent_code` is `X`.

So excluding `a` catches `a`, `a1`, `a2`, `a3`, `a4`, `a5`; excluding `h` catches `h` and `h1`–`h8`. Excluding `a1` alone catches only `a1`. The hierarchy is one level deep and must stay that way: a child whose parent is itself a child is rejected by the import.

### `additives`

Numeric codes. Informational only — never a safety filter.

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `id` | `bigint` | PK, generated always as identity | |
| `code` | `text` | NOT NULL, UNIQUE | `text`, not `integer`: it is a label, never arithmetic |
| `name_de` | `text` | NOT NULL | Verbatim from the legend |
| `name_en` | `text` | NULL allowed | Seeded for all 18 codes since 16.12.2026; see below |
| `created_at` | `timestamptz` | NOT NULL, default `now()` | |
| `updated_at` | `timestamptz` | NOT NULL, default `now()` | |

#### Seed: additives (numeric codes)

| `code` | `name_de` |
| :- | :- |
| `1` | mit Farbstoff |
| `2` | mit Konservierungsstoff |
| `3` | mit Antioxidationsmittel |
| `4` | mit Geschmacksverstärker |
| `5` | geschwefelt |
| `6` | geschwärzt |
| `7` | gewachst |
| `8` | mit Phosphat |
| `9` | mit Süßungsmittel |
| `10` | enthält eine Phenylalaninquelle |
| `11` | kann bei übermässigem Verzehr abführend wirken |
| `12` | coffeinhaltig |
| `13` | chininhaltig |
| `14` | mit Säuerungsmittel |
| `15` | mit Verdickungsmittel |
| `16` | Stabilisator |
| `17` | mit Alkohol |
| `18` | Säureregulator |

Code `11` reads `übermässigem` in the source, with `ss`. Seed it that way. The seed must match what the operator published, not corrected German.

`name_en` is filled for all eighteen. Codes `9`, `10` and `11` are the official English of Annex III of Regulation (EU) No 1169/2011, entries 2.1, 2.3 and 2.4, which happen to cover exactly these three declarations: "with sweetener(s)", "contains a source of phenylalanine" and "excessive consumption may produce laxative effects". The other fifteen are our own translations and carry no legal authority — the German phrases come from national additive labelling rules, which have no official English text. Spelling is British throughout, to match the regulation.

### `menu_item_additives`

| Column | Type | Constraints |
| :- | :- | :- |
| `menu_item_id` | `bigint` | NOT NULL, FK → `menu_items(id)` ON DELETE CASCADE |
| `additive_id` | `bigint` | NOT NULL, FK → `additives(id)` ON DELETE RESTRICT |
| `created_at` | `timestamptz` | NOT NULL, default `now()` |

- `PRIMARY KEY (menu_item_id, additive_id)`.

No index on `additive_id`: additives are displayed, never filtered on. Add one if that changes.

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

Rows record exactly the codes the source sent. A dish tagged `a1` gets one row for `a1` and **no** row for `a`. The parent relationship is not materialised here; it is resolved through `allergens.parent_code` when filtering. Writing the parent in as well would be a second copy of the hierarchy that can drift from the legend.

### `dietary_tags` and `menu_item_dietary_tags`

`dietary_tags` mirrors `additives`: `id`, `code` (NOT NULL, UNIQUE), `name_de`, `name_en`, timestamps. No `parent_code` — these are flat. Seeded with at least `vegan` and `vegetarian` (FR-10).

`menu_item_dietary_tags` mirrors `menu_item_allergens`: composite primary key, `INDEX (dietary_tag_id)`, `ON DELETE RESTRICT` on the tag.

These are a third, separate vocabulary. The source marks dishes with icons. The API sends them as numeric ids in `essenssymbole`; the id table is in `API_SPECIFICATION.md`. The icons are: Schwein, Geflügel, Vegetarisch, Hausgemacht, Rind, Fisch, Tier. Lab/Gelatine/Honig, Regional, Schaf, Meeresfrüchte, Vegan, Kräuterküche, BIO, AOK, Wild, Nachhaltiger Fang, Mensa Vital, Länderküche.

v1 seeds only `vegan` and `vegetarian`, which is all FR-10 needs. The rest are a later dish-tags feature and must not be loaded into `allergens`: "Fisch" as an icon is a menu line, while `d` (Fisch) is an allergen declaration. They are not interchangeable, and treating an icon as an allergen declaration would be a safety defect.

The import maps `54` to `vegan` and `53` to `vegetarian`, and nothing else in v1. Vegan dishes carry `54` without `53`, so the vegetarian filter has to include dishes tagged `vegan`.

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
| `menu_item_prices` | `UNIQUE (menu_item_id, tier)` | FR-4, four tiers |
| `allergens` | `UNIQUE (code)`, `(parent_code)` | FR-32 parent/child resolution |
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
4. `004_create_allergens`
5. `005_create_additives`
6. `006_create_dietary_tags`
7. `007_create_menu_item_prices`
8. `008_create_import_runs`
9. `009_create_menu_item_allergens`
10. `010_create_menu_item_additives`
11. `011_create_menu_item_dietary_tags`

`allergens`, `additives` and `dietary_tags` get one migration each rather than one shared migration. They are three separate vocabularies, and a single migration invites the merge this design exists to prevent. The three link tables come last because each one points at both `menu_items` and one of the three vocabularies, so those tables must exist first.

Later milestones add the user, study group and building tables. Seed data (locations, allergens, additives, dietary tags, courses) stays in separate seed files, never inside a migration.

### Migration runner

Each migration is a pair of plain SQL files, `NNN_name.up.sql` and `NNN_name.down.sql`, in `apps/api/migrations/`. Seed files live in `apps/api/seeds/`. `apps/api/src/db/migrations.ts` applies them; `npm run db:migrate`, `npm run db:rollback` and `npm run db:seed` are the entry points.

The runner keeps its own bookkeeping table, `schema_migrations`. The runner creates it rather than a numbered migration, because it has to exist before the first migration can be recorded.

| Column | Type | Constraints | Note |
| :- | :- | :- | :- |
| `version` | `text` | PK | The three-digit prefix. No surrogate `id`: the version *is* the identity, and a second key would allow two rows for one version |
| `name` | `text` | NOT NULL | |
| `checksum` | `text` | NOT NULL | SHA-256 of the `.up.sql` file as applied |
| `applied_at` | `timestamptz` | NOT NULL, default `now()` | |

No `updated_at` on this table: a row is written once and never changed.

Guarantees, each covered by a test:

1. Every migration runs in its own transaction. A failure leaves earlier migrations applied and the failing one not applied at all, never half of it.
2. A run holds a Postgres advisory lock, so two runs cannot overlap. The second run fails with a clear message rather than waiting, so a stuck deploy is visible instead of silent.
3. The checksum of every applied migration is compared with the file on disk, which is what enforces "never edit a migration that has already run". It covers the `.up.sql` file only, because that is the file that was applied.
4. A pending migration numbered below the highest applied version stops the run.
5. An applied migration whose file has disappeared stops the run.
6. `db:rollback` runs the newest applied migration's `.down.sql` and deletes its row.

`updated_at` does not maintain itself. **Decided in `001`: one shared trigger function.** `001` creates `set_updated_at()`, and every table that has an `updated_at` column gets a `BEFORE UPDATE` trigger using it. Eight tables qualify; the three link tables have no `updated_at` by design, because a link either exists or it does not.

The alternative, setting `updated_at = now()` in every UPDATE statement, was rejected: nothing enforces it, one forgotten statement leaves a stale timestamp, and FR-9's staleness notice reads these columns. A trigger also covers rows changed by hand in `psql` and by the seed files.
