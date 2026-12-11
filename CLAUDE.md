# Coburg Campus & Mensa Companion

Full-stack web app for students at Hochschule Coburg: campus information and Mensa menus.

## Stack
- Frontend: React + TypeScript (`apps/web`)
- Backend: Node.js 26 + TypeScript, Fastify 5 (`apps/api`)
- Database: PostgreSQL 18 via `pg` (node-postgres), parameterized SQL only
- Tests: `node:test` + `node:assert/strict`; Fastify `inject()` for route tests
- Lint: ESLint + typescript-eslint
- Local setup: Docker Compose (`compose.yaml`); Postgres published on 127.0.0.1 only
- CI: GitHub Actions (`.github/workflows`)
- Monorepo with npm workspaces (`apps/*`)

## Decisions already made
- TypeScript is pinned to 6.0.x because typescript-eslint does not support TypeScript 7 yet (7.0 ships no compiler API). Do not upgrade until typescript-eslint supports it.
- Relative imports use `.ts` extensions (`rewriteRelativeImportExtensions`), so `npm run dev` runs `src/` directly.
- Node 26 everywhere: Dockerfile, `engines`, CI. Change all three together or none.
- Docker images use exact version tags, never `latest`.
- No new dependency without asking me first and giving the reason.

## Phases
Work through these in order. Each phase has its own instruction file with the rules for that part.

| Phase | Area | Rules |
| :- | :- | :- |
| 1. Planning | `docs/` | `docs/CLAUDE.md` |
| 2. Database | schema, migrations | `.claude/rules/database.md` |
| 3. Backend API | `apps/api/` | `apps/api/CLAUDE.md` |
| 4. Frontend | `apps/web/` | `apps/web/CLAUDE.md` |
| 5. Infrastructure | `infra/`, `compose.yaml` | `infra/CLAUDE.md` |
| 6. CI/CD | `.github/workflows/` | `.github/workflows/CLAUDE.md` |

The docs are the source of truth. Before building a feature, check `docs/SRS.md`, `docs/DATABASE_DESIGN.md` and `docs/API_SPECIFICATION.md`. If the code has to differ from the docs, update the doc in the same change.

Before touching input handling, logins, personal data, logging, secrets or deployment, read `docs/SECURITY_RULES.md`, `docs/AUTH_RULES.md` and `docs/DATA_PROTECTION.md`, and check `docs/THREAT_MODEL.md` for the threats the change affects. A test that proves a defence starts its name with the threat ID, for example `THR-12: user B cannot edit user A's group`. A new feature that adds a way in, or a new kind of personal data, gets a row in the threat map and the data inventory in the same change.

## How to work
- Read the relevant doc and the existing code before writing anything.
- For changes that touch more than one file, explain the plan in a few lines first and wait for my OK.
- Small steps: one feature or fix per change.
- Don't add dependencies without asking. Prefer the standard library and what is already installed.
- Don't touch files unrelated to the task.
- After a change, run lint, type check and tests if they exist.
- One branch per milestone (e.g. `m3-database`), merged into main by pull request once CI is green. Never commit directly to main.
- Do not push. I push myself.
- I am learning. Explain plans and new files in plain language, and ask me before choosing between real alternatives.
- When a milestone is done, update its status in `docs/DEVELOPMENT_ROADMAP.md` and show evidence for every "Done when" item.

## Code
- Write only the code the task needs. No speculative features, unused parameters or "just in case" abstractions.
- Prefer simple, direct functions over clever ones. Use built-in methods (`map`, `filter`, `find`) where they read clearly.
- Keep code short and readable. Extract a helper when logic repeats or a function grows past ~30 lines; don't split out code that is used once.
- Use early returns instead of nested if/else.
- TypeScript strict mode. No `any`; use `unknown` and narrow it.
- No dead code, no commented-out code, no leftover `console.log`.
- Handle errors where they can actually happen; don't wrap everything in try/catch.

## Comments
Write comments like a developer on the team, not like a tutorial.
- Explain *why*, not *what*. If code needs a comment to say what it does, rename or simplify it first.
- Good: `// Mensa feed returns prices in cents`
- Bad: `// This function fetches the menu from the API and returns it`
- No step-by-step narration ("Step 1:", "Now we...") and no restating the line below.
- JSDoc only on exported functions whose purpose isn't clear from the name and types.
- TODOs as `// TODO: <what and why>`.

## Naming
| What | Convention | Example |
| :- | :- | :- |
| Variables, functions | camelCase | `menuItems`, `getDailyMenu` |
| Components, types, interfaces | PascalCase | `MenuCard`, `MenuItem` |
| Constants, env vars | UPPER_SNAKE_CASE | `MAX_RETRIES`, `DATABASE_URL` |
| Files (non-component) | kebab-case | `menu-service.ts` |
| Component files | PascalCase | `MenuCard.tsx` |
| DB tables, columns | snake_case, plural tables | `menu_items`, `created_at` |
| API routes | lowercase, plural nouns | `/api/menus/:date` |

- Functions start with a verb: `fetchMenu`, `parseDate`.
- Booleans read as yes/no: `isOpen`, `hasAllergens`.
- No abbreviations except common ones (`id`, `url`, `db`).

## Git
- Conventional Commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`. Imperative subject, max 72 characters.
- Never commit `.env` files or secrets.
- No AI attribution anywhere: no `Co-Authored-By` lines, no "Generated with", no mention of Claude or AI in commits, PR descriptions, code, comments or docs.
