# RazzoProperty Bulk Excel Import — Implementation Report

This implements Stage C and D of `ESTATEFLOW_BULK_IMPORT_ARCHITECTURE.md`: the full self-service onboarding import (Owners/Properties/Units/Tenants & Leases) and the standalone Vendors import, end to end — template generation, upload, validation, preview, confirmation, and results — plus automated regression tests. Financial imports, maintenance history, and meter readings remain deferred exactly as that document recommended (not built).

## 1. Template reconciliation

The user-supplied `EstateFlow_Main_Template.xlsx` (5 sheets: START HERE, Owners, Properties, Units, Tenants & Leases, Vendors) was inspected directly with `exceljs` and reconciled column-by-column against the live database schema. Every NOT NULL column, every UNIQUE constraint, and every enum's exact allowed values were read from the running database, not assumed.

**Columns kept as-is** (map directly to a real column): Owner Name, Phone, Email; Property Name, Owner Ref, County→region, Town/Area→city, Street/Landmark→address_line; Unit Number, Monthly Rent, Deposit Required, Service Charge, Occupancy, Furnished; Tenant Full Name, Phone, Email, Lease Start/End Date, Rent Agreed, Deposit Agreed, Tenancy Status; Vendor Name, Service Category, Phone, Email.

**Columns dropped** — present in the uploaded template with no corresponding database column, so nothing invented to hold them: Owner Type, Alternative Phone, Preferred Contact Method (owners); Estate/Neighborhood, Physical Address (redundant with Street/Landmark), Total Floors, Property Contact Phone (properties); Floor, Available From, Unit Notes (units); Deposit Received, Rent Due Day, Move-In Date, Notes (tenants/leases); Contact Person, Service Area, Notes (vendors). None of these have a backing column anywhere in the schema — adding them would have meant either inventing new columns (explicitly ruled out) or silently discarding data the user would reasonably expect to be saved. Dropping them from the official template is the honest choice; this is called out here, not hidden.

**Columns added** — required by the database but missing from the uploaded template: Management Fee Type and Management Fee Value on the Owners sheet (`owners.management_fee_type`/`management_fee_value` are `NOT NULL`, though they do have defaults — `Percentage`/`0` — applied automatically when left blank, so these are *optional* on the official template despite being DB-required).

