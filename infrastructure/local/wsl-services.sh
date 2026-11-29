#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
if ! command -v pg_ctlcluster || ! command -v redis-server || ! test -f /usr/share/postgresql/17/extension/postgis.control; then
  apt-get update
  apt-get install -y --no-install-recommends postgresql-17 postgresql-17-postgis-3 redis-server
fi

if ! test -d /etc/postgresql/17/byoo; then
  pg_createcluster 17 byoo --port 55432 --start
else
  pg_ctlcluster 17 byoo start || pg_ctlcluster 17 byoo status
fi

admin_cmd=(runuser -u postgres -- psql -p 55432 -v ON_ERROR_STOP=1)
if ! "${admin_cmd[@]}" -d postgres -tA -c "SELECT 1 FROM pg_roles WHERE rolname='byoo'" | grep -qx 1; then
  "${admin_cmd[@]}" -d postgres -c "CREATE ROLE byoo LOGIN PASSWORD 'byoo_local_only'"
fi
for db in byoo byoo_native_test byoo_native_e2e; do
  if ! "${admin_cmd[@]}" -d postgres -tA -c "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -qx 1; then
    runuser -u postgres -- createdb -p 55432 -O byoo "$db"
  fi
  "${admin_cmd[@]}" -d "$db" -c 'CREATE EXTENSION IF NOT EXISTS postgis'
done
"${admin_cmd[@]}" -d byoo -tAc 'SELECT PostGIS_Version();'

if ! redis-cli -p 56379 ping 2>/dev/null | grep -qx PONG; then
  install -d -m 0700 -o redis -g redis /var/lib/byoo-redis
  runuser -u redis -- redis-server --bind 127.0.0.1 --port 56379 --dir /var/lib/byoo-redis --daemonize yes --pidfile /var/lib/byoo-redis/redis.pid --maxmemory-policy noeviction --appendonly yes
fi
for attempt in {1..20}; do
  if redis-cli -p 56379 ping 2>/dev/null | grep -qx PONG; then
    echo 'Redis is ready on 127.0.0.1:56379.'
    exit 0
  fi
  sleep 0.25
done
echo 'Redis did not become ready on port 56379.' >&2
exit 1
