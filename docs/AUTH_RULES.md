# Login Rules

Who can sign in, how long they stay signed in, and what each kind of user can see. These rules apply from M6 (v2). v1 has no accounts.

Rule IDs (`AUTH-n`) are permanent. Requirement IDs refer to `SRS.md`, security rules (`SEC-n`) to `SECURITY_RULES.md`.

> Open: FR-16, the authentication method. The rules below assume email and password, which is what `API_SPECIFICATION.md` specifies today. If university SSO is chosen instead, AUTH-1 to AUTH-8 are replaced and this document is revised before M6 starts. The session and visibility rules stay.

## Who can sign in

| ID | Rule |
| :- | :- |
| AUTH-1 | Only students. Registration needs an address at the university's student mail domain, and the account works only after the verification link has been clicked (FR-16). |
| AUTH-2 | Verification and password-reset links carry a random token of at least 128 bits. Each token works once, expires after 24 hours, and is stored only as a hash. |
| AUTH-3 | Registration gives the same answer whether or not the address already has an account: `202` with "check your inbox". If an account exists, that inbox gets a short "someone tried to register with your address" email instead of a verification link. |

> TODO: Confirm which mail domain or domains students actually receive. Do not guess it.

AUTH-3 changes `API_SPECIFICATION.md`, which currently answers `409` for a known address. That `409` tells anyone which addresses have accounts, which is exactly what the identical `401` on login is meant to prevent.

## Passwords

| ID | Rule |
| :- | :- |
| AUTH-4 | At least 15 characters. A maximum of at least 64. Spaces and any Unicode character are allowed, and each code point counts as one character. |
| AUTH-5 | No composition rules ("one digit, one symbol"), no forced periodic changes, no password hints, no security questions. A password is only changed after a suspected compromise or when the user wants to. |
| AUTH-6 | Passwords on a blocklist of common and breached passwords are rejected. The list ships with the app, so no password, and no hash or hash prefix of one, is sent to an outside service. |
| AUTH-7 | Passwords are hashed with Argon2id: 19 MiB memory, 2 iterations, parallelism 1, and a random 16-byte salt per password. Node 26 has Argon2 built in (`crypto.argon2`), so no extra package is needed. The algorithm and its parameters are stored with each hash so they can be raised later without breaking existing logins. |
| AUTH-8 | Password reset goes by email, with a link as in AUTH-2. A successful reset signs out every session of that user. |

Why 15 and not 12: NIST SP 800-63B-4 (final, July 2025) requires at least 15 characters when a password is the only factor. `API_SPECIFICATION.md` says 12 and must be updated. The Argon2id values are OWASP's stated minimum.

`API_SPECIFICATION.md` has no password-reset endpoint yet. One is needed before M6 if email and password stays the method.

## Staying signed in

| ID | Rule |
| :- | :- |
| AUTH-9 | A session is a random ID of at least 128 bits. The server stores only its hash, in a `sessions` table with user ID, creation time, last-used time and expiry. |
| AUTH-10 | The browser holds the session in a cookie named `__Host-session` with `Secure`, `HttpOnly`, `SameSite=Lax` and `Path=/`, and no `Domain`. It is never kept in `localStorage`, where any injected script could read it. |
| AUTH-11 | Every request that changes something (`POST`, `PUT`, `PATCH`, `DELETE`) must carry an `Origin` header equal to the app's own origin. Anything else gets `403`. This backs up `SameSite`. |
| AUTH-12 | A session ends after 7 days without use, and after 30 days in any case. Both limits are enforced on the server. |
| AUTH-13 | Every login creates a new session ID and destroys any ID the browser had before. |
| AUTH-14 | Logout deletes the session on the server and clears the cookie. Changing the password, resetting it and deleting the account delete every session of that user (FR-19). |
| AUTH-15 | Login takes the same time for an unknown address as for a wrong password: when the address does not exist, the server still hashes a dummy password. Failed logins are rate-limited (SEC-14). |

`DATABASE_DESIGN.md` has no `sessions` table yet; it is needed before M6. AUTH-10 replaces the bearer token in `API_SPECIFICATION.md`. A token that the web app must store somewhere in the browser is easier to steal than an `HttpOnly` cookie.

The 30-day ceiling matches the upper bound NIST gives for its lowest assurance level, as summarised in OWASP's session guidance. The app holds nothing that justifies shorter sessions for normal use, but nothing that justifies longer ones either.

## Roles

| Role | Who |
| :- | :- |
| Visitor | Anyone, not signed in |
| Student | Signed in, with a verified address |
| Group owner | The student who created a group (`study_group_members.role = 'owner'`) |
| Moderator | Reviews reported groups. No such role exists until FR-27 has a named owner |
| Operator | Whoever runs the server and has database access |

## Who sees what

| Data | Visitor | Student | Group owner | Operator |
| :- | :- | :- | :- | :- |
| Menus, allergens, additives, dietary tags, locations | yes | yes | yes | yes |
| Their own email, display name, diet, excluded allergens | – | own only | own only | yes, see AUTH-18 |
| Another student's email address | no | no | no | yes, see AUTH-18 |
| Another student's diet or excluded allergens | no | no | no | yes, see AUTH-18 |
| Group list: title, description, course, member counts | no | yes | yes | yes |
| Display names of a group's members | no | yes | yes | yes |
| Edit or delete a group | no | no | own groups only | yes |
| Reports on a group | no | own reports only | no | yes |

| ID | Rule |
| :- | :- |
| AUTH-16 | Every query for user-owned data takes the user ID from the session, never from the request. Each such endpoint has a test where user B tries to read or change user A's data and gets `403` or `404`. |
| AUTH-17 | Display names are visible to every signed-in student. The registration form says so and suggests a nickname. Email addresses are never shown to other users. |
| AUTH-18 | The operator looks at personal data only to answer a support or privacy request, to meet a legal duty, or to handle an incident. Each look is noted in the support log. |

## Changes this needs elsewhere

Before M6 starts:

1. `API_SPECIFICATION.md`: password minimum 12 → 15; registration `409` → `202` (AUTH-3); bearer token → cookie (AUTH-10); add password-reset endpoints (AUTH-8); add the `RATE_LIMITED` error (SEC-14).
2. `DATABASE_DESIGN.md`: add a `sessions` table (AUTH-9) and a table for verification and reset tokens (AUTH-2).
3. `SRS.md`: FR-17 changes because excluded allergens are health data (`DATA_PROTECTION.md`).

## Sources

- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP Session Management Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- NIST SP 800-63B-4, authenticators: https://pages.nist.gov/800-63-4/sp800-63b/authenticators
- Node.js `crypto.argon2`: https://nodejs.org/api/crypto.html
