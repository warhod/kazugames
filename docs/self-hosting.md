# Self-Hosting & Operations Guide

This guide documents how **Kazu Games** runs in Docker Compose without external SaaS accounts (Vercel or hosted Supabase), and how to operate, back up, or migrate the stack to Docker Swarm, Tailscale, or a cloud VM.

---

## 1. Request Routing & Session Cookies

`docker/nginx/default.conf` exposes a single HTTP origin (`APP_PORT`, default `3000`):

- `/auth/v1/*` → stripped to `/*` and proxied to `auth:9999` (GoTrue).
- `/rest/v1/*` → stripped to `/*` and proxied to `rest:3000` (PostgREST).
- `/*` → proxied to `web:3000` (Next.js standalone server).

### Why `SUPABASE_INTERNAL_URL` exists

Inside the `web` container, `localhost:3000` refers to the `web` container itself—not `gateway` or the host. To let Next.js Server Components, Middleware, and API Route Handlers talk to GoTrue and PostgREST over the Docker network while keeping browser requests pointed at `PUBLIC_URL`:

1. Browser clients (`apps/web/lib/supabase/client.ts`) use `NEXT_PUBLIC_SUPABASE_URL` (`PUBLIC_URL`).
2. Server clients (`apps/web/lib/supabase/server.ts` and `apps/web/lib/supabase/middleware.ts`) connect to `process.env.SUPABASE_INTERNAL_URL || process.env.NEXT_PUBLIC_SUPABASE_URL`.
3. Both sides derive the `@supabase/ssr` auth cookie name from `NEXT_PUBLIC_SUPABASE_URL` (`sb-<first-hostname-label>-auth-token`) so session cookies set by the server match cookies read by the browser.

---

## 2. Database Initialization & Migrations

### Role Bootstrap (`docker/db/zz-roles.sh`)

`public.ecr.aws/supabase/postgres:17.12.0.006` runs built-in scripts inside `/docker-entrypoint-initdb.d/init-scripts/` and `migrate.sh` during initial database creation.

- `docker/db/zz-roles.sh` is intentionally prefixed with `zz-` so it sorts **after** `init-scripts/` and `migrate.sh` in ASCII order, updating `supabase_auth_admin` and `authenticator` passwords to `POSTGRES_PASSWORD` once those roles exist.
- Because `/docker-entrypoint-initdb.d/` only executes on an empty `pgdata` volume, changing `POSTGRES_PASSWORD` on an existing database requires either `ALTER ROLE` in `psql` or recreating the volume (`docker compose down -v`).

### Application Migrations (`docker/db/migrate.sh`)

Some migrations (such as `groups.owner_id` and `handle_new_user_profile` triggers) reference `auth.users`, which is created by GoTrue (`auth`) on startup rather than by Postgres `initdb`.

To guarantee ordering:
1. `migrate` waits for both `db` (`service_healthy`) and `auth` (`service_healthy`).
2. `docker/db/migrate.sh` records applied files in `public._applied_migrations` and runs each unapplied `supabase/migrations/*.sql` file in sorted order (`ON_ERROR_STOP=1`).
3. It then runs `supabase/seed.sql` (idempotent via `on conflict (deku_url) do nothing`).
4. `web` waits for `migrate` (`service_completed_successfully`).

To apply new migrations added later without resetting data:

```sh
docker compose run --rm migrate
```

---

## 3. Standalone Next.js Build Notes (`apps/web/Dockerfile`)

- The repository uses Bun workspaces (`workspaces: ["apps/*"]`), which hoist dependencies to the root `node_modules`.
- `apps/web/next.config.mjs` enables `output: 'standalone'`, `experimental.outputFileTracingRoot` pointing to the monorepo root, and `experimental.serverComponentsExternalPackages: ['cheerio', 'undici']`.
- `apps/web/Dockerfile` installs with `bun install --frozen-lockfile --linker=hoisted` and explicitly copies `node_modules/undici` into the Node 20 runner image so `cheerio`'s ESM import of `undici` resolves at runtime on `/`.

---

## 4. Backups & Restores

### Logical SQL Backup (Recommended)

```sh
docker compose exec -T db pg_dump -U postgres -d postgres --clean --if-exists > backup-$(date +%Y%m%d).sql
```

### Restore

```sh
cat backup-20261230.sql | docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=1
```

---

## 5. Migrating Later (Tailscale, Docker Swarm, or VPS)

### Moving to another host or Tailscale

1. Copy the repo (or built `web` image + `docker-compose.yml` + `docker/` + `supabase/`) to the target machine.
2. Create a fresh `.env` with newly generated `POSTGRES_PASSWORD`, `JWT_SECRET`, and `ANON_KEY`.
3. Set `PUBLIC_URL` to the address browsers will actually use—for example:
   - Tailscale Serve / MagicDNS: `PUBLIC_URL=https://games.your-tailnet.ts.net`
   - LAN host: `PUBLIC_URL=http://mac-mini.local:3000`
   - Custom domain behind TLS proxy: `PUBLIC_URL=https://games.example.com`
4. Rebuild `web` so `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` match the new `.env`:
   ```sh
   docker compose up -d --build
   ```

### Adapting for Docker Swarm (`docker stack deploy`)

The Compose stack is intentionally minimal (no Supabase CLI runtime or host-specific paths beyond `./docker` and `./supabase`):
- Build and push the `web` image to a registry accessible by Swarm nodes (replacing `build:` with `image:`).
- Bake `docker/nginx/default.conf`, `docker/db/`, and `supabase/` into small config/image layers or Swarm `configs`.
- Replace `depends_on: condition: service_healthy` (ignored by Swarm) with Swarm `restart_policy` (services already retry DB connections cleanly) and run `migrate` as a one-off job or pre-deploy step.
- When exposing beyond localhost/trusted Tailnet friends, configure SMTP on `auth` and set `GOTRUE_MAILER_AUTOCONFIRM=false` if you want email verification, and review SSRF / lendability guardrails for DekuDeals lookups.

---

## 6. Troubleshooting

- **Colima / macOS Docker context:** Ensure Colima is running (`colima status`) and `docker context` points to `colima`.
- **Port 3000 already in use:** Set `APP_PORT=3080` and `PUBLIC_URL=http://localhost:3080` in `.env`, then run `docker compose up -d --build web gateway`.
- **Browser shows "Failed to fetch" on `/login`:** `PUBLIC_URL` at build time didn't match the origin in your browser's address bar. Update `PUBLIC_URL` in `.env` and run `docker compose up -d --build web`.
- **Stale Postgres volume after changing `.env` secrets:** Wipe and re-initialize with `docker compose down -v && docker compose up -d`.
