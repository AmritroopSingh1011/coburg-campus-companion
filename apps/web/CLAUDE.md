# Phase 4: Frontend

React + TypeScript. Students will mostly use it on their phones, so build mobile first.

## Before building a screen
- Check `docs/SRS.md` for the feature and `docs/API_SPECIFICATION.md` for the data it needs.
- Reuse existing components before creating new ones.

## Structure
```
src/
  components/  reusable UI pieces
  pages/       one file per route
  hooks/       custom hooks (useMenu, useCampusInfo)
  api/         functions that call the backend
  types/       shared types
```
Components never call `fetch` directly; they go through `api/` or a hook.

## Rules
- Function components and hooks only.
- One component per file. Split a component when it handles more than one concern.
- Type props as `<ComponentName>Props`.
- Every data fetch handles loading, error and empty states.
- Keep state as local as possible. Lift it only when two components need it. No global state library unless I ask.
- Derive values from existing state instead of storing duplicates.
- Semantic HTML (`button`, `nav`, `main`, `label`), alt text on images, everything usable with the keyboard.
- One styling approach for the whole app, mobile-first.
- API base URL comes from env, never hardcoded.
