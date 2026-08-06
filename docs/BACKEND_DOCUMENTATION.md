# RazzoProperty Backend Documentation

This document describes the backend that currently exists in `server/`: how to run it, how requests are authenticated, which endpoints are available, how data is stored, and which business side effects happen automatically.

## 1. Technology and Architecture

The backend is an Express 5 REST API backed by MySQL.

| Layer | Location | Responsibility |
| --- | --- | --- |
| Application entry | `server/src/index.js` | Starts the HTTP server and checks startup conditions |
| Express application | `server/src/app.js` | Middleware, routes, static uploads, health checks, and error handlers |
| Route layer | `server/src/routes` | HTTP paths, status codes, authentication, and basic request checks |
| Repository layer | `server/src/repositories` | SQL queries, record mapping, transactions, and business behavior |
| Authentication | `server/src/middleware/auth.js` | JWT verification and permission checks |
| Database configuration | `server/src/config/database.js` | MySQL connection pool |
| Migrations | `server/migrations` | Versioned database schema changes |
| Seed data | `server/src/database/seed.js` | Repeatable development users and sample records |
| Integration tests | `server/test/api.test.js` | End-to-end API and MySQL behavior verification |

All primary API endpoints use the `/api/v1` prefix. JSON request bodies are limited to 1 MB. Uploaded files use a separate 10 MB per-file limit.

## 2. Local Setup

### Environment

Create `server/.env` using `server/.env.example`:

```env
PORT=4000
CLIENT_ORIGIN=http://127.0.0.1:5173,http://localhost:5173
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_SECRET=replace-with-a-different-long-random-secret
REFRESH_TOKEN_EXPIRES_IN=7d
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=razzoproperty
DB_USER=razzoproperty_app
DB_PASSWORD=replace-with-a-strong-password
DB_POOL_SIZE=10
```

Use strong, distinct JWT secrets outside development. `CLIENT_ORIGIN` accepts a comma-separated list.

### Commands

Run these from `server/`:

```powershell
corepack pnpm install
corepack pnpm db:setup
corepack pnpm dev
```

Database commands:

```powershell
corepack pnpm db:migrate  # Apply pending migrations only
corepack pnpm db:seed     # Upsert development seed data
corepack pnpm db:setup    # Migrate, then seed
```

Verification commands:

```powershell
corepack pnpm check
corepack pnpm test
```

The default API URL is `http://localhost:4000`. Health checks are available at `/health` and `/api/v1/health`.

## 3. Authentication and Authorization

### Session flow

1. `POST /api/v1/auth/login` validates the email and password.
2. A short-lived access token is returned in the JSON response.
3. A refresh token is stored in the HTTP-only `razzoproperty.refreshToken` cookie.
4. Protected requests send `Authorization: Bearer <access-token>`.
5. `POST /api/v1/auth/refresh` uses the cookie to issue a new access token.
6. `POST /api/v1/auth/logout` clears the refresh cookie.

Access tokens default to 15 minutes. Refresh tokens default to seven days. The refresh cookie is `Secure` in production and uses `SameSite=Lax`.

### Authentication endpoints

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Returns `{ accessToken, user }` and sets the refresh cookie |
| `POST` | `/api/v1/auth/refresh` | Returns a replacement access token |
| `POST` | `/api/v1/auth/logout` | Clears the refresh cookie and returns `204` |
| `GET` | `/api/v1/auth/me` | Returns the authenticated user |
| `GET` | `/api/v1/auth/demo-users` | Returns development login emails and demo password |

The legacy `/api/auth` alias remains temporarily available.

### Roles and permissions

Configured roles are Super Administrator, Property Manager, Accountant, Sales Agent, Maintenance Officer, Property Owner, and Tenant. The access token identifies the user; the server loads the current user and permissions from MySQL on each protected request.

Module routes enforce separate read and write permissions for properties, owners, units, tenants, leases, rent, payments, sales, accounting, maintenance, reports, and documents. Settings endpoints and `GET /api/v1/rbac/matrix` additionally require `role:manage`.

## 4. Common API Conventions

List endpoints generally return:

