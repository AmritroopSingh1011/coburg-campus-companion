# Data Rules

What personal data the app keeps, why it keeps it, on what legal basis, and when it is deleted.

Rule IDs (`DATA-n`) are permanent. Requirement IDs refer to `SRS.md`.

> This document is not legal advice. Before any public launch, the privacy policy and this document must be checked by someone qualified (LCH-22).

## Which law applies

| Situation | Law |
| :- | :- |
| The app is run by a private person in Germany | The GDPR (DSGVO) applies to all processing, whatever the user's nationality or where they are when they use the app. The deciding factor is where the controller is based, not where the user comes from. |
| Anything stored on the user's device (local storage, cookies) | § 25 TDDDG |
| Impressum | § 5 DDG |
| Hosting or any service outside the EU/EEA | GDPR Chapter V (international transfers). Avoid this; see DATA-14 |

No other country's privacy law is targeted. International students using the app in Coburg are covered by the GDPR like everyone else. If the app is ever offered elsewhere or moved to non-EU hosting, this section is redone first.

## Controller

| | |
| :- | :- |
| Controller (decides what happens with the data) | TODO: name and postal address. Same open item as decision 11 in `DEVELOPMENT_ROADMAP.md` |
| Contact for privacy requests | TODO: an email address that is actually read |
| Supervisory authority | Bayerisches Landesamt für Datenschutzaufsicht (BayLDA), Ansbach. It supervises non-public bodies in Bavaria |

## Data inventory

Everything the app processes about a person. Data not in this table is not collected (NFR-14). A new field needs a new row here first.

| ID | Data | From | Stored where | Why | Legal basis | Deleted |
| :- | :- | :- | :- | :- | :- | :- |
| DATA-1 | Menus, prices, allergen codes | v1 | Database | Core feature | Not personal data | Old menus by the import's own rules |
| DATA-2 | Server access logs: IP address, time, path, status, browser string | v1 | Host | Security and abuse handling | Art. 6(1)(f) GDPR, legitimate interest | After 7 days |
| DATA-3 | Filter choices, price tier, location | v1 | User's device only (local storage) | FR-4, FR-6, FR-13 | Never reaches the server. Device storage: see "Storage on the device" | When the user clears it |
| DATA-4 | Email, display name, password hash, verification time | v2 | Database | Account (FR-16) | Art. 6(1)(b), performing the service the user signed up for | Within 30 days of a deletion request (NFR-12) |
| DATA-5 | Sessions | v2 | Database | Staying signed in (`AUTH_RULES.md`) | Art. 6(1)(b) | At expiry, at most 30 days |
| DATA-6 | Diet preference and excluded allergens, server copy | v2 | Database | Sync across devices (FR-17) | Art. 9(2)(a), explicit consent. See "Allergens are health data" | Immediately when sync is switched off; with the account otherwise |
| DATA-7 | Groups: titles, descriptions, memberships | v2 | Database | FR-21 to FR-26 | Art. 6(1)(b) | With the group or the account |
| DATA-8 | Reports: who reported which group, and why | v2 | Database | FR-27 | Art. 6(1)(f) | TODO: decide, for example 6 months after review |
| DATA-9 | Verification and reset emails | v2 | Email provider | AUTH-2, AUTH-8 | Art. 6(1)(b) | TODO: the provider's retention, from its processing agreement |
| DATA-10 | Database backups | v2 | Host | Recovery | Art. 6(1)(f) | Rotated after 14 days |
| DATA-11 | Support, privacy-request and incident log | v1 | Operator | Proof of handling requests and breaches (Art. 33(5)) | Art. 6(1)(c) and (f) | TODO: decide the period |

7 days for access logs and 14 days for backups are project choices, not legal figures. Confirm the host can actually be set to them.

## Allergens are health data

The GDPR defines data concerning health as personal data about a person's physical or mental health that reveals information about their health status. A stored list of allergens someone excludes can reveal an allergy. Article 9 prohibits processing health data unless an exception applies, and the one that fits here is the user's explicit consent for a stated purpose.

So:

| ID | Rule |
| :- | :- |
| DATA-12 | In v1, excluded allergens stay on the device (FR-13). The server never sees them. |
| DATA-13 | In v2, syncing allergens and diet to the server is opt-in and off by default. Switching it on shows its own consent text naming the purpose (sync across devices), separate from registration. Switching it off deletes the server copy straight away. Every account feature works with sync off. |

