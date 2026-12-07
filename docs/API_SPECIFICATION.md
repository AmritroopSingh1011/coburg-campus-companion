# API Specification

REST over HTTPS. JSON request and response bodies. Requirement IDs refer to `SRS.md`; tables to `DATABASE_DESIGN.md`. Route and code rules come from `apps/api/CLAUDE.md`.

## Conventions

| Topic | Rule |
| :- | :- |
| Base path | `/api` |
| Paths | Lowercase, plural nouns, kebab-case (`/api/study-groups`) |
| Dates | ISO `YYYY-MM-DD` in paths, query strings and bodies (NFR-26) |
| Times | ISO-8601 with offset (`2026-12-07T10:15:00+01:00`) |
| Money | Integer cents, never a decimal (NFR-25). Formatting is the client's job |
| Content type | `application/json; charset=utf-8` |
| Unknown fields | Rejected with `400`, not ignored |
| Auth | Bearer token in `Authorization`, from v2 onward |

### Filtering happens on the client

NFR-3 requires filters to apply within 100 ms with no network request. The menu endpoints therefore return every dish with its complete allergen and dietary-tag data, and the web app filters locally. There is deliberately no `?vegan=true` parameter.

This also satisfies FR-15: the client receives `hasAllergenData`, so it can mark a dish unknown rather than assume it is safe.

### Error shape

