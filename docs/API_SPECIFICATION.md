# API Specification

REST over HTTPS. JSON request and response bodies. Requirement IDs refer to `SRS.md`; tables to `DATABASE_DESIGN.md`.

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

## Upstream source

Everything above and below describes **our own** API. This section describes the Studierendenwerk service our import reads from. The two must not be confused: our API is specified, theirs is observed.

| | |
| :- | :- |
| Base | `https://sls.swo.bayern/api` |
| Location id | `320` Hauptmensa Coburg, `390` Campus Design Coburg |
| `GET /api/locations` | Confirmed working. Returns the location list |
| `POST /api/categorie` | Dish count per category for one date |
| `POST /api/meals` | The dishes for one date, location and category list |
| `POST /api/pdf-options` | PDF export options. Not used |

Captured 09.12.2026 from the browser's network inspector on `https://sls.swo.bayern/hauptmensa-coburg`.

### `GET /api/locations`

Grouped by city. The Coburg entry:

```json
{
  "name": "Coburg",
  "name_normalized": "coburg",
  "locations": [
    { "id": 320, "name": "Coburg Mensa", "name_normalized": "hauptmensa-coburg" },
    { "id": 390, "name": "Campus Design", "name_normalized": "campus-design-coburg" }
  ]
}
```

The other endpoints take the location by `name_normalized`, not by `id`.

### `POST /api/categorie`

Request, `Content-Type: application/json`:

```json
{
  "location_name": "hauptmensa-coburg",
  "date": "2026-12-10",
  "categories": [["main"], ["vegan"], ["night"], ["side"], ["dessert"], ["salad"], ["pasta_counter"], ["food_truck"]]
}
```

Response: one entry per requested category, e.g. `[{ "categories": ["main"], "meals_count": 5 }, ...]`.

The categories here are nested arrays. `/api/meals` takes a flat list.

### `POST /api/meals`

Request, `Content-Type: application/json`:

```json
{ "date": "2026-12-10", "location_name": "hauptmensa-coburg", "categories": ["main"] }
```

The web page sends one request per category tab. The response is a JSON array of dishes. One element, with the image block shortened:

```json
{
  "prod": "10.12.2026",
  "rezeptur": 5871,
  "rezeptur_id": 5871,
  "location_id": 320,
  "location_name": "Coburg Mensa",
  "id": "4",
  "title": "Sale: Mac and cheese",
  "title_eng": "Mac and cheese",
  "student": 2.35,
  "bedienstete": 3.05,
  "gaeste": 4.25,
  "sonder": 2.65,
  "allergens": "1,2,3,14,16,c,f,g,i,j,a1,a3",
  "essenssymbole": "65",
  "klimateller": false,
  "kraeuterkueche": 0,
  "co2": 914,
  "calorific_kj": 3856,
  "calorific": 921,
  "fat": 38,
  "saturated_fatty_acids": 20.2,
  "carbohydrates": 109.4,
  "sugar": 8.5,
  "fiber": 4.9,
  "protein": 32.4,
  "salt": 4,
  "filename": "5871.jpg",
  "image_modified": 612095122406691,
  "image": { "...": "responsive image options, not used" }
}
```

Field mapping for the import:

| Source field | Type | Target | Note |
| :- | :- | :- | :- |
| `prod` | string, `DD.MM.YYYY` | `menus.served_on` | Convert to ISO |
| `title` | string | `menu_items.name` | Stored raw, `Sale: ` prefix kept |
| `title_eng` | string | `menu_items.name_en` | Stored but not yet returned by our API; NFR-24 will use it |
| `student` | number, euros | tier `student` | |
| `bedienstete` | number, euros | tier `staff` | |
| `gaeste` | number, euros | tier `guests` | |
| `sonder` | number, euros | tier `special_price` | |
| `allergens` | string | allergen and additive rows, `unknown_codes` | Mixed list, comma-separated. The JSON has no spaces; the page adds them for display |
| `essenssymbole` | string | `menu_item_dietary_tags` | Comma-separated icon ids, e.g. `"51,57"` |
| request category | — | `menu_items.category`, `price_unit` | The dish carries no category or unit field of its own |
| `rezeptur_id` | number | — | Recipe id. Candidate key for matching a dish across re-imports |
| `id` | string | — | Position within this response (`"0"`, `"4"`). Not a stable id; never use it as a key |
| `co2`, nutrition fields, `klimateller`, `kraeuterkueche` | | — | Deferred, as `DATABASE_DESIGN.md` notes |

