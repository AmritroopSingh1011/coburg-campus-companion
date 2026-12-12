# Security Rules

How the app treats anything that comes from outside, and how secrets stay out of the code. These rules apply from M3 onward.

Requirement IDs refer to `SRS.md`, threat IDs (`THR-n`) to `THREAT_MODEL.md`, launch items (`LCH-n`) to `LAUNCH_CHECKLIST.md`. Rule IDs (`SEC-n`) are permanent: a dropped rule is marked withdrawn, never renumbered or reused.

## Untrusted input

Anything not written in this repository is untrusted.

| Source | Examples | Enters through |
| :- | :- | :- |
| Clients | Request body, path, query string, headers, cookies | API routes |
| Upstream menu service | Dish names, allergen strings, prices, dates | The import job |
| Environment | `DATABASE_URL`, `API_PORT` | Startup config |

Upstream data gets the same treatment as user input. The Studierendenwerk is not an attacker, but a broken or compromised feed must not be able to break the app or mislead someone with an allergy.

## Input handling in the API

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-1 | Every route declares a JSON Schema for params, query and body. A route without one is not merged. | Review, plus one test per route that sends malformed input and gets `400` |
| SEC-2 | Unknown fields are rejected with `400`, as `API_SPECIFICATION.md` requires. Fastify's default Ajv setup silently **removes** extra fields instead (`removeAdditional: true`), so the app sets `ajv.customOptions.removeAdditional` to `false`, and every object schema sets `additionalProperties: false`. | Test: a body with one extra field returns `400 VALIDATION_FAILED` |
| SEC-3 | Every string has a `maxLength`, every number a `minimum` and `maximum`, every array a `maxItems`. Limits come from `API_SPECIFICATION.md` and `DATABASE_DESIGN.md`. Where none is written, pick one and write it into those docs. | Tests at the limit and one past it |
| SEC-4 | Request bodies are capped at 64 KB with Fastify's `bodyLimit`. Its default is 1 MiB; no endpoint needs that much. | Test: a 65 KB body returns `413` |
| SEC-5 | Validation errors use the shared error shape. Messages name the field but never echo the submitted value back. | Test on the error body |
| SEC-6 | Ajv's `allErrors` stays `false`. Collecting every error on hostile input is a known denial-of-service path. | Config review |
| SEC-7 | IDs in paths are validated as positive integers before any query runs. | Test: `/api/study-groups/abc` returns `400` |

## Database access

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-8 | Parameterized queries only (NFR-8). No SQL is built by string concatenation or by template literals with values inside. | An ESLint rule (`no-restricted-syntax`) that fails on a template literal with `${...}` passed to `.query(`, run by CI in the lint step. The only exception is `CREATE`/`DROP DATABASE` in the test helper, which cannot bind a name and is marked with a reason |
| SEC-9 | In production the API connects with a database role that can read and write rows but cannot change the schema. Migrations run with a separate role. Locally one role is fine. | M5b: `CREATE TABLE` as the app role fails |

