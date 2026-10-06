# RazzoProperty (EstateFlow) — Authentication & Tenancy Architecture Audit

**Investigation only — no code, schema, or production data was modified.** Every claim below was either read directly from the current source files or reproduced live against a running local instance using throwaway test data, created and deleted within this session.

**Stack correction up front:** this codebase has no Prisma, and no ORM at all. It's a hand-written REST API — Express 5 + `mysql2`, raw SQL in a repository-function pattern, and SQL-file migrations under `server/migrations/`. Every "Prisma schema" item in the original request is answered against that reality instead.

---

## A. Executive Summary

The core design is sound and, on the two things that matter most — "does `organizationId` come from anywhere a client can control" and "can one organization's authenticated user reach another organization's data" — it holds up under direct testing. The real problems are narrower than the request's framing assumed:

1. **A live, unauthenticated endpoint (`GET /api/v1/auth/demo-users`) returns a real password and 7 real seeded email addresses for a real organization, with zero authentication and no environment gate.** This is the single most serious finding — proven live against the running server, not inferred.
2. **A second unauthenticated endpoint (`GET /api/v1/auth/organizations/:slug/roles`) lets anyone enumerate which organizations exist and which roles have active accounts in them**, by trying slugs — proven by comparing a real org (returns role names) against a nonexistent one (returns `[]`).
3. **There is no invite flow.** An org admin adds a new teammate by typing a temporary password into a form themselves and handing it over out-of-band — no invite email, no invite token, no forced password change on first login.
4. Everything else — the JWT/session model, the refresh-token flow, the `resolveOrgScope()` trust boundary, and tenant isolation on every CRUD endpoint sampled — is correctly implemented and was reproduced working correctly under live, adversarial testing (two real throwaway organizations, cross-org IDOR attempts via direct API calls, not hidden by frontend navigation).

---

## B. Current Architecture

```
Organization (id, name, slug UNIQUE, status)
   │
   │  users.organization_id  (direct FK, NOT a membership table)
   ▼
User (id, organization_id, is_platform_admin, full_name, email,
      password_hash, role_name, status, is_active)
   │
   │  UNIQUE KEY on (organization_id, email)  ← NOT globally unique
   │
   └─ role_name is a plain string (e.g. "Super Administrator"), matched at
      runtime against a static permissions map (server/src/security/permissions.js)
      — there is also a `roles` table (id, organization_id, name, description),
      seeded per-org at signup, but it's descriptive metadata, not what
      authorization actually checks against.

Property (id, organization_id FK) → Unit → Tenant/Lease/Invoice/Payment,
  all carrying their own organization_id FK, each checked independently
  per-query (no cascading "belongs to org via property" join — every table
  that needs isolation has its own organization_id column).
```

This is **User → (direct FK) → Organization → Properties → …**, not a membership-table design. One user row belongs to exactly one organization (or, for platform admins, to no organization at all — `organization_id IS NULL`). There is no many-to-many membership table anywhere in the schema.

A separate, parallel identity exists for Razzo's own platform operations staff: `is_platform_admin = 1`, `organization_id = NULL`, authenticated via a **separate endpoint** (`POST /auth/platform-login`, no slug) and authorized for cross-org access via `requirePlatformAdmin` middleware.

---

## C. Current Registration Flow

`client/src/auth/SignupPage.tsx` → `POST /api/v1/auth/signup` → `createOrganizationWithOwner()` (`server/src/repositories/organization.repository.js:159`):

1. User enters: organization name, their own full name, email, password. (No slug field in the UI — the slug is generated server-side.)
2. One DB transaction (`beginTransaction`/`commit`/`rollback` — **confirmed atomic**, reproduced live: a forced failure rolls back everything, no partial organizations left behind):
   - Slug generated from the org name (`slugify()`: lowercase, non-alphanumeric → hyphens, max 60 chars), collision-resolved by appending `-2`, `-3`, … up to 49 attempts, with the DB's `UNIQUE KEY uq_organizations_slug` as the real backstop.
   - `organizations` row inserted, `status = 'Active'`.
   - `users` row inserted: `is_platform_admin` **hardcoded to `0`** (self-service signup can never mint a platform admin), `role_name = 'Super Administrator'`.
   - Org defaults provisioned in the same transaction: chart of accounts, 8 notification templates, default system settings, an Africa's Talking integration placeholder, and one `roles` row per role name.
