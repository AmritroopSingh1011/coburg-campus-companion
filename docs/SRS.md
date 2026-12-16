# Software Requirements Specification (SRS)

Scope and release staging come from `PROJECT_OVERVIEW.md`. Tables and columns come from `DATABASE_DESIGN.md`. Endpoints come from `API_SPECIFICATION.md`.

## Conventions

- `FR-n` is a functional requirement, `NFR-n` a non-functional one. IDs are permanent. A dropped requirement is marked withdrawn, never renumbered or reused.
- "Must" is mandatory. "Should" is wanted but may be deferred; a deferred "should" needs a note saying why.
- Release column: `v1` menus and filters, `v2` accounts and study groups, `v3` campus info.
- Every requirement is phrased so a test can pass or fail on it.

## Functional requirements

### Menus

| ID | Requirement | Release |
| :- | :- | :- |
| FR-1 | The app must show the current day's menu on the start screen without the user navigating, selecting a date or signing in. | v1 |
| FR-2 | Each dish must show its name, category, price for the selected tier, dietary tags and allergen codes. | v1 |
| FR-3 | The user must be able to select any date in the current and next week and see that date's menu. | v1 |
| FR-4 | The user must be able to switch the price tier between `student`, `staff`, `guests` and `special_price`. The choice persists per device and defaults to `student`. All four prices are stored per dish and none is derived from another. | v1 |
| FR-5 | When a date has no menu, the app must say so explicitly and offer the next date that has one. It must not show an empty screen. | v1 |
| FR-6 | When more than one Mensa location is configured, the user must be able to switch between them; the choice persists per device. | v1 |
| FR-7 | A scheduled import must fetch upstream menus and write them to the database. It must be idempotent: importing the same day twice must not create duplicate dishes. | v1 |
| FR-8 | The import must record its outcome (source, start time, status, dishes written). A failed import must not delete or overwrite menus already stored. | v1 |
| FR-9 | When stored menu data is older than its expected refresh interval, the app must still show it and display how old it is. | v1 |

FR-4 is settled as of 07.12.2026: four tiers, keys taken from the source. German display labels are `Student`, `Bedienstete`, `Gäste`, `Sondertarif` — note `Student`, not `Studierende`.

FR-9 is settled as of 12.12.2026: a menu is stale once it is more than 18 hours old. The import runs at 04:30 and 14:30, so a menu written by the later run stays fresh until the next morning's run lands. The operator has not confirmed how often the source itself changes (decision 5 in `DEVELOPMENT_ROADMAP.md`), so 18 hours is a conservative value chosen from our own schedule, not from theirs.

FR-3 is settled as of 12.12.2026: the import fetches today plus six days, and `GET /api/menus` accepts a range of at most 14 days. The source answers one day per request, so the horizon is a request budget rather than a feature: seven days covers the week a student can plan, and days the source does not yet know come back closed rather than missing. Widening the window needs no schema change, only a larger `--days` value.

### Dietary filters

| ID | Requirement | Release |
| :- | :- | :- |
| FR-10 | The user must be able to filter the menu to vegan or vegetarian dishes with one tap, without a page reload. | v1 |
| FR-11 | The user must be able to exclude one or more allergens. Dishes carrying an excluded allergen must be hidden. | v1 |
| FR-12 | Active filters must be visible at all times and clearable in one action. | v1 |
| FR-13 | Filter selections must persist on the device between visits without an account. | v1 |
| FR-14 | When filters hide every dish, the app must say that filters are hiding results and offer to clear them. It must not show an empty screen. | v1 |
| FR-15 | A dish whose allergen data is missing must be shown as unknown, never silently treated as safe, and must be excluded when the user excludes any allergen. | v1 |

FR-15 is a safety requirement. An allergy sufferer must never be shown a dish as safe on absent data.

### Additions from the source review (07.12.2026)

These follow from what the confirmed data source actually publishes. They are appended rather than folded into FR-1 to FR-15 because requirement IDs are permanent.

| ID | Requirement | Release |
| :- | :- | :- |
| FR-31 | A dish priced per 100 g must display its price with that unit and must not be presented as a portion price. | v1 |
| FR-32 | Excluding an allergen code must also exclude every dish carrying one of its sub-codes. Excluding `a` must hide a dish tagged only `a1`; excluding `h` must hide a dish tagged only `h1` to `h8`. | v1 |
| FR-33 | A code the source sends that is not in the seeded allergen or additive list must be recorded against the dish and the dish marked as having incomplete allergen information. It must not be discarded, and the dish must not be shown as free of any allergen. | v1 |
| FR-34 | Additives must be displayed as information only. They must never appear as allergen filter options. | v1 |
| FR-35 | The import must fetch at most twice a day and must send a User-Agent identifying the application and a contact address. | v1 |

