# Development Roadmap

Milestones, in order. Each one is shippable on its own. Requirement IDs refer to `SRS.md`.

The phase numbers in the root `CLAUDE.md` describe *areas of the codebase* and their rules. The milestones below describe *order of work*, so they interleave those areas: the local environment and CI come before the database, because every later milestone depends on them.

## Definition of done

A milestone is done only when all of these hold. "It runs on my machine" is not done.

1. Lint passes in both workspaces.
2. Type check passes with TypeScript strict mode, no `any` (NFR-27).
3. Tests pass, covering each new service and each documented error case (NFR-29).
4. CI is green on `main` (NFR-28).
5. Docs changed in the same commit as the code that changed them.
6. A fresh clone plus a filled `.env` starts with `docker compose up` (NFR-30).
7. The requirement coverage table in `API_SPECIFICATION.md` still matches reality.

## M0 — Planning

**Goal:** the docs are complete enough to build from.

Done when:

1. All five docs in `docs/` are written. — **done**
2. The data source is confirmed: provider, base URL, location id, transport. — **done 07.12.2026**
3. Price tiers are confirmed and recorded. — **done**, four tiers
4. The allergen and additive legend is captured verbatim and written into `DATABASE_DESIGN.md` as seed data. — **done**
5. The `POST /api/meals` request body and response shape are recorded in `API_SPECIFICATION.md`. — **open**

**Status: done except item 5.** That one open item is the only thing left in M0, and it blocks M4, not M1 or M2.

Deliberately *not* part of M0's definition of done:

- Permission for automated access. An enquiry has gone to the operator; a reply may take weeks. Work proceeds at a low fetch rate with an identifying User-Agent (FR-35) and stops if the operator objects.
- The dish-with-additives-but-no-allergen-letters question. The safe reading is already specified: treat it as unknown (FR-15). A later answer can only relax that, never tighten it.
- Opening hours, buildings, authentication, Impressum. None of these block M1 to M5.

Blocking M0 on a third party's reply would stall a project that can otherwise proceed. Blocking it on item 5 is correct, because guessing a payload shape produces a schema that silently mismatches reality.

## M1 — Local environment

**Area:** `infra/`, `compose.yaml` — rules in `infra/CLAUDE.md`.

**Goal:** anyone can start Postgres and an API skeleton with one command.

Scope: `compose.yaml` with pinned `postgres` and `api` images, named volume for database data, healthchecks on both, `api` waiting on `condition: service_healthy`, `.dockerignore`, non-root container user, every variable documented in `.env.example`.

Done when:

1. `docker compose up` on a fresh clone starts both services.
2. `GET /api/health` returns `200` with `{"status":"ok","database":"ok"}`.
3. Stopping and restarting keeps database contents (named volume).
4. No secret appears in `compose.yaml`, any Dockerfile or any committed file.
5. No image uses the `latest` tag.

## M2 — Continuous integration

**Area:** `.github/workflows/` — rules in `.github/workflows/CLAUDE.md`.

**Goal:** every push and pull request to `main` is checked.

Scope: a single `ci.yml` running `npm ci`, lint, type check, test and build across workspaces, with `actions/setup-node` and `cache: npm`, actions pinned to release tags, and `permissions: contents: read`.

Done when:

1. The workflow runs on push and pull request to `main`.
2. A deliberately broken lint rule, type error and failing test each fail the job.
3. No `continue-on-error` masks a failure.
4. Node version matches the one in the API image.

Deployment workflows are out of scope until a deploy target exists.

## M3 — Database schema

**Area:** `apps/api/src/db/`, migrations — rules in `.claude/rules/database.md`.

**No longer blocked.** The schema is fully specified: tiers, units, the allergen and additive legend, and `parent_code` are all settled. Only the import's field mapping waits on decision 4, and that belongs to M4.

**Goal:** menu tables exist, with constraints enforced in the database.

Scope: migrations `001`–`008` from `DATABASE_DESIGN.md`, plus seed files for locations, allergens, additives and dietary tags.

Done when:

1. Migrations run from empty to current on a clean database, in order.
2. The `updated_at` strategy chosen in `001` is applied to every table.
3. Each constraint is proven by a test that expects a failure: duplicate `(mensa_location_id, served_on)`, negative `amount_cents`, a `tier` outside the four allowed values, a `price_unit` outside the two allowed values, deleting an allergen still in use.
4. Seed data loads separately from migrations and is re-runnable.
5. The allergen seed contains exactly 27 rows: 14 top-level, 5 gluten sub-codes, 8 nut sub-codes. The additive seed contains exactly 18. A test asserts both counts.
6. Every seeded `parent_code` resolves to an existing `code`, and no seeded row is its own parent.
7. German text in the seed matches the published legend character for character, including `übermässigem` with `ss` in additive `11`.
8. Rolling back the last migration leaves a working schema.

Criterion 7 matters because the seed is a transcription of a safety document. A "corrected" spelling is a silent divergence from what the operator published.

## M4 — Menu import and read API

**Area:** `apps/api/` — rules in `apps/api/CLAUDE.md`.

**Blocked by:** decision 4, the `POST /api/meals` payload. The read endpoints can be built against seeded fixtures before it arrives; the fetcher cannot.

**Covers:** FR-1 to FR-9, FR-31 to FR-35.

Scope: the import job and the read endpoints `GET /api/menus/:date`, `GET /api/menus`, `GET /api/locations`, `GET /api/allergens`, `GET /api/additives`, `GET /api/dietary-tags`, `GET /api/import-runs/latest`.

Done when:

1. Importing the same day twice writes no duplicate dishes (FR-7).
2. A failed import writes a `failed` row and leaves stored menus untouched (FR-8).
3. A closed day returns `200` with `"status":"closed"` and `nextOpenDate`, not `404` (FR-5).
4. A dish with no allergen codes returns `allergenInfo: "missing"` (FR-15).
5. A dish carrying a code absent from the seed returns `allergenInfo: "incomplete"` with the raw code in `unknownCodes`, and the code is logged. Nothing is discarded (FR-33).
6. The code string `1, 14, 16, i, a1` splits into three additives and two allergens, in separate arrays, with codes preserved exactly and case-sensitively (FR-34).
7. Every allergen in a response carries `parentCode`, `null` for top-level codes (FR-32).
8. A dish priced per 100 g returns `priceUnit: "per_100g"` (FR-31).
9. All four tier prices round-trip from source to response without derivation (FR-4).
10. `isStale` is `true` when the import is older than the refresh interval (FR-9).
11. The fetcher sends the identifying User-Agent and runs at most twice a day (FR-35).
12. `GET /api/menus/:date` responds within 300 ms at p95 with a warm database (NFR-2).
13. Every endpoint rejects malformed input with `400` and the documented error shape.
14. No endpoint builds SQL by string concatenation (NFR-8).
15. `GET /api/additives` is not reachable from any filter-building code path (FR-34).

## M5 — Menu web app — **v1 ships here**

**Area:** `apps/web/` — rules in `apps/web/CLAUDE.md`.

**Covers:** FR-10 to FR-15 and FR-31 to FR-34, plus the user-facing half of FR-1 to FR-6.

Scope: the menu screen, date and location switching, price tier selection, dietary and allergen filters in local device storage, German and English, mobile first.

Done when:

1. Today's menu is visible on first load with no navigation (FR-1).
2. Applying or clearing a filter updates the list within 100 ms and issues no network request (NFR-3).
3. Filters survive a reload (FR-13).
4. Filtering everything out shows a clear-filters prompt, not an empty screen (FR-14).
5. A dish with unknown allergen data is labelled unknown and hidden when any allergen is excluded (FR-15).
6. Excluding `a` hides a dish tagged only `a1`, and excluding `h` hides a dish tagged only `h2` (FR-32). This is a named test, not a case inside a general filter test — *Rote Linsenbolognese* from the fixtures in `SRS.md` is the dish to use.
7. Excluding `a1` does **not** hide a dish tagged only `a2`: exclusion runs parent to child, never between siblings.
8. Additive codes never appear among the filter options (FR-34).
9. A dish priced per 100 g shows the unit next to the price (FR-31).
10. Allergen warnings carry text or a labelled icon, never colour alone (NFR-21).
11. Every data fetch handles loading, error and empty states.
12. First contentful paint under 2 s on a simulated 3G profile (NFR-1); initial bundle under 200 KB gzipped (NFR-4).
13. Keyboard-only operation works with a visible focus ring (NFR-19).
14. Usable at 320 px and at 200% zoom with no horizontal scrolling (NFR-22).
15. An accessibility audit reports no WCAG 2.1 AA violations (NFR-18).
16. German and English both render; German is the default (NFR-24).
17. Prices read `3,50 €` and dates `07.12.2026` (NFR-25, NFR-26). Tier labels read `Student`, `Bedienstete`, `Gäste`, `Sondertarif`.