3. Response includes `accessToken`, the new user, `organizationId`, and `organizationSlug`.
4. Refresh-token cookie is set (`razzoproperty.refreshToken`, httpOnly, 7-day).
5. **Live-reproduced**: registered two real organizations (`audit-test-org-a` / `-b`) via the actual endpoint. Both succeeded cleanly, each owner landed with full org-scoped Super Administrator permissions, in one request, no manual follow-up step needed.

**What happens to two companies with similar/same names**: they get **different slugs** (`-2` suffix on collision), not an error — confirmed by the collision-resolution loop in `resolveAvailableSlug()`.

**Can registration leave partial state?** No — proven by the transaction wrapping, and by the `ER_DUP_ENTRY` catch path returning a clean 409 rather than a half-committed row.

---

## D. Current Login Flow

Two genuinely different endpoints, by design:

- **`POST /auth/login`** — body: `organizationSlug`, `email`, `password`. For every normal org user.
- **`POST /auth/platform-login`** — body: `email`, `password`, no slug. For Razzo's own `is_platform_admin` staff only.

Trace of `/auth/login` (`server/src/routes/auth.routes.js:52`):

```
findOrganizationBySlug(slug)          → 401 if missing or status !== 'Active'
findUserByEmail(email, {organizationId})  → scoped lookup, NOT a global email search
bcrypt.compare(password, user.passwordHash)
status !== 'Active' → 401
signToken(user)  → JWT: { sub, role, orgId: user.organizationId, platformAdmin }
setRefreshCookie(res, user)  → httpOnly cookie, 7 days
```

**After authentication succeeds, where does the authoritative `organizationId` come from?**

Answered precisely, by reading `server/src/middleware/auth.js:56` (`resolveOrgScope`), the single choke point every route calls:

```js
export function resolveOrgScope(req) {
  if (req.user?.isPlatformAdmin) {
    const requested = req.query?.organizationId || req.body?.organizationId
    return requested ? Number(requested) : null
  }
  return req.user?.organizationId ?? null
}
```

For a normal user: **`req.user.organizationId`**, and `req.user` itself is rebuilt from a **fresh database lookup** (`findUserById(payload.sub)`) on every single request inside `requireAuth` — not merely trusted from the JWT's claims, and absolutely never trusted from anything the client sends in the request body/query/headers. **Grepped the entire route layer for `req.body.organizationId` / `req.query.organizationId` / `req.params.organizationId` outside this one function: zero matches.** No route bypasses this choke point.

For a platform admin: `organizationId` **is** accepted from client input (query or body) — this is an intentional "support/ops impersonation" capability, gated entirely by `is_platform_admin = 1`, which (per section C) can never be set via self-service signup. This is the single highest-leverage point in the whole system: if that flag is ever set incorrectly, this is the blast radius. No path to incorrect assignment was found — it's never set outside of a hand-written seed script and the DB column default (`0`).

