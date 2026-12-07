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

The API never serves upstream menu data straight through. It stores menus in PostgreSQL so the app keeps working when the source is unavailable (G-4).

## Data source

The app does not scrape menus on each request. A scheduled import writes menus into the database.

> TODO: Confirm the Mensa data source and its terms of use before any import code is written — provider, URL, format (JSON, XML, iCal, HTML), update frequency, and whether automated access is permitted. Everything in `DATABASE_DESIGN.md` under `menus` and `menu_items` depends on this.

## Open questions

These block specific requirements and are marked `TODO:` where they appear.

1. Mensa data source, format and permission to use it.
2. Mensa opening hours and serving times.
3. Price tiers and current prices for student, staff and guest.
4. Campus locations and buildings to cover.
5. How students authenticate: university SSO, `@hs-coburg.de` email verification, or plain email and password.
