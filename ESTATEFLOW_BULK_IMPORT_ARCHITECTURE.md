# RazzoProperty Bulk Excel Import — Architecture (Stage A/B)

This covers Stages A (investigation) and B (design) only. No code has been written. Per the task's own instruction, implementation (Stage C onward) is gated on review of this document — several real open questions are flagged in section 14 and should be resolved before building anything.

## 1. Complete data-entry audit

| # | Module | Create endpoint | Permission | Repo function → table | Import priority |
|---|---|---|---|---|---|
| 1 | Owners | `POST /owners` | `owner:manage` (Super Admin only) | `createOwner()` → `owners` | **High** — first thing any onboarding needs |
| 2 | Properties | `POST /properties` | `property:create` | `createProperty()` → `properties` | **High** |
| 3 | Units | `POST /rentals/units` (bulk JSON variant already exists: `POST /rentals/units/bulk`) | `unit:create` | `createUnit()`/`createUnitsBulk()` → `units` | **High** |
| 4 | Tenants (+ Lease) | `POST /rentals/tenants/with-lease` (real UI path; standalone `POST /rentals/tenants` also exists) | `tenant:create` + `lease:create` | `createTenantWithLease()` → `tenants` + `leases` | **High** |
| 5 | Leases (standalone) | `POST /rentals/leases` | `lease:create` | `createLease()` → `leases` | Medium (usually created via #4) |
| 6 | Invoices (rent charges / opening balances) | `POST /rentals/invoices` | `rent:write` | `createInvoice()` → `invoices` | **Gated** — financial, see §10 |
| 7 | Payments (historical) | `POST /rentals/payments` | `payment:write` | `recordPayment()` → `payments` | **Gated** — financial, see §10 |
| 8 | Ledger / journal entries | `POST /accounting`, `POST /accounting/journal-entries` | `accounting:write` | `createLedgerTransaction()` → `ledger_transactions` | **Gated** — no account-master table to validate `account_code` against |
| 9 | Maintenance (requests/vendors/quotes/work orders/vendor bills/payments) | 6 separate endpoints, deep dependency chain | `maintenance:write` | `workflow.repository.js` | Low — chain too deep to safely bulk-import as history (see §14) |
| 10 | Utility meters / readings | `POST /rentals/units/:id/meter-readings` | `unit:update` | `recordReading()` → `unit_meter_readings` | Low — period math is derived from lease dates, not arbitrary (see §14) |
| 11 | Staff/users | `POST /settings/users/invite` | `role:manage` | `inviteUser()` → `users` | Medium — invite-only, no bulk-password path exists |
| 12 | Vendors | `POST /workflows/maintenance/vendors` | `maintenance:write` | `createVendor()` → `vendors` | Medium — simple, no dependencies |
| 13 | Chart of accounts | **none** | — | static seed file, not a table with a create endpoint | **Not applicable** — nothing to import into |
| 14 | Sales leads/reservations/transactions, owner payouts, automation/notification/settings config | various | various | — | **Out of scope** — workflow-generated or admin-config, not onboarding data |

Full field-level detail (exact columns, NOT NULL/UNIQUE/FK constraints, exact permission per module) is in the audit transcript; the template specs in §3 already encode it.

**Existing relevant infrastructure:**
- `POST /rentals/units/bulk` already does transactional multi-row unit creation from JSON (not a file). Its shape (`{template, rows}`, all-or-nothing transaction, dup-number detection) is a useful pattern to extend, not replace.
- `documents.routes.js`'s multer config already allow-lists `.xlsx`/`.xls` MIME types and has working disk-storage/size-limit/path-traversal-guard patterns — the new import upload endpoint should reuse this shape, not invent a new one.
- **No spreadsheet-parsing library is installed anywhere in the repo.** One will need to be added (see §8).
- No prior CSV/Excel *import* code exists at all — only CSV *export* (client-side, `ModuleWorkspacePage.tsx`) and report *export* (`xlsx`/`pdf` via `reports.api.ts`). Those are unrelated and untouched by this work.

## 2. Template structure: Option A vs B

**Option A (one file per module)** — simplest to validate and version independently, but a new landlord onboarding a property with 20 units and 15 tenants would need to juggle 4+ separate files and get the upload order right manually.

**Option B (one workbook, multiple worksheets)** — lets the whole onboarding dependency chain (Owner → Property → Units → Tenants+Leases) live in one file with cross-sheet references, and the import endpoint can validate referential integrity across sheets before committing anything. Risk: a single large workbook is harder to re-submit if only one section had errors.

**Recommendation: hybrid.**
- **Template 1 — "Property Onboarding Workbook"** (Option B): one workbook, 4 worksheets (Owners, Properties, Units, Tenants & Leases), covering the entire non-financial onboarding path in dependency order. This is the primary, highest-value template.
- **Template 2 — "Vendors"**: single-sheet, Option A, since vendors have no dependencies and are often added separately from a property migration.
- **Financial templates (invoices/payments/ledger) are *not* built in Stage C/D** — see §10. If approved later, they'd each be Option A single-sheet templates, submitted *after* the onboarding workbook, since they reference leases/invoices created by it.
- **Maintenance and meter readings are deliberately excluded from the template set** — see §14.

| Template | Worksheets | Depends on |
|---|---|---|
| Property Onboarding Workbook | Owners, Properties, Units, Tenants & Leases | none (self-contained, sheets processed in that order) |
| Vendors | Vendors | none |
| *(deferred)* Opening Invoices | Invoices | Property Onboarding Workbook already imported |
| *(deferred)* Historical Payments | Payments | Opening Invoices already imported |

## 3. Worksheet specifications

Reference columns are human-readable and unique **within the workbook**, resolved server-side to real IDs during import — never trusted as real database IDs.

### Sheet: `Owners`
| Column | Required | Type | Notes |
|---|---|---|---|
| Owner Reference | Yes | text, unique in sheet | e.g. `OWN001` — used by `Properties` sheet to link |
| Full Name / Company | Yes | text | |
| Email | Yes | email | must be valid format; becomes the owner's unique key with org |
| Phone | Yes | text | |
| KRA PIN | No | text | |
| National ID / Reg. No. | No | text | |
| Bank Account Number | No | text | |
| Management Fee Type | Yes | enum | `Flat` / `Percentage` / `Tiered` |
| Management Fee Value | Yes | number ≥ 0 | |

### Sheet: `Properties`
| Column | Required | Type | Notes |
|---|---|---|---|
| Property Reference | Yes | text, unique in sheet | e.g. `PROP001` — used by `Units` sheet |
| Owner Reference | Yes | text | must match a row in `Owners` sheet |
| Title | Yes | text | |
| Category | Yes | enum | `Residential` / `Commercial` / `Land` |
| Location | Yes | text | |
| City | No | text | |
| Price Label | Yes | text | free-form display string, e.g. `KES 50,000/mo` |
| Status | Yes | enum | matches `properties.status` allowed values |
| Internet Ready | No | `Yes`/`No` | default `No` |
| Sewer Type | No | enum | `Mains`/`Septic`/`None` |
| Billable Utilities | No | comma list | subset of `Water,Garbage,Security,Other` |

### Sheet: `Units`
| Column | Required | Type | Notes |
|---|---|---|---|
| Unit Reference | Yes | text, unique in sheet | e.g. `UNIT001` — used by `Tenants & Leases` sheet |
| Property Reference | Yes | text | must match a row in `Properties` sheet |
| Unit Number | Yes | text | must be unique **within that property** (matches DB `UNIQUE(property_id, unit_number)`) — duplicate unit numbers across *different* properties are fine and expected |
| Unit Type | Yes | text | |
| Listing Type | Yes | enum | `ForRent`/`ForSale`/`Both` |
| Bedrooms | Yes | integer ≥ 0 | |
| Bathrooms | Yes | integer ≥ 0 | |
| Rent Amount | Conditional | number ≥ 0 | required if Listing Type includes renting |
| Sale Price | Conditional | number ≥ 0 | required if Listing Type includes selling |
| Availability Status | Yes | enum | matches `units.availability_status` |

### Sheet: `Tenants & Leases`
| Column | Required | Type | Notes |
|---|---|---|---|
| Tenant Reference | Yes | text, unique in sheet | e.g. `TEN001` |
| Full Name | Yes | text | |
| Email | No | email | |
| Phone | No | text | |
| National ID | No | text | |
| Unit Reference | Yes | text | must match a row in `Units` sheet; that unit must not already have an active lease from an earlier row |
| Lease Start Date | Yes | date | |
| Lease End Date | Yes | date | |
| Rent Amount | Yes | number ≥ 0 | |
| Billing Frequency | No | enum | `Monthly`/`Quarterly`/`Annual`, default `Monthly` |
| Security Deposit | No | number ≥ 0 | |

A tenant with no unit yet (prospect, not a real occupant) is **not representable in this sheet** — the live form's real creation path is tenant+lease coupled, so a standalone-tenant-only import is deliberately left out of v1 rather than diverging from the app's own data model.

### Sheet: `Vendors` (separate template)
| Column | Required | Type |
|---|---|---|
| Vendor Reference | Yes | text, unique in sheet |
| Name | Yes | text |
| Service Category | Yes | text |
| Phone | No | text |
| Email | No | email |

## 4. Relationship handling

- Every cross-sheet/cross-template link uses a workbook-scoped **Reference** column (`OWN001`, `PROP001`, `UNIT001`, `TEN001`), never a raw database ID.
- References are resolved in two passes: (1) parse and validate every sheet independently for required/type/enum errors; (2) resolve cross-sheet references and report any reference that doesn't exist, before any database write happens.
- `organization_id` is **never read from the spreadsheet**, even if a column happens to exist with that header — it always comes from `resolveOrgScope(req)` on the authenticated uploader, exactly like every other endpoint in this app. This closes the cross-org injection risk the spec calls out.
- Within-property unit-number uniqueness is checked at both parse time (duplicate rows in the same sheet) and against the live database (an existing unit with that number in that property) before deciding create-vs-skip-vs-error.

## 5. Processing architecture

- **Synchronous, in a single DB transaction per sheet-group**, not a background job queue. Reasoning: this stack has no existing job/queue infrastructure (no Redis, no Bull/BullMQ, no cron-based job table — the one existing scheduled task, `node-cron`, runs fixed daily jobs, not ad-hoc user-submitted work). Introducing a queue system for this feature alone would be disproportionate. A reasonable cap (e.g. 500 rows per sheet, enforced server-side) keeps a synchronous request well within typical timeout windows; this matches "do not introduce unnecessary infrastructure if the existing stack can handle it."
- Preview step is a dry-run: parse + validate + resolve references, return a structured result (counts, per-row errors), **write nothing**.
- Confirm step re-validates (never trusts a stale client-held preview) inside one transaction per logical unit of work (e.g. the whole Property Onboarding Workbook commits atomically — either everything imports or nothing does), consistent with how `createUnitsBulk()` already behaves.
- File handling reuses the `documents.routes.js` multer pattern: disk storage, MIME allowlist restricted to actual xlsx/xls, 10MB limit, deleted after processing (import files aren't permanent records — only the resulting rows and an audit log entry are).
- Formula/malicious-file handling: parse with a library that reads cell *values* only (not live formula execution) and never evaluates macros — rules out `.xlsm`. Reject any file containing VBA project markers.

## 6. Duplicate handling

- **Default behavior: create new, skip existing, never silently overwrite** — matching the explicit restriction in the task.
- "Existing" is detected the same way the DB already enforces uniqueness per module: Owners/Tenants by `(organization_id, email)`, Units by `(property_id, unit_number)`. A row that matches an existing record is reported as **skipped**, not updated, in v1.
- An explicit opt-in "update existing" mode is a plausible v2 feature but is **not built in Stage C/D** — the task says "never silently overwrite," and an update mode needs its own careful field-level semantics (which columns are updatable, audit trail of what changed) that deserve separate design, not a rushed add-on.
- Re-uploading the exact same workbook twice is idempotent by construction: every row either matches an existing unique key (skipped) or doesn't (created) — no duplicate rows are ever possible from a repeat submission.

## 7. Validation architecture

Reuses the existing `validateBody()` middleware's *rules* (required/enum/numeric), but cannot reuse it directly since it's designed for a single JSON body, not N spreadsheet rows. A new `validateImportRows()` helper applies the same rule shapes per-row, plus:
- Missing required columns (checked once, against the header row, before any row processing)
- Missing required values, invalid email/phone/date formats, negative amounts, invalid enum values — per cell
- Duplicate reference IDs within the same sheet (e.g. two rows both claiming `PROP001`)
- Dangling references (a `Units` row pointing at a `Property Reference` that doesn't exist in the `Properties` sheet or the database)
- Cross-org reference leakage: a reference that *does* exist but belongs to a different organization is treated identically to "doesn't exist" — never disclosed, never resolved.

Error reporting never surfaces raw SQL/stack-trace text — only the same structured `{field, message}` shape `validateBody()` already produces.

## 8. New dependency

One new package is required: a spreadsheet-parsing library. Recommend **`exceljs`** (reads `.xlsx` cell values, supports generating template files with header styling/dropdown data-validation/example rows for §4 of the spec, actively maintained, no native build step). This is the only new dependency this feature needs — everything else (multer, validation shape, transaction pattern) already exists in the codebase.

## 9. Security & tenant isolation

- Import endpoints sit behind the same `requireAuth` + `requirePermission(...)` + `resolveOrgScope(req)` pattern as every other write endpoint — no new trust model introduced.
- Recommended permission: reuse each target module's own create permission (e.g. importing Properties requires `property:create`) rather than inventing a blanket "import" permission — keeps it consistent with "do not create inconsistent rules that allow Excel imports to bypass restrictions enforced by normal forms."
- An import audit log entry (who, when, which template, row counts, success/fail) should be written to the existing `audit_logs` table using the same mechanism `middleware/audit.js` already uses for other mutations — no new audit infrastructure needed.
- Import results (the preview/error report) are scoped to the uploader's own request/session — not persisted as a separately-fetchable resource in v1, which sidesteps any "who can see someone else's import results" question entirely.

## 10. Financial data integrity — recommendation: defer

Invoices, Payments, and Ledger/Journal entries are **not implemented in Stage C/D**, per the task's own instruction to stop and document rather than risk corrupting financial records when semantics are unclear. Specific open issues:

- `invoices.status`/`paid_at` are **computed server-side** from amount_due/amount_paid via `invoiceStatus()`, not stored as given — an "opening balance" import would need to replicate that exact computation or call the same service function, not do a raw insert.
- There is no account-master table — `ledger_transactions.account_code` is a free-text column validated against nothing in the database (only a static seed list in application code). Importing journal entries with arbitrary account codes could silently create entries against codes the chart-of-accounts doesn't actually recognize.
- `payments.sale_id` FK exists but no route/repo path for populating the `sales` table in a way consistent with that FK was confirmed during the audit — risk of an inconsistent half-wired relationship if payments import tries to use it.
- The task explicitly requires avoiding double-counting of outstanding rent/historical payments against balances the *application* computes dynamically elsewhere (dashboard, owner statements) — importing raw rows without going through the same business services those reports already depend on risks exactly that.

**Recommendation**: implement non-financial onboarding (Owners/Properties/Units/Tenants+Leases/Vendors) first, operate it for a review cycle, then revisit financial import as its own dedicated design effort once the above are resolved with whoever owns the accounting module's intended semantics.

## 11. Frontend UX

New page under Settings (or a new top-level "Import" module), following the task's suggested flow:

`Select module → Download template → Fill Excel → Upload file → Preview → Review errors → Confirm → Results`

- Template download: generates the `.xlsx` server-side (via `exceljs`) with styled headers, a legend row marking required columns, one example row per sheet, and native Excel dropdown data-validation on enum columns (Category, Status, Listing Type, etc.) — this directly satisfies "avoid requiring users to manually construct Excel column headings."
- Preview screen: per-sheet row counts, a scrollable table of parsed rows with inline error badges, and a plain-language summary ("12 of 15 units will be created, 2 skipped as duplicates, 1 has an error").
- Confirm is a separate, explicit action from preview — no accidental imports from a preview click.
- Results screen: created/skipped/failed counts per sheet, and a downloadable `.xlsx` "error report" (only the failed rows, with an added Error column) so the user can fix and resubmit just those rows rather than the whole file.

## 12. Implementation phases (if approved)

1. **Stage C**: `exceljs` dependency, multer-based upload endpoint reusing `documents.routes.js`'s shape, generic `validateImportRows()` helper, reference-resolution engine, transaction-per-template commit logic, audit logging. No UI yet — testable via API directly, same pattern this session has used throughout.
2. **Stage D**: Property Onboarding Workbook (Owners/Properties/Units/Tenants&Leases) end-to-end: template generation, parse, preview, confirm. Frontend upload/preview/results UI.
3. **Stage E**: Vendors template (simple, no new mechanics needed once Stage D's engine exists). Financial imports only after the §10 open questions are resolved with explicit sign-off.
4. **Stage F**: automated test suite (the 17 scenarios the task lists), full regression run of the existing suite to confirm manual entry paths are unaffected.

## 13. Automated testing plan (Stage F, not yet implemented)

Mirrors the task's 17-point list exactly: valid imports per module, correct relationship resolution, missing columns, bad types, in-file duplicates, existing-record duplicates, cross-org isolation (an org A upload must never be able to reference or create against org B's owner/property/unit references even if the same reference string coincidentally exists in both orgs' data), unauthorized import attempts (missing permission), partial failure/rollback (one bad sheet in a multi-sheet workbook fails the whole transaction, nothing partially commits), repeated-upload idempotency, a large (500-row) workbook, and template-generation correctness.

## 14. Risks and unresolved questions

- **Maintenance chain depth**: Vendor → Request → Quote → Work Order → Vendor Bill → Vendor Payment is a 6-stage chain where later stages have real business-logic gates (a bill can only be created once its work order is `Completed`; a quote must be `Approved` before a work order can reference it). Bulk-importing *historical* maintenance records would mean replicating all of that state-machine logic for rows that are, by definition, already in a terminal state — high complexity for a module the audit rates as low priority. **Recommendation: out of scope**, not included in any Stage C–E template.
- **Meter readings**: periods are derived from the unit's active lease start date + billing frequency, not arbitrary dates, and only apply when a property's water pricing is set to `Metered`. A bulk importer would need to replicate that period-anchoring exactly or risk creating readings that don't line up with how the app itself would have billed them. **Recommendation: out of scope** for now.
- **Staff import**: the only creation path is invite-only (no admin-set password), so a "bulk staff import" would mean firing N invite emails at once — worth confirming with the user this is actually wanted before building it, since it has a real external side effect (emails sent) the task explicitly asks to be careful about for financial records, and the same caution applies here.
- **Financial modules**: see §10 — genuinely deferred pending clarification, not merely deprioritized.
- **`property.id` generation**: properties use an app-generated string PK (`property-${uuid}`), not an auto-increment integer, and are never looked up by name uniqueness. Import creates new properties exactly the way the manual form does (generates a fresh ID) — there's no meaningful way to "match an existing property by name" for the skip-duplicate logic described in §6, so duplicate detection for the `Properties` sheet is necessarily weaker than for Owners/Tenants/Units (which have real unique keys). This should be called out to users in the UI ("re-uploading this sheet will create new properties, not update existing ones by name").

---

**This document is the Stage A/B deliverable.** No implementation has started. Recommend confirming: (1) the hybrid template structure in §2, (2) deferring financial imports per §10, (3) excluding maintenance and meter-reading imports per §14, and (4) whether bulk staff invites are actually wanted, before proceeding to Stage C.