```json
{
  "data": [],
  "total": 0
}
```

Successful creates return `201 Created`; successful updates and reads return `200 OK`; successful deletes return `204 No Content`.

Common errors:

| Status | Meaning |
| --- | --- |
| `400` | Invalid or incomplete request data |
| `401` | Missing, invalid, or expired authentication |
| `403` | Authenticated user lacks the required permission |
| `404` | Route or requested record was not found |
| `500` | Unexpected database or server failure |

Unknown routes return `{ "message": "Route not found: METHOD /path" }`. Unexpected exceptions deliberately return the generic message `Unexpected server error.`; inspect server logs for the underlying error.

## 5. Endpoint Reference

Every endpoint below is relative to `/api/v1` and requires authentication unless marked public.

### Dashboard and lookups

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/dashboard/summary?month=YYYY-MM` | Portfolio, occupancy, invoice, maintenance, image, and recent-activity summaries; month filters invoice figures by billing period |
| `GET` | `/lookups` | Database-backed options for owners, properties, units, tenants, leases, invoices, users, vendors, maintenance requests, and related forms |

### Owners and properties

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/owners` | Lists owners with linked property, unit, occupancy, income, and outstanding-balance summaries |
| `GET` | `/owners/:id` | Returns one owner and portfolio details |
| `POST` | `/owners` | Creates an owner |
| `PUT` | `/owners/:id` | Updates an owner |
| `DELETE` | `/owners/:id` | Deletes an owner |
| `GET` | `/properties` | Lists real property records |
| `GET` | `/properties/:id` | Returns one property |
| `POST` | `/properties` | Creates a property; generates `property-<uuid>` when no ID is supplied |
| `PUT` | `/properties/:id` | Updates a property |
| `DELETE` | `/properties/:id` | Deletes a property and database-cascaded units and dependent records where configured |

Properties link to owners through `properties.owner_id`; owner names are display data and are not the authoritative relationship.

### Rentals

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/rentals/units` | Lists units; supports repository filters such as property and availability |
| `POST` | `/rentals/units` | Creates a unit linked to a property |
| `PUT` | `/rentals/units/:id` | Updates a unit |
| `DELETE` | `/rentals/units/:id` | Deletes a unit when foreign-key rules permit it |
| `GET` | `/rentals/units/:id/occupancy` | Returns the unit and its current active lease/tenant context |
| `GET` | `/rentals/tenants` | Lists tenants with lease and outstanding-balance information |
| `POST` | `/rentals/tenants` | Creates a tenant |
| `PUT` | `/rentals/tenants/:id` | Updates a tenant |
| `DELETE` | `/rentals/tenants/:id` | Deletes a tenant when lease restrictions permit it |
| `GET` | `/rentals/tenants/:id/payment-status` | Returns totals, paid/overdue counts, balance, and invoices for one tenant |
| `GET` | `/rentals/properties/:id/tenants` | Lists tenants attached to a property's units through leases |
| `GET` | `/rentals/leases` | Lists leases and joined tenant/unit/property details |
| `POST` | `/rentals/leases` | Creates a lease and applies occupancy behavior |
| `PUT` | `/rentals/leases/:id` | Updates a lease |
| `DELETE` | `/rentals/leases/:id` | Deletes a lease when foreign-key rules permit it |
| `POST` | `/rentals/leases/:id/terminate` | Terminates the lease and frees its unit |
| `GET` | `/rentals/invoices` | Lists invoices with lease, tenant, and unit context |
| `POST` | `/rentals/invoices` | Creates an invoice and derives its status |
| `PUT` | `/rentals/invoices/:id` | Updates an invoice and derives its status |
| `DELETE` | `/rentals/invoices/:id` | Deletes an invoice and cascades linked payment rows where configured |
| `GET` | `/rentals/payments` | Lists payment records |
| `POST` | `/rentals/payments` | Records a payment by invoice ID or invoice number and recalculates the invoice |
| `PUT` | `/rentals/payments/:id` | Updates a payment and recalculates affected old/new invoices |
| `DELETE` | `/rentals/payments/:id` | Deletes a payment and recalculates its invoice |

### Core module CRUD

The following modules expose `GET /`, `POST /`, `PUT /:id`, and `DELETE /:id` operations:

| Base endpoint | Real table | Purpose |
| --- | --- | --- |
| `/sales` | `sales_leads` | Lead capture and stage tracking |
| `/accounting` | `ledger_transactions` | Individual ledger rows |
| `/maintenance` | `maintenance_requests` | Unit-linked maintenance requests |
| `/reports` | `report_presets` | Saved report definitions, not generated report output |

Additional commercial and accounting endpoints:

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET/POST` | `/sales/reservations` | Lists or creates unit reservations |
| `PUT/DELETE` | `/sales/reservations/:id` | Updates or removes a reservation and refreshes unit availability |
| `POST` | `/sales/reservations/:id/convert` | Converts a reservation into a sale |
| `GET/POST` | `/sales/transactions` | Lists or creates completed/pending sale records |
| `PUT/DELETE` | `/sales/transactions/:id` | Updates or removes a sale |
| `GET` | `/accounting/transactions` | Compatibility list of individual ledger rows |
| `GET/POST` | `/accounting/journal-entries` | Lists or posts balanced journal batches |

