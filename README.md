# RazzoProperty

A multi-tenant property and rental management platform for landlords, property managers, and their staff. RazzoProperty unifies property, unit, tenant, and lease records; recurring rent and utility billing; owner-configurable automated tenant reminders (SMS and Email); maintenance and vendor coordination; and financial reporting behind one web application.

- **Full technical writeup:** [`docs/Razzo_RealEstate_Development_Documentation_v1.md`](docs/Razzo_RealEstate_Development_Documentation_v1.md)
- **How to actually use the app:** [`docs/Razzo_RealEstate_User_Guide_v1.md`](docs/Razzo_RealEstate_User_Guide_v1.md)

## What it does

- **Properties & units** - property-first inventory management, bulk unit creation, electricity/water meter tracking, active/archived and vacant/occupied filtering
- **Tenants & leases** - a tenant is always created together with the lease that places them in a unit, atomically - no orphaned "tenant with no home" records
- **Recurring billing** - rent and utility invoices generate automatically, anchored to each lease's own start date rather than a fixed calendar day; metered water billing bills actual consumption; late fees apply automatically past a configurable grace period
- **Rent Collection Automation** - a single page where owners configure billing rules, an editable reminder timeline, per-reminder SMS/Email message templates, and recipient rules, with a live preview of the whole automation
- **Payments** - single or lump-sum payment recording (one payment split automatically across everything a tenant owes, oldest charge first), a per-unit billing ledger, and collections status tracking
- **Maintenance & vendors** - linked request tracking with a standalone vendor directory and job history
- **Accounting & reporting** - trial balance, owner statements, and collection summaries read from the same transactional data tenants and staff already interact with
- **Role-based access control** - fine-grained permissions enforced on every backend route, not just hidden in the UI
- **Multi-tenant SaaS** - each organization gets its own isolated workspace from one deployment

## Tech stack

| | |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, React Router 7, Zustand, React Hook Form + Zod, Tailwind CSS 4, GSAP, Recharts |
| **Backend** | Node.js, Express 5, MySQL (`mysql2`), JWT auth, `node-cron` (scheduled billing + reminders), Nodemailer |
| **Integrations** | AdvantaSMS and Africa's Talking (SMS), SMTP (Email) - PesaPal (payments) is planned, not yet built |

## Repository layout

```text
client/     React + TypeScript frontend (Vite)  - see client/README.md
server/     Express + MySQL API                 - see server/README.md
docs/       Development documentation and user guide
```

## Quick start

You'll need Node.js 20+, MySQL 8+, and pnpm 11.7.0 (via Corepack). Run the backend and frontend in separate terminals.

**1. Backend** (full detail in [`server/README.md`](server/README.md)):

```bash
cd server
corepack pnpm install
cp .env.example .env   # then fill in DB_*, JWT_SECRET, REFRESH_TOKEN_SECRET
corepack pnpm db:setup # applies migrations and loads demo seed data
corepack pnpm dev      # http://localhost:4000
```

**2. Frontend** (full detail in [`client/README.md`](client/README.md)):

```bash
cd client
corepack pnpm install
corepack pnpm dev      # http://localhost:5173
```

**3. Sign in** with your organization's workspace slug, a demo email, and the password `Password123!`. The full list of seeded demo emails is available from the running API at `GET /api/v1/auth/demo-users`.

## Current status

Property/unit/tenant/lease management, recurring rent and utility billing (including metered water), lump-sum payment allocation, the SMS+Email rent reminder engine, maintenance/vendor tracking, accounting/reporting, and role-based access control are all working end to end today. AdvantaSMS is wired in as the active SMS provider but not yet verified against a real account (their onboarding is sales-led, not self-service). An online payment gateway (PesaPal), automatic paybill payment reconciliation, a WhatsApp reminder channel, and an owner-scoped dashboard are planned but not yet built - see the development documentation for the full roadmap.
