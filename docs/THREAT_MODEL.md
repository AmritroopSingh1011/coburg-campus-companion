# Threat Map

Where someone could break in or cause harm, what stops them, and how each defence is tested before real users arrive.

Threat IDs (`THR-n`) are permanent. Rules referenced: `SEC-n` in `SECURITY_RULES.md`, `AUTH-n` in `AUTH_RULES.md`, `DATA-n` in `DATA_PROTECTION.md`.

## What needs protecting

| ID | Asset | Why it matters |
| :- | :- | :- |
| A1 | Correct allergen information | A wrong "safe" can make someone ill. This is the app's biggest real-world risk |
| A2 | Accounts and sessions | A stolen account lets someone act as a student |
| A3 | Personal data | Emails; allergens are health data (`DATA_PROTECTION.md`) |
| A4 | Availability | Students check the menu between lectures |
| A5 | Group content | Defacement or abuse in study groups |
| A6 | Secrets and servers | Database password, host access, the GitHub repository |
| A7 | Trust and legal standing | The app must not look like the official Studierendenwerk service |

## How the parts connect

```
Phone browser ──HTTPS──> Reverse proxy ──> API (Fastify) ──> PostgreSQL
                                             │
                          Import job ──HTTPS──> sls.swo.bayern
Developer Mac ──git push──> GitHub ──Actions──> (deploy, from M5b)
```

Trust boundaries, where data crosses from less trusted to more trusted:

1. Internet → reverse proxy: anything from a browser
2. Upstream service → import job: anything in the menu feed
3. API → database: a private network, never published to the internet
4. Developer → GitHub → host: code and configuration

## Threats

Likelihood and impact are rough: High, Medium, Low.

| ID | Where | What could happen | Impact | Likely | Stopped by | Tested by | By |
| :- | :- | :- | :- | :- | :- | :- | :- |
| THR-1 | Upstream feed | Missing, wrong or new allergen codes, or a changed format | High | Medium | FR-15, FR-32, FR-33, SEC-20, SEC-21; a visible note to check allergens at the counter | M4 tests; UI test for the note | M4, M5 |
| THR-2 | Upstream feed | A dish name carries markup or script that runs in every visitor's browser | High | Low | SEC-10, SEC-12, SEC-13 | Fixture dish named `<img src=x onerror=alert(1)>` renders as text | M5 |
| THR-3 | Upstream feed | Source down, very slow, or returns a huge response | Medium | Medium | SEC-19, FR-8, FR-9 | Tests with slow and oversized mocks | M4 |
| THR-4 | API input | SQL injection through a parameter | High | Low | SEC-8 | `' OR 1=1--` in every string parameter; ZAP scan | M4 |
| THR-5 | API input | Oversized or malformed bodies crash the API or slow it down | Medium | Medium | SEC-3, SEC-4, SEC-6 | Tests at the limits | M4 |
| THR-6 | Public endpoints | A request flood makes the menu unavailable | Medium | Medium | Rate limits at the proxy; menus change at most twice a day, so they can be cached | Load test on staging | M5b |
| THR-7 | Login | Password guessing or credential stuffing | High | Medium | AUTH-4 to AUTH-7, AUTH-15, SEC-14 | 11th failed login returns `429` | M6 |
| THR-8 | Register and login | Finding out which addresses have accounts | Medium | High | AUTH-3, identical `401`, AUTH-15 | Same answer and similar timing for known and unknown addresses | M6 |
| THR-9 | Session | Session stolen by script injection or on the network | High | Low | AUTH-10, HTTPS with HSTS, CSP | Cookie flags checked in a test | M6 |
| THR-10 | Session | Session fixed by an attacker, never expires, or survives logout | Medium | Low | AUTH-12, AUTH-13, AUTH-14 | Tests with a mocked clock | M6 |
| THR-11 | Cross-site requests | Another website makes a signed-in browser join, leave or delete groups | Medium | Low | `SameSite=Lax`, AUTH-11 | Request with a foreign `Origin` returns `403` | M6 |
| THR-12 | Access control | A student edits another student's group, or reads someone's data by changing an ID | High | Medium | AUTH-16, owner checks | User B against user A's data, per endpoint | M6 |
| THR-13 | Joining groups | Two joins at once push a group past its limit | Low | Medium | FR-24 locking transaction | Concurrency test (M6 item 2) | M6 |
| THR-14 | Group content | Offensive titles, or mass reports to hide a group | Medium | Medium | FR-27 (owner still open), SEC-14, report threshold | Tests once FR-27 is settled | M6 |
| THR-15 | Secrets | A secret is committed, logged, or built into an image | High | Low | SEC-22 to SEC-26 | CI check for tracked `.env`; LCH-11 | M1 on |
| THR-16 | Dependencies | A vulnerable or malicious npm package | High | Low | SEC-27 to SEC-30 | `npm audit` in CI | M2 on |
| THR-17 | CI and repository | A workflow with write access, or a push straight to `main` | Medium | Low | `permissions: contents: read`; ruleset on `main` | Done in M2; re-checked at launch | M2 |
| THR-18 | Database | The database port is reachable from a network | High | Low | Bound to `127.0.0.1` locally; never published in production | Port scan of the production host (LCH-9) | M1, M5b |
| THR-19 | Logs | Logs leak emails, passwords or session IDs | Medium | Medium | SEC-32 | Log test (LCH-44) | M6 |
| THR-20 | Backups | A backup leaks, or a restore brings deleted accounts back | Medium | Low | DATA-10, DATA-15; backups encrypted by the host | Restore drill (LCH-43) | M6 |
| THR-21 | Branding | The app is mistaken for the official Studierendenwerk service | Medium | Medium | Own branding (`apps/web/CLAUDE.md`); a visible "not an official service" note | UI review (LCH-21) | M5 |
| THR-22 | Health data | The server copy of excluded allergens is exposed | High | Low | DATA-13 opt-in only, AUTH-16, encryption at rest by the host | Test that nothing is stored with sync off | M6 |
| THR-23 | Email links | Verification or reset links are intercepted or reused | High | Low | AUTH-2, AUTH-8 | A used or expired link fails | M6 |

## Testing before real users

Three layers, all before the launch gate they belong to in `LAUNCH_CHECKLIST.md`:

1. **Automated tests in CI.** Every row whose test can be automated gets a named test, and the name starts with the threat ID, for example `THR-12: user B cannot edit user A's group`. Then `grep -rn "THR-" apps/*/tests` shows at once which threats are covered.
2. **Staging checks.** Before M5b and again before M6: an OWASP ZAP baseline scan against staging, a header and TLS check, a port scan, and a manual walk through the "who sees what" table in `AUTH_RULES.md` with two test accounts.
3. **Review.** At the end of every milestone, re-read this map and add rows for anything new the milestone introduced.

## Risks accepted

| Risk | Why it is accepted |
| :- | :- |
| The upstream feed itself is wrong | The app cannot check what the kitchen actually used. It shows the source's data honestly, marks gaps as unknown, and tells users to confirm at the counter (THR-1) |
| The operator can read the database | Needed to run the service. Limited by AUTH-18 |
| A student shares their password | Outside the app's control. Limited to one account |
