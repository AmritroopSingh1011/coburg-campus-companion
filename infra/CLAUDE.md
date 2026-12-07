# Phase 5: Infrastructure

Docker setup for local development and later deployment. `compose.yaml` is in the repo root; Dockerfiles live in each app, other infra config goes here.

## Rules
- Pin image versions to a specific tag. Never use `latest`.
- Keep images small: alpine or slim base, multi-stage builds, a `.dockerignore` that excludes `node_modules`, `.env` and `.git`.
- Run containers as a non-root user.
- No secrets in Dockerfiles, `compose.yaml` or images. Values come from `.env` (gitignored); every variable is documented in `.env.example`.
- Postgres data goes in a named volume so it survives restarts.
- Healthchecks on `db` and `api`; `api` uses `depends_on` with `condition: service_healthy`.
- Expose only the ports that are needed.
- A fresh clone plus a filled `.env` must start with `docker compose up`. Check this after every infra change.
- Comment YAML only where a choice isn't obvious.
