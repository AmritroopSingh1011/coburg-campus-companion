# Phase 1: Planning and docs

These docs come before the code. Code follows the docs, not the other way round.

## What each file covers
- `PROJECT_OVERVIEW.md`: problem, target users, goals, scope (in and out), stack summary.
- `SRS.md`: functional requirements (FR-1, FR-2, ...), non-functional requirements (NFR-1, ...: performance, security, GDPR/privacy, accessibility), user stories with acceptance criteria.
- `DATABASE_DESIGN.md`: entities and relationships, every table with columns, types and constraints, indexes.
- `API_SPECIFICATION.md`: every endpoint with method, path, parameters, request and response example, status codes and error cases.
- `DEVELOPMENT_ROADMAP.md`: phases, milestones and what "done" means for each.
- `SECURITY_RULES.md`: how input is handled and how secrets stay out of the code (`SEC-n`).
- `AUTH_RULES.md`: who can sign in, sessions, and who sees what (`AUTH-n`).
- `DATA_PROTECTION.md`: personal data kept, legal basis, retention and deletion (`DATA-n`).
- `THREAT_MODEL.md`: where the app could be attacked and how each defence is tested (`THR-n`).
- `LAUNCH_CHECKLIST.md`: the evidence needed before v1 and v2 go live (`LCH-n`).

## Writing rules
- Plain, direct language. Short sentences. No marketing tone, no filler.
- Every requirement must be testable: "Menu page loads in under 2 s on mobile data", not "Menu page loads fast".
- Number requirements so code, issues and tests can refer to them.
- Tables for structured data (endpoints, columns), numbered lists for steps.
- When a later phase changes something, update the doc in the same commit.
- Don't invent facts about the university or the Mensa (opening hours, data sources, prices). Mark unknowns as `TODO:` for me to fill in.
- No AI mentions or attribution in any doc.
