# RazzoProperty Frontend

React and TypeScript frontend for the Real Estate Management System. The source layout follows Section 4.2 of the technical documentation: shared infrastructure is centralized and business behavior is grouped by feature module.

The project uses pnpm 11.7.0 through Corepack. On Windows installations where global Corepack shims are protected, use the `corepack pnpm` commands below.

## Source Structure

```text
src/
  api/          Axios instance, refresh interceptor, generic resource client
  auth/         Login, token storage, session restore, route guards, permissions
  components/   Shared modal, form, header, navigation, and workspace primitives
  config/       Navigation, mock catalog data, and schema-driven form definitions
  modules/
    properties/ Properties, units, inventory panels, forms/config, API client
    tenants/    Tenant profiles and communication API
    owners/     Owner accounts and statements API
    leases/     Lease creation, renewal, and termination API
    sales/      Leads, reservations, sales, and commissions
    payments/   Invoices, payment capture, reversals, and reconciliation
    accounting/ Ledger, journals, and financial reporting
    maintenance/ Requests, work orders, and vendors
    documents/  Versioned entity documents
    reports/    Report filters and exports
    settings/   Users, roles, permissions, and notification templates
  types/        Shared application contracts
  utils/        Formatting and validation helpers
```

Each module exposes its public page and API surface through `index.ts`. Keep feature-specific components, forms, types, and API wrappers inside that module; place only reusable UI primitives in `src/components`.

## Commands

```bash
corepack pnpm dev
corepack pnpm lint
corepack pnpm build
corepack pnpm test
corepack pnpm verify
```

Set `VITE_API_BASE_URL` to the versioned backend URL. Set `VITE_BYPASS_AUTH=true` only for local frontend development without the API.

## Backend Integration

Start the API in a separate terminal before the client:

```bash
cd ../server
corepack pnpm dev
```

The client uses `http://localhost:4000/api/v1` by default. With `VITE_BYPASS_AUTH=false`, sign in using a demo email and password `Password123!`.
