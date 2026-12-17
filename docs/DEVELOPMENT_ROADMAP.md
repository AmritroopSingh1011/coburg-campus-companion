# Development Roadmap

Milestones, in order. Each one is shippable on its own. Requirement IDs refer to `SRS.md`.

The milestones below describe *order of work*, not areas of the codebase, so they interleave those areas: the local environment and CI come before the database, because every later milestone depends on them.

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
5. The `POST /api/meals` request body and response shape are recorded in `API_SPECIFICATION.md`. — **done 09.12.2026**

**Status: done 09.12.2026.**

Deliberately *not* part of M0's definition of done:

- Permission for automated access. An enquiry has gone to the operator; a reply may take weeks. Work proceeds at a low fetch rate with an identifying User-Agent (FR-35) and stops if the operator objects.
- The dish-with-additives-but-no-allergen-letters question. The safe reading is already specified: treat it as unknown (FR-15). A later answer can only relax that, never tighten it.
- Opening hours, buildings, authentication, Impressum, hosting. None of these block M1 to M5.

Blocking M0 on a third party's reply would stall a project that can otherwise proceed. Blocking it on item 5 is correct, because guessing a payload shape produces a schema that silently mismatches reality.

## M1 — Local environment

**Area:** `infra/`, `compose.yaml`.

**Goal:** anyone can start Postgres and an API skeleton with one command.

Scope: `compose.yaml` with pinned `postgres` and `api` images, named volume for database data, healthchecks on both, `api` waiting on `condition: service_healthy`, `.dockerignore`, non-root container user, every variable documented in `.env.example`.

Done when:

1. `docker compose up` on a fresh clone starts both services. — **done**
2. `GET /api/health` returns `200` with `{"status":"ok","database":"ok"}`. — **done**
3. Stopping and restarting keeps database contents (named volume). — **done**, verified by writing a row, running `docker compose down`, restarting and reading it back
4. No secret appears in `compose.yaml`, any Dockerfile or any committed file. — **done**
5. No image uses the `latest` tag. — **done**, `postgres:18.7-alpine` and `node:26.14.0-alpine`

**Status: all five criteria met.** Items 1, 3 and 4 of the global *Definition of done* (lint, tests, green CI) are **not** met and are deferred to M2, which is where the linter, the test runner and the workflow are set up. M1 ships no business logic, so there is nothing yet for a unit test to assert beyond what the healthcheck already proves.

Two decisions worth recording, because both are easy to get wrong later:

- **Postgres 18 stores data in `/var/lib/postgresql/18/docker`**, not the pre-18 `/var/lib/postgresql/data`. `compose.yaml` mounts the whole `/var/lib/postgresql` tree. Mounting the old path appears to work and silently loses the database on restart.
- **The build context is the repo root**, not `apps/api/`, because npm workspaces hoist `package-lock.json`. `.dockerignore` therefore lives at the repo root, where the context is rooted.

## M2 — Continuous integration

**Area:** `.github/workflows/`.

**Goal:** every push and pull request to `main` is checked.

Scope: a single `ci.yml` running `npm ci`, lint, type check, test and build across workspaces, with `actions/setup-node` and `cache: npm`, actions pinned to release tags, and `permissions: contents: read`.

Done when:

1. The workflow runs on push and pull request to `main`. — **done**
2. A deliberately broken lint rule, type error and failing test each fail the job. — **done 09.12.2026**, proven by three runs on the `m2-ci` pull request, one break at a time
3. No `continue-on-error` masks a failure. — **done**, the job stops at the first failing step
4. Node version matches the one in the API image. — **done**, `.nvmrc` holds `26.14.0` and a guard step fails the job if `apps/api/Dockerfile` pins anything else

**Status: done 09.12.2026.** Item 4 of the global *Definition of done* — CI green on `main` — completes when `m2-ci` merges. The workflow is proven both to pass and to fail.

Four decisions worth recording, because each is easy to get wrong later:

- **TypeScript is pinned to `~6.0.3`.** `typescript-eslint` declares `typescript ">=4.8.4 <6.1.0"`, and TypeScript 7.0 ships no compiler API for it to read. Every option in `tsconfig.json` predates 6.0, so the build loses nothing. Installing past the pin needs `--force`, which yields a linter that parses no types and reports no type-aware errors — a green lint step that checks nothing.
- **Two tsconfigs.** `tsconfig.json` spans `src` and `tests` and emits nothing; it is what the editor, the linter and `npm run typecheck` read, so a type error in a test fails CI. `tsconfig.build.json` emits `dist` from `src` alone, so no test reaches the runtime image.
- **Lint is type-aware** (`recommendedTypeChecked`). That is what enforces "no unhandled promises" and "no `any`" from the project's coding rules; plain ESLint can see neither. `node:test`'s `test()` is allow-listed for `no-floating-promises`, because the runner awaits it itself.
- **Tests run on `node:test` with `app.inject()`**, so no test library is installed. The health route takes its database probe as an argument, which is why both the `200` and the `503` case need no database and no port. Tests that require a real Postgres arrive in M3.

Deployment workflows belong to M5b.

## M3 — Database schema

**Area:** `apps/api/src/db/`, migrations.

**No longer blocked.** The schema is fully specified: tiers, units, the allergen and additive legend, and `parent_code` are all settled.

**Goal:** menu tables exist, with constraints enforced in the database.

Scope: migrations `001`–`011` from `DATABASE_DESIGN.md`, plus seed files for locations, allergens, additives and dietary tags.

Done when:

1. Migrations run from empty to current on a clean database, in order. — **done**
2. The `updated_at` strategy chosen in `001` is applied to every table. — **done**, a shared trigger on all eight tables that have the column; a test fails if any such table lacks it
3. Each constraint is proven by a test that expects a failure: duplicate `(mensa_location_id, served_on)`, negative `amount_cents`, a `tier` outside the four allowed values, a `price_unit` outside the two allowed values, deleting an allergen still in use. — **done**, all five, plus an allergen that is its own parent
4. Seed data loads separately from migrations and is re-runnable. — **done**, four files in `apps/api/seeds/`, each `ON CONFLICT DO UPDATE`
5. The allergen seed contains exactly 27 rows: 14 top-level, 5 gluten sub-codes, 8 nut sub-codes. The additive seed contains exactly 18. A test asserts both counts. — **done**
6. Every seeded `parent_code` resolves to an existing `code`, and no seeded row is its own parent. — **done**, and a third check proves no code is a grandchild, keeping the hierarchy one level deep
7. German text in the seed matches the published legend character for character, including `übermässigem` with `ss` in additive `11`. — **done**
8. Rolling back the last migration leaves a working schema. — **done**, the test rolls `011` back, writes a row, and applies it again

Criterion 7 matters because the seed is a transcription of a safety document. A "corrected" spelling is a silent divergence from what the operator published.

**Status: done 12.12.2026.** 23 database tests, 826 ms. Item 4 of the global *Definition of done* — CI green on `main` — completes when `m3-database` merges.

Three decisions worth recording:

- **Each test creates its own database** (`ccc_test_<label>_<random>`) and drops it afterwards. Tests therefore never touch the development database, and they can run in parallel: Postgres advisory locks are scoped to one database, so the lock test cannot interfere with another file. `DATABASE_URL` is used only to reach the server.
- **`npm test` needs no database; `npm run test:db` does.** The fast suite stays runnable with Docker stopped, and the database suite fails rather than skips when no server is reachable, so it can never silently pass. CI runs both as separate steps.
- **The allergen delete test asserts SQLSTATE `23001`, not `23503`.** `ON DELETE RESTRICT` raises `restrict_violation`; a column left on the default `NO ACTION` would raise `foreign_key_violation` instead. Asserting the narrower code is what proves `RESTRICT` is actually in force.

## M4 — Menu import and read API

**Area:** `apps/api/`.

**No longer blocked.** Decisions 4 and 7 were settled on 09.12.2026. The request, response and field mapping are in `API_SPECIFICATION.md`.

**Covers:** FR-1 to FR-9, FR-31 to FR-35.

Scope: the import job and the read endpoints `GET /api/menus/:date`, `GET /api/menus`, `GET /api/locations`, `GET /api/allergens`, `GET /api/additives`, `GET /api/dietary-tags`, `GET /api/import-runs/latest`.

Done when:

1. Importing the same day twice writes no duplicate dishes (FR-7). — **done**, the dish is matched on `(menu_id, position, name)` and updated in place
2. A failed import writes a `failed` row and leaves stored menus untouched (FR-8). — **done**, the write happens in one transaction, so a failure rolls back and only the run row survives
3. A closed day returns `200` with `"status":"closed"` and `nextOpenDate`, not `404` (FR-5). — **done**, and a day that *becomes* closed loses the menu stored earlier
4. A dish with no allergen codes returns `allergenInfo: "missing"` (FR-15). — **done**, proven at the import and again at the response
5. A dish carrying a code absent from the seed returns `allergenInfo: "incomplete"` with the raw code in `unknownCodes`, and the code is logged. Nothing is discarded (FR-33). — **done**
6. The code string `1, 14, 16, i, a1` splits into three additives and two allergens, in separate arrays, with codes preserved exactly and case-sensitively (FR-34). — **done**, `A1` is reported unknown rather than folded into `a1`
7. Every allergen in a response carries `parentCode`, `null` for top-level codes (FR-32). — **done**, on the dish and on `GET /api/allergens`
8. A dish priced per 100 g returns `priceUnit: "per_100g"` (FR-31). — **done**, from the salad category
9. All four tier prices round-trip from source to response without derivation (FR-4). — **done**, and a renamed or stringified price field fails the run instead of defaulting
10. `isStale` is `true` when the import is older than the refresh interval (FR-9). — **done**, 18 hours
11. The fetcher sends the identifying User-Agent and runs at most twice a day (FR-35). — **done**, four tests: the minimum gap, the daily count, `--force` for a manual run, and the real 04:30/14:30 schedule over three days
12. `GET /api/menus/:date` responds within 300 ms at p95 with a warm database (NFR-2). — **done**, p95 1.8 ms over 50 requests
13. Every endpoint rejects malformed input with `400` and the documented error shape. — **done**, including an unknown query parameter and a message that names the field but never the value
14. No endpoint builds SQL by string concatenation (NFR-8). — **done**, enforced by lint, not by review
15. `GET /api/additives` is not reachable from any filter-building code path (FR-34). — **done**, the test asserts every allergen code is a letter code and that the two legends share none

Criterion 12 is measured through `inject()` against the compose database, so it covers the query and the serialisation but not the network. A real p95 over HTTP belongs to M5b, where there is a deployment to measure.

Criterion 14 is proven by an ESLint rule rather than a test: a template literal with a placeholder passed to `.query(` is a lint error (SEC-8). It was checked in both directions — an injectable query planted in a service failed lint, and the only exception in the tree, `CREATE`/`DROP DATABASE` in the test helper, carries a written reason because an identifier cannot be bound.

**Status: done 12.12.2026.** 73 new tests: 30 unit (157 ms, no database) and 43 against Postgres (part of a 66-test database suite, 3.4 s). Lint, type check, build all pass. Item 4 of the global *Definition of done* — CI green on `main` — completes when `m4-import` merges.

Five decisions worth recording:

- **The schedule lives outside the app, and the limit lives in the database.** `npm run import` is a one-shot command, triggered at 04:30 and 14:30; there is no in-process timer that could drift or double-fire after a restart. What actually enforces FR-35 is a guard that reads `import_runs`: a run is skipped if one succeeded less than 6 hours ago, or if two already succeeded on the same Europe/Berlin calendar day. A mis-set trigger therefore cannot over-fetch the source. The daily count is per calendar day and not over a rolling 24 hours: a run finishes after the time that triggered it, so a rolling window would creep later each day and skip every second morning run. A test walks the real schedule over three days for exactly that reason.
- **A menu counts as stale after 18 hours.** The later import is at 14:30, so a menu written then is still fresh through the next morning until the 04:30 run lands. A shorter window would mark every menu stale overnight, when nothing is wrong.
- **Seven days are imported, today plus six.** The source answers per day, so the window is the request count: seven days is one week of planning for at most 7 × 8 requests, and the categories that come back empty are skipped after the first count request.
- **The contact address comes from `IMPORT_CONTACT_EMAIL`, read on demand.** FR-35 needs a real address in the User-Agent, and a client cannot be built without one. The variable is read when the import runs, not at startup, so the API does not refuse to boot over a variable only the import needs.
- **`GET /api/import-runs/latest` ships public, with `source_url` omitted.** The open decision on whether it needs an operator token stays open; until it is settled the endpoint exposes only status, timestamps and counts, never the upstream URL.

