# RazzoProperty Auth/Onboarding UX Redesign Report

Starting point: `ESTATEFLOW_AUTH_TENANCY_AUDIT.md` (same session), which found the tenant-isolation architecture sound but the login/registration UX too technical, and no invite system. This redesign closes both gaps while preserving everything the audit found correct.

**Update:** sections N and O below describe the state at the end of the initial implementation pass. A follow-up closure pass completed the automated regression suite and the browser walkthrough that were open at that point, and also found and fixed two real defects (missing access-token issuer/audience validation, and an incompletely-fixed property-creation crash). See `ESTATEFLOW_AUTH_UX_FINAL_ACCEPTANCE.md` for the complete, current results — it supersedes the "Not completed" note in section N and the first two items in section O.

## Architecture decision (resolved before any code was written)

**Architecture A — kept `User.organization_id` exactly as-is, made login smarter — was sufficient.** No migration to a global `Account` + `OrganizationMembership` model was needed or performed, and `ESTATEFLOW_AUTH_IDENTITY_ARCHITECTURE_DECISION.md` was not produced, per the request's own instruction to skip it when the existing architecture can deliver the UX safely.

Why this holds: the only way email-first login could *require* Architecture B is if there were no secure way to resolve which account an email+password pair belongs to without a unified identity layer. There is one — a user can cryptographically prove ownership of a specific `(organization, email)` account by successfully verifying a password against it, and nothing about that account (its organization, its role) is ever disclosed until that proof succeeds. Nothing in the current product exercises true shared-identity-across-orgs (one password, one profile, used interchangeably across multiple workspaces) — "same person, second business" was already supported at the schema level before this work (composite `(organization_id, email)` key, not a global one) and still is. Architecture B would have meant touching every repository function built around `organization_id` for a capability nothing currently needs.

## A. Previous Experience

- **Login**: a 3-step flow — type an organization workspace slug, wait for a public endpoint (`GET /auth/organizations/:slug/roles`) to list which roles exist for that slug, pick one, *then* enter email and password.
- **Registration**: one long form — organization name, an optional, user-visible "Workspace URL" slug field, full name, email, password — submitted in a single step.
- **Staff onboarding**: an admin typed a temporary password into a form themselves and had to relay it to the new teammate out of band. No invite email, no invite token, no forced password change.
- **Password recovery**: did not exist at all.

## B. New Experience

