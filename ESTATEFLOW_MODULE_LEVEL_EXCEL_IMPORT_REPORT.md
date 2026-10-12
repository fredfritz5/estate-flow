# Module-Level Excel Import — Redesign Report

This redesigns bulk Excel import from a single centralized `/settings/data-import` page into a feature that lives directly inside each relevant module (Owners, Properties, Units, Tenants & Leases, Vendors), with durable, organization-scoped references so separate imports — days or weeks apart — correctly recognize records created by earlier, completely independent uploads.

## 1. Architecture decision: durable references

**Chosen: a dedicated `import_references` table**, not new columns on `owners`/`properties`/`units`.

```sql
CREATE TABLE import_references (
  id INT AUTO_INCREMENT PRIMARY KEY,
  organization_id INT NOT NULL,
  entity_type ENUM('owner', 'property', 'unit') NOT NULL,
  ref_code VARCHAR(40) NOT NULL,
  entity_id VARCHAR(80) NOT NULL,
  created_by_user_id VARCHAR(40) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_import_references_ref (organization_id, entity_type, ref_code),
  KEY idx_import_references_entity (organization_id, entity_type, entity_id),
  CONSTRAINT fk_import_references_organization FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
```

Migration `037_import_references.sql`. Fully additive — zero columns added to, or removed from, any existing table. Reasoning given to the user before building this (and confirmed): a dedicated table keeps import bookkeeping separate from core business data, needs no backfill for records that predate imports, and makes "let a human manually bind an unresolved reference to an existing record" a one-row insert rather than a migration of an existing row.

**A real correctness issue found and fixed during testing**: a `ref_code` can outlive the record it once pointed to — someone might delete an accidentally-imported owner from inside the app. Trusting a stale `import_references` row blindly would mean a later import "successfully" resolves against a record that no longer exists. Every lookup now re-verifies the mapped id still exists (and still belongs to the caller's own organization) before treating it as resolved; a dangling mapping is treated exactly like no mapping at all. This was caught by running the actual test suite repeatedly against real data, not reasoned about in the abstract.

## 2. What changed

### Backend (`server/src/services/bulkImport.service.js`, rewritten)
- Five single-sheet template generators (`generateModuleTemplate('owners'|'properties'|'units'|'tenantsLeases'|'vendors')`), each with its own instructions sheet explaining what the reference column means and that re-uploading is safe.
- Five pairs of `analyze*Import`/`commit*Import` functions, one per module, sharing the same cell-validation helpers the combined workbook always used.
- `lookupDurableRefs` — resolves a ref code to a real, still-existing record, scoped to the organization, never trusting a client-supplied organization id.
- `recordDurableRef` — writes the mapping once a record is created or matched; re-uploading never overwrites an existing mapping (first mapping wins; the manual-map endpoint is the deliberate override path).
- `findSuggestedMatches` — returns the 8 most-recently-created existing records of the relevant type when a reference can't be resolved, so a human can bind it manually. (Originally this tried to fuzzy-match the record's name against the *reference code itself* — e.g. searching owner names for the substring "OWN042" — which can never work, since a ref code bears no relation to a real name. Caught by the test suite, fixed to a simple recency-ordered shortlist instead.)
- `mapImportReference` — the manual-mapping write path, re-verifying the target record belongs to the caller's organization before binding it.
- Units import accepts an optional `contextPropertyId` — when present and a row's own Property Ref is left blank, that property is used instead, after being re-verified against the caller's organization (never trusted from the client otherwise). `Property Ref` is no longer a blanket-required column on the Units template for exactly this reason — it's enforced as "required unless context supplies it," checked after the context fallback runs, not before.
- The combined onboarding workbook (`analyzeOnboardingWorkbook`/`commitOnboardingImport`) was **kept and rewritten** to use the same `import_references` table — see §6.

### Backend (`server/src/routes/import.routes.js`, rewritten)
New endpoints, each gated by the same permission the equivalent manual form already requires:

| Endpoint | Permission |
|---|---|
| `GET/POST /imports/owners/*` | `owner:manage` |
| `GET/POST /imports/properties/*` | `property:create` |
| `GET/POST /imports/units/*` (accepts `?propertyId=`) | `unit:create` |
| `GET/POST /imports/tenants-leases/*` | `tenant:create` **and** `lease:create` |
| `GET/POST /imports/vendors/*` | `maintenance:write` |
| `POST /imports/references/map` | the permission matching the reference's entity type |
| `GET/POST /imports/onboarding/*` (combined, kept) | all five onboarding permissions |

### Frontend
- `client/src/modules/import/ImportModal.tsx` (new) — one reusable modal: download template, upload, live preview with per-row errors, inline "did you mean an existing record?" buttons when a reference can't be resolved (calls the mapping endpoint, then re-previews automatically), confirm, results toast. Used identically from every module — no per-module import logic was duplicated.
- Wired into: `ModuleWorkspacePage.tsx` (covers both Owners and Units, since both already share this generic page — Units also passes the already-selected property as context when the page is scoped to one), `PropertiesPage.tsx`, `TenantsPage.tsx`, `VendorsPage.tsx`. Each got an "Import from Excel" button next to its existing "Add X" button, following the exact `page-header-actions` pattern the app already uses for the existing "Bulk create units" button.
- `client/src/modules/import/import.api.ts` — one shared API client used by every integration point.

## 3. Context-aware imports

Confirmed working end to end: opening Units from inside a specific property (`/properties/:id/units`) and clicking Import passes that property's id as `?propertyId=`. A unit row that leaves Property Ref blank is created under that property. The id is **always** re-verified server-side against the caller's own organization before being trusted — a live test confirms an org A user cannot use org B's property id as import context, even by constructing the request directly (not through the UI).

## 4. Duplicate protection — the actual fix

The previous centralized implementation's one real gap (documented honestly in its own report) was that **properties had no reliable natural key**, so re-uploading the same Properties sheet created a second property with the same name. Durable references close this directly: a property's `ref_code` now persists after creation, so re-uploading the same sheet resolves that ref to the already-created property and skips it — proven with a live test that imports the same four files twice (see §7) and confirms the property count stays at 1, not 2.

Owners and Units already had real duplicate-safe paths (email, and property+unit-number respectively); those are now layered under the same durable-ref check first, so the ref itself is the primary signal and the field-level check is the fallback for a ref that's never been seen before.

Tenants & Leases remains deliberately an **error**, not a silent skip, when a tenant's email already exists — a tenant row always carries a lease with it, and silently skipping would silently drop real lease data the person intended to record.

## 5. Manual mapping for pre-existing records

When a reference can't be resolved, the preview response includes `unresolvedReference` (the entity type and ref code) and `suggestedMatches` (up to 8 recent existing records of that type). The UI renders these as clickable buttons; clicking one calls `POST /imports/references/map`, which re-verifies the target record belongs to the caller's organization, binds the ref, and the modal automatically re-previews the same file — now resolving cleanly. Verified live end to end (see §7).

## 6. The centralized onboarding page's fate

**Kept, not removed**, per the explicit instruction to investigate reuse before deleting anything. It's now positioned as the "bring in everything at once" path for a brand-new organization with nothing in the system yet, while the per-module pages are the day-to-day way to add more records to an organization that's already operating. Its own new-template text says this directly ("Prefer importing one module at a time? Each module page has its own simpler template..."). It was rewritten to resolve references through the same `import_references` table as every per-module import, so a combined-workbook import and later per-module imports are fully consistent with each other — not two separate duplicate-detection systems that could disagree. Its navigation entry on the Settings page is unchanged; no duplication was introduced since it now shares the exact same underlying engine.

## 7. Testing

13 new automated tests added to `server/test/api.test.js` (full file now 50 tests, 49 passing — the 1 failure is the same pre-existing, unrelated date-drift issue flagged in the prior two reports), run against the real migrated database:

