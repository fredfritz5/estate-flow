# Razzo Real Estate Management System (EstateFlow) – Development System Documentation (Version 1.0)

EstateFlow (Razzo) is a multi-tenant property and rental management platform for landlords, property managers, and their staff. It unifies property, unit, tenant, and lease records; recurring rent billing; automated tenant reminders; maintenance and vendor coordination; and financial reporting behind one web application. The backend is a Node.js/Express 5 REST API backed by MySQL; the frontend is a React 19 + TypeScript single-page application built with Vite. This document is intended as a development blueprint and onboarding reference for engineers joining the project.

## 1. System Vision

System Vision describes the problem EstateFlow solves and the operating assumptions behind its architecture.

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
- Late fees bill as their own LateFee invoice, flat amount or percentage of rent, once an unpaid Rent invoice passes an owner-configured grace period past due
- Invoice generation timing is configurable so an invoice can be created a set number of days ahead of its due date, giving tenants advance notice

**Development Notes:** All date math for billing periods uses local date parts rather than UTC conversion. The server runs in East Africa Time (UTC+3); converting a local-midnight date via toISOString() before extracting the calendar date rolls every date back by one day, which was found and fixed during development.

## 6. Rent Collection Automation (Reminders)

Tenant reminders are modeled as owner-editable, data-driven triggers rather than a fixed set of hardcoded stages.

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
- A pluggable integrations table currently holding SMS (Africa’s Talking) and Email (SMTP) credentials, in the same shape a future payment gateway integration will use
- Role-based access to the Settings area, with an audit log of settings changes
- A dedicated Rent Collection Automation page (billing rules, reminder timeline and templates, recipient rules, and a live automation preview) replacing an earlier multi-tab configuration modal

**Development Notes:** A setting is only ever added to the UI once the corresponding backend logic actually reads it. Configuration that looks live but does nothing was identified as a recurring product risk and is treated as a defect, not a placeholder.

## 11. Database & Data Model

MySQL is the system of record, with a plain incremental migration history as the single source of schema truth.

- Core entities: organizations, users/roles/permissions, properties, units, tenants, leases, invoices, invoice_reminder_log, automation_triggers, property_utility_prices, vendors, work_orders, owners, system_settings, integration_settings
- Every schema change ships as its own numbered migration file; migrations are additive and reviewed for backward compatibility before being applied
- Unique keys are used deliberately for idempotency (e.g. one invoice per lease/charge type/period, one reminder log entry per invoice/trigger) rather than application-level duplicate checks

**Development Notes:** Server date/time handling assumes East Africa Time (UTC+3) throughout; any new date logic should use local date components, not UTC conversion, to avoid the off-by-one-day bug already found and fixed once in this codebase.

## 12. Future Features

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