FR-32 is the practical form of FR-15. Dishes commonly carry only the sub-code: *Rote Linsenbolognese* is tagged `a1` with no `a`. Exact-match filtering would present it as gluten-free, which is the exact failure FR-15 exists to prevent. This needs a dedicated test, not a general filter test.

FR-33 exists because the published legend carries the footer `Änderungen vorbehalten`. The seeded list is a snapshot and will eventually fall behind.

FR-34 follows from the codes arriving mixed in one list: `1, 14, 16, i, a1` is three additives and two allergens. `1` means `mit Farbstoff`, not an allergen. Offering it as an exclusion would be meaningless at best and misleading at worst.

### Accounts

| ID | Requirement | Release |
| :- | :- | :- |
| FR-16 | A student must be able to register an account and log in. | v2 |
| FR-17 | A logged-in user's dietary filters must sync across their devices, replacing the per-device storage of FR-13. | v2 |
| FR-18 | A user must be able to log out from any screen. | v2 |
| FR-19 | A user must be able to delete their account. Deletion removes their profile and group memberships within 30 days and is irreversible (NFR-12). | v2 |
| FR-20 | Menus and filters must remain fully usable without an account. Only study groups require one. | v2 |

> TODO: FR-16 needs the authentication method: university SSO, verification of an `@hs-coburg.de` address, or email and password. This decides the `users` table and every auth endpoint, so settle it before Phase 2.

### Study groups

| ID | Requirement | Release |
| :- | :- | :- |
| FR-21 | A logged-in user must be able to create a study group with a course, title, description, meeting mode and member limit. | v2 |
| FR-22 | A user must be able to browse and search open groups by course. | v2 |
| FR-23 | A user must be able to join an open group and leave a group they belong to. | v2 |
| FR-24 | A group must not accept members beyond its limit. Attempting to join a full group must fail with a clear message. | v2 |
| FR-25 | The group creator must be able to edit and delete the group. Deleting it removes its memberships. | v2 |
| FR-26 | A group must show its current and maximum member count before the user joins. | v2 |
| FR-27 | A user must be able to report a group. Reported groups are queued for review and hidden after a threshold of reports. | v2 |

> TODO: FR-27 needs a named person responsible for reviewing reports and a report threshold. A public posting feature without moderation is a liability; if nobody will own this, restrict groups to course-based titles with no free text and mark FR-27 withdrawn.

> TODO: FR-22 needs a course list. Confirm whether a course catalogue is available for import or whether students type a course name freely.

### Campus information

| ID | Requirement | Release |
| :- | :- | :- |
| FR-28 | The app must list campus buildings with address and opening hours. | v3 |
| FR-29 | Each building must link to an external map service for directions. | v3 |
| FR-30 | The app must show which facilities are open at the current time. | v3 |

> TODO: FR-28 to FR-30 need the real building list, addresses and opening hours. Do not write these from memory.

## Non-functional requirements

### Performance

| ID | Requirement |
| :- | :- |
| NFR-1 | The menu screen must reach first contentful paint within 2 s on a simulated 3G connection on a mid-range phone. |
| NFR-2 | `GET /api/menus/:date` must respond within 300 ms at the 95th percentile, measured server-side with the database warm. |
| NFR-3 | Applying or clearing a dietary filter must update the list within 100 ms without a network request. |
| NFR-4 | The initial JavaScript bundle must stay under 200 KB gzipped. |
| NFR-30 | The menu screen must keep a cumulative layout shift under 0.1. Nothing above the dish list may appear or change size once the menu loads, and the font swap must not reflow text. |

### Availability

| ID | Requirement |
| :- | :- |
| NFR-5 | An upstream data source failure must not make the app unavailable. The last successful import stays readable (FR-9). |
| NFR-6 | A failed import must raise a visible signal in the import log (FR-8), not fail silently. |

### Security

| ID | Requirement |
| :- | :- |
| NFR-7 | All traffic must use HTTPS in any deployed environment. |
| NFR-8 | All database access must use parameterized queries. String-built SQL is prohibited. |
| NFR-9 | Passwords, if the chosen auth method stores them, must be hashed with a current memory-hard algorithm. Plain or reversibly encrypted passwords are prohibited. |
| NFR-10 | All input must be validated at the API boundary. Responses must not contain stack traces, SQL or internal paths. |
| NFR-11 | Secrets must come from environment variables only. No secret may be committed; every variable is documented in `.env.example`. |