One criterion from the security rules has no test yet and should not be faked: SEC-4/THR-5's "a body over 64 KB is rejected with 413" cannot be exercised while every v1 endpoint is a `GET`. `bodyLimit` is configured and the test waits for the first `POST`, in M6.

## M5 — Menu web app

**Area:** `apps/web/`.

**Covers:** FR-10 to FR-15 and FR-31 to FR-34, plus the user-facing half of FR-1 to FR-6.

Scope: the menu screen, date and location switching, price tier selection, dietary and allergen filters in local device storage, German and English, mobile first.

Done when:

1. Today's menu is visible on first load with no navigation (FR-1). — **done**, the week arrives in one request and today is the default day
2. Applying or clearing a filter updates the list within 100 ms and issues no network request (NFR-3). — **done** for the network half: filtering is a synchronous array filter over data already in memory, and the only fetches are the one range request and the allergen list, both at mount. The 100 ms needs a measurement in a browser
3. Filters survive a reload (FR-13). — **done**, and a hand-edited stored value falls back to "show everything" rather than filtering unpredictably
4. Filtering everything out shows a clear-filters prompt, not an empty screen (FR-14). — **done**
5. A dish with unknown allergen data is labelled unknown and hidden when any allergen is excluded (FR-15). — **done**, both `missing` and `incomplete`
6. Excluding `a` hides a dish tagged only `a1`, and excluding `h` hides a dish tagged only `h2` (FR-32). This is a named test, not a case inside a general filter test — *Rote Linsenbolognese* from the fixtures in `SRS.md` is the dish to use. — **done**, `FR-32: Rote Linsenbolognese is hidden when a is excluded`
7. Excluding `a1` does **not** hide a dish tagged only `a2`: exclusion runs parent to child, never between siblings. — **done**
8. Additive codes never appear among the filter options (FR-34). — **done**, the filter screen reads `/api/allergens` only, and a numeric code that reached the filter from storage still excludes nothing
9. A dish priced per 100 g shows the unit next to the price (FR-31). — **done**, on the card and the detail
10. Allergen warnings carry text or a labelled icon, never colour alone (NFR-21). — **done**, the icon is `aria-hidden` and the text carries the meaning
11. Every data fetch handles loading, error and empty states. — **done**, skeleton cards, a retry card, and a closed-day card with the next open day
12. First contentful paint under 2 s on a simulated 3G profile (NFR-1); initial bundle under 200 KB gzipped (NFR-4). — **done**, first contentful paint 1.5 s on the Lighthouse mobile profile, and the bundle is 74.6 KB gzipped, checked in CI by a script that gzips what the build produced
13. Keyboard-only operation works with a visible focus ring (NFR-19). — **done**, a keyboard run reaches every control and the 3 px `:focus-visible` ring shows on each. Every control is a real `button`, `a`, `select` or `input`
14. Usable at 320 px and at 200% zoom with no horizontal scrolling (NFR-22). — **done**, checked in the browser at 320 px and at 200% zoom. The content column is capped and the day strip is the only thing that scrolls sideways, deliberately
15. An accessibility audit reports no WCAG 2.1 AA violations (NFR-18). — **done**, the axe extension reports none, and Lighthouse scores accessibility 100
16. German and English both render; German is the default (NFR-24). — **done**, both render in the browser and German is the default, with a test that both message files carry the same keys
17. Prices read `3,50 €` and dates `07.12.2026` (NFR-25, NFR-26). Tier labels read `Student`, `Bedienstete`, `Gäste`, `Sondertarif`. — **done**, and the German formatting holds in English mode
18. Cumulative layout shift under 0.1 on the menu screen (NFR-30). — **done**, under 0.1 on the re-run. It measured 0.822 because the screen above the list was drawn only once the response arrived; everything above the list is now drawn at the first paint, the import time and the location name have reserved slots, the skeleton carries the category heading, and a metric-matched fallback face keeps the Nunito swap from reflowing text. Lighthouse performance went from 73 to 98

