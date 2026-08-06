# RazzoProperty API

Express and MySQL API for the RazzoProperty frontend. Routes use repository modules under `src/repositories`; `src/data/store.js` now supplies repeatable development seed data only.

## MySQL Setup

Create a database and least-privilege development account as a MySQL administrator:

```sql
CREATE DATABASE razzoproperty CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'razzoproperty_app'@'localhost' IDENTIFIED BY 'replace-with-a-strong-password';
GRANT ALL PRIVILEGES ON razzoproperty.* TO 'razzoproperty_app'@'localhost';
FLUSH PRIVILEGES;
```

Set the matching `DB_*` values in `.env`, then run:

```bash
corepack pnpm db:setup
```

`db:setup` applies pending files from `migrations/` and upserts the development seed records.

## Run

```bash
corepack pnpm install
corepack pnpm dev
```

The API listens on `http://localhost:4000`. Versioned routes are served below `/api/v1`.

## Verify

```bash
corepack pnpm check
corepack pnpm test
```
```
cd MERN/Real-estate/server
corepack pnpm add mysql2
corepack pnpm remove mssql


available via `npm run`:
  dev
    nodemon src/index.js
  check
    node src/index.js --check
  db:migrate
    node src/database/migrate.js
  db:seed
    node src/database/seed.js
  db:setup
    node src/database/setup.js
```

Demo credentials use password `Password123!`. Available emails are exposed by `GET /api/v1/auth/demo-users`.
