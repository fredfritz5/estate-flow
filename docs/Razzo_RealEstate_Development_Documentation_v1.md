# RazzoProperty – Development System Documentation (Version 1.0)

RazzoProperty is a multi-tenant property and rental management platform for landlords, property managers, and their staff. It unifies property, unit, tenant, and lease records; recurring rent billing; automated tenant reminders; maintenance and vendor coordination; and financial reporting behind one web application. The backend is a Node.js/Express 5 REST API backed by MySQL; the frontend is a React 19 + TypeScript single-page application built with Vite. This document is intended as a development blueprint and onboarding reference for engineers joining the project. For day-to-day usage instructions aimed at property owners, managers, and staff rather than engineers, see the companion [User Guide](Razzo_RealEstate_User_Guide_v1.md).

## Repository Status

As of commit `6b95db2` on `main` (Razzo-Africa-Ltd/razzo-realestate; `06db5bb` is the latest commit currently pushed to the remote, with `f5d6791` and `6b95db2` staged locally and not yet pushed):

- 34 applied database migrations (`server/migrations/001…034`), each additive and reviewed for backward compatibility
- 13 backend route files, 16 repository files covering the domain logic (see the module map in section 11)
- 15 frontend page modules under `client/src/modules`
- **Working end-to-end today:** property/unit/tenant/lease management, recurring rent and utility invoice generation, metered water billing, lump-sum payment allocation across a tenant's outstanding charges, the SMS+Email rent reminder engine with owner-editable triggers (Rent Collection Automation), maintenance and vendor tracking, accounting/reporting, settings and integrations, role-based access control
- **Wired but not yet verified against a real provider:** AdvantaSMS is the active SMS integration in code, but no organization has entered real AdvantaSMS credentials yet (their onboarding is sales-led, not self-service) - the last real send test used Africa's Talking's sandbox instead
- **Not yet built:** an online payment gateway integration (PesaPal is the intended provider - see section 12), automatic paybill payment reconciliation, a WhatsApp reminder channel, an owner-scoped dashboard (owners currently see the same operational view as staff)

## Technology Stack

**Frontend** (`client/`): React 19, TypeScript, Vite 8, React Router 7, Zustand (client state), React Hook Form + Zod (forms and validation), Tailwind CSS 4, GSAP (landing page animation), Recharts (charts), Axios (HTTP client), Sonner (toast notifications), Lucide React (icons), Vitest + Testing Library (tests).

**Backend** (`server/`): Node.js, Express 5, MySQL via `mysql2`, `jsonwebtoken` (auth), `bcryptjs` (password hashing), `node-cron` (scheduled invoice generation and reminder sweeps), `nodemailer` (SMTP email sending), Helmet + CORS + `express-rate-limit` (security middleware), `express-validator`, Multer (file uploads), Winston + Morgan (logging).

**External integrations**: AdvantaSMS (SMS, custom client in `server/src/integrations/advantasms.client.js`), SMTP email (`server/src/integrations/smtp.client.js`). Africa's Talking (`server/src/integrations/africastalking.client.js`) is still present in the codebase but is no longer the active SMS provider. A payment gateway integration (PesaPal) is planned but not yet built - see section 12.

## 1. System Vision

System Vision describes the problem RazzoProperty solves and the operating assumptions behind its architecture.

```mermaid
flowchart LR
    subgraph Client["Client — React 19 + TypeScript + Vite"]
        UI["Pages & components
(client/src/modules/*)"]
        APIC["API modules (Axios)
(client/src/api/*)"]
    end

    subgraph Server["Server — Node.js + Express 5"]
        ROUTES["Routes
(auth, rental, properties,
workflow, settings, ...)"]
        MW["Middleware
JWT auth · permission checks · org scope"]
        REPOS["Repositories
business rules + SQL"]
        CRON["node-cron
7am invoices+late fees · 8am reminder sweep"]
    end

    DB[("MySQL")]
    SMS["AdvantaSMS (SMS)"]
    EMAIL["SMTP (Email)"]

    UI --> APIC --> ROUTES --> MW --> REPOS --> DB
    CRON --> REPOS
    REPOS -.->|reminder sweep| SMS
    REPOS -.->|reminder sweep| EMAIL
```