## Output

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-10 | The web app renders all text as text. `dangerouslySetInnerHTML` is banned with a lint rule. Dish names from the upstream feed are the most likely carrier of injected markup. | Lint, plus a test that renders a dish named `<img src=x onerror=alert(1)>` and finds the literal text on screen |
| SEC-11 | The API returns JSON only (`application/json; charset=utf-8`), never HTML. | Test on `Content-Type` |
| SEC-12 | Production responses carry `Content-Security-Policy` (start from `default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Strict-Transport-Security` once HTTPS works. Set them at the reverse proxy, or with `@fastify/helmet`, which is a new dependency and needs approval first. | LCH-8 |
| SEC-13 | No inline scripts or styles that would force `'unsafe-inline'` into the CSP. | Browser console shows no CSP violations on staging |

## Abuse limits

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-14 | Rate limits on login, registration, password reset, joining groups and reporting groups. Starting values: 10 failed logins per account per 15 minutes, 20 per IP address per 15 minutes. Tune them after launch. Over the limit returns `429` with a new error code `RATE_LIMITED`, which `API_SPECIFICATION.md` does not have yet. | Test: the 11th failed login returns `429` |
| SEC-15 | Behind a reverse proxy, Fastify's `trustProxy` is set to that proxy's address only. The default (`false`) makes every request look like it comes from the proxy, which turns per-IP limits into one shared limit. `true` lets any client fake its IP address. | LCH-13 |
| SEC-16 | The web app and the API share one origin in production. If they ever split, CORS allows exactly the web app's origin, never `*`. | Header check on staging |

## Upstream import

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-17 | The import only talks to `https://sls.swo.bayern`. The host is a constant in code, never taken from a request, and redirects to any other host are not followed. | Test with a mocked redirect |
| SEC-18 | TLS verification is never turned off (already stated in `API_SPECIFICATION.md`). | CI check fails on `rejectUnauthorized: false` or `NODE_TLS_REJECT_UNAUTHORIZED` anywhere in the repo |
| SEC-19 | Each upstream request has a 10 s timeout and a 2 MB response cap. | Tests with a slow and an oversized mocked response |
| SEC-20 | The response is checked against the shape recorded in `API_SPECIFICATION.md` before anything is written. A mismatch fails the run (FR-8) and leaves stored menus untouched. | Test with a renamed field |
| SEC-21 | Allergen strings are parsed exactly as `DATABASE_DESIGN.md` describes. Unknown codes are kept (FR-33), never dropped. | M4 tests |

## Secrets

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-22 | Secrets live only in `.env` on a developer machine and in the host's secret settings in production (NFR-11). `.env` is gitignored. `.env.example` has names and comments, never real values. | A CI check fails if `.env` is ever tracked; LCH-11 |
| SEC-23 | Production secrets are generated new for production. Nothing from a development `.env` is reused. | LCH-10 |
| SEC-24 | Secrets never reach logs, error messages, Docker images or the web bundle. Only variables with the web build tool's public prefix reach the browser, and none of them may hold a secret. | Search the built image and the bundle for secret names |
| SEC-25 | GitHub secret scanning and push protection are switched on for the repository where GitHub offers them. | Settings screenshot in the checklist |
| SEC-26 | A leaked secret is rotated first and cleaned up second. Deleting it from git history does not un-leak it. See the steps at the end of this document. | — |

## Dependencies and build

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-27 | `npm ci` with the committed lockfile, everywhere. No `--force`, no `--legacy-peer-deps`. | CI |
| SEC-28 | Every new dependency needs approval first. | Review |
| SEC-29 | `npm audit --audit-level=high` runs in CI. Until M5b it only reports; from M5b on a high finding fails the build. | CI log; LCH-1 |
| SEC-30 | Dependabot alerts are switched on. | Repository settings |
| SEC-31 | Containers run as a non-root user and images are pinned to exact tags. | Done in M1; LCH-12 for production |

## Logging

| ID | Rule | Proved by |
| :- | :- | :- |
| SEC-32 | Logs never contain passwords, session IDs, password hashes, full email addresses or the bodies of auth requests (NFR-17). Fastify's logger redacts the `authorization` and `cookie` request headers. | Test: the log output of a full register-and-login flow contains none of them |
| SEC-33 | Unexpected errors log the stack trace on the server and return only `INTERNAL_ERROR` to the client (NFR-10). | Test on a forced error |

## When a secret leaks

1. Rotate it: create a new password or key, deploy it, and confirm the old one no longer works.
2. Check the logs for any use of the old secret since the moment it leaked.
3. Remove it from wherever it leaked: commit, log, chat, screenshot.
4. If personal data may have been reached, follow the breach steps in `DATA_PROTECTION.md`. The 72-hour clock starts when you find out.
5. Write down what happened, when, and what was done.
