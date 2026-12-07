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

1. All five docs in `docs/` are written.
2. Every `TODO:` that blocks M3 or M4 is resolved (see *Open decisions*).
3. The data source is confirmed and its terms permit automated access.

Status: docs written. Open decisions remain.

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

**Blocked by:** the data source decision. The shape of `menu_items`, `menu_item_prices` and `allergens` follows what the source publishes.

**Goal:** menu tables exist, with constraints enforced in the database.

Scope: migrations `001`–`006` from `DATABASE_DESIGN.md`, plus seed files for locations, allergens and dietary tags.

Done when:

1. Migrations run from empty to current on a clean database, in order.
2. The `updated_at` strategy chosen in `001` is applied to every table.
3. Each constraint is proven by a test that expects a failure: duplicate `(mensa_location_id, served_on)`, negative `amount_cents`, deleting an allergen still in use.
4. Seed data loads separately from migrations and is re-runnable.
5. Rolling back the last migration leaves a working schema.

## M4 — Menu import and read API

**Area:** `apps/api/` — rules in `apps/api/CLAUDE.md`.

**Covers:** FR-1 to FR-9.

Scope: the import job and the read endpoints `GET /api/menus/:date`, `GET /api/menus`, `GET /api/locations`, `GET /api/allergens`, `GET /api/dietary-tags`, `GET /api/import-runs/latest`.

Done when:

1. Importing the same day twice writes no duplicate dishes (FR-7).
2. A failed import writes a `failed` row and leaves stored menus untouched (FR-8).
3. A closed day returns `200` with `"status":"closed"` and `nextOpenDate`, not `404` (FR-5).
4. A dish with no allergen data returns `hasAllergenData: false` (FR-15).
5. `isStale` is `true` when the import is older than the refresh interval (FR-9).
6. `GET /api/menus/:date` responds within 300 ms at p95 with a warm database (NFR-2).
7. Every endpoint rejects malformed input with `400` and the documented error shape.
8. No endpoint builds SQL by string concatenation (NFR-8).

## M5 — Menu web app — **v1 ships here**

**Area:** `apps/web/` — rules in `apps/web/CLAUDE.md`.

**Covers:** FR-10 to FR-15, and the user-facing half of FR-1 to FR-6.

Scope: the menu screen, date and location switching, price tier selection, dietary and allergen filters in local device storage, German and English, mobile first.

Done when:

1. Today's menu is visible on first load with no navigation (FR-1).
2. Applying or clearing a filter updates the list within 100 ms and issues no network request (NFR-3).
3. Filters survive a reload (FR-13).
4. Filtering everything out shows a clear-filters prompt, not an empty screen (FR-14).
5. A dish with unknown allergen data is labelled unknown and hidden when any allergen is excluded (FR-15).
6. Allergen warnings carry text or a labelled icon, never colour alone (NFR-21).
7. Every data fetch handles loading, error and empty states.
8. First contentful paint under 2 s on a simulated 3G profile (NFR-1); initial bundle under 200 KB gzipped (NFR-4).
9. Keyboard-only operation works with a visible focus ring (NFR-19).
10. Usable at 320 px and at 200% zoom with no horizontal scrolling (NFR-22).
11. An accessibility audit reports no WCAG 2.1 AA violations (NFR-18).
12. German and English both render; German is the default (NFR-24).
13. Prices read `3,50 €` and dates `07.12.2026` (NFR-25, NFR-26).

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

| # | Decision | Blocks | Why it blocks |
| :- | :- | :- | :- |
| 1 | Mensa data source, format, permitted use | M3, M4 | Decides the menu tables and the whole import |
| 2 | Price tiers and their names | M3, M4 | Decides the `tier` CHECK constraint and FR-4 |
| 3 | Official allergen code list | M3 | Seed data; a wrong code is a safety defect |
| 4 | Expected refresh interval | M4 | Defines `isStale` in FR-9 |
| 5 | Authentication method | M6 | Decides the `users` table and every auth endpoint |
| 6 | Course catalogue source | M6 | Decides whether `courses` is imported or seeded |
| 7 | Who reviews reported groups, and the threshold | M6 | Without an owner, FR-27 should be withdrawn and free-text titles dropped |
| 8 | Impressum content and data controller | M6, any public deploy | Legally required |
| 9 | Building, address and opening-hours data | M7 | Cannot be written from memory |

Decisions 1 to 4 are the urgent ones: nothing past M2 can start without decision 1.

## Order and dependencies

```
M0 planning
   └─> M1 local environment
          └─> M2 CI
                 └─> M3 database schema        (needs decision 1)
                        └─> M4 import + read API
                               └─> M5 web app  ──► v1 ships
                                      ├─> M6 accounts + study groups (needs decisions 5, 7, 8)
                                      └─> M7 campus info (needs decision 9)
```

M6 and M7 are independent of each other and can be done in either order, or dropped if time runs out. M0 to M5 are the minimum that delivers something students can use.