- Give a landlord or property manager a single system of record for every property, unit, tenant, and lease
- Replace manual rent-collection spreadsheets with recurring, per-lease invoice generation anchored to each tenant’s actual move-in date, not a fixed calendar day
- Automate tenant reminders (SMS and Email) on an owner-configurable schedule, modeled as data-driven triggers rather than hardcoded reminder stages
- Keep every mutation auditable: unit availability, lease status, and invoice status are always derived from a single source of truth, never duplicated across pages
- Support multiple organizations (multi-tenant SaaS) from one deployment, with organization-scoped data and permissions throughout

**Development Notes:** Every feature is built as a repository (data access and business rules) plus a route (HTTP and permission check) plus a client API module, kept strictly in that order so business logic never leaks into route handlers. Dedicated action endpoints (e.g. POST /rentals/tenants/with-lease) are preferred over overloading generic CRUD validation whenever a flow’s rules diverge from a plain create or update.

## 2. User Roles & Access Control

Access control is role- and permission-based, enforced on every route, not just hidden in the UI.

- Seeded roles including Super Administrator and Property Manager, each scoped to an organization
- Fine-grained permission strings per action, e.g. unit:read, unit:create, lease:create, tenant:create, payment:read, payment:write, role:manage
- requirePermission() middleware guards every route; resolveOrgScope() ensures a user only ever reads or writes their own organization’s data
- JWT-based authentication with session restore, so a refresh does not force a re-login
- A platform-admin path exists for cross-organization administration, kept separate from normal tenant-facing roles

**Development Notes:** New permissions are added to the central permissions module first, then wired into the relevant route(s) - never checked ad hoc inside a repository function, so the full set of protected actions stays discoverable in one place.

## 3. Properties & Units

Properties and units are modeled as a strict parent/child pair, with shared attributes deliberately kept at the property level.

- Property records: title, category, location, owner link, status (Available/Decommissioned), amenities, internet readiness, and sewer type
- Unit records: type, number, block/wing, bedrooms/bathrooms/kitchens, rent, deposit, service charge, billing frequency, and availability status (Vacant/Occupied/Archived/OffMarket)
- Electricity and water meter numbers are the only utility identifiers kept at unit level; every other shared amenity lives on the property so it is not re-entered per unit
- The Units page filters property-first, with a separate Active/Archived toggle so archived units never appear alongside live ones
- Bulk unit creation via an in-app multi-row form: one shared template plus a per-row unit number and subtype, created transactionally so a duplicate unit number rolls back the whole batch
- Decommissioning a property cascades to its units and excludes both from the dashboard and vacancy search

**Development Notes:** refreshUnitAvailability(unitId, connection) is the single source of truth for a unit’s availability status. Every lease or maintenance mutation that could affect occupancy calls it inside the same database transaction rather than setting availability_status directly.

## 4. Tenants & Leases

A tenant cannot exist without a unit and an active lease - the two are created together, atomically.

- createTenantWithLease() validates the unit is for-rent and vacant, then inserts the tenant, inserts the lease, and flips the unit to Occupied inside one transaction
- Lease fields (rent, deposit, billing frequency) prefill live from the selected unit’s own recorded values, and remain editable before submission
- The Tenants page groups tenants into Current (holds an active or renewed lease) versus History (does not), derived live from a lease join rather than a manually maintained status field
- Ending a lease (terminateLease) refreshes the unit’s availability and marks the tenant Former if they hold no other active lease elsewhere

**Development Notes:** Tenant creation, lease creation, and unit availability updates never happen as separate sequential API calls from the client - each is one atomic backend transaction, closing off the possibility of an orphaned "tenant with no unit" record.

## 5. Billing & Recurring Invoices

Recurring rent and utility invoices generate automatically, anchored to each lease’s own terms.

