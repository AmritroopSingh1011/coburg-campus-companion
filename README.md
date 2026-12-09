# Coburg Campus & Mensa Companion

## Run locally
1. Copy `.env.example` to `.env` and set `POSTGRES_PASSWORD` (letters and numbers only).
2. Start Docker Desktop, then run `npm run up`.
3. Check http://127.0.0.1:3000/api/health — it should return `{"status":"ok","database":"ok"}`.