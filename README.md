# Kazu Games

**Kazu Games** is a personal game tracker, collection manager, and friend-group lending app for Nintendo Switch (and multi-platform libraries via DekuDeals): build your library, organize sharing circles, and coordinate game loans without relying on hosted SaaS accounts.

## Key Features

- **Collection Tracking**: Manage owned, wishlist, playing, completed, and abandoned titles (`apps/web/app/collection`).
- **Catalog & Prices (via DekuDeals)**: Search DekuDeals, import existing collections, and cache title metadata in Postgres (`apps/web/lib/deku-scraper`).
- **Friend Groups & Short Invite Links**: Create sharing circles with `/j/{slug}` invite links and invite codes (`apps/web/app/groups`, `apps/web/app/j/[slug]`).
- **Bidirectional Lending**: Request to borrow a friend's lendable game or offer to lend one of yours (`apps/web/app/api/loans`).
- **Member Profiles**: Share display names, Switch friend codes, and Nintendo profile links with groupmates (`apps/web/app/profile/[userId]`).

---

## Architecture (Self-Hosted Docker Compose)

The app runs completely locally via `docker-compose.yml` with **no Supabase SaaS account** and **no Vercel dependency**:

```
Browser (:3000)
   │
   ▼
gateway (nginx:alpine) ──┬── /auth/v1/*  ──▶ auth (supabase/gotrue)    ──┐
                         ├── /rest/v1/*  ──▶ rest (PostgREST)          ──┼──▶ db (supabase/postgres 17)
                         └── /*          ──▶ web  (Next.js standalone) ──┘
                                              (uses SUPABASE_INTERNAL_URL=http://gateway:80)
```

| Service | Image / Build | Purpose |
| --- | --- | --- |
| `gateway` | `nginx:alpine` | Single HTTP entrypoint on `APP_PORT` (default `3000`); routes `/auth/v1/`, `/rest/v1/`, and `/` |
| `web` | `apps/web/Dockerfile` | Next.js 14 standalone server (`node apps/web/server.js`) |
| `auth` | `public.ecr.aws/supabase/gotrue:v2.199.0` | Email/password auth & JWT issuance (`GOTRUE_MAILER_AUTOCONFIRM=true` for local use) |
| `rest` | `public.ecr.aws/supabase/postgrest:v16.6` | Postgres REST & RPC API with Row-Level Security |
| `db` | `public.ecr.aws/supabase/postgres:17.12.0.006` | PostgreSQL 17 with `pgdata` persistent volume & role init (`docker/db/zz-roles.sh`) |
| `migrate` | `public.ecr.aws/supabase/postgres:17.12.0.006` | One-shot runner applying `supabase/migrations/*.sql` + `supabase/seed.sql` idempotently |

For deeper operational details (DB role bootstrap ordering, cookie naming across internal/public URLs, backups, and Docker Swarm / Tailscale migration notes), see [docs/self-hosting.md](docs/self-hosting.md).

---

## Quick Start (Docker Compose)

### Prerequisites

- Docker Engine + Docker Compose v2 (`docker compose`) — e.g., Colima or Docker Desktop on macOS, or native Docker on Linux.
- `node` (optional, only for generating `.env` secrets in one command).

### 1. Create `.env`

Copy `.env.docker.example` and generate a unique `POSTGRES_PASSWORD`, `JWT_SECRET`, and matching HS256 `ANON_KEY`:

