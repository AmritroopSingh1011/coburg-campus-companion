# Launch Checklist

Proof that the rules in `SECURITY_RULES.md`, `AUTH_RULES.md` and `DATA_PROTECTION.md`, and the defences in `THREAT_MODEL.md`, were actually tested.

An item counts only when the Evidence column has something someone else could check: a test name, a CI run link, a command and its saved output, a screenshot, or a file. "It works on my machine" is not evidence. A release goes public only when every item of its gate is ticked.

Item IDs (`LCH-n`) are permanent.

## Gate 1: v1 goes public (M5b)

### Code and tests

| ID | Check | Covers | How to prove | Evidence | Date |
| :- | :- | :- | :- | :- | :- |
| LCH-1 | CI green on `main`, with `npm audit` failing the build on high findings | SEC-29, THR-16 | Link to the run | | |
| LCH-2 | Allergen safety tests pass by name: FR-15, FR-32 with *Rote Linsenbolognese*, FR-33, FR-34 | THR-1 | Test names in the CI log | | |
| LCH-3 | Script-in-dish-name fixture renders as text | SEC-10, THR-2 | Test name | | |
| LCH-4 | Input tests: extra field → `400`, 65 KB body → `413`, every documented limit | SEC-1 to SEC-7, THR-5 | Test names | | |
| LCH-5 | Import tests: timeout, size cap, foreign redirect, changed shape | SEC-17 to SEC-20, THR-3 | Test names | | |
| LCH-6 | CI check for string-built SQL passes | SEC-8, THR-4 | CI log | | |

### Production setup

| ID | Check | Covers | How to prove | Evidence | Date |
| :- | :- | :- | :- | :- | :- |
| LCH-7 | HTTPS only: plain HTTP redirects, HSTS is set | NFR-7, THR-9 | TLS checker report saved | | |
| LCH-8 | Security headers present on the page and the API | SEC-12 | `curl -I` output saved for both | | |
| LCH-9 | The database port is not reachable from outside | THR-18 | Port scan output | | |
| LCH-10 | Production secrets are new and exist only in the host's settings | SEC-22, SEC-23 | Screenshot of the settings page with values hidden | | |
| LCH-11 | `.env` was never committed | SEC-22, THR-15 | `git log --all --full-history -- .env` prints nothing | | |
| LCH-12 | The API container runs as a non-root user in production | SEC-31 | `docker exec <api> id` output | | |
| LCH-13 | `trustProxy` is set to the proxy only; two clients get separate rate-limit counters | SEC-15 | Test notes | | |
| LCH-14 | OWASP ZAP baseline scan against staging: no High alerts. Each Medium is listed with a decision | THR-4, THR-5 | Scan report saved | | |
| LCH-15 | The app role cannot change the schema | SEC-9 | `CREATE TABLE` as that role fails | | |
| LCH-16 | The import runs on the server twice a day with the identifying User-Agent | FR-35 | `import_runs` rows from two days; request headers | | |

### Legal and data

| ID | Check | Covers | How to prove | Evidence | Date |
| :- | :- | :- | :- | :- | :- |
| LCH-17 | Impressum and privacy policy linked from every page | NFR-16, DATA-16 | Screenshots | | |
| LCH-18 | The privacy policy matches the v1 rows of the data inventory | DATA-17 | Side-by-side check | | |
| LCH-19 | Processing agreement with the host signed and filed | DATA-14 | The signed file | | |
| LCH-20 | Hosting in the EU/EEA, or the transfer basis written down | DATA-14 | Host's region setting | | |
| LCH-21 | "Not an official Studierendenwerk service" and "check allergens at the counter" are visible on the menu screen | THR-1, THR-21 | Screenshot on a phone | | |
| LCH-22 | Legal review of the privacy policy, Impressum and `DATA_PROTECTION.md` done | DATA | Reviewer, date, notes | | |
| LCH-23 | Browsing menus sends requests only to the app's own origin, and sets no cookies | NFR-15 | Browser network tab, screenshot | | |
| LCH-24 | Access logs at the host are kept 7 days | DATA-2 | Host setting | | |
| LCH-25 | Record of processing exists | DATA-18 | The file | | |

### Running it

| ID | Check | Covers | How to prove | Evidence | Date |
| :- | :- | :- | :- | :- | :- |
| LCH-26 | The contact address for privacy and security reports receives mail | DATA | Test email received | | |
| LCH-27 | The breach steps and the BayLDA contact are written down and findable | DATA | Link to the section | | |
| LCH-28 | Threat map reviewed for everything built up to M5b | `THREAT_MODEL.md` | Commit updating the map | | |
| LCH-29 | Secret scanning, push protection and Dependabot alerts are on for the repository | SEC-25, SEC-30 | Settings screenshot | | |

## Gate 2: accounts go live (M6)

Gate 1 stays ticked. In addition:

| ID | Check | Covers | How to prove | Evidence | Date |
| :- | :- | :- | :- | :- | :- |
| LCH-30 | FR-16 decided and `AUTH_RULES.md` updated to match | FR-16 | Commit | | |
| LCH-31 | Password tests: 14 characters rejected, 15 accepted, 64 accepted, a blocklisted password rejected | AUTH-4 to AUTH-6 | Test names | | |
| LCH-32 | A stored hash records Argon2id with 19 MiB memory, 2 iterations, parallelism 1 | AUTH-7 | Test name | | |
| LCH-33 | Session cookie has `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain` | AUTH-10, THR-9 | Test name | | |
| LCH-34 | New session ID at login; logout kills the server session; 7-day idle and 30-day absolute expiry | AUTH-12 to AUTH-14, THR-10 | Test names, with a mocked clock | | |
| LCH-35 | Registration answers the same for new and known addresses; login gives the same `401` with similar timing | AUTH-3, AUTH-15, THR-8 | Test names | | |
| LCH-36 | The 11th failed login returns `429` | SEC-14, THR-7 | Test name | | |
| LCH-37 | A changing request with a foreign `Origin` returns `403` | AUTH-11, THR-11 | Test name | | |
| LCH-38 | User B cannot read or change user A's data on any endpoint | AUTH-16, THR-12 | Test names | | |
| LCH-39 | Two simultaneous joins for the last seat: one succeeds, one gets `GROUP_FULL` | FR-24, THR-13 | Test name | | |
| LCH-40 | Allergen sync is off by default, shows its own consent text, and switching it off deletes the server copy | DATA-13, THR-22 | Test names and a screenshot | | |
| LCH-41 | The export contains everything stored about the user | NFR-13 | Test name | | |
| LCH-42 | Deletion ends sessions at once and purges within 30 days | NFR-12, AUTH-14 | Test name | | |
| LCH-43 | Backup restore drill done, and deleted accounts stay deleted after the restore | DATA-15, THR-20 | Notes from the drill | | |
| LCH-44 | Logs from register, login and reset contain no password, session ID or full email | SEC-32, THR-19 | Test name | | |
| LCH-45 | Privacy policy updated for accounts, allergen consent and the email provider; processing agreement with the email provider filed | DATA-14, DATA-17 | Files | | |
| LCH-46 | FR-27 has a named moderator, or FR-27 is withdrawn | THR-14 | Commit | | |
| LCH-47 | ZAP scan including signed-in pages: no High alerts | THR-7 to THR-12 | Scan report | | |
| LCH-48 | Threat map reviewed for everything built in M6 | `THREAT_MODEL.md` | Commit | | |

## Sign-off

| Gate | Date | Commit on `main` | Signed off by |
| :- | :- | :- | :- |
| Gate 1 (v1) | | | |
| Gate 2 (v2) | | | |