FR-17 currently says the server copy replaces device storage for everyone who logs in. It has to become "if the user opts in", or be withdrawn. Diet preference is handled the same way, because a vegan diet can reflect a philosophical belief, which is also a special category.

## Storage on the device

v1 keeps filter choices in the browser's local storage. Storing anything on the user's device falls under § 25 TDDDG, which requires consent unless the storage is strictly necessary to provide a service the user has explicitly asked for.

The project's reading: remembering the filters a user set is exactly the function they asked for, so no consent is needed. The app sets no tracking, analytics or third-party storage of any kind, so there is nothing else to ask about, and no consent banner. This reading must be confirmed in the legal review (LCH-22). Anything non-essential added later needs consent before it is stored.

## Services that handle data for us

| ID | Rule |
| :- | :- |
| DATA-14 | Every outside service that processes personal data for the app needs a processing agreement (Art. 28 GDPR, "AVV") before it gets any data: the host in v1, the email provider in v2. Prefer providers that keep data in the EU/EEA. |

GitHub holds code only, never user data. The upstream menu service receives no user data: the import runs from the server, not from the user's phone.

## Rights of the people in the data

| Right | GDPR | How the app meets it |
| :- | :- | :- |
| Access | Art. 15 | `GET /api/me/export` plus a manual answer for logs |
| Correction | Art. 16 | Edit display name and preferences in the app; email on request |
| Deletion | Art. 17 | `DELETE /api/me` (FR-19, NFR-12) |
| Portability | Art. 20 | The export is machine-readable JSON (NFR-13) |
| Objection | Art. 21 | On request, for processing based on legitimate interest |
| Withdraw consent | Art. 7(3) | Switch allergen sync off (DATA-13) |

Requests are answered without undue delay and within one month. That can be extended by two further months where necessary, but the person must be told within the first month, with the reason.

| ID | Rule |
| :- | :- |
| DATA-15 | Deletion also covers backups. Backups rotate out within 14 days (DATA-10). If a backup is ever restored, the IDs of accounts deleted since that backup are deleted again before the app goes back online. The list of deleted IDs holds IDs only, nothing else. |

## Data breaches

If personal data may have been exposed:

1. Contain it: close the hole and rotate secrets (`SECURITY_RULES.md`, "When a secret leaks").
2. Assess whether the breach is unlikely to result in a risk to the people affected.
3. Unless it is, notify the BayLDA without undue delay and, where feasible, within 72 hours of finding out. A later notification must give the reasons for the delay.
4. If the risk to the people affected is high, tell them too (Art. 34).
5. Document every breach, including ones not reported: what happened, its effects, and what was done.

## Impressum and privacy policy

| ID | Rule |
| :- | :- |
| DATA-16 | An Impressum and a privacy policy are reachable from every page before the site is public (NFR-16). |
| DATA-17 | The privacy policy covers what Art. 13 GDPR lists: who the controller is, the purposes and legal bases (from the inventory above), how long data is kept, the rights above, the right to complain to the BayLDA, and which outside services receive data. It is updated before each release that changes the inventory. |

§ 5 DDG requires an Impressum for "geschäftsmäßige, in der Regel gegen Entgelt angebotene" digital services. Whether a free student app falls under that is not clear-cut. The roadmap already treats it as required, and this document keeps that safe choice.

## Record of processing

| ID | Rule |
| :- | :- |
| DATA-18 | A record of processing activities (Art. 30) is kept, built from the inventory above. The exemption for organisations under 250 people does not apply here, because the processing is not occasional, and from v2 it includes health data. |

## Never collected

Real name, postal address, matriculation number, course of study, date of birth (`DATABASE_DESIGN.md`). No analytics, no tracking pixels, no third-party fonts or scripts (NFR-15).

## Sources

- GDPR, Art. 3, 4, 6, 9, 12, 13, 15–21, 28, 30, 33, 34: https://gdpr-info.eu
- § 25 TDDDG: https://www.gesetze-im-internet.de/ttdsg/__25.html
- § 5 DDG: https://www.gesetze-im-internet.de/ddg/__5.html