### Operational workflows

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/workflows/owners/statements` | Lists owner statements; accepts `ownerId` |
| `POST` | `/workflows/owners/statements/generate` | Calculates or refreshes a statement for an owner and period |
| `GET` | `/workflows/owners/payouts` | Lists payouts; accepts `ownerId` |
| `POST` | `/workflows/owners/payouts` | Records an owner payout |
| `GET` | `/workflows/maintenance/vendors` | Lists vendors |
| `POST` | `/workflows/maintenance/vendors` | Creates a vendor |
| `GET` | `/workflows/maintenance/work-orders` | Lists joined work-order details |
| `POST` | `/workflows/maintenance/work-orders` | Creates a work order |
| `PUT` | `/workflows/maintenance/work-orders/:id` | Updates status, assignment, schedule, and cost |
| `PATCH` | `/workflows/maintenance/work-orders/:id/assign` | Assigns a vendor/user and moves the order to Assigned |
| `GET/POST` | `/workflows/maintenance/quotes` | Lists or records vendor quotations |
| `PUT/DELETE` | `/workflows/maintenance/quotes/:id` | Decides a submitted quote or deletes a rejected quote |
| `GET/POST` | `/workflows/maintenance/vendor-bills` | Lists or creates vendor bills for completed work |
| `GET/POST` | `/workflows/maintenance/vendor-payments` | Lists or records payments against approved vendor bills |
| `GET` | `/workflows/sales/workflow` | Returns combined lead, reservation, and sale counts/data |
| `GET` | `/workflows/accounting/trial-balance` | Aggregates ledger debit and credit totals by active chart account |
| `POST` | `/workflows/reports/generate` | Generates occupancy, maintenance, or rent-collection result data |
| `GET` | `/workflows/notifications` | Lists the latest 100 notification records |
| `POST` | `/workflows/notifications` | Creates a notification record |

### Documents and images

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/documents` | Lists metadata; filters may include entity type and entity ID |
| `GET` | `/documents/:id/download` | Authenticated file download |
| `POST` | `/documents` | Creates metadata for an existing/external file |
| `POST` | `/documents/upload` | Uploads up to 12 multipart files and creates metadata |
| `DELETE` | `/documents/:id` | Deletes both metadata and the local file, when present |

Multipart uploads use field name `files` plus `entityType` and `entityId`. Supported entities include Property, Unit, Owner, Tenant, Lease, Sale, Invoice, Payment, Maintenance, MaintenanceRequest, WorkOrder, Vendor, and Expense.

Files are stored under:

```text
server/uploads/documents/<safe-entity-type>/<safe-entity-id>/<generated-file-name>
```

Current image URLs remain served from `/uploads/...` for frontend image compatibility. Other files can be downloaded through the authenticated download endpoint. Filenames and path segments are sanitized, and uploads are restricted to supported document, spreadsheet, and image MIME types. Each file is limited to 10 MB; a request can contain at most 12 files.

### Settings and RBAC

All settings routes require `role:manage`.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| `GET` | `/settings/overview` | Returns counts and system-setup overview |
| `GET` | `/settings/audit-logs?limit=100` | Lists successful mutation audit entries; maximum 500 |
| `GET` | `/settings/system-settings?group=...` | Lists settings, optionally by group |
| `PUT` | `/settings/system-settings` | Upserts a non-empty `settings` array |
| `GET/POST` | `/settings/notification-templates` | Lists or upserts notification templates |
| `GET/POST` | `/settings/integrations` | Lists or upserts integration configuration |
| `GET` | `/settings/roles` | Lists roles |
| `GET` | `/settings/users` | Lists users |
| `POST` | `/settings/users` | Creates a user; full name and email are required |
| `GET` | `/rbac/matrix` | Returns code-defined role and permission mappings |

## 6. Business Behaviors

### Lease occupancy

- Creating an `Active` lease happens in a database transaction.
- The linked unit becomes `Occupied`.
- The linked tenant becomes `Active`.
- A unit cannot receive another active lease while already occupied by an active lease.
- Terminating a lease sets its status to `Terminated`, records the reason/move-out date, and changes its unit to `Vacant` in one transaction.
- Draft leases do not occupy a unit.

### Invoice status

Invoice status is derived from amount due, completed payment total, and due date:

- `Paid`: completed payments cover the full amount.
- `PartiallyPaid`: some amount has been paid but a balance remains.
- `Overdue`: no full payment exists and the due date has passed.
- `Unpaid`: no payment is complete and the due date has not passed.

`amount_paid`, `status`, and `paid_at` are refreshed after a payment is created, updated, moved to another invoice, reversed, or deleted. Pending and reversed payments do not contribute to the paid total.

Payment creation/update/deletion and invoice recalculation are transactional. If recalculation fails, the payment change is rolled back.

Completed payments also create a balanced journal batch automatically. Cash payments debit account `1000`; bank, mobile-money, and online payments debit account `1100`. Invoice payments credit rental income account `4000`, while sale payments credit sales income account `4100`. Editing, reversing, setting a payment to pending, or deleting it synchronizes/removes the generated journal in the same transaction.

### Accounting journals

`POST /accounting/journal-entries` accepts a journal header and an `entries` array. A journal needs at least two lines, every account must exist and be active, each line must contain either a debit or credit, and total debits must equal total credits. The batch and all ledger lines are committed in one transaction.

### Owner portfolio and statements

Owner summaries are derived through `owners -> properties -> units -> leases -> invoices`. They include property counts, unit counts, occupied units, collected income, and outstanding balances.

Statement generation uses the selected period, or the current calendar month when dates are omitted:

```text
payout amount = max(rental income - property expenses - management fee, 0)
```

Percentage fees are calculated from rental income. Flat fees use the configured owner fee value. Regenerating the same owner/period updates the existing statement. A statement already marked `Paid` keeps that status; otherwise regeneration returns it to `Draft`.

Rental income is based on completed payments whose `paid_at` date falls within the statement period. Expenses use `expenses.expense_date`.

Payout creation locks its statement, requires the owner to match, rejects zero/negative amounts, and prevents cumulative active payouts from exceeding the statement payout amount. Paid payouts advance a fully covered statement to `Paid`; approved payouts advance it to `Approved`.

### Maintenance synchronization

Creating or updating a work order synchronizes its maintenance request and unit. Assigned/in-progress work moves the request to `InProgress` and the unit to `UnderMaintenance`. Completion closes the request and restores the unit to `Occupied` when an active lease exists, otherwise `Vacant`, unless another open work order still affects that unit.

The full maintenance financial flow is:

```text
Request -> Quote -> Work order -> Completion/inspection -> Vendor bill -> Vendor payment
```

