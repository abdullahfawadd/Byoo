#!/usr/bin/env bash
set -euo pipefail
export ML_URL="http://${ML_HOSTPORT:?Render private model host and port are required}"

# Prisma migrations use the direct Neon connection. Runtime traffic uses the pooler.
DATABASE_URL="${DIRECT_DATABASE_URL:?Configure the direct PostgreSQL URL}" corepack pnpm --filter @byoo/api db:migrate
corepack pnpm --filter @byoo/api db:seed
exec node apps/api/dist/src/server.js
