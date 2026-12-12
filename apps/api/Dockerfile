# syntax=docker/dockerfile:1

# Both stages pin the version in .nvmrc, which CI reads for its own Node and
# then checks against these lines. A FROM cannot read a file, so the check
# lives in the workflow.

# ---- build stage ----------------------------------------------------------
FROM node:26.14.0-alpine AS builder
WORKDIR /app

# Manifests before sources: this layer is cached and only reruns when a
# dependency changes, so editing a .ts file does not reinstall node_modules.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci --workspace @coburg/api --include-workspace-root

COPY apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/
COPY apps/api/src apps/api/src
RUN npm run build --workspace @coburg/api

# ---- runtime stage --------------------------------------------------------
FROM node:26.14.0-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production

# Production dependencies only: no TypeScript, no @types, no source.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
RUN npm ci --omit=dev --workspace @coburg/api --include-workspace-root \
 && npm cache clean --force

COPY --from=builder /app/apps/api/dist apps/api/dist

# The migration runner reads these at run time. tsc compiles TypeScript and
# ignores .sql, so without this the image has a runner and nothing to run.
COPY apps/api/migrations apps/api/migrations
COPY apps/api/seeds apps/api/seeds

# The node image ships an unprivileged "node" user (uid 1000). Files stay
# root-owned and world-readable, which is what we want: the process can read
# its own code but cannot modify it.
USER node

CMD ["node", "apps/api/dist/index.js"]