Prices arrive as euro decimals. Convert with `Math.round(value * 100)`; truncation turns `2.35` into `234`.

Behaviour seen on 09.12.2026:

1. A closed day (Sunday 13.12.2026) and an empty category both return `200` with `[]`. The two look identical, so a date counts as closed (FR-5) only when every category is empty.
2. Category `salad` is the "Snack, Salat €/100g" tab. Its dishes carry no unit field; the per-100 g unit exists only in the tab label. The import therefore sets `price_unit = per_100g` for `salad` and `portion` for everything else. Pin this with a test fixture.
3. Salad prices were 0.85 / 0.95 / 1.15 / 0.85 €, with `sonder` equal to `student`. The tier offsets differ from the main dishes, which confirms that no tier may be derived from another (FR-4).

#### Dietary icons

`essenssymbole` carries ids only. The table below comes from the web page's own JavaScript bundle, not from a documented API, so it can change without notice.

| Id | Name (de) | Name (en) |
| :- | :- | :- |
| `51` | Hausgemacht | Homemade |
| `52` | Regional | Regional |
| `53` | Vegetarisch | Vegetarian |
| `54` | Vegan | Vegan |
| `55` | Wild | Wild |
| `56` | Schwein | Pork |
| `57` | Rind | Beef |
| `58` | Schaf | Sheep |
| `59` | Geflügel | Poultry |
| `60` | Fisch | Fish |
| `61` | Nachhaltiger Fang | Sustainable Catch |
| `62` | Meeresfrüchte | Seafood |
| `63` | Mensa Vital | Mensa Vital |
| `64` | Kräuterküche | Herb Kitchen |
| `65` | Tier. Lab/Gelatine/Honig | Animal rennet/gelatine/honey |
| `66` | BIO | Organic |
| `67` | Länderküche | Country Kitchen |

v1 uses only `54` and `53` (FR-10). Vegan dishes were tagged `54` without `53`, so the vegetarian filter must include vegan dishes. An id missing from this table is ignored for filtering and logged.


Two constraints already settled and not open:

- **No HTML scraping.** `sls.swo.bayern` is a client-side application; saved HTML contains no menu. A parser would find nothing.
- **No disabling of TLS verification**, here or anywhere. The expired certificate belonged to the retired `studentenwerk-oberfranken.de` host. The live host's certificate is valid.

There is no `robots.txt` on `sls.swo.bayern`. The import fetches at most twice per calendar day and sends a User-Agent naming the application and a contact address (FR-35).

### How the import runs

| | |
| :- | :- |
| Trigger | `npm run import`, one run then exit. Nothing inside the API schedules it |
| Times | 04:30 and 14:30 Europe/Berlin, set by the host's scheduler in M5b |
| Days per run | 7, today plus six, which covers the week view (FR-3) |
| Requests per day | one `POST /api/categorie`, then `POST /api/meals` only for categories with a dish count above zero |
| User-Agent | `coburg-campus-companion/<version> (+mailto:<IMPORT_CONTACT_EMAIL>)` |
| Contact address | from the `IMPORT_CONTACT_EMAIL` environment variable, never committed |

FR-35 is enforced in the import itself, not only by the scheduler: a run is skipped if two successful runs already finished on the same Europe/Berlin calendar day, or if the newest finished less than 6 hours ago. `--force` overrides both, for a manual run. Requests are sent one at a time; the service has given no permission for parallel load.

The daily limit counts calendar days rather than a rolling 24 hours, because a run finishes a little after the time that triggered it. Against a rolling window the 04:30 run of one day is still inside the window at 04:30 the next day, so every second day would lose its morning run. The 6-hour gap is deliberately *not* confined to the calendar day: it looks at the newest successful run whenever it happened, so two runs cannot land minutes apart either side of midnight.

A day whose every category returns an empty list counts as closed (FR-5), and any menu stored for that day earlier is removed. A dish whose `prod` differs from the requested date fails the run: the response does not belong to the request.

---

## Menus (v1)

### Parameter limits

SEC-3 requires a limit on every parameter. These are the ones the routes enforce; a request outside them is `400 VALIDATION_FAILED`.