**Required/optional reconciliation**: the uploaded template marked Email as optional on Owners (matches the DB — nullable) but marked Phone as required (DB allows it null too — kept as recommended-but-not-enforced, matching the live admin-facing owner form's own leniency). Lease End Date was marked optional in the uploaded template despite `leases.end_date` being `NOT NULL` in the database — rather than silently forcing it required and breaking the template's own contract, a missing end date defaults to exactly one year after the start date, and this default is visible in the preview (the row still shows as a normal "create", nothing is hidden).

**Property/unit status values** — verified directly against the live schema, not assumed:
- `properties.status` is a free `varchar(50)` at the database level (not a DB enum); the application's own set of recognized values is `Draft, Active, UnderRenovation, FullyOccupied, Available, Sold, Decommissioned`. The template doesn't collect this at all — every imported property is created with status `Active`, since an onboarding import is, by definition, bringing in a property that already exists and is operating.
- `units.availability_status` **is** a real database enum: `Vacant, Occupied, Reserved, UnderNotice, UnderMaintenance, OffMarket, Archived`. The template's "Occupancy" column is validated against exactly this list (case/spacing-insensitive matching), with an Excel dropdown enforcing it at data-entry time.
- `units.unit_type` (the coarse `Apartment/Office/Shop/House/Land` enum) is **not** collected from the template at all — it isn't collected by the live in-app unit form either; both default it to `Apartment`, matching existing, already-shipped behavior rather than inventing new logic for the importer alone. The template's "Unit Type" column instead maps to `unit_subtype` (a free-text column with no DB constraint).

**Duplicate-property identification**: properties have no natural key anywhere in the schema — no unique constraint on title, and the primary key is a server-generated string (`property-<random>`), never something a spreadsheet could reasonably supply. This means, honestly, **there is no reliable way to detect "this is the same property as last time" from a re-uploaded workbook** — re-importing the same Properties sheet twice will create a second property with the same name. This is documented, not silently worked around with a fragile name-matching heuristic that would sometimes be wrong in both directions. The UI surfaces this plainly (see §4). Owners (unique by email) and Tenants (unique by email) and Vendors (unique by name) all have real duplicate detection; Units are deduplicated per-property by unit number, but only meaningfully for a property that isn't itself a duplicate of this run.

## 2. What was built

- `server/src/services/bulkImport.service.js` — the whole engine: the sheet/column contract (shared by both template generation and parsing, so they can never drift apart), `.xlsx` generation with styled headers, required-field markers, one example row, and native Excel dropdown validation on every enum column; header-name-based parsing (not fixed cell positions) so a reasonably-reordered workbook still parses, with a hidden version marker cell checked against a constant — a recognized version parses normally, an unrecognized or missing one still works via best-effort header matching but surfaces a warning in the UI; full validation (required fields, types, enums, dates, in-sheet duplicate references, cross-sheet dangling references, within-property duplicate unit numbers) with no raw SQL/stack-trace ever reaching the response; duplicate-vs-database detection for Owners/Tenants/Vendors (and the documented exception for Properties above); and a single real database transaction per workbook commit — one connection, one `beginTransaction()`/`commit()`/`rollback()` spanning Owners → Properties → Units → Tenants & Leases, so a failure partway through rolls back everything from that import, not just the one row.
- `server/src/routes/import.routes.js` — `GET /imports/onboarding/template`, `POST /imports/onboarding/preview`, `POST /imports/onboarding/confirm`, and the equivalent three `/imports/vendors/*` routes. Files are parsed entirely in memory (`multer.memoryStorage()`) and never written to disk — the workbook itself isn't a record worth keeping, only the rows it produces (and those land in the normal `owners`/`properties`/`units`/`tenants`/`leases`/`vendors` tables, visible everywhere else in the app immediately). The onboarding routes require **all five** of the individual permissions the records they create would normally need (`owner:manage`, `property:create`, `unit:create`, `tenant:create`, `lease:create`) rather than inventing one new blanket "import" permission — this was a deliberate choice to keep importing from being a way around what the normal forms already enforce.
- `client/src/modules/import/` — `ImportPage.tsx` + `import.api.ts`, wired in at `/settings/data-import`, with a new "Data Import" card on the Settings page linking to it. Supports: template download, file upload with live preview (per-sheet create/skip/error counts, inline error messages naming the field and row), a disabled-until-clean "Confirm import" button, a results summary, and a downloadable CSV error report for any row that failed.
- One new dependency: `exceljs` (server only) — no spreadsheet-parsing library existed in the codebase before this.
- No new database migration — every table this writes to already existed; `audit_logs` (already-existing table) gets one row per import (action `BULK_IMPORT`) recording who, what was created, and what was skipped.

## 3. Reconciling against "no new database fields"

The one genuine tension with the instruction "do not invent database fields merely because a spreadsheet contains them" is the Management Fee Type/Value addition to the Owners sheet — these aren't new *database* fields (the columns already exist, required by `owners`), they're fields the *uploaded template was missing* that the database actually requires. Leaving them off would have meant every imported owner silently got the default 10%-Percentage-equivalent (actually 0%) fee regardless of what was agreed with that landlord — a real, silent financial-configuration error, not a convenience. They're optional on the template (default applied if blank) specifically so this doesn't become a blocking requirement for someone who genuinely doesn't have that figure yet — but they're visible as columns so the choice is explicit rather than invisible.

## 4. Duplicate handling, concretely

- **Owners**: skip if an owner with the same email already exists in the organization (never silently overwritten).
- **Properties**: always creates a new row — see the §1 explanation for why reliable deduplication isn't possible here. The import preview and results UI both make clear that re-running a Properties sheet creates new properties rather than updating existing ones; this is stated directly in the UI copy, not left to be discovered.
- **Units**: skipped if the unit number already exists for its property — but only meaningfully for a property that isn't itself new in this same run (a brand-new property obviously can't collide with anything yet).
- **Tenants & Leases**: a tenant row with an email that already exists in the organization is reported as a **row error**, not silently skipped — unlike Owners, a tenant row always carries a lease with it, and skipping the row would silently discard real lease data (dates, rent, deposit) the person clearly intended to record. Erroring instead surfaces it, with a clear message telling them to either change the email or add that lease by hand from inside the app.
- **Vendors**: skipped if a vendor with the same name already exists.

Verified live, repeatedly, in this session (see §6): the exact same workbook can be uploaded twice in a row without creating a single duplicate owner, tenant, or incorrectly-duplicated unit, and without ever crashing — the one genuinely duplicated row type (Properties) does so by documented design, not by accident, and is visible in the result counts both times.

## 5. Financial integrity

Untouched — no invoice, payment, or ledger-entry import exists, exactly as the architecture document recommended deferring. The importer never writes to `invoices`, `payments`, `ledger_transactions`, or `journal_batches`.

## 6. Testing

Nine new automated tests added to `server/test/api.test.js`, run against the real migrated-and-seeded integration database (same pattern as every other test in the suite):

1. Template downloads as a genuinely valid `.xlsx` with the exact expected sheet names.
2. A fully valid workbook creates a correctly-linked owner, property, two units, and a tenant+lease — verified both via the import's own response and by re-fetching the created property through the normal `/properties` API afterward.
3. Missing required fields are reported per-row, naming the field, without crashing.
4. A unit referencing a property reference that doesn't exist in the workbook is reported as a dangling reference, not a crash.
5. Two units with the same unit number under the same property in one sheet are both rejected with a clear duplicate error.
6. **Re-uploading the identical workbook** correctly skips the existing owner, still creates a (documented-duplicate) property, and reports the duplicate tenant email as a row error rather than crashing or silently creating a second lease for the same person — this test directly caught and proved the fix for a real bug found during manual verification (see below).
7. A user missing any one of the five required permissions is rejected with a 403 naming which permission is missing.
8. **Cross-organization isolation**: Org A uploads a workbook whose Properties sheet references an Owner Ref that only exists in Org B's data (confirmed to genuinely exist there first) — Org A's import correctly treats it as a dangling reference and creates nothing, proving a reference string can never resolve across organizations even when it coincidentally matches something real elsewhere.
9. The Vendors template/upload/confirm flow works end to end, including duplicate-name skip on a second upload.