- **Login**: email + password, nothing else. If that email+password pair matches exactly one account (the overwhelming common case), the user lands in the app immediately. If it legitimately matches more than one organization (same email, same password reused across two workspaces), a "Choose a workspace" screen appears — but only after the password has already been verified against each listed account.
- **Registration**: two short steps — account details (name, email, password+confirm), then just the business/workspace name. No slug field anywhere; the slug is generated and used internally exactly as before.
- **First dashboard visit**: a dismissible onboarding checklist (add a property, add units, invite your team, add tenants) appears only while genuinely incomplete, linking straight into the existing Properties/Units/Settings/Tenants pages — no new wizard.
- **Staff onboarding**: an admin fills in name, email, and role under Settings → Team; the system emails (or, if email isn't configured yet, hands back a copyable link) a secure, single-use invite. The teammate opens it, sees which workspace they're joining, sets their own password, and is signed in immediately.
- **Password recovery**: "Forgot password?" asks only for an email, always responds the same way regardless of outcome, and — if the email is attached to one or more accounts — emails a distinct, account-specific reset link per organization.

## C. Identity Resolution (email-first login, exact mechanics)

```
POST /auth/login  { email, password }
```

1. Look up every `Active`, non-platform-admin user row with this email, across every organization.
2. If none exist, run one `bcrypt.compare` against a fixed, precomputed decoy hash anyway — keeps this response exactly as slow as a genuine wrong-password rejection, so response timing can't reveal whether the email exists at all.
3. Otherwise, `bcrypt.compare` the submitted password against **every** candidate, never stopping early — this keeps response time dependent only on how many accounts share the email (a far less sensitive signal), not on which one (if any) matched.
4. Zero matches → the same generic `"Invalid email or password."` as step 2.
5. Exactly one match → issue the real access token + refresh cookie immediately.
6. More than one match → the password has now been cryptographically proven against each of those specific accounts, so it's safe to name them. A short-lived (5 minute), single-purpose JWT (`purpose: 'workspace-selection'`, carrying only the matched user ids — rejected by every other endpoint, including the normal session-auth middleware) is returned alongside the organization names and roles.

```
POST /auth/select-workspace  { selectionToken, organizationId }
```

Verifies the selection token, then re-derives the user id **from the token's own embedded candidate list** — the requested `organizationId` is only ever honored if it belongs to an account that specific token already proved the password for. A tampered `organizationId` pointing at an unrelated organization is rejected, even with a structurally valid token (verified live — see section N).

Platform-admin login (`/auth/platform-login`) was deliberately **not** merged into this flow — a separate, stated recommendation, not a silent change: folding a small internal ops-staff identity space into the same disambiguation flow as customer email-first login would add a believable "platform admin shows up in a customer's workspace picker" edge case for no UX benefit, since platform admins already know to use a distinct URL.

## D. Duplicate Email Handling

- **Same email, same password, two organizations**: triggers the workspace picker (step 6 above) — the only case where disambiguation UI is shown.
- **Same email, different passwords per organization**: no ambiguity at all. Step 3's per-candidate loop means a given password can only ever match the one account it actually belongs to, so login completes directly into the correct organization — the wrong-password case for the other organization(s) sharing that email is simply never reached.
- **New signup reusing an email already active elsewhere**: allowed, unchanged from before this work (the composite key was already per-organization) — a person spinning up a second business with the same email is a legitimate case, not blocked.
- **Password reset with the same email across organizations**: no UI disambiguation at all — the backend generates one reset token per matching account and lists every affected organization, each with its own distinct link, in a single email. The email itself (not a picker) is what resolves the ambiguity, since there's no password yet to prove anything with at that stage.

All of the above were reproduced live against a real running server with throwaway test organizations — see section N.

## E. Registration

Unchanged on the backend — `createOrganizationWithOwner` was already atomic (one transaction: organization + owner user + every default — chart of accounts, notification templates, system settings, seeded roles — or a full rollback), already generated a collision-safe slug server-side, and already hardcoded `is_platform_admin = 0` for every self-service signup. Only the frontend changed shape (two steps, no slug field).

## F. Login

See section C. `/auth/me` (session restore) and `/auth/refresh` (silent token renewal via the httpOnly cookie) are both unchanged — they were already correct per the audit, re-deriving the user and organization fresh from the database on every call rather than trusting anything cached client-side.

## G. Invitations

New shared token mechanism (`auth_tokens` table — `purpose: 'invite' | 'password_reset'`, storing only a SHA-256 hash of a 256-bit random token, never the raw value, with an expiry and a `consumed_at` marking single-use). An admin's invite (`POST /settings/users/invite`) creates the teammate's user row immediately in a not-yet-usable `status: 'Invited'` state (an unguessable placeholder password hash, never meant to be typed), generates the token, and emails a link via the already-existing SMTP integration. `GET /auth/invites/:token` (public — possessing the token *is* the authorization, same trust model as any reset link) returns the organization name/role for display; `POST /auth/invites/:token/accept` sets the real password, flips status to `Active`, consumes the token, and signs the user in immediately.

## H. Password Recovery

See section D. One token per matching account, one combined email, each link independently single-use and expiring in 1 hour. `POST /auth/forgot-password` always returns the identical message regardless of whether the email exists, how many organizations it's attached to, or what they're called — confirmed identical for both a real and a nonexistent email in live testing.

## I. Slugs

Unchanged in what they *mean* — purely an internal, auto-generated, collision-safe organization identifier, never trusted for authorization (confirmed again in this round: nothing in the new login/invite/reset code paths reads a slug for anything beyond the retired role-picker lookup, which no longer exists). They remain available for future use (e.g. workspace-scoped URLs) without any further change needed.

## J. Security — why simplifying the UX didn't weaken isolation

- `resolveOrgScope()` (the audit's identified single trust boundary) was not touched at all.
- Two previously-public, unauthenticated endpoints that disclosed real credentials and organization existence (`GET /auth/demo-users`, `GET /auth/organizations/:slug/roles`) were deleted outright, not merely gated — they were the slug-first flow's own support endpoints and became entirely unnecessary once it was removed.
- The new workspace-selection token is narrowly scoped (a distinct `purpose` claim, 5-minute expiry, embeds only pre-verified candidate ids) and was proven live to be rejected by the normal session-auth middleware and to reject a tampered `organizationId` outside its own candidate set.
- Every new endpoint that creates a usable credential (invite acceptance, password reset) enforces single-use via a `consumed_at` column, verified live by attempting reuse and confirming rejection.
- Every new auth endpoint is mounted under the existing `/api/v1/auth` prefix specifically to inherit the existing rate limiter (100 req/15 min) with zero new configuration, per the request's own instruction to reuse existing infrastructure rather than invent new limits.

## K. Database Changes

- Migration `036_auth_tokens.sql`: new `auth_tokens` table (`user_id`, `purpose` enum, `token_hash`, `expires_at`, `consumed_at`). No change to `users.status`'s type — it was already a free-form `varchar(30)`, so adding the `'Invited'` value needed no schema change at all, just a new string value used consistently by the invite code path.
- New `env.clientAppUrl` config value (falls back sensibly to the existing CORS origin list) — used to build the links sent in invite/reset emails.
- No change to any existing table's columns, indexes, or foreign keys. No backfill required — every existing user row is already `status: 'Active'` or equivalent and unaffected by the new `'Invited'` value existing as a possibility.

## L. Frontend Changes

- Rewritten: `LoginPage.tsx` (email+password + workspace-picker sub-state, no slug field), `SignupPage.tsx` (2-step, no slug field).
- New: `InviteAcceptPage.tsx`, `ForgotPasswordPage.tsx`, `ResetPasswordPage.tsx`, `OnboardingChecklist.tsx`.
- Updated: `auth.api.ts` (new endpoint contracts), `useAuthSession.ts` (workspace-selection state, `acceptInvite`/`resetPassword`/`forgotPassword`), `App.tsx` (new routes: `/invite/:token`, `/forgot-password`, `/reset-password/:token`), `SettingsPage.tsx` + `moduleForms.ts` (the "Add user" form became "Invite team member," temporary-password field removed), `settings.api.ts` (`createUser` → `inviteUser`), `DashboardPage.tsx` (renders the new checklist), `dashboard.ts` (new `onboarding` field on the summary type).
- New CSS: `.onboarding-checklist*` rules in `App.css`, matching existing panel/card conventions rather than introducing a new design language.

## M. Backend Changes

- New: `server/src/repositories/authToken.repository.js` (shared create/validate/consume for both invite and reset tokens).
- Rewritten: `server/src/routes/auth.routes.js` — email-first `/login`, new `/select-workspace`, new `/invites/:token` (+`/accept`), new `/forgot-password` + `/reset-password/:token`; removed `/demo-users` and `/organizations/:slug/roles` entirely.
- Updated: `server/src/repositories/user.repository.js` (new `findUsersByEmail`, `setUserPassword`), `server/src/repositories/settings.repository.js` (`createUser` → `inviteUser`, wired to SMTP + the new token repository), `server/src/routes/settings.routes.js` (`/users` → `/users/invite`), `server/src/repositories/dashboard.repository.js` (new lightweight `onboarding` counts added to the existing parallel query batch, not a new endpoint), `server/src/config/env.js` (`clientAppUrl`).

## N. Tests

**Live, reproduced against a real running server with throwaway organizations created via the real signup endpoint and fully cleaned up afterward** (same discipline as every other feature built this session) — not simulated:

| Journey | Result |
|---|---|
| Signup → organization + owner + session, atomic | Pass — two separate throwaway orgs created cleanly, each landing with full Super Administrator permissions |
| Return login, single-account email | Pass |
| Wrong password | Pass — generic `401`, identical message to unknown-email case |
| Unknown email | Pass — identical message, and a decoy `bcrypt.compare` still runs (timing-safe) |
| Duplicate email, same password, 2 orgs | Pass — `requiresWorkspaceSelection: true`, correct org names returned only after verification |
| Duplicate email, different password per org | Pass — logs in directly to the correct org, no picker shown |
| `/select-workspace` with a legitimate organizationId | Pass — correct access token issued |
| `/select-workspace` with a **tampered** organizationId (valid token, wrong org) | Pass — rejected |
| `/select-workspace` with a garbage token | Pass — rejected |
| Selection token reused as a normal Bearer session token | Pass — rejected by `requireAuth` |
| Invite → validate → accept → real password set → login works | Pass, full chain |
| Invite token reused after acceptance | Pass — rejected (single-use enforced) |
| Forgot-password, nonexistent email | Pass — generic message |
| Forgot-password, real email | Pass — generic message (identical to above), real token generated internally |
| Forgot-password across 2 orgs sharing one email | Pass — exactly one token per matching organization |
| Reset-password completion (old password dead, new password works) | Pass |
| Reset token reused after completion | Pass — rejected |
| Cross-org isolation (property + tenant, direct API IDOR attempts) | Pass — re-confirmed unaffected by this round's changes (already proven in the prior audit) |
| `node --check` on every touched backend file | Pass |
| `npx tsc --noEmit`, `npx eslint src/`, `npx vite build` | Pass |

**Not completed — flagged honestly rather than skipped silently**: a full in-browser UX walkthrough (the 10 steps requested) could not be run. Playwright's Chromium binary download repeatedly failed to complete in this environment within the available time (two separate background attempts were killed after hitting their time limits — this is an environment/network constraint, not a code issue). In its place: every page was verified to compile cleanly under TypeScript (catching prop-contract mismatches between parent and child components) and ESLint (catching React hooks violations and undefined references), and a full production build succeeded. This is real but partial confidence — it proves the code is internally consistent, not that it renders and behaves correctly on screen. A manual click-through, or a retry of the automated walkthrough once Playwright's browser can download successfully, is the one piece of verification still outstanding.

## O. Remaining Issues

- **No automated test-suite additions** to `server/test/api.test.js` — all verification this round was live, ad-hoc `curl`/`node -e` scripts against a real server, not committed as permanent regression tests. The existing `login()` test helper in that file still uses the old `organizationSlug` signature and needs updating before the existing suite would even run again.
- **No in-browser UX walkthrough completed** (see section N) — the single largest open item.
- **`forgot-password`'s email, when the same address spans organizations with different SMTP configurations, sends via only the first matching organization's SMTP credentials** — a known, deliberate simplification (there's no platform-level mailer to fall back to), not a bug, but worth knowing about.
- **No SMTP is actually configured for any throwaway organization used in testing** — every invite/reset email send was exercised via its graceful "credentials not configured, return the link directly" path, never a real outbound email delivery. The code path for an organization that *does* have SMTP configured reuses the already-built, already-tested `smtp.client.js` from earlier this session, but wasn't re-proven end-to-end with real delivery in this round specifically.