- generateDueInvoices() computes each Active/Renewed lease’s current billing period anchored to the lease’s own start date (day-of-month for Monthly billing, and equivalent anchoring for Quarterly/Annual), so a tenant leased on the 15th is billed the 15th of every period
- Invoices are created via INSERT IGNORE against a (lease_id, charge_type, period_start) unique key, so the generator can run daily and stays fully idempotent
- Owner-configured per-property utility prices generate their own invoices (Water, Garbage, Security, Other) alongside Rent, on the same schedule
- Metered water billing is a distinct alternative to the flat per-property utility price: staff record a unit's current meter reading (`meterReading.repository.js`), and the system bills the consumption (current minus previous reading) at an owner-configured rate per unit, generating its own Water invoice per period rather than a fixed flat charge
- Late fees bill as their own LateFee invoice, flat amount or percentage of rent, once an unpaid Rent invoice passes an owner-configured grace period past due
- Invoice generation timing is configurable so an invoice can be created a set number of days ahead of its due date, giving tenants advance notice
- A tenant's single lump-sum payment can be allocated across everything they owe in one action (`allocatePayment()`, `POST /rentals/payments/allocate`) rather than requiring staff to pay each outstanding invoice separately - it applies oldest-due-date first, Rent before other charge types on a same-day tie, and rejects any amount greater than the tenant's total outstanding balance rather than silently creating a credit

**Development Notes:** All date math for billing periods uses local date parts rather than UTC conversion. The server runs in East Africa Time (UTC+3); converting a local-midnight date via toISOString() before extracting the calendar date rolls every date back by one day, which was found and fixed during development.

## 6. Rent Collection Automation (Reminders)

Tenant reminders are modeled as owner-editable, data-driven triggers rather than a fixed set of hardcoded stages.

```mermaid
sequenceDiagram
    participant Cron as node-cron (7am / 8am daily)
    participant Billing as billing.repository.js
    participant Sweep as smsReminder.service.js
    participant DB as MySQL
    participant SMS as AdvantaSMS
    participant Email as SMTP

    Cron->>Billing: generateDueInvoices() (7am)
    Billing->>DB: INSERT IGNORE invoices (period anchored to lease start_date)
    Cron->>Billing: applyLateFees() (7am)
    Billing->>DB: INSERT IGNORE LateFee invoices (past grace period)

    Cron->>Sweep: runReminderSweepForAllOrganizations() (8am)
    Sweep->>DB: listReminderCandidates() + listTriggers()
    Sweep->>Sweep: match invoice.daysUntilDue to trigger.offsetDays
    Sweep->>DB: INSERT IGNORE invoice_reminder_log (claim the send)
    alt claim succeeded (first time for this invoice + trigger)
        Sweep->>SMS: sendSms() if the trigger's SMS channel is active
        Sweep->>Email: sendEmail() if the trigger's Email channel is active
        Sweep->>DB: record Sent/Failed on the log row
    else already claimed
        Sweep-->>Sweep: skip (idempotent - never sends twice)
    end
```


- Each reminder is one stored trigger: an event type, a signed day offset from the due date, an audience (active/future/vacated tenants), a set of channels (SMS and Email) each carrying its own message body and active flag, a sort order, and its own active flag
- Reminder points are fully owner-editable on one page: add, remove, reorder, and edit each reminder’s message inline on the same card as its timing - not a separate section to cross-reference
- A daily sweep matches every unpaid or overdue invoice’s days-until-due against the organization’s active triggers, and sends through whichever channels are active on that trigger and globally enabled
- Every send is claimed exactly once via an idempotent (invoice_id, trigger) log entry, so a reminder can never fire twice for the same invoice and stage
- Placeholder tokens ({{tenant_name}}, {{amount}}, {{due_date}}, {{paybill}}, {{account_number}}, etc.) are substituted per invoice at send time, including a second pass so a paybill account number can itself embed {{unit_number}} for reconciliation
- The trigger’s event type is designed to widen beyond rent reminders (lease renewal, lease expiry, payment received, and other lifecycle events) without another data-model rewrite

**Development Notes:** This module replaced an earlier hardcoded 5-stage reminder implementation. The redesign’s explicit goal was a real event-trigger data model, not just a nicer form, so future automations only ever need a new event type and a new sweep query.

## 7. Maintenance & Vendors

Maintenance requests and vendor management are linked but independently browsable.

- Maintenance requests link a property, a unit, and a vendor, with a status lifecycle from raised through resolved
- A standalone Vendors page tracks vendor profiles and job history independent of any single maintenance request
- A fast-create flow lets staff log a request without leaving the list view

**Development Notes:** Maintenance status changes and unit availability are kept in sync through the same refreshUnitAvailability() pathway used everywhere else, avoiding a second, divergent notion of "is this unit usable right now."

