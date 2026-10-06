# RazzoProperty API

Express 5 and MySQL API for the RazzoProperty frontend. Routes stay thin (HTTP + permission checks only); business logic and SQL live in repository modules under `src/repositories`. See `../docs/Razzo_RealEstate_Development_Documentation_v1.md` for the full architecture writeup.

## Requirements

- Node.js 20+
- MySQL 8+
- pnpm 11.7.0 (via Corepack)

## MySQL Setup

Create a database and least-privilege application account as a MySQL administrator:

```sql
CREATE DATABASE razzoproperty CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'razzoproperty_app'@'localhost' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT ALL PRIVILEGES ON razzoproperty.* TO 'razzoproperty_app'@'localhost';
FLUSH PRIVILEGES;
```

Copy `.env.example` to `.env` and fill in the matching `DB_*` values, plus `JWT_SECRET` and `REFRESH_TOKEN_SECRET` (generate long random values for both - never reuse the example placeholders past local development).

Then apply the schema and load development seed data:

```bash
corepack pnpm install
corepack pnpm db:setup
```

`db:setup` runs every pending file under `migrations/` in order, then upserts the demo seed records (`src/database/seed.js`) - organizations, roles/permissions, and one demo user per role. Demo accounts all share the password `Password123!`; the full list of seeded emails is available via `GET /api/v1/auth/demo-users`.

## Running the API

```bash
corepack pnpm dev
```

Starts the API with `nodemon` (auto-restart on file changes) on `http://localhost:4000`. All routes are versioned under `/api/v1`. Use `corepack pnpm start` to run it once without the file watcher (closer to how it runs in production).

## Scheduled jobs

Two `node-cron` jobs run daily once the server is up (disabled automatically when `NODE_ENV=test`):

- **7:00am** - `generateDueInvoices()` (recurring Rent/utility invoices, anchored per lease) and `applyLateFees()`
- **8:00am** - `runReminderSweepForAllOrganizations()` (the SMS/Email rent reminder engine)

Both can also be triggered manually - see the workflow routes for the on-demand reminder sweep endpoint used during testing.

## Scripts

| Command | What it does |
|---|---|
| `corepack pnpm dev` | Run the API with auto-restart (`nodemon src/index.js`) |
| `corepack pnpm start` | Run the API once, no file watcher |
| `corepack pnpm check` | Boot the app and verify the MySQL connection, then exit (`--check` flag) |
| `corepack pnpm db:migrate` | Apply any pending migration files |
| `corepack pnpm db:seed` | (Re-)upsert development seed data |
| `corepack pnpm db:setup` | Migrate then seed, in one step |
| `corepack pnpm test` | Run the API integration test suite (`node --test`) |

## Environment variables

See `.env.example` for the full list. At minimum for local development you need `PORT`, `CLIENT_ORIGIN`, `JWT_SECRET`, `REFRESH_TOKEN_SECRET`, and the `DB_*` connection values. SMS (AdvantaSMS) and Email (SMTP) credentials are configured per-organization at runtime through Settings, not through environment variables - see section 10 of the development documentation.

## Project layout

```text
src/
  config/         Environment loading, database pool
  data/           Static seed-adjacent lookups (demo user emails, etc.)
  database/       Migration runner, seed script, setup orchestrator
  integrations/   Outbound SMS (AdvantaSMS, Africa's Talking) and Email (SMTP) clients
  middleware/     Auth (JWT), permission checks, request validation, error handling
  repositories/   Business logic and SQL, one file per domain area
  routes/         Express routers - HTTP concerns and permission gates only
  security/       Permission string definitions
  services/       Cross-cutting logic that spans repositories (the reminder sweep)
migrations/       Numbered, additive SQL migration files (see docs for the module map)
test/             API integration tests
```