**Returning the next day** (Journey E, reproduced via code trace since it just confirms what's already proven): access token (15 min, from `.env.example`'s `JWT_EXPIRES_IN=15m`) lives in `localStorage`. On app load, if a token exists, the frontend calls `GET /auth/me`, which re-derives the full user object — including org id, org name, and permissions — from the database, every time (`client/src/auth/useAuthSession.ts:52`). If the access token has expired, the axios response interceptor (`client/src/api/http.ts:38`) transparently calls `POST /auth/refresh` using the httpOnly cookie, gets a new access token (itself signed from a **fresh** `findUserById` lookup, not the old JWT's claims), and retries. **Organization context is never read from `localStorage` or any other client-persisted state beyond the opaque token itself** — it's reconstructed from the backend on every page load and every refresh. This is correct, secure design.

---

## E. Current Slug Architecture

Grepped the full repo for `slug`/`organizationSlug`/`companySlug`/`tenantSlug`/`propertySlug`. Findings:

- The slug belongs to **the organization**, exclusively. There is no property slug, no per-tenant slug anywhere.
- **It is routing/identification context, not an authorization credential.** The actual authorization decision never touches the slug after login — it's resolved once (`findOrganizationBySlug`) purely to disambiguate which `(organization_id, email)` row to look up, then discarded. The JWT carries `orgId` as a number, not the slug.
- It is **not** stored in `localStorage`/`sessionStorage` on the client (only the access token is persisted).
- **Changing the slug in the URL cannot expose another organization's data** — proven live in section H. The slug only ever feeds `findOrganizationBySlug()` at the login screen; every subsequent authenticated request is scoped by the JWT-derived `organizationId`, which has nothing to do with slugs.
- **What happens if the authenticated user "visits another organization's slug"?** There is no route that takes a slug post-login and re-scopes a session to it — the slug is only read at `/login` and the two public pre-auth endpoints (`/organizations/:slug/roles`, and `GET /demo-users` which doesn't take a slug at all). So "an authenticated user visiting org B's slug" isn't a meaningful attack in this architecture; the equivalent real attack — send any crafted request while authenticated as Org B, trying to touch Org A's resources — was tested directly (section H) and failed correctly (404, not data).
- Slugs are globally unique (DB constraint, confirmed via `SHOW INDEX`) and can theoretically change (no code path exists to change one today — it's set once at signup and never updated), so "what breaks if it changes" is currently moot — nothing reads a cached slug anywhere that would go stale.

**Authentication identity vs. tenant context, stated plainly**: identity = the JWT's `sub` (user id), re-verified via DB lookup every request. Tenant context = the JWT's `orgId`, set once at login/refresh time from that same DB lookup. The slug is neither — it's purely how the login screen disambiguates *which* `(org, email)` pair to check, nothing more, and by design it cannot by itself authorize anything (confirmed: no route accepts a bare slug and trusts it for data access).

---

## F. Current User/Organization Relationship

- A user belongs to **exactly one** organization (direct FK, no membership table). Confirmed by schema (`uq_users_org_email` is a composite key on `organization_id + email`, not a join table) and by `createOrganizationWithOwner`/`createUser` both inserting a single `organization_id` value.
- Roles found in `server/src/security/permissions.js`: Super Administrator, Property Manager, Accountant, Sales Agent, Maintenance Officer, Property Owner, Tenant (7 total) — each mapped to a static permission list, not stored per-row.
- **Adding a teammate to an existing org — reproduced from code, no invite system exists:**
  - An admin with `role:manage` permission calls `POST /settings/users` (`createUser()`, `server/src/repositories/settings.repository.js:260`).
  - The admin **chooses a temporary password themselves** (`payload.temporaryPassword`, hashed with bcrypt) and a role name.
  - The new user row is created `Active` immediately — no "pending invite" status, no token, no expiry.
  - **There is no mechanism to notify the new user of their credentials** — no invite email is sent anywhere in the codebase (grepped for any email-sending tied to user creation: none). The admin has to relay the temporary password out of band.
  - No forced-password-change-on-first-login flag exists on the `users` table or in the login flow — a temporary password set by an admin can remain in use indefinitely.
  - No email-domain matching, no self-service "request to join org X" flow, no organization invite code anywhere in the codebase.

This is the most **incomplete** (not insecure) part of the system — it works, but only through an admin manually relaying a password, with no record of that hand-off and no prompt to change it.

---

## G. Reproduced Problems

### Confirmed bugs / gaps (reproduced live or by direct code trace)

| # | Finding | Evidence |
|---|---|---|
| G1 | `GET /api/v1/auth/demo-users` is public, unauthenticated, and returns a real password (`Password123!`), a real org slug (`razzo-africa`), and 7 real seeded emails. No environment/production gate anywhere in how the route is registered. | Live `curl`, no auth header, 200 OK with full credentials, reproduced against the running dev server. |
| G2 | `GET /api/v1/auth/organizations/:slug/roles` is public and lets an unauthenticated caller distinguish "this org exists and has active users" (returns role names) from "it doesn't, or has none" (`[]`) — a slug/org enumeration oracle. | Live `curl` against `razzo-africa` (empty — no currently-active seeded users in this DB) vs. the freshly-created `audit-test-org-a` (returned `["Super Administrator"]`) vs. a nonexistent slug (empty). Both empty cases are indistinguishable from each other, but a populated org is clearly distinguishable from both. |
| G3 | No invite flow for adding staff to an existing org; temporary passwords are admin-chosen and relayed out of band, with no forced change on first use. | Code trace, `createUser()`. |
| G4 | Creating a property with a payload missing certain optional fields crashes with an unhandled `TypeError: Bind parameters must not contain undefined` → 500, instead of a clean validation error. | Reproduced live while building the IDOR test fixtures (`POST /properties` with an incomplete body → 500, stack trace captured). Minor robustness issue, not a security issue — every field involved was already scoped correctly once corrected. |
| G5 | Access-token verification (`requireAuth`) does not check JWT `issuer`/`audience` claims, only the refresh-token path does (`/auth/refresh` explicitly passes `issuer`/`audience` to `jwt.verify`; `requireAuth` does not). | Code comparison, `middleware/auth.js:14` vs `routes/auth.routes.js:148`. Low severity — the signing secret is still what prevents forgery — but an inconsistency worth closing. |

### Architectural weaknesses (not currently exploitable as far as reproduced, but structurally risky)

| # | Finding |
|---|---|
| G6 | Tenant isolation is enforced **per hand-written query**, not structurally. Every repository function that touches an org-scoped table must remember to thread `organizationId` through its `WHERE` clause. Sampled extensively (properties, tenants, units, leases, invoices, payments, vendors, maintenance, owners, documents, reports, automation triggers — roughly 60 query sites across every repository file) and **every single sampled site followed the correct pattern**: either an `organization_id = ?` clause directly, or a prior org-scoped `SELECT … FOR UPDATE` within the same transaction that validates the id before an unscoped follow-up write touches it. No actual gap was found. But there is no systemic guard rail (no ORM-level compound key, no middleware-level enforcement) — this depends entirely on every future function being written correctly by hand. |
| G7 | `resolveOrgScope`'s platform-admin branch trusts client-supplied `organizationId` with no additional check that the acting admin "should" be looking at that org. This is very likely intentional (cross-org access is the entire point of a platform-ops role), but it means the whole system's tenant boundary ultimately rests on `is_platform_admin` never being set incorrectly — worth a deliberate, written-down statement of that as a security invariant, since nothing enforces it beyond "no code path sets it to 1 except the seed script." |

### Security risks

- **G1 and G2 above are the real security risks** — both are unauthenticated information disclosure, live-proven, not theoretical. G1 in particular hands out working login credentials.
- No other IDOR/BOLA was found. Every cross-org attempt made during live testing — reading, updating, deleting another organization's property; reading or deleting another organization's tenant; listing resources while authenticated as the wrong org — was correctly rejected (404, data absent from lists) and the "victim" data was confirmed untouched afterward via the original org's own token.

### Unverified suspicions (flagging honestly rather than guessing)

- Whether `demo-users`/`organizations/:slug/roles` are meant to be stripped or gated in an actual production deployment (e.g. via `NODE_ENV`) and this was simply never wired up, versus being an active oversight nobody has hit yet — no code comment or config flag either way was found.
- Whether any other, not-yet-built route might someday forget `resolveOrgScope()` — G6 describes the structural risk, not a specific unfound instance.

---

## H. Tenant-Isolation Audit

**Can Organization A access Organization B's resources? Tested directly, not just reasoned about.**

Created two real organizations via the live signup endpoint (`audit-test-org-a` / `id 17`, `audit-test-org-b` / `id 18`), each with its own real Super Administrator and real JWT. Then, authenticated as Org B, attempted:

| Action | Target | Result |
|---|---|---|
| `GET /properties` (list) | — | `{"data":[],"total":0}` — Org A's property never appeared |
| `GET /properties/:id` | Org A's real property id | `404 Property not found` |
| `PUT /properties/:id` | Org A's real property id, attempted rename to "HACKED BY ORG B" | `404 Property not found` — no mutation occurred |
| `DELETE /properties/:id` | Org A's real property id | `404 Property not found` — not deleted |
| `GET /rentals/tenants` (list) | — | `{"data":[],"total":0}` — Org A's tenant never appeared |
| `DELETE /rentals/tenants/:id` | Org A's real tenant id | `404 Tenant not found` — not deleted |

Re-fetched Org A's property and tenant using **Org A's own token** afterward — both completely unchanged. This is a clean, reproducible pass. Test data (both organizations and everything under them, including audit log rows that blocked a first cleanup attempt via `ON DELETE RESTRICT`) was fully deleted afterward.

---

## I. Recommended Target Architecture

**Keep the existing shape — it's sound.** Do not introduce a membership table; it would solve a problem this system doesn't have yet (nobody needs one user logging into multiple organizations today), and the recommendation in section L below gets 90% of the benefit of an invite system without one.

```
Organization (unchanged)
   │ organization_id (direct FK, unchanged)
   ▼
User (unchanged, PLUS:)
   + invite_token           VARCHAR, nullable, unique
   + invite_expires_at      TIMESTAMP, nullable
   + must_change_password   BOOLEAN, default 0
   + status: add 'Invited' as a valid value alongside Active/Inactive
```

That's the entire schema delta. Everything else — the direct FK, the composite `(organization_id, email)` uniqueness, `resolveOrgScope()`, the repository-level scoping pattern — stays exactly as-is, because it was proven correct.

---

## J. Recommended Registration Flow

**Unchanged.** It already works correctly, is transactional, and self-service signup already correctly refuses to ever create a platform admin. No changes recommended here beyond fixing G4 (null-coalesce optional property fields before binding, so a missing optional field never crashes instead of just defaulting).

---

## K. Recommended Login Flow

**Also unchanged — Option B/C from the request's framing is already effectively what exists, and it's the right one given section F's finding that email is only unique per-organization.** A pure "email + password, backend figures out the org" flow (Option A) is not just a UX choice here — it would require either (a) making email globally unique (a real schema/data decision, see section O) or (b) introducing a membership table so one email can resolve to multiple org memberships and prompt a selection (Option D's territory). Neither is justified by anything found in this audit; nobody needs one login across multiple orgs today.

The one concrete recommendation: **close G1 and G2** (see section N) — the login *flow* is fine, but two of its supporting endpoints currently leak more than they should.

---

## L. Recommended Existing-Organization User Flow

Replace "admin types a password and tells the new hire verbally" with a real, lightweight invite:

1. Admin enters the new teammate's name, email, role in Settings (unchanged UI entry point).
2. Backend creates the user row with `status = 'Invited'`, no usable password yet, plus a random `invite_token` and a short expiry.
3. Backend sends (reusing the already-built SMTP integration from this same codebase — no new email infrastructure needed) an invite link containing the token.
4. New teammate visits the link, sets their own password, flips `status` to `Active`.
5. Login proceeds exactly as today — same `organizationSlug` + email + password — nothing about the login flow itself changes.

This directly answers "how does accounts@acme.com get an account" with an actual answer instead of "someone tells them a password over the phone," and it fits entirely inside the existing architecture — no membership table, no change to `resolveOrgScope`, no change to the JWT shape.

---

## M. Slug Recommendation

**Keep slugs exactly as they are: URL/login-disambiguation context only, never an authorization credential.** That's already how they're implemented — confirmed in section E, nothing reads a slug for an authorization decision anywhere in the codebase. The only two things worth deciding:

1. Should the two pre-auth slug/org-revealing endpoints require less than a bare, unauthenticated `GET`? (See G1/G2/N.)
2. Should the signup success screen clearly surface the final slug if it was collision-suffixed (e.g., someone asked for "acme-property" but got "acme-property-2")? Worth a UX check — confirm the frontend actually surfaces `organizationSlug` from the signup response to the user, since it's already returned by the API.

---

## N. Required Changes

**P0 — security/data isolation**
- Remove or gate `GET /api/v1/auth/demo-users` behind `NODE_ENV !== 'production'` at minimum; ideally delete it entirely and move demo credentials into documentation instead of a live endpoint. *File: `server/src/routes/auth.routes.js:175`.*
- Reduce what `GET /api/v1/auth/organizations/:slug/roles` discloses, or rate-limit/gate it — at minimum, stop it from being usable as an org-existence oracle (e.g., return a generic non-empty placeholder for both "exists with no active users" and "doesn't exist," or require it to be called from the context of an already-rendered login page with its own request validation). *File: `server/src/routes/auth.routes.js:181`.*

**P1 — broken authentication/login**
- None found. Login, refresh, logout, and session-restore all work correctly as tested.

**P2 — architecture consistency**
- Add `issuer`/`audience` verification to `requireAuth`'s `jwt.verify` call, matching what `/auth/refresh` already does. *File: `server/src/middleware/auth.js:14`.* Depends on: none, isolated one-line change.
- Null-coalesce optional fields in `createProperty`/`updateProperty` before binding, closing G4. *File: `server/src/repositories/property.repository.js:116-150`.* Depends on: none.

**P3 — UX improvements**
- Build the invite flow described in section L. *Files: new migration for `invite_token`/`invite_expires_at`/`must_change_password`; `server/src/repositories/settings.repository.js` (`createUser`); a new `POST /auth/accept-invite` route; a new frontend invite-acceptance page; reuse the existing `server/src/integrations/smtp.client.js` for sending the link.* Depends on: nothing blocking — can be built independently of the P0/P2 items.
- Confirm/add slug-collision visibility on the signup success screen. *File: likely `client/src/auth/SignupPage.tsx`.* Depends on: none.

---

## O. Migration/Compatibility Plan

- **Existing data is already consistent with this architecture** — every user already has a direct `organization_id`, every organization already has a unique slug (DB constraint already present and already enforced), no orphaned or null-reference rows were found in anything touched during this audit.
- The P0 fixes are route-deletions/gating, not schema changes — zero migration risk, zero backfill needed.
- The P3 invite-flow columns are all nullable additions (`invite_token`, `invite_expires_at`, `must_change_password` default `0`) — fully additive, no backfill required, existing `Active` users are unaffected (they simply never have an invite token, which is correct — they weren't invited through this new path).
- No globally-unique-email change is recommended (see section K), so no risk of the composite-to-global uniqueness migration that would otherwise require deduplicating any existing cross-org email collisions first.

---

## P. Implementation Plan

**Phase 1 (P0, do first, smallest possible diff):** gate or remove `demo-users`; reduce `organizations/:slug/roles` disclosure. Verification gate: re-run this audit's G1/G2 `curl` reproductions and confirm they no longer return credentials/distinguishing data to an unauthenticated caller.

**Phase 2 (P2, independent, low-risk):** add issuer/audience check to `requireAuth`; null-coalesce property fields. Verification gate: existing login/property-CRUD flows still pass a full manual smoke test; the G4 crash no longer reproduces with a minimal valid payload.

**Phase 3 (P3, invite flow):** migration → `createUser` changes → new accept-invite route → frontend page → SMTP wiring. Verification gate: full Journey B from the original request, live — an existing org's admin invites a new teammate, the teammate receives and uses the link, sets a password, and logs in through the completely unchanged `organizationSlug` + email + password flow, landing with the correct role's permissions.

No phase depends on schema changes to `organizations` or the core `users.organization_id` relationship — all three phases are additive and independently shippable.