## 8. Accounting & Reporting

Financial reporting reads from the same invoice and payment records tenants and staff already interact with - there is no separate reporting data store to fall out of sync.

- Trial balance, owner statements, and collection summaries broken out per charge type (Rent, Water, Garbage, Security, Other, LateFee)
- Billed-versus-collected reporting with an outstanding-balance figure per charge type
- A unit-level billing ledger shows every invoice ever issued for a unit, not only outstanding ones, so status transitions are visible period over period

**Development Notes:** Reporting queries are read-only aggregations over the transactional tables; no report is allowed to become the source of truth for a figure that a transactional table already owns.

## 9. Owners & Payouts

Owner-facing data is a distinct concern from tenant-facing operations.

- A staff-facing Owners CRM, separate from the tenant/unit-facing dashboard
- Owner payout snapshots and statements derived from the same invoice and payment data as tenant billing

**Development Notes:** The dashboard is not yet owner-scoped; an owner currently sees the same operational dashboard staff do. Scoping the dashboard per owner is a known, flagged gap for a future iteration.

## 10. Settings & Integrations

Configuration is stored generically so new settings surfaces do not require schema changes.

- Organization-scoped system settings stored as generic (key, group, JSON value) rows
- A pluggable integrations table currently holding SMS (AdvantaSMS) and Email (SMTP) credentials, in the same shape a future payment gateway integration will use
- Role-based access to the Settings area, with an audit log of settings changes
- A dedicated Rent Collection Automation page (billing rules, reminder timeline and templates, recipient rules, and a live automation preview) replacing an earlier multi-tab configuration modal

**Development Notes:** A setting is only ever added to the UI once the corresponding backend logic actually reads it. Configuration that looks live but does nothing was identified as a recurring product risk and is treated as a defect, not a placeholder.

## 11. Database & Data Model