Every error uses one shape:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "served_on must be a date in the format YYYY-MM-DD"
  }
}
```

| Code | Status | Meaning |
| :- | :- | :- |
| `VALIDATION_FAILED` | 400 | A parameter or body field is missing or malformed |
| `UNAUTHENTICATED` | 401 | Missing, expired or invalid token |
| `FORBIDDEN` | 403 | Authenticated but not allowed |
| `NOT_FOUND` | 404 | The resource does not exist |
| `ALREADY_EXISTS` | 409 | Would violate a uniqueness rule |
| `GROUP_FULL` | 409 | Member limit reached (FR-24) |
| `INTERNAL_ERROR` | 500 | Unhandled fault |

Messages are safe to display. They never contain SQL, stack traces or internal paths (NFR-10).

A closed day is **not** an error. It returns `200` with `"status": "closed"` (FR-5).

---

## Menus (v1)

### `GET /api/menus/:date`

One day's menu for one location (FR-1, FR-2, FR-3).

| Parameter | In | Required | Notes |
| :- | :- | :- | :- |
| `date` | path | yes | ISO date, or the literal `today` |
| `location` | query | no | Location slug; defaults to the single active location |

Response `200`:

```json
{
  "date": "2026-12-08",
  "status": "open",
  "location": { "slug": "mensa-campus-design", "name": "Mensa Campus Design" },
  "importedAt": "2026-12-08T04:30:00+01:00",
  "isStale": false,
  "items": [
    {
      "id": 4812,
      "name": "Linseneintopf mit Räuchertofu",
      "description": "mit Brötchen",
      "category": "Hauptgericht",
      "position": 1,
      "hasAllergenData": true,
      "allergens": [{ "code": "Gl", "nameDe": "Glutenhaltiges Getreide", "nameEn": "Cereals containing gluten" }],
      "dietaryTags": [{ "code": "vegan", "nameDe": "Vegan", "nameEn": "Vegan" }],
      "prices": [
        { "tier": "student", "amountCents": 350 },
        { "tier": "staff", "amountCents": 520 },
        { "tier": "guest", "amountCents": 640 }
      ]
    }
  ]
}
```

The values above are illustrative. Real dish names, allergen codes and prices come from the data source.

Response `200` when the Mensa is closed (FR-5):

```json
{
  "date": "2026-12-13",
  "status": "closed",
  "location": { "slug": "mensa-campus-design", "name": "Mensa Campus Design" },
  "nextOpenDate": "2026-12-15",
  "items": []
}
```

`isStale` is `true` when `importedAt` is older than the expected refresh interval. The client shows the age rather than hiding the menu (FR-9).

| Status | When |
| :- | :- |
| 200 | Menu returned, open or closed |
| 400 | `date` is not a valid ISO date or `today` |
| 404 | `location` slug does not exist |
| 500 | Unhandled fault |

### `GET /api/menus`

A date range, for the week view (FR-3).

| Parameter | In | Required | Notes |
| :- | :- | :- | :- |
| `from` | query | yes | ISO date |
| `to` | query | yes | ISO date, on or after `from`, at most 14 days later |
| `location` | query | no | Location slug |

Response `200`: `{ "days": [ /* same object as GET /api/menus/:date */ ] }`

Closed days appear with `"status": "closed"` so the client can render a complete week.

| Status | When |
| :- | :- |
| 200 | Range returned |
| 400 | Missing or malformed dates, `to` before `from`, or range over 14 days |
| 404 | Unknown `location` |

### `GET /api/locations`

Active locations for the switcher (FR-6). Response `200`:

```json
{ "locations": [{ "slug": "mensa-campus-design", "name": "Mensa Campus Design", "address": "TODO" }] }
```

### `GET /api/allergens`

The exclusion list the filter UI renders (FR-11). Response `200`:

```json
{ "allergens": [{ "id": 3, "code": "Gl", "nameDe": "Glutenhaltiges Getreide", "nameEn": "Cereals containing gluten" }] }
```

### `GET /api/dietary-tags`

As above, for FR-10. Returns `vegan` and `vegetarian` at minimum.

### `GET /api/health`

Liveness and readiness for the Docker healthcheck (`infra/CLAUDE.md`) and CI.

Response `200`: `{ "status": "ok", "database": "ok" }`
Response `503`: `{ "status": "degraded", "database": "unreachable" }`

Returns no version numbers, secrets or build paths.

### `GET /api/import-runs/latest`

Last import outcome per location (FR-8). Response `200`:

```json
{
  "runs": [
    {
      "location": "mensa-campus-design",
      "status": "success",
      "startedAt": "2026-12-08T04:30:00+01:00",
      "finishedAt": "2026-12-08T04:30:12+01:00",
      "itemsWritten": 14,
      "errorMessage": null
    }
  ]
}
```

> TODO: Decide whether this endpoint is public or requires an operator token. It exposes no personal data but does reveal source URLs, so `source_url` is omitted from the response until that is settled.

---

## Authentication (v2)

> TODO: Every endpoint in this section assumes email-and-password registration. If FR-16 becomes university SSO, `/auth/register` and `/auth/login` are replaced by an authorization-code redirect flow. Settle FR-16 before implementing.

### `POST /api/auth/register`

Request:

```json
{ "email": "student@hs-coburg.de", "password": "<at least 12 characters>", "displayName": "Alex" }
```

Response `201`: `{ "user": { "id": 91, "email": "student@hs-coburg.de", "displayName": "Alex" } }`

| Status | When |
| :- | :- |
| 201 | Account created |
| 400 | Invalid email, password under 12 characters, or missing `displayName` |
| 409 | Email already registered |

The response never includes a password hash. Registration does not log the user in; verification comes first.

### `POST /api/auth/login`

Request: `{ "email": "...", "password": "..." }`

Response `200`: `{ "token": "<bearer token>", "expiresAt": "2026-12-15T10:15:00+01:00" }`

| Status | When |
| :- | :- |
| 200 | Authenticated |
| 400 | Missing field |
| 401 | Wrong credentials, unverified or deleted account |

`401` is identical for an unknown email and a wrong password, so the endpoint cannot be used to discover which addresses are registered.

### `POST /api/auth/logout`

Invalidates the current token. `204` on success, `401` without a valid token.

---

## Current user (v2)

### `GET /api/me`

Response `200`: `{ "id": 91, "email": "...", "displayName": "Alex", "dietPreference": "vegan", "excludedAllergenIds": [3, 7] }`

### `PUT /api/me/preferences`

Server-side filters, synced across devices (FR-17).

Request: `{ "dietPreference": "vegan", "excludedAllergenIds": [3, 7] }`

`dietPreference` accepts `vegan`, `vegetarian` or `null`.

| Status | When |
| :- | :- |
| 200 | Saved, returns the stored preferences |
| 400 | Unknown diet value or an allergen id that does not exist |
| 401 | Not authenticated |

### `GET /api/me/export`

Machine-readable export of the user's stored data (NFR-13). Response `200`, `Content-Type: application/json`, `Content-Disposition: attachment`.

### `DELETE /api/me`

Account deletion (FR-19, NFR-12). Request: `{ "confirm": true }`

`204` on success; the token is invalidated immediately and the record is purged within 30 days. `400` if `confirm` is not `true`. `401` if not authenticated.

---

## Study groups (v2)

### `GET /api/courses`

Response `200`: `{ "courses": [{ "id": 12, "code": "INF-2041", "name": "Datenbanken 2" }] }`

### `GET /api/study-groups`

| Parameter | In | Required | Notes |
| :- | :- | :- | :- |
| `course` | query | no | Course code; omitted returns all visible groups |
| `limit` | query | no | 1–100, default 20 |
| `offset` | query | no | Default 0 |

Response `200`:

```json
{
  "groups": [
    {
      "id": 55,
      "course": { "code": "INF-2041", "name": "Datenbanken 2" },
      "title": "Klausurvorbereitung Datenbanken",
      "description": "Dienstags in der Bibliothek.",
      "meetingMode": "in_person",
      "memberCount": 3,
      "memberLimit": 6,
      "isFull": false
    }
  ],
  "total": 1
}
```

`memberCount` and `memberLimit` are always present so the client can satisfy FR-26 without a second request. Hidden groups (FR-27) are excluded.

### `POST /api/study-groups`

Request: `{ "courseId": 12, "title": "...", "description": "...", "meetingMode": "in_person", "memberLimit": 6 }`

Response `201` returns the group. The creator is added as `owner` in the same transaction.

| Status | When |
| :- | :- |
| 201 | Created |
| 400 | Title outside 3–120 characters, `memberLimit` outside 2–50, unknown `meetingMode`, or unknown `courseId` |
| 401 | Not authenticated |

### `GET /api/study-groups/:id`

`200` with the group and its member display names. `404` if it does not exist or is hidden.

### `PATCH /api/study-groups/:id`

Owner only. Accepts `title`, `description`, `meetingMode`, `memberLimit`.

| Status | When |
| :- | :- |
| 200 | Updated |
| 400 | Invalid field, or `memberLimit` below the current member count |
| 401 | Not authenticated |
| 403 | Not the owner |
| 404 | No such group |

### `DELETE /api/study-groups/:id`

Owner only. `204` on success; memberships cascade. `403` if not the owner, `404` if absent.

### `POST /api/study-groups/:id/members`

Join (FR-23). Empty body; the user comes from the token.

| Status | When |
| :- | :- |
| 201 | Joined |
| 401 | Not authenticated |
| 404 | No such group |
| 409 | `ALREADY_EXISTS` if already a member, `GROUP_FULL` if at the limit |

The handler locks the group row, counts members and inserts in one transaction (FR-24). Counting outside a transaction lets concurrent joins exceed the limit.

### `DELETE /api/study-groups/:id/members/me`

Leave (FR-23). `204` on success. `404` if the group does not exist or the user is not a member. `409` if the user is the owner — the owner deletes the group instead.

### `POST /api/study-groups/:id/reports`

Request: `{ "reason": "..." }`. `201` on success, `409` if the user already reported this group, `404` if absent.

---

## Campus information (v3)

### `GET /api/buildings`

Response `200`:

```json
{
  "buildings": [
    {
      "slug": "TODO",
      "name": "TODO",
      "address": "TODO",
      "coordinates": null,
      "isOpenNow": true,
      "openingHours": [{ "weekday": 1, "opensAt": "07:30", "closesAt": "19:00" }]
    }
  ]
}
```

`weekday` is ISO-8601, 1 = Monday. `isOpenNow` (FR-30) is computed in Europe/Berlin, not UTC — otherwise the answer is wrong by an hour for half the year.

### `GET /api/buildings/:slug`

One building. `200`, or `404` if the slug is unknown.

---

## Requirement coverage

| Requirement | Endpoint |
| :- | :- |
| FR-1, FR-2, FR-5, FR-9 | `GET /api/menus/:date` |
| FR-3 | `GET /api/menus` |
| FR-4 | `prices` in menu responses |
| FR-6 | `GET /api/locations` |
| FR-7, FR-8 | Import job, `GET /api/import-runs/latest` |
| FR-10, FR-11, FR-12, FR-14, FR-15 | Client-side, fed by `GET /api/allergens` and `GET /api/dietary-tags` |
| FR-13 | Client-side device storage; no endpoint |
| FR-16, FR-18 | `/api/auth/*` |
| FR-17 | `PUT /api/me/preferences` |
| FR-19 | `DELETE /api/me` |
| FR-21, FR-25 | `POST`, `PATCH`, `DELETE /api/study-groups` |
| FR-22, FR-26 | `GET /api/study-groups` |
| FR-23, FR-24 | `/api/study-groups/:id/members` |
| FR-27 | `POST /api/study-groups/:id/reports` |
| FR-28, FR-29, FR-30 | `/api/buildings` |
| NFR-13 | `GET /api/me/export` |

FR-13 and FR-20 are satisfied without an endpoint: menus and filters work with no token. Every other requirement has a route. Recheck this table at the end of each milestone.