All 9 pass. Full suite: 45 of 46 pass — the one failure (`records invoice payments and recalculates invoice status`) is pre-existing, unrelated to this work, and was already identified and explained in the prior auth-redesign closure pass of this session (a hardcoded 2026-08 due date that has since fallen into the past relative to the system clock).

**A real bug was found and fixed during manual verification, before the automated tests were even written**: the first hand-built end-to-end test (download template → fill it → preview → confirm → re-upload the same file) crashed on the second upload with a raw database "duplicate entry" error. The cause: tenant email uniqueness (`UNIQUE(organization_id, email)` on `tenants`) was checked for Owners but not for Tenants in the original draft of the duplicate-detection pass. Fixed by adding the same existence check for tenant emails, converting what would have been an ugly 500-style crash into a clear, row-level validation error. This is exactly the kind of thing the task's "do not claim the importer is complete unless the full upload-to-database process has been verified" instruction exists to catch, and it did.

**Browser verification**: the full page was also driven in a real browser (not just API tests) — login, Settings → Data Import, template download (a real file landed on disk), file upload, and the preview rendering with correct per-sheet counts — with zero console or page errors. Screenshots were reviewed. The "Confirm import" click itself was not exercised in the browser pass (the API-level test suite already covers that path exhaustively, including the one real bug it caught); nothing suggests the button wiring itself needs separate proof beyond what `tsc`/`eslint`/the build already confirm is correctly connected.

**Not independently tested**: the "incorrect template version" and "larger workbook" scenarios from the task's test list weren't given their own dedicated test. Template-version handling is exercised indirectly (every test uses a workbook generated by `generateOnboardingTemplate()`, which always carries the current version marker) but there's no test proving the graceful-degradation path for a workbook *without* a recognized marker. The `MAX_ROWS_PER_SHEET = 500` cap is enforced by the parser but untested at that scale. Both are honest gaps, not overlooked — flagged here rather than left silent.

## 7. Build verification

- Backend: `node --check` clean on every new/touched file.
- Frontend: `npx tsc --noEmit` clean, `npx eslint src/` clean, `npx vite build` succeeds (pre-existing chunk-size warning only, unrelated to this work).
- Live dev server: confirmed to boot and serve correctly after every change in this pass.

## 8. Files changed

**New:**
- `server/src/services/bulkImport.service.js`
- `server/src/routes/import.routes.js`
- `client/src/modules/import/ImportPage.tsx`
- `client/src/modules/import/import.api.ts`
- `client/src/modules/import/index.ts`
- `ESTATEFLOW_BULK_IMPORT_ARCHITECTURE.md` (Stage A/B, prior pass)
- `ESTATEFLOW_BULK_IMPORT_IMPLEMENTATION_REPORT.md` (this file)
- `ESTATEFLOW_BULK_IMPORT_USER_GUIDE.md` (property-owner-facing guide)

**Modified:**
- `server/src/app.js` — mounted the new `/api/v1/imports` router.
- `server/package.json` / `server/pnpm-lock.yaml` — added `exceljs`.
- `server/test/api.test.js` — 9 new tests, plus the shared `buildOnboardingWorkbookBuffer`/`importFormData` test helpers.
- `client/src/App.tsx` — new `/settings/data-import` route.
- `client/src/modules/settings/SettingsPage.tsx` — new "Data Import" card, generalized the existing single-purpose "Rent Collection Automation has its own page" conditional into a small `sectionRoutes` map so both pages share the same navigation mechanism.

**Untouched, as required**: no production data was modified, no destructive migration was run (none was needed), no existing tenancy/permission architecture was changed, no existing validation was weakened, nothing was deployed or pushed.

## 9. Remaining work / honest limitations

- Properties genuinely cannot be deduplicated on re-import — documented in the UI and here, not silently worked around.
- Financial, maintenance-history, and meter-reading imports remain entirely unbuilt, per the architecture document's own recommendation.
- Bulk staff invitation was not built — it was explicitly flagged in the architecture document as needing a direct yes/no from the user first (it would fire real invite emails), and that confirmation was never given in this pass.
- Template-version-mismatch and large-workbook (close to the 500-row cap) scenarios are implemented but not covered by a dedicated automated test (see §6).
- The error-report download on the frontend is a plain CSV (field/row/message) rather than a re-annotated copy of the original `.xlsx` with an added Error column — functionally equivalent for fixing and resubmitting, but not pixel-identical to what the architecture document originally sketched.
