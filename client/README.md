# RazzoProperty Frontend

React 19 + TypeScript single-page application for RazzoProperty, built with Vite. Shared infrastructure is centralized; business behavior is grouped by feature module. See `../docs/Razzo_RealEstate_Development_Documentation_v1.md` for the full architecture writeup and `../docs/Razzo_RealEstate_User_Guide_v1.md` for how the app is actually used day to day.

The project uses pnpm 11.7.0 through Corepack. On Windows installations where global Corepack shims are protected, use the `corepack pnpm` commands below.

## Source Structure

```text
src/
  api/          Axios instance, refresh interceptor, and one client module per backend domain
  auth/         Login, signup, token storage, session restore, route guards, permissions
  components/   Shared modal, form, table, header, navigation, and workspace primitives
  config/       Navigation catalog and schema-driven form definitions
  landing/      The public marketing site (hero, features, FAQ, footer)
  modules/
    dashboard/    Occupancy and collections snapshot
    properties/   Properties, units (incl. bulk create, meter numbers), vacancy browsing
    tenants/      Tenants and their leases - a tenant is always created together with a lease
    owners/       Owner directory, statements, payout snapshots
    sales/        Leads, reservations, sales, and commissions
    payments/     Invoices, payment capture, lump-sum allocation, collections status, billing ledger
    accounting/   Ledger, journals, and financial reporting
    maintenance/  Requests, work orders, and vendor linkage
    vendors/      Standalone vendor directory and job history
    documents/    Versioned entity documents
    reports/      Report filters and exports
    settings/     Organization profile, roles/permissions, integrations, Rent Collection Automation
    notifications/ Notification history API
    platform/     Cross-organization platform-admin console
    hub/          Workspace landing/hub page
  types/        Shared application contracts
  utils/        Formatting and validation helpers
```

Each module exposes its public page and API surface through `index.ts`. Keep feature-specific components, forms, types, and API wrappers inside that module; place only genuinely reusable UI primitives in `src/components`. A module becomes "bespoke" (its own page component instead of the generic `ModuleWorkspacePage`) once its create flow diverges meaningfully from its edit flow, or it needs custom grouping/filtering UI - Properties, Tenants, and the Rent Collection Automation settings page are all bespoke for this reason.

## Commands

```bash
corepack pnpm install
corepack pnpm dev       # start the Vite dev server
corepack pnpm lint      # eslint
corepack pnpm build     # tsc -b && vite build
corepack pnpm test      # vitest run
corepack pnpm test:watch
corepack pnpm verify    # lint + test + build, in one step
corepack pnpm preview   # preview a production build locally
```

Set `VITE_API_BASE_URL` to the versioned backend URL (defaults to `http://localhost:4000/api/v1`). Set `VITE_BYPASS_AUTH=true` only for local frontend development without the API running.

## Backend Integration

Start the API in a separate terminal before the client:

```bash
cd ../server
corepack pnpm dev
```

With `VITE_BYPASS_AUTH=false` (the default), sign in with your organization's workspace slug, a demo email, and the password `Password123!`. The full list of seeded demo emails is available from the API at `GET /api/v1/auth/demo-users`.