At this point the app is useful to a student even though nothing after M5 exists.

## M6 — Accounts and study groups — **v2**

**Blocked by:** the authentication decision (FR-16) and the moderation owner (FR-27).

**Covers:** FR-16 to FR-27, NFR-12, NFR-13.

Scope: registration, login, logout, preference sync, account deletion and export, course listing, study group create, browse, join, leave, edit, delete and report.

Done when:

1. Menus and filters still work with no account (FR-20).
2. Two concurrent joins on a group with one seat free produce one success and one `409 GROUP_FULL` (FR-24). This needs a concurrency test, not a sequential one.
3. Leaving as owner returns `409`; deleting the group cascades memberships.
4. Login returns an identical `401` for an unknown email and a wrong password.
5. Passwords are stored only as memory-hard hashes (NFR-9).
6. Account deletion invalidates the session immediately and purges within 30 days (NFR-12).
7. Export returns the user's stored data in machine-readable form (NFR-13).
8. No log line contains a password, token or full email address (NFR-17).
9. A privacy policy and Impressum are reachable from every page (NFR-16).

Requirement 9 is a legal prerequisite for a publicly reachable German site, not a nice-to-have. It gates any public deployment, including a v1-only one.

## M7 — Campus information — **v3**

**Blocked by:** real building, address and opening-hours data.

**Covers:** FR-28 to FR-30.

Done when:

1. Buildings list with address and opening hours.
2. "Open now" is computed in Europe/Berlin and is correct on both sides of a daylight-saving change.
3. Each building links out to a map service.

## Open decisions

Each blocks the milestone named. They are marked `TODO:` in the docs and need answers before that milestone starts.

Settled 07.12.2026:

| # | Decision | Outcome |
| :- | :- | :- |
| 1 | Mensa data source and format | `https://sls.swo.bayern/api`, JSON, location `320`. Old domain dead; OpenMensa has no Coburg entry; no HTML scraping |
| 2 | Price tiers | Four: `student`, `staff`, `guests`, `special_price`. All stored, none derived |
| 3 | Allergen and additive codes | Legend captured verbatim. Allergens and additives separated; `parent_code` added |

Still open:

| # | Decision | Blocks | Why it blocks |
| :- | :- | :- | :- |
| 4 | `POST /api/meals` payload and response shape | M0, M4 | The field mapping into `menu_items` depends on it. Guessing produces a schema that mismatches reality |
| 5 | Permitted use and update frequency | M4 (soft) | Sets the fetch schedule and `isStale`. Enquiry sent; work proceeds at a low rate meanwhile |
| 6 | Additives-only dish: allergen-free or data missing? | M4 (soft) | Specified as unknown until answered, which is the safe reading |
| 7 | How the API marks the dietary icons | M4 | Needed to map `vegan` and `vegetarian` for FR-10 |
| 8 | Authentication method | M6 | Decides the `users` table and every auth endpoint |
| 9 | Course catalogue source | M6 | Decides whether `courses` is imported or seeded |
| 10 | Who reviews reported groups, and the threshold | M6 | Without an owner, FR-27 should be withdrawn and free-text titles dropped |
| 11 | Impressum content and data controller | M6, any public deploy | Legally required |
| 12 | Building, address and opening-hours data | M7 | Cannot be written from memory |

Decision 4 is the only one blocking the critical path, and it blocks M4 — not M1 or M2. Those can start now.

Decisions 5 and 6 are marked soft: each has a safe default already specified, so M4 can proceed and be tightened later rather than waiting.

## Order and dependencies

```
M0 planning  (done except the /api/meals payload)
   └─> M1 local environment          ← ready to start, blocked by nothing
          └─> M2 CI
                 └─> M3 database schema        (unblocked 07.12.2026)
                        └─> M4 import + read API   (needs decision 4)
                               └─> M5 web app  ──► v1 ships
                                      ├─> M6 accounts + study groups (needs decisions 8, 10, 11)
                                      └─> M7 campus info (needs decision 12)
```

M6 and M7 are independent of each other and can be done in either order, or dropped if time runs out. M0 to M5 are the minimum that delivers something students can use.

M1, M2 and M3 can all be built now. Decision 4 only bites at M4, and even there the read endpoints can be developed against fixtures while the fetcher stays a stub.