### Privacy and GDPR

| ID | Requirement |
| :- | :- |
| NFR-12 | A user must be able to delete their account and data (FR-19). Deletion completes within 30 days and is irreversible. |
| NFR-13 | A user must be able to export their stored personal data in a machine-readable format. |
| NFR-14 | Only data a listed requirement needs may be stored. Any new personal field needs a requirement justifying it. |
| NFR-15 | Browsing menus must set no tracking cookies and send data to no third party. Filter preferences stay in local device storage (FR-13). |
| NFR-16 | The app must carry a privacy policy and an Impressum reachable from every page. |
| NFR-17 | Application logs must not contain passwords, session tokens or full email addresses. |

> TODO: NFR-16 needs Impressum content and a named data controller. A publicly reachable German site requires both.

### Accessibility

| ID | Requirement |
| :- | :- |
| NFR-18 | The app must meet WCAG 2.1 Level AA. |
| NFR-19 | Every function must be operable by keyboard alone, with a visible focus indicator. |
| NFR-20 | Text must meet a contrast ratio of at least 4.5:1, and interface components at least 3:1. |
| NFR-21 | Dietary and allergen information must never be conveyed by colour alone; it must carry text or an icon with a label. |
| NFR-22 | The app must be usable at 320 px width and at 200% browser zoom without horizontal scrolling. |

NFR-21 follows from FR-15: a colour-blind user must be able to identify an allergen warning.

### Compatibility and language

| ID | Requirement |
| :- | :- |
| NFR-23 | The app must work on current Firefox, Chrome, Safari and Edge, and on iOS Safari and Android Chrome. |
| NFR-24 | The interface must be available in German and English, with German as the default. |
| NFR-25 | Prices must display in euros in German formatting (`3,50 €`). Prices are stored as integer cents. |
| NFR-26 | Dates must display in German format (`07.12.2026`) and be stored and transmitted as ISO `YYYY-MM-DD`. |

### Maintainability

| ID | Requirement |
| :- | :- |
| NFR-27 | TypeScript strict mode is mandatory in both workspaces. `any` is prohibited. |
| NFR-28 | Lint, type check and tests must pass in CI before merge to `main`. |
| NFR-29 | Business logic in services must be unit tested. Every endpoint needs at least one test for its success and its documented error cases. |
| NFR-30 | A fresh clone with a filled `.env` must start with `docker compose up` and no further steps. |

## User stories

Acceptance criteria are written Given / When / Then so they map directly to tests.

### US-1 — Check today's menu (FR-1, FR-2, NFR-1)

As a student between lectures, I want today's menu on open, so I can decide where to eat without navigating.

1. Given it is a day the Mensa serves, when I open the start screen, then today's dishes appear with name, category, price and dietary tags.
2. Given a slow 3G connection, when I open the start screen, then content is painted within 2 s.
3. Given today has no menu, when I open the start screen, then I see that it is closed and a link to the next serving day.

### US-2 — Avoid an allergen (FR-11, FR-15, NFR-21)

As a student with a nut allergy, I want to exclude nuts, so I never consider an unsafe dish.

1. Given I exclude `h` (Schalenfrüchte), when the menu renders, then no dish carrying `h` is listed.
2. Given I exclude `h`, when a dish carries only `h2` (Haselnüsse) and no `h`, then that dish is hidden (FR-32).
3. Given I exclude `a` (Glutenhaltige Getreide), when a dish carries only `a1` (Weizengluten), then that dish is hidden. *Rote Linsenbolognese* is the real fixture for this case.
4. Given I exclude `a1` alone, when a dish carries only `a2`, then that dish is still listed — exclusion runs downward from parent to child, never sideways between siblings.
5. Given a dish has no allergen data, when I exclude any allergen, then that dish is hidden and marked as unknown, not shown as safe.
6. Given a dish carries a code absent from the seeded list, when I exclude any allergen, then that dish is hidden and marked as having incomplete information (FR-33).
7. Given a dish carries an allergen I excluded, when it is displayed anywhere, then the warning is conveyed by text or a labelled icon, not colour alone.
8. Given I set an exclusion, when I return the next day, then it is still applied.
9. Given the filter list is shown, when I look for additive codes such as `1` or `14`, then they are not offered as exclusions (FR-34).

Criteria 2 and 3 are the ones that catch the real defect. A test suite that only covers criterion 1 passes against an implementation that would show an allergy sufferer a gluten dish.