**Status: done 17.12.2026.** 36 web tests, no browser needed; lint, type check, build and the bundle budget pass. Lighthouse on the production build, mobile: performance 98, accessibility 100, best practices 96, SEO 91. The keyboard run, the axe audit, the 320 px and 200% zoom check and the language switch were done by hand in the browser. Item 4 of the global *Definition of done* — CI green on `main` — completes when `m5-web-app` merges.

Verified against real imported data rather than fixtures alone: of the fifteen dishes stored for 16.12.2026, seven carry gluten and every one of them carries `a1` with no bare `a`. Excluding `a` removes all seven. That is criterion 6 on production data.

Four decisions and two gaps worth recording:

- **No router library.** Three screens, and the filter screen is allowed to be a dialog, so screen state is query parameters (`?date=`, `?dish=`, `?view=filters`) driven by `history.pushState`. Query parameters rather than paths means a reload works on any static host with no rewrite rules, which M5b will be glad of.
- **One request for the week.** `GET /api/menus` is called once with a seven-day range. Changing day, changing tier and filtering are all local, which is what makes NFR-3 structurally true rather than a thing to optimise later.
- **Short allergen labels live in the message files, not the database.** The database keeps the legal wording, which the dish detail shows; a card and a checkbox get "Gluten" and "Sellerie". Keeping the short labels beside the other strings puts them under the same-keys test.
- **Responses are parsed, not cast.** An `allergenInfo` value the client does not recognise becomes `missing`, never `complete`. Guessing the safe label on unreadable data is the exact failure FR-15 exists to prevent.
- **v1 excludes by top-level allergen only** (settled 16.12.2026). `UI_DESIGN.md` 4.2 contradicted itself: a sub-code could supposedly be ticked alone, yet sub-codes only appear once the parent is ticked. The sentence is gone and the screen is the specification.

  The logic still accepts a lone sub-code, because stored data can hold one, and it treats it as the safer case: excluding `h4` also hides a dish tagged bare `h`, since an unspecified nut may be the cashew. Widening runs up to the parent and never sideways, so `h1` is untouched. Both directions are tested, and the upward rule fails two tests when removed.
- **The Impressum and Datenschutz links land in M5b** (settled 16.12.2026). `UI_DESIGN.md` 4.1 lists them and NFR-16 requires them, but decision 11 (Impressum content and data controller) is open, so there is nothing to link to and dead links would be worse. M5b needs them before the site is public.

At this point v1 is feature-complete, but it only runs on a developer machine. M5b puts it in front of students.

## M5b — Public deployment — **v1 ships here**

**Area:** `infra/`, `.github/workflows/`.

**Blocked by:** decision 13 (hosting) and decision 11 (Impressum and data controller).

**Covers:** NFR-7, NFR-11, NFR-15, NFR-16, and FR-7 and FR-35 running in production.

**Goal:** a student can open the app on their phone over the internet.

M5 alone cannot ship. The import runs twice a day (FR-7, FR-35) and needs a machine that is always on, and a German site that is publicly reachable needs an Impressum and a privacy policy before it goes live.

Scope: hosting for the API and PostgreSQL, the web build served as static files, a domain, HTTPS, the scheduled import running on the server, a deploy workflow, Impressum and privacy policy pages.

Done when:

1. The app is reachable on its own domain over HTTPS, and plain HTTP redirects to HTTPS (NFR-7).
2. The scheduled import runs on the server, at most twice a day, with no developer machine switched on (FR-7, FR-35).
3. Production secrets exist only in the host's environment settings, never in the repository or an image (NFR-11).
4. A privacy policy and Impressum are reachable from every page (NFR-16).
5. Browsing menus sets no tracking cookies and loads no fonts, scripts or analytics from third parties (NFR-15).
6. Deploying is documented in `README.md` and repeatable by someone other than the author.
7. The definition of done above still holds for everything deployed.
8. Gate 1 of `LAUNCH_CHECKLIST.md` is fully ticked, with evidence for every item.

