#!/usr/bin/env bash
set -euo pipefail
if [[ -n "${ML_HOSTPORT:-}" ]]; then
  export ML_URL="http://${ML_HOSTPORT}"
fi

# Avoid acquiring the migration lock on a restart unless migrations are pending.
direct_url="${DIRECT_DATABASE_URL:?Configure the direct PostgreSQL URL}"
if ! DATABASE_URL="$direct_url" corepack pnpm --filter @byoo/api exec prisma migrate status; then
  DATABASE_URL="$direct_url" corepack pnpm --filter @byoo/api db:migrate
fi
corepack pnpm --filter @byoo/api db:seed
exec node apps/api/dist/src/server.js
