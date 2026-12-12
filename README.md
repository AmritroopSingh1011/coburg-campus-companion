# Coburg Campus & Mensa Companion

## Run locally
1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` (letters and numbers only).
2. Start Docker Desktop, then run `npm run up`.
3. Check http://127.0.0.1:3000/api/health — it should return `{"status":"ok","database":"ok"}`.

## Checks
The four commands CI runs, in the same order:

```
npm run lint
npm run typecheck
npm test
npm run test:db
npm run build
```

Each one covers every workspace, so `apps/web` is included as soon as it has a `package.json`.

`npm test` needs no database. `npm run test:db` does: start it with `npm run up` first. Each database test creates a throwaway database of its own and drops it afterwards, so your development data is never touched.

## Database
The schema is a set of SQL migrations in `apps/api/migrations/`, with reference data in `apps/api/seeds/`. With the database running:

```
npm run db:migrate --workspace @coburg/api    # apply anything pending
npm run db:seed --workspace @coburg/api       # load reference data, re-runnable
npm run db:rollback --workspace @coburg/api   # undo the newest migration
```

Migrations are never edited once they have run: the runner stores a checksum of each applied file and refuses to continue if one changes. Add a new migration instead.
