#!/usr/bin/env sh
set -eu

CONN="postgres://postgres:${POSTGRES_PASSWORD}@db:5432/postgres"

psql "$CONN" -v ON_ERROR_STOP=1 <<'SQL'
create table if not exists public._applied_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);
SQL

for f in /migrations/*.sql; do
  [ -e "$f" ] || continue
  name="$(basename "$f")"
  already="$(psql "$CONN" -tAc "select 1 from public._applied_migrations where name = '$name'")"
  if [ "$already" = "1" ]; then
    echo "skip $name (already applied)"
  else
    echo "apply $name"
    psql "$CONN" -v ON_ERROR_STOP=1 -f "$f"
    psql "$CONN" -v ON_ERROR_STOP=1 -c "insert into public._applied_migrations (name) values ('$name')"
  fi
done

if [ -f /seed.sql ]; then
  echo "apply seed.sql"
  psql "$CONN" -v ON_ERROR_STOP=1 -f /seed.sql
fi

echo "migrations complete"