| Parameter | Rule |
| :- | :- |
| `date` path | 5 to 10 characters, `today` or `YYYY-MM-DD`, and a date that really exists |
| `from`, `to` query | exactly 10 characters, `YYYY-MM-DD`, and a date that really exists |
| `location` query | 1 to 64 characters, `^[a-z0-9-]+$` |
| range `from`..`to` | at most 14 days, `to` on or after `from` |
| request body | 64 KB (SEC-4). No v1 endpoint takes a body |

Unknown query parameters are rejected rather than ignored (SEC-2).

### `GET /api/menus/:date`

One day's menu for one location (FR-1, FR-2, FR-3).

| Parameter | In | Required | Notes |
| :- | :- | :- | :- |
| `date` | path | yes | ISO date, or the literal `today` |
| `location` | query | no | Location slug; defaults to the single active location |

Response `200`:

```json
{
  "date": "2026-12-07",
  "status": "open",
  "location": { "slug": "hauptmensa-coburg", "name": "Hauptmensa Coburg" },
  "importedAt": "2026-12-07T04:30:00+01:00",
  "isStale": false,
  "items": [
    {
      "id": 4812,
      "name": "Sale: Rote Linsenbolognese mit Pasta",
      "nameEn": "Red lentil bolognese with pasta",
      "description": null,
      "category": "main",
      "position": 1,
      "priceUnit": "portion",
      "allergenInfo": "complete",
      "allergens": [
        { "code": "i",  "parentCode": null, "nameDe": "Sellerie und daraus hergestellte Erzeugnisse", "nameEn": null },
        { "code": "a1", "parentCode": "a",  "nameDe": "Weizengluten", "nameEn": null }
      ],
      "additives": [
        { "code": "1",  "nameDe": "mit Farbstoff",       "nameEn": null },
        { "code": "14", "nameDe": "mit Säuerungsmittel", "nameEn": null },
        { "code": "16", "nameDe": "Stabilisator",        "nameEn": null }
      ],
      "unknownCodes": [],
      "dietaryTags": [],
      "prices": [
        { "tier": "student",       "amountCents": 260 },
        { "tier": "staff",         "amountCents": 330 },
        { "tier": "guests",        "amountCents": 450 },
        { "tier": "special_price", "amountCents": 290 }
      ]
    }
  ]
}
```

That is a real dish from 07.12.2026, shown to make the shape concrete.

Four details carry requirements:

**`allergens` and `additives` are separate arrays.** The source sends one mixed list (`1, 14, 16, i, a1`); the API splits it. Additives are informational and must never appear as filter options (FR-34).

**Every allergen carries `parentCode`.** The dish above is tagged `a1` with no `a`. A client filtering on `a` must match when `code === "a"` **or** `parentCode === "a"` (FR-32). Matching only `code` would present this dish as gluten-free. The API sends `parentCode` precisely so no client has to know the hierarchy.

**`allergenInfo`** replaces the earlier boolean and has three values:

| Value | Meaning | Filter behaviour |
| :- | :- | :- |
| `complete` | Allergen codes supplied and all recognised | Normal |
| `incomplete` | At least one code was not recognised; see `unknownCodes` | Hidden when any allergen is excluded (FR-33) |
| `missing` | No allergen codes at all | Hidden when any allergen is excluded (FR-15) |

It is derived from two columns in `menu_items`, not stored:

```
menu_items.has_allergen_data = false            -> "missing"
cardinality(menu_items.unknown_codes) > 0       -> "incomplete"
otherwise                                       -> "complete"
```

`missing` wins over `incomplete` when both hold. Both are hidden by an active allergen filter, so the precedence affects only the label shown to the user, and "no data at all" is the more honest of the two.

**`category`** is the source's key (`main`, `salad`, `night`, ...), never a German label. The client maps keys to labels, as `DATABASE_DESIGN.md` requires, so the same response serves both languages.

**`priceUnit`** is `portion` or `per_100g`. Snack and salad entries are priced per 100 g and must not be rendered as a portion price (FR-31).

**`nameEn`** on a dish is the source's own English title (`title_eng`), or `null` when it sent none. The API never translates: a client showing English falls back to `name` (`UI_DESIGN.md` section 5).