- Quotes record vendor, proposed amount, validity, decision, and approver. Only `Submitted` quotes can be edited or changed to `Approved`/`Rejected`; finalized decisions are locked. Approving one quote rejects other submitted quotes for that request, and only rejected quotes can be deleted.
- Work orders record assigned staff, completion staff, inspector, approved cost, actual cost, schedule, and status.
- Only completed work orders can be billed.
- Approving a vendor bill creates/updates its linked property expense, debits Maintenance Expense (`5000`), and credits Vendor Payable (`2100`).
- The property expense is included in owner-statement deductions for its invoice-date period.
- Vendor payments cannot exceed the bill balance. Completed payments debit Vendor Payable (`2100`) and credit Cash (`1000`) or Bank (`1100`).
- Each stage accepts linked supporting documents such as quotations, completion photos, invoices, and payment proof.

### Dashboard month filter

`GET /dashboard/summary?month=YYYY-MM` filters rent collection figures using invoice `period_start`. Invalid month values are ignored and produce an unfiltered summary. Occupancy and other current-state metrics are not historical snapshots and therefore are not changed by the month filter.

### Reports

Generated report behavior is selected from `reportType` text:

- A type containing `occupancy` returns units, occupied units, and vacant units by property.
- A type containing `maintenance` returns request counts and work-order costs grouped by property, status, and priority.
- Other types return billed, collected, and outstanding rent by property.

Property and owner filters are supported where applicable. Missing report dates default to the current calendar month.

## 7. Database Model

The major relationship chain is:

```text
Owner -> Property -> Unit -> Lease -> Invoice -> Payment
                         |       |
                         |       -> Tenant
                         -> Maintenance Request -> Work Order -> Vendor
```

Sales uses:

```text
Sales Lead -> Sales Reservation -> Sale -> Payment
```

Other tables include `users`, `roles`, `permissions`, `role_permissions`, `expenses`, `ledger_transactions`, `chart_accounts`, `documents`, `notifications`, `notification_templates`, `system_settings`, `integration_settings`, `owner_statements`, `owner_payouts`, `report_presets`, and `audit_logs`.

Migrations are applied alphabetically and recorded in `schema_migrations`. Never edit an already-applied migration in a shared environment; add a new numbered migration instead.

## 8. Testing

`server/test/api.test.js` is an integration test suite. It starts the Express app, connects to MySQL, sends real HTTP requests, checks responses with Node's `assert`, and removes temporary records where appropriate.

The suite verifies:

- Login and refresh sessions
- Property inventory
- Dashboard summaries and month filtering
- Unit occupancy and tenant payment status
- Payment recording and invoice recalculation
- Payment lookup by invoice number
- Document upload, listing, and deletion
- Settings endpoints
- Database-backed form lookups
- Owner creation and portfolio summaries
- CRUD for sales leads, ledger rows, maintenance requests, report presets, and documents
- Owner, maintenance, sales, accounting, report, and notification workflows

Run tests after route, repository, schema, authentication, or business-rule changes:

```powershell
cd K:\Projects\MERN\Real-estate\server
corepack pnpm test
```

Tests that require MySQL are skipped when the database is unavailable. A skipped suite does not prove database behavior is correct, so confirm that the output reports executed tests before relying on it.

## 9. Current Limitations

These are the remaining boundaries of the current implementation:

- Notification endpoints store notification records only. No SMS/email provider sends them yet, and there is no active scheduler.
- Notification templates and integration settings are configuration records; enabling an integration does not implement the provider connection.
- Existing single-row `/accounting` ledger CRUD remains for frontend compatibility. New financial posting should use balanced `/accounting/journal-entries` batches.
- Uploaded files still use local disk and image assets retain public URLs for browser display. Production should use private object storage, short-lived signed URLs, malware scanning, and backup/retention policies.
- The deprecated `workspace_records` table is retained to avoid destructive removal of existing installations. It is not mounted or used by current application routes and can be dropped after a deployment-specific backup and data-retention decision.

## 10. Development Guidelines

When adding backend behavior:

1. Add schema changes as a new numbered SQL migration.
2. Keep HTTP concerns in routes and SQL/business rules in repositories.
3. Use parameterized MySQL queries (`?` placeholders).
4. Use a transaction when one operation changes multiple related records.
5. Return API-facing camelCase fields even though database columns use snake_case.
6. Add an integration test covering success, side effects, and important failures.
7. Run `corepack pnpm check` and `corepack pnpm test` before merging.
