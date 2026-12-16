# Coburg Campus & Mensa Companion

## Run locally
1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` (letters and numbers only).
2. Start Docker Desktop, then run `npm run up`.
3. Check http://127.0.0.1:3000/api/health — it should return `{"status":"ok","database":"ok"}`.

## After pulling changes
Your database is not updated by `git pull`. Two commands keep it current:

```
npm run db:migrate --workspace @coburg/api   # if apps/api/migrations/ changed
npm run db:seed --workspace @coburg/api      # if apps/api/seeds/ changed
```

**Re-seed whenever `apps/api/seeds/` changed.** Reference data — the allergen
and additive legend, locations, dietary tags — lives there, not in a
migration, so a pull alone leaves your old rows in place. The symptom is
subtle: the app keeps working and simply shows the old values. English mode
showing German allergen names is this, and nothing else.

Seeds are re-runnable. Each file upserts, so running them twice changes
nothing.

Menus are not seed data. They arrive from the Studierendenwerk:

```
npm run import                               # fetch fresh menus
```

That is the only command that reaches the live source, and it needs
`IMPORT_CONTACT_EMAIL` set in `.env`. It refuses to run more than twice a
Berlin day (FR-35); add `--force` for a manual run in between.

## Checks
The commands CI runs, in the same order:

```
npm run lint
npm run typecheck
npm test
npm run test:db
npm run build
npm run size --workspace @coburg/web
```

Each one covers every workspace. The last gzips what the build produced and
fails if the initial JavaScript is over 200 KB (NFR-4).

`npm test` needs no database. `npm run test:db` does: start it with `npm run up` first. Each database test creates a throwaway database of its own and drops it afterwards, so your development data is never touched.

## Database
The schema is a set of SQL migrations in `apps/api/migrations/`, with reference data in `apps/api/seeds/`. With the database running:

```
npm run db:migrate --workspace @coburg/api    # apply anything pending
npm run db:seed --workspace @coburg/api       # load reference data, re-runnable
npm run db:rollback --workspace @coburg/api   # undo the newest migration
```

Migrations are never edited once they have run: the runner stores a checksum of each applied file and refuses to continue if one changes. Add a new migration instead.

## Web app
With the API running (`npm run up`), start the front end:

```
npm run dev --workspace @coburg/web
```

It serves on <http://localhost:5173> and proxies `/api` to the API on port
3000, so the browser sees one origin and the API needs no CORS. Nothing is
loaded from a third party: Nunito is bundled from the app's own origin
(NFR-15).