`nameEn` on an allergen or additive is the English legend name. Allergen names come from Annex II of Regulation (EU) No 1169/2011; additive names are our own translations except codes 9 to 11, which are the official wording of Annex III of the same regulation.

Response `200` when the Mensa is closed (FR-5):

```json
{
  "date": "2026-12-13",
  "status": "closed",
  "location": { "slug": "hauptmensa-coburg", "name": "Hauptmensa Coburg" },
  "nextOpenDate": "2026-12-14",
  "items": []
}
```

`isStale` is `true` when `importedAt` is more than **18 hours** old. The client shows the age rather than hiding the menu (FR-9).

Eighteen hours follows from the import times: with runs at 04:30 and 14:30 Europe/Berlin the longest normal gap is 14 hours, just before the morning run. A tighter threshold would warn every morning about data that is fine.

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
{ "locations": [{ "slug": "hauptmensa-coburg", "name": "Hauptmensa Coburg", "address": "Eisenacherstraße 7, 96450 Coburg" }] }
```

`campus-design-coburg` exists at the source (id `390`) but stays inactive until the import is proven against one location.

### `GET /api/allergens`

The exclusion list the filter UI renders (FR-11). Letter codes only — additives are not exclusions (FR-34). Response `200`:

```json
{
  "allergens": [
    { "id": 1,  "code": "a",  "parentCode": null, "nameDe": "Glutenhaltige Getreide", "nameEn": null },
    { "id": 15, "code": "a1", "parentCode": "a",  "nameDe": "Weizengluten",           "nameEn": null },
    { "id": 8,  "code": "h",  "parentCode": null, "nameDe": "Schalenfrüchte",         "nameEn": null },
    { "id": 21, "code": "h2", "parentCode": "h",  "nameDe": "Haselnüsse",             "nameEn": null }
  ]
}
```

Twenty-seven rows in all: fourteen top-level codes `a`–`n`, five gluten sub-codes `a1`–`a5`, eight nut sub-codes `h1`–`h8`. The client renders the top-level codes as the exclusion list and uses `parentCode` to resolve children (FR-32).

### `GET /api/additives`

The additive legend, for display beside a dish (FR-34). Response `200`:

```json
{ "additives": [{ "id": 1, "code": "1", "nameDe": "mit Farbstoff", "nameEn": null }] }
```

Eighteen rows, codes `1`–`18`. This endpoint must not be used to build filter options.

### `GET /api/dietary-tags`

As above, for FR-10. Response `200`:

```json
{ "dietaryTags": [{ "id": 1, "code": "vegan", "nameDe": "Vegan", "nameEn": null }] }
```

Returns `vegan` and `vegetarian` at minimum.

### `GET /api/health`

Liveness and readiness for the Docker healthcheck and CI.

Response `200`: `{ "status": "ok", "database": "ok" }`
Response `503`: `{ "status": "degraded", "database": "unreachable" }`

Returns no version numbers, secrets or build paths.

### `GET /api/import-runs/latest`

Last import outcome per location (FR-8). Response `200`:

```json
{
  "runs": [
    {
      "location": "campus-design-coburg",
      "status": "success",
      "startedAt": "2026-12-08T04:30:00+01:00",
      "finishedAt": "2026-12-08T04:30:12+01:00",
      "itemsWritten": 14,
      "errorMessage": null
    }
  ]
}
```

> TODO: Decide whether this endpoint is public or requires an operator token (decision 14 in `DEVELOPMENT_ROADMAP.md`). It exposes no personal data but does reveal source URLs, so `source_url` is omitted from the response until that is settled.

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
| FR-4 | `prices` in menu responses, four tiers |
| FR-6 | `GET /api/locations` |
| FR-7, FR-8 | Import job, `GET /api/import-runs/latest` |
| FR-10, FR-11, FR-12, FR-14, FR-15 | Client-side, fed by `GET /api/allergens` and `GET /api/dietary-tags` |
| FR-13 | Client-side device storage; no endpoint |
| FR-31 | `priceUnit` in menu responses |
| FR-32 | `parentCode` on every allergen, in menu responses and `GET /api/allergens` |
| FR-33 | `allergenInfo` and `unknownCodes` in menu responses |
| FR-34 | `GET /api/additives`, kept out of `GET /api/allergens` |
| FR-35 | Import job; no endpoint |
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
