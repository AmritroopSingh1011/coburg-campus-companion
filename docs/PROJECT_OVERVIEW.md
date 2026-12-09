# Project Overview

## Problem

A student deciding whether to eat at the Mensa needs three things: today's dishes, the price they personally pay, and whether a dish fits their diet. They need it on a phone, between lectures, in well under a minute.

Students with allergies or a vegan diet have a harder version of the same problem. They must read every dish description and decode allergen codes before they can rule a dish in or out.

> TODO: Describe where students get Mensa and campus information today (Mensa website, Studentenwerk page, notice board, existing app) and what specifically is slow or unclear about it. This justifies the project and belongs in the final report.

## Target users

| User | Primary need |
| :- | :- |
| Student | Today's menu and price, fast, on a phone |
| Student with dietary restrictions | Filter out dishes they cannot or will not eat |
| Student new to Coburg | Find buildings, rooms and opening hours |
| Student looking for study partners | Find others taking the same course |

Staff and guests can read menus but are not a target group; they pay a different price tier (see `SRS.md`, FR-4).

## Goals

| ID | Goal | Measured by |
| :- | :- | :- |
| G-1 | Show today's menu in one screen, no navigation | Menu visible on first paint of `/` |
| G-2 | Make dietary filtering one tap | Filter applied without a page reload |
| G-3 | Work on a phone on mobile data | First contentful paint under 2 s on a 3G profile |
| G-4 | Stay usable when the upstream menu source is down | Last known menu served with its age shown (FR-9) |
| G-5 | Collect no personal data the app does not need | Only account fields listed in `DATABASE_DESIGN.md` |

## Scope

### In scope

| Area | Included | Release |
| :- | :- | :- |
| Mensa menus | Daily and weekly menus, dishes, prices, allergens | v1 |
| Dietary filters | Vegan, vegetarian, allergen exclusion, persisted per device | v1 |
| Accounts | Registration, login, saved filter preferences | v2 |
| Study groups | Create, browse and join groups per course | v2 |
| Campus info | Buildings, opening hours, map links | v3 |

### Out of scope

| Excluded | Reason |
| :- | :- |
| Payment, topping up a campus card | Needs Studentenwerk systems the project cannot access |
| Ordering or reserving food | The Mensa has no such interface |
| Native iOS and Android apps | Web app only; a phone browser is enough |
| Timetables, grades, course registration | Belongs to the university systems |
| Push notifications | Not needed for v1–v3; revisit after |
| Chat or direct messaging between students | Moderation and GDPR cost outweighs the benefit |

## Stack

| Layer | Choice |
| :- | :- |
| Frontend | React + TypeScript (`apps/web`) |
| Backend | Node.js + TypeScript REST API (`apps/api`) |
| Database | PostgreSQL |
| Local setup | Docker Compose (`compose.yaml`) |
| CI | GitHub Actions (`.github/workflows`) |
| Repository | npm workspaces monorepo (`apps/*`) |
| Hosting | Not decided yet; see `DEVELOPMENT_ROADMAP.md`, decision 13 |

The API never serves upstream menu data straight through. It stores menus in PostgreSQL so the app keeps working when the source is unavailable (G-4).

## Data source

The app does not fetch menus on each request. A scheduled import writes them into the database.

Confirmed 07.12.2026.

| | |
| :- | :- |
| Menu app (human-facing) | `https://sls.swo.bayern/hauptmensa-coburg` |
| Route format | `#/<YYYY-MM-DD>/<tier>`, e.g. `#/2026-12-07/student` |
| API base | `https://sls.swo.bayern/api` |
| Coverage | Monday to Saturday of the current week, plus a "Nächste Woche" button |
| TLS | Valid. No warning |

Endpoints seen:

| Method | Path | Purpose |
| :- | :- | :- |
| `GET` | `/api/locations` | Location list. Coburg Mensa = `320`, Campus Design = `390` |
| `POST` | `/api/meals` | The dishes for one date, location and category |
| `POST` | `/api/categorie` | Dish count per category for one date |
| `POST` | `/api/pdf-options` | PDF export options. Not used |

### The old source is dead

`studentenwerk-oberfranken.de` now redirects to `swo.bayern`, and the old menu path returns 404. Its TLS certificate expired on 08.01.2026, which is where the certificate warning came from. Nothing points at that domain any more, and **TLS verification is never to be disabled anywhere in this project** — the expired certificate was a symptom of a dead host, not an obstacle to work around.

OpenMensa was checked and ruled out: it carries 83 canteens within 90 km of Coburg, including Bamberg, Bayreuth and Würzburg, but no Coburg entry.

### Consequences for the import

1. The page is a client-side application. Saved HTML contains no menu, so **HTML scraping is not an option** and no parser should be written.
2. The import calls the JSON API directly.
3. There is no `robots.txt` on `sls.swo.bayern`. The import therefore fetches at most twice a day and identifies itself with a User-Agent carrying the application name and a contact address (FR-35).

Request and response formats were captured from the browser's network inspector on 09.12.2026 and are recorded in `API_SPECIFICATION.md`, together with the field mapping for the import.

## Open questions

These block specific requirements and are marked `TODO:` where they appear.

Settled on 07.12.2026:

- ~~Mensa data source and format~~ — `https://sls.swo.bayern/api`, JSON, location `320`.
- ~~Price tiers~~ — four: `student`, `staff`, `guests`, `special_price`.
- ~~Allergen and additive codes~~ — legend captured verbatim; seeded in `DATABASE_DESIGN.md`.

Settled on 09.12.2026:

- ~~`POST /api/meals` request body and response shape~~ — recorded in `API_SPECIFICATION.md`.
- ~~How the API represents the dietary icons~~ — numeric ids in `essenssymbole`; `54` vegan, `53` vegetarian.

Still open:

1. Whether automated access is permitted, and the menu's update frequency. Enquiry sent to the operator.
2. A dish with additives but no allergen letters: declared allergen-free, or data not supplied? Treated as unknown until answered.
3. Mensa opening hours and serving times.
4. Campus locations and buildings to cover.
5. How students authenticate: university SSO, `@hs-coburg.de` email verification, or plain email and password.
6. Who reviews reported study groups, and the report threshold.
7. Impressum content and the named data controller.
8. Where to host the API, database and web app.