### US-3 — Eat vegan (FR-10, FR-12, FR-14, NFR-3)

As a vegan student, I want one-tap filtering, so I only see what I can eat.

1. Given the full menu is shown, when I tap the vegan filter, then only vegan dishes remain and the list updates within 100 ms.
2. Given the vegan filter is active, when I look at the screen, then the active filter is visible and clearable in one action.
3. Given no dish matches, when the list is empty, then I am told filters are hiding results and offered a clear action.

### US-4 — The data source is down (FR-9, NFR-5, FR-8)

As a student, I want the app to work even when the upstream source fails, so I am not left with nothing.

1. Given the last import failed, when I open the app, then the last successfully imported menu is shown with its age.
2. Given an import fails, when it finishes, then the failure is recorded in the import log and stored menus are unchanged.

### US-5 — Find study partners (FR-21, FR-22, FR-23, FR-24, FR-26)

As a student struggling in a module, I want to find others taking it, so we can prepare together.

1. Given I am logged in, when I create a group with course, title, description, mode and member limit, then it appears in that course's listing.
2. Given I browse a course, when groups exist, then each shows its current and maximum member count before I join.
3. Given a group is full, when I try to join, then the attempt is refused with a message saying it is full.
4. Given I belong to a group, when I leave it, then its member count decreases and I no longer appear as a member.

### US-6 — Delete my account (FR-19, NFR-12, NFR-13)

As a user leaving the university, I want my data gone, so nothing of mine remains.

1. Given I am logged in, when I request deletion and confirm, then my profile and group memberships are removed within 30 days.
2. Given I am logged in, when I request an export, then I receive my stored personal data in a machine-readable format.
3. Given my account is deleted, when I try to log in, then the credentials no longer work.

## Test fixtures

Observed at the Hauptmensa Coburg on 07.12.2026, category `Hauptgericht`. These are **test data only**. They are never seeded: every `menu_items` row comes from an import.

Codes are listed exactly as the source sends them. Prices are in cents, in tier order `student` / `staff` / `guests` / `special_price`.

| Dish name (raw) | Codes | Prices (cents) |
| :- | :- | :- |
| `Sale: Rote Linsenbolognese mit Pasta` | `1, 14, 16, i, a1` | 260 / 330 / 450 / 290 |
| `Sale: Vegane Spaghetti Carbonara` | `1, 16, 18, f, i, a1` | 235 / 305 / 425 / 265 |
| `Sale: Nudeltaschen mit Kürbissauce und Parmesan` | `1, 2, 14, 16, 17, c, g, l, a1` | 295 / 365 / 485 / 325 |
| `Sale: Curry-Hähnchenkeule an Paprikareis, Spinatdip` | `1, 16, g` | 345 / 415 / 535 / 375 |
| `Röstis mit Pilzrahmsoße und Preiselbeeren` | `1, 14, 16, c, g, a1` | 290 / 360 / 480 / 320 |
| `Chili con Carne mit Kräuterreis` | `1, 2, 14` | 420 / 490 / 610 / 450 |

What each fixture is for:

| Fixture | Exercises |
| :- | :- |
| Rote Linsenbolognese | FR-32: tagged `a1` with no `a`; must be hidden when gluten is excluded |
| Vegane Spaghetti Carbonara | A vegan dish that still carries allergens (`f` soy, `i` celery) — vegan is not allergen-free |
| Nudeltaschen | Longest mixed list: five additives and four allergens in one string |
| Curry-Hähnchenkeule | Shortest allergen list; one letter among additives |
| Röstis | No `Sale: ` prefix — proves the prefix is per-dish, not universal |
| Chili con Carne | Additives only, no allergen letters at all. See the open question below |

> TODO: Chili con Carne carries `1, 2, 14` — three additives and no allergen letter. It is not yet known whether this means "declared free of all fourteen allergens" or "allergen data not supplied for this dish". The two readings are opposite in a safety sense. Until the API response settles it, the import must treat a dish with no allergen letters as `has_allergen_data = false` (unknown), which is the safe reading under FR-15. Confirm with the operator and revisit.

The uniform tier offsets visible above (+0.70 / +1.90 / +0.30 €) are an observation about one day. No code may rely on them (FR-4).

## Traceability

Each requirement must be reachable from an endpoint in `API_SPECIFICATION.md` or a table in `DATABASE_DESIGN.md`. A requirement with no endpoint and no table is either unimplemented or should be withdrawn. Check this at the end of each milestone in `DEVELOPMENT_ROADMAP.md`.