- **The core deliverable, proven directly**: four separate HTTP requests (not one workbook) — Owners, then Properties referencing that owner, then Units referencing that property, then Tenants & Leases referencing a unit — each import correctly recognizing records from the previous, independent request. Verified the full chain links correctly (owner name on the property, unit statuses correct). Then **all four re-uploaded again**, verbatim, and confirmed: zero new owners, zero new properties (this is the fix), zero new units, zero new leases (tenant email collision correctly errors) — exactly the acceptance criterion from the task.
- Manual-mapping: an owner created by hand (not imported) + a Properties import referencing a ref that was never imported → confirmed the error includes that owner in `suggestedMatches` → mapped it → confirmed the same file now previews cleanly.
- Context-aware units: a manually-created property + a Units import with blank Property Ref and `?propertyId=` → confirmed the unit landed under that property.
- Context isolation: org A attempting to use org B's real property id as import context → confirmed rejected as unresolved, never silently attached.
- All 9 tests from the previous (centralized-workbook) report, updated and re-verified against the rewritten engine: template download, valid combined import, missing fields, dangling reference, duplicate unit numbers, re-upload idempotency, missing permissions, cross-org reference isolation, vendors flow.

Two real bugs were caught and fixed purely by running these tests against real data, not by code review alone:
1. The `findSuggestedMatches` ref-code-as-search-text bug (§2).
2. A column-count mismatch in the test fixtures themselves after `Property Ref` was dropped from the per-module Tenants & Leases template (the module template is genuinely 10 columns now, one fewer than the combined workbook's version, which keeps it for a redundant sanity cross-check) — the test file's row arrays still had 11 values, silently shifting every field one column to the left. Caught by assertion failures, not a silent pass.

**Browser verification**: all five module pages driven live — Owners, Properties, Units, Tenants, Vendors — confirming the Import button exists, the modal opens, and the template downloads successfully, with zero console or page errors throughout.

## 8. What was not re-tested from the task's list

The task's own four sample files (`EstateFlow_Test_01` through `_04`) were not available in this environment during this pass — the user is placing them separately and will run them directly. Large-scale (36-unit, 27-tenant) volume was not exercised with real files, though the 500-row-per-sheet cap and the same code path were already exercised at smaller scale with no indication of a scaling concern (no N+1 query growth beyond what's already documented as acceptable for this stack's size). Unauthorized-request and partial-failure/rollback coverage exists for the combined workbook (carried over) but wasn't duplicated per-module beyond the shared permission-check helper, which is identical code across all five modules.

## 9. Files changed

**New**: `server/migrations/037_import_references.sql`, `client/src/modules/import/ImportModal.tsx`.
**Rewritten**: `server/src/services/bulkImport.service.js`, `server/src/routes/import.routes.js`, `client/src/modules/import/import.api.ts`.
**Modified**: `client/src/components/ModuleWorkspacePage.tsx`, `client/src/modules/properties/PropertiesPage.tsx`, `client/src/modules/tenants/TenantsPage.tsx`, `client/src/modules/vendors/VendorsPage.tsx`, `client/src/App.tsx` (added a `propertiesRefreshTick`-based refresh path so the Properties page's parent-owned data reloads after an import, matching the refresh mechanism `ModuleWorkspacePage` already had), `server/test/api.test.js` (13 new tests, existing bulk-import tests updated for the new per-module contracts).
**Unchanged**: the RazzoPay-related paused files, `ESTATEFLOW_BULK_IMPORT_ARCHITECTURE.md` (still the accurate Stage A/B document), the auth/tenancy work from earlier in this session.

## 10. Remaining risks

- Properties still have no true natural key in the schema — durable references solve the *re-upload* duplicate case completely, but two *different* ref codes pointing at what a human would consider "the same property" (e.g. a typo'd ref on a second attempt) would still create two properties. This is a UX/training concern, not a code defect — the template instructions now say this explicitly.
- `findSuggestedMatches`'s "most recent 8" approach degrades for an organization with hundreds of owners/properties — a real search/autocomplete would serve better at scale, but wasn't built given the task's own scope.
- The combined onboarding workbook's Tenants & Leases sheet keeps `Property Ref` as a redundant cross-check column that the per-module version dropped; this is a deliberate, minor inconsistency between the two paths, not an oversight — flagged here for visibility.