v1 stores no account data, so backups are not part of M5b. They become required in M6, when user data appears.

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
9. The privacy policy from M5b is updated to cover account data before registration opens (NFR-16).
10. The production database is backed up automatically, and restoring a backup into an empty database has been tested once.
11. Gate 2 of `LAUNCH_CHECKLIST.md` is fully ticked, with evidence for every item.

The Impressum and the first version of the privacy policy moved to M5b, because they gate any public deployment, including a v1-only one. M6 only extends the policy to cover accounts.

## M7 — Campus information — **v3**

**Blocked by:** real building, address and opening-hours data.

**Covers:** FR-28 to FR-30.

Done when:

1. Buildings list with address and opening hours.
2. "Open now" is computed in Europe/Berlin and is correct on both sides of a daylight-saving change.
3. Each building links out to a map service.

## Open decisions

Each blocks the milestone named. They are marked `TODO:` in the docs and need answers before that milestone starts.

Settled:

| # | Decision | Outcome |
| :- | :- | :- |
| 1 | Mensa data source and format | `https://sls.swo.bayern/api`, JSON, location `320` (07.12.2026). Old domain dead; OpenMensa has no Coburg entry; no HTML scraping |
| 2 | Price tiers | Four: `student`, `staff`, `guests`, `special_price`. All stored, none derived (07.12.2026) |
| 3 | Allergen and additive codes | Legend captured verbatim. Allergens and additives separated; `parent_code` added (07.12.2026) |
| 4 | `POST /api/meals` payload and response shape | Recorded in `API_SPECIFICATION.md`, with the field mapping (09.12.2026) |
| 6 | Additives-only dish: allergen-free or data missing? | Data missing. The card carries a labelled warning, "Allergene unbekannt", the dish page adds that the Studierendenwerk names no allergens for it and that this does not mean it is free of them, and any active exclusion hides it (17.12.2026) |
| 7 | How the API marks the dietary icons | Numeric ids in `essenssymbole`: `54` vegan, `53` vegetarian (09.12.2026) |

Still open:

| # | Decision | Blocks | Why it blocks |
| :- | :- | :- | :- |
| 5 | Permitted use and update frequency | M5b | No longer blocks M4: shipped at twice a day with an 18-hour `isStale`, enforced against `import_runs`. Still needed before the site is public, in case the operator asks for a different rate |
| 8 | Authentication method | M6 | Decides the `users` table and every auth endpoint |
| 9 | Course catalogue source | M6 | Decides whether `courses` is imported or seeded |
| 10 | Who reviews reported groups, and the threshold | M6 | Without an owner, FR-27 should be withdrawn and free-text titles dropped |
| 11 | Impressum content and data controller | M5b | Legally required before the site is public |
| 12 | Building, address and opening-hours data | M7 | Cannot be written from memory |
| 13 | Hosting for the API, database and web app | M5b | Decides how the import is scheduled, where secrets live and what it costs. Prefer hosting in the EU: server logs hold IP addresses, which count as personal data under GDPR |
| 14 | Is `GET /api/import-runs/latest` public or operator-only? | M5b | Shipped public with `source_url` omitted, so it leaks no upstream URL. If it stays public it needs no change; if it becomes operator-only it needs the auth from decision 8 |

Nothing blocked the critical path from M1 to M5. M5b needs decisions 5, 11, 13 and 14 before it starts.

Decisions 5 and 6 were marked soft for M4: each had a safe default specified, so M4 proceeded on the default rather than waiting. Both defaults are now in the code and tested, which is why each decision moved to the later milestone that would actually have to change something.

## Order and dependencies

```
M0 planning  (done)
   └─> M1 local environment          ← ready to start, blocked by nothing
          └─> M2 CI
                 └─> M3 database schema        (unblocked 07.12.2026)
                        └─> M4 import + read API
                               └─> M5 web app
                                      └─> M5b public deployment  ──► v1 ships  (needs decisions 11, 13)
                                             ├─> M6 accounts + study groups (needs decisions 8, 10)
                                             └─> M7 campus info (needs decision 12)
```

M6 and M7 are independent of each other and can be done in either order, or dropped if time runs out. M0 to M5b are the minimum that delivers something students can use.

M1 to M5 can all be built now. Start looking at hosting and the Impressum during M4 or M5, so M5b does not wait on them.
