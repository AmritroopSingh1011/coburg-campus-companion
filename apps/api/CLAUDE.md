# Phase 3: Backend API

Node.js + TypeScript REST API. The contract is `docs/API_SPECIFICATION.md`.

## Before writing an endpoint
- Check `API_SPECIFICATION.md` for route, request, response and status codes. If the endpoint isn't there, add it to the spec first.
- Check `DATABASE_DESIGN.md` for the tables involved.

## Structure
```
src/
  routes/    HTTP layer: read input, call a service, send the response
  services/  business logic, no req/res objects
  db/        queries and migrations
  lib/       small shared helpers (config, logger)
  index.ts   app setup and start
```
Each layer does its own job. Routes stay thin. No SQL in routes.

## Rules
- Validate all input at the route (body, params, query). Reject bad input with 400 and a clear message.
- One error response shape everywhere: `{ "error": { "code": "...", "message": "..." } }`.
- Correct status codes: 200, 201 on create, 204 for no content, 400, 404, 409, 500.
- Read config from env through one config module. Fail at startup if a required variable is missing. Add every new variable to `.env.example`.
- async/await only. No unhandled promises.
- Map database rows to response types; don't send rows straight to the client.
- No secrets or stack traces in responses.
- Validate params, query and body with Fastify route schemas (JSON Schema), and map validation errors to the shared error shape.

## Tests
- Unit tests for services. Route tests check status code and response shape.
- Follow the existing test layout; don't invent a second one.
- Create the app through `buildApp(...)` with its dependencies passed in (such as the database probe), so tests need no env vars and no running server.
- Route tests use `app.inject()`. No supertest.
- Unit tests fake their dependencies. Tests that prove database constraints (from M3 on) run against a real Postgres: locally via compose, in CI via a service container.
- Test files live in `tests/**/*.test.ts` and run with `node --test`.