```sh
cp .env.docker.example .env
node -e '
const crypto = require("crypto");
const fs = require("fs");
const b64u = (b) => Buffer.from(b).toString("base64url");
const secret = crypto.randomBytes(32).toString("hex");
const pgPass = crypto.randomBytes(20).toString("hex");
const header = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
const payload = b64u(JSON.stringify({ role: "anon", iss: "supabase", iat: Math.floor(Date.now() / 1000), exp: 2000000000 }));
const sig = crypto.createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
fs.writeFileSync(".env", `APP_PORT=3000\nPUBLIC_URL=http://localhost:3000\nPOSTGRES_PASSWORD=${pgPass}\nJWT_SECRET=${secret}\nANON_KEY=${header}.${payload}.${sig}\n`, { mode: 0o600 });
'
```

### 2. Build and Start the Stack

```sh
docker compose up -d --build
# or: just docker-up
```

Open [http://localhost:3000](http://localhost:3000) and create an account at `/login`. Email auto-confirmation is enabled by default in `docker-compose.yml` so new users can sign in immediately without SMTP.

### 3. Common Operations

```sh
docker compose ps                  # Check container health (just docker-ps)
docker compose logs -f web         # Tail Next.js logs (just docker-logs)
docker compose run --rm migrate    # Re-run SQL migrations after pulling new ones (just docker-migrate)
docker compose down                # Stop stack while keeping the pgdata volume (just docker-down)
docker compose down -v             # Stop stack AND wipe the local Postgres database
```

---

## Local Non-Docker Web Development (`just dev`)

If you want hot-reloading Next.js dev mode while keeping the database/auth/REST services in Docker:

1. Start the backend services (or the full Compose stack):
   ```sh
   docker compose up -d db auth rest migrate gateway
   ```
2. Configure `apps/web/.env.local` (see `apps/web/.env.example`):
   ```env
   NEXT_PUBLIC_SUPABASE_URL=http://localhost:3000
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY from .env>
   ```
   *(If `gateway` is already running `web` on port `3000`, either stop `web` with `docker compose stop web` or run `next dev -p 3001`.)*
3. Install dependencies and start Next.js:
   ```sh
   bun install
   just dev
   ```

---

## Environment Variables

### Root `.env` (Docker Compose)

| Variable | Default | Description |
| --- | --- | --- |
| `APP_PORT` | `3000` | Host port exposed by `gateway` |
| `PUBLIC_URL` | `http://localhost:3000` | Public origin seen by browsers (baked into `web` at build time and used by GoTrue) |
| `POSTGRES_PASSWORD` | — | Password for `postgres`, `supabase_auth_admin`, and `authenticator` |
| `JWT_SECRET` | — | HS256 secret (32+ chars) shared between `db`, `auth`, and `rest` |
| `ANON_KEY` | — | HS256 JWT with `{"role":"anon","iss":"supabase",...}` signed with `JWT_SECRET` |

### `apps/web` Runtime

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser-reachable gateway URL (e.g., `http://localhost:3000` or your Tailscale/domain URL) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Anon JWT (`ANON_KEY`) |
| `SUPABASE_INTERNAL_URL` | Optional server-side URL inside Docker (`http://gateway:80`); cookie names still match `NEXT_PUBLIC_SUPABASE_URL` |

> **Important:** Because Next.js embeds `NEXT_PUBLIC_*` into client bundles at build time, rebuild `web` (`docker compose up -d --build web`) whenever you change `PUBLIC_URL` or `ANON_KEY`.

---

## Testing & Linting

```sh
just test               # Run all workspace tests (151 tests across 24 files)
just test-web           # Run API route tests under apps/web/__tests__/api
just test-deku-scraper  # Run DekuDeals scraper parser tests
just lint               # Run ESLint in apps/web
just build              # Local Next.js production build
```

---

## Project Layout

```
.
├── apps/web/                 # Next.js 14 App Router app, API routes, Deku scraper, tests
│   ├── Dockerfile            # Multi-stage Bun + Node 20 standalone image
│   └── lib/supabase/         # SSR & browser Supabase clients (supports SUPABASE_INTERNAL_URL)
├── docker/
│   ├── db/
│   │   ├── zz-roles.sh       # Sets supabase_auth_admin & authenticator passwords on DB init
│   │   └── migrate.sh        # Idempotent migration & seed runner
│   └── nginx/default.conf    # Reverse proxy routing /auth/v1/, /rest/v1/, and /
├── docs/self-hosting.md      # Operations, Swarm/Tailscale migration, and troubleshooting guide
├── supabase/
│   ├── migrations/           # Ordered PostgreSQL schema + RLS migrations
│   └── seed.sql              # Sample game catalog rows
├── docker-compose.yml        # 6-service self-hosted stack
├── .env.docker.example       # Template for local Docker Compose .env
└── Justfile                  # Dev, test, and Docker task recipes
```
