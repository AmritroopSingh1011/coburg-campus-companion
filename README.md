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
npm run build
```

Each one covers every workspace, so `apps/web` is included as soon as it has a `package.json`.