MySQL is the system of record, with a plain incremental migration history as the single source of schema truth.

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ PROPERTIES : owns
    ORGANIZATIONS ||--o{ USERS : employs
    PROPERTIES }o--|| OWNERS : "belongs to"
    PROPERTIES ||--o{ UNITS : contains
    PROPERTIES ||--o{ PROPERTY_UTILITY_PRICES : configures
    UNITS ||--o{ LEASES : "leased via"
    TENANTS ||--o{ LEASES : signs
    LEASES ||--o{ INVOICES : bills
    INVOICES ||--o{ INVOICE_REMINDER_LOG : "reminder claims"
    AUTOMATION_TRIGGERS ||--o{ INVOICE_REMINDER_LOG : fires
```


### Module Map

How a sidebar item connects front to back, for the modules with a dedicated page:

| Nav item | Frontend page | Backend route file | Repository |
|---|---|---|---|
| Dashboard | `modules/dashboard/DashboardPage.tsx` | `routes/dashboard.routes.js` | `repositories/dashboard.repository.js` |
| Properties / Units | `modules/properties/PropertiesPage.tsx`, `UnitsPage.tsx`, `UnitDetailPage.tsx` | `routes/properties.routes.js`, `routes/rental.routes.js` | `repositories/property.repository.js`, `repositories/rental.repository.js`, `repositories/meterReading.repository.js` |
| Tenants | `modules/tenants/TenantsPage.tsx` | `routes/rental.routes.js` | `repositories/rental.repository.js` |
| Payments | `modules/payments/PaymentsPage.tsx`, `BillingLedgerPanel.tsx`, `CollectionsStatusPanel.tsx`, `AllocatePaymentModal.tsx` | `routes/rental.routes.js`, `routes/workflow.routes.js` | `repositories/rental.repository.js`, `repositories/billing.repository.js` |
| Maintenance | `modules/maintenance/MaintenancePage.tsx`, `MaintenanceRequestDetail.tsx` | `routes/workflow.routes.js` | `repositories/workflow.repository.js` |
| Vendors | `modules/vendors/VendorsPage.tsx` | `routes/workflow.routes.js` | `repositories/workflow.repository.js` |
| Accounting | `modules/accounting/AccountingPage.tsx` | `routes/workflow.routes.js` | `repositories/workflow.repository.js` |
| Owners | `modules/owners/OwnersPage.tsx` | `routes/owners.routes.js` | `repositories/owner.repository.js` |
| Reports | `modules/reports/ReportsPage.tsx` | `routes/workflow.routes.js` | `repositories/workflow.repository.js` |
| Documents | `modules/documents/DocumentsPage.tsx` | `routes/documents.routes.js` | `repositories/document.repository.js` |
| Settings | `modules/settings/SettingsPage.tsx` | `routes/settings.routes.js` | `repositories/settings.repository.js` |
| Rent Collection Automation | `modules/settings/rentCollection/RentCollectionPage.tsx` | `routes/workflow.routes.js` (triggers), `routes/settings.routes.js` (billing/recipient settings) | `repositories/automation.repository.js` |


- Core entities: organizations, users/roles/permissions, properties, units, tenants, leases, invoices, invoice_reminder_log, automation_triggers, property_utility_prices, vendors, work_orders, owners, system_settings, integration_settings
- Every schema change ships as its own numbered migration file; migrations are additive and reviewed for backward compatibility before being applied
- Unique keys are used deliberately for idempotency (e.g. one invoice per lease/charge type/period, one reminder log entry per invoice/trigger) rather than application-level duplicate checks

**Development Notes:** Server date/time handling assumes East Africa Time (UTC+3) throughout; any new date logic should use local date components, not UTC conversion, to avoid the off-by-one-day bug already found and fixed once in this codebase.

## 12. Recurring Bug Patterns Worth Knowing

Two defect classes were found and fixed in this cycle that are worth naming explicitly, since both are easy to reintroduce by copy-pasting an existing pattern rather than because the underlying logic is hard.

- **A display label silently substituted for a real ID.** Several `*ToRow()` mapping functions in `client/src/api/rentals.ts` (units' property field, leases' tenant/unit fields, a payment's linked invoice) pre-filled an edit form's ID-bearing field with a human-readable *name* instead of the record's real ID, formatted as the same `"id - label"` string every `SearchableSelect` expects. On submit, `idValue()`/`optionId()` could not resolve a real ID from a bare name, so the request silently sent a wrong or non-existent ID - manifesting as a same-looking `ER_NO_REFERENCED_ROW`/400 "referenced record does not exist" error that had nothing to do with whatever field the user thought they were changing. Any new `*ToRow()` function that feeds a `SearchableSelect`-backed field must format its `formValues` entry as `` `${realId} - ${displayLabel}` ``, never the label alone.
- **A UI action pointing at a route that no longer exists.** The Topbar's notification dropdown linked to `/leases`, a route that was removed when leases were folded into the Tenants page earlier in the project. React Router's catch-all (`<Route path="*" element={<Navigate to="/" replace />} />`) silently redirected to the dashboard with no error, which reads exactly like "notifications are broken" rather than "a link is stale." When a page or route is removed or renamed, every hardcoded `navigate()`/link to its old path elsewhere in the app needs to be found and updated in the same change - a stale link to a real backend permission failure and a stale link to a deleted route both currently degrade to the same silent bounce-to-dashboard behavior, so this class of bug is easy to miss without deliberately testing every navigation entry point after a route change.

## 13. Future Features

Planned extensions build on infrastructure already in place rather than introducing parallel systems.

- Online payment gateway integration (PesaPal) for a payment link tenants can pay from directly, with automatic invoice reconciliation via a webhook/IPN callback
- Automatic reconciliation of manually paid paybill transactions via a C2B-style callback, matching the tenant-entered account reference back to the correct unit and lease
- An inbound-SMS "reply to pay" flow that triggers a fresh payment link for the tenant’s outstanding balance
- Lease renewal, lease expiry, and payment-received automations, reusing the existing reminder trigger engine rather than building new notification logic
- Cloud document storage, replacing the current local server storage

**Development Notes:** Every future feature listed here was scoped against the existing trigger/settings/integrations infrastructure specifically so it can be added without a parallel rebuild.

## Suggested Backend Modules

auth, organizations, properties, rentals (units, tenants, leases), billing, automation (reminders), maintenance, vendors, accounting, owners, settings, integrations.

## Conclusion

This document reflects the system as implemented through the current development cycle. Each module above should receive its own detailed design note as it evolves further, particularly the payment gateway integration, which is the next major piece of new infrastructure planned for the platform.
