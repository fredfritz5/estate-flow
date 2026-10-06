# RazzoProperty Auth/Onboarding UX — Final Acceptance

This closes out the verification gaps left open by `ESTATEFLOW_AUTH_UX_REDESIGN_REPORT.md`: automated regression coverage for the redesigned authentication system, and a real in-browser walkthrough. No further redesign work was done in this pass — this is evidence, regression protection, and closure.

## A. Baseline

- Branch: `master`. Starting HEAD: `6b95db20348126fc590f0f5bdee96db4e8f6f9fe`.
- Working tree at the start of this pass already carried the full auth redesign as uncommitted changes (not yet committed by the user), plus unrelated pre-existing uncommitted work from earlier in the session (`client/README.md`, `server/README.md`, `docs/Razzo_RealEstate_Development_Documentation_v1.md`, `rental.repository.js`, `workflow.routes.js` — a prior rebrand/metered-billing pass, untouched in this closure phase) and a paused, unrelated RazzoPay integration thread (`migrations/035_razzopay_payment_intents.sql`, `razzopay.client.js` — also untouched here).
- Nothing was discarded. No destructive git operations were run.

## B. Automated Coverage Added

All added to `server/test/api.test.js` (the existing integration suite — no separate test framework introduced), reusing its existing `login()`/`signup()` pattern against a real migrated-and-seeded MySQL database with throwaway orgs/users cleaned up after each run:

1. Registration: correct org/role/session, no client-supplied slug required.
2. Direct login when an email belongs to exactly one account.
3. Unknown email vs. wrong password: identical generic response, malformed requests rejected.
4. Duplicate email + same password: workspace selection required, orgs revealed only post-verification, both selections resolve correctly.
5. Duplicate email + different passwords: resolves directly, no picker.
6. Workspace-selection token security: tampered organizationId, garbage token, malformed organizationId, reuse as a normal access token, valid selection still succeeds.
7. Invitation lifecycle: create → fetch details → accept → correct org/role → single-use enforced → new credentials work.
8. Invitation organization cannot be overridden via request payload (`organizationId` in the body is ignored; always resolves to the inviter's real org).
9. Unauthorized roles cannot invite staff (403 for a Sales Agent).
10. Expired and tampered invitation tokens rejected safely (404, no information disclosure).
11. Password-reset request: identical generic response for known and unknown email.
12. Password-reset completion: old password dead, new password works, reuse rejected.
13. Password-reset tokens are account-specific: resetting one organization's account sharing an email leaves the other organization's password untouched.
14. Session restoration (`/auth/refresh`) and logout.
15. Removed legacy endpoints (`/auth/demo-users`, `/auth/organizations/:slug/roles`) return 404, not data.
16. Access tokens reject the wrong issuer, wrong audience, or missing claims (regression test for the fix in section E below).
17. Minimal property creation: missing required fields now return a clean 400, and a fully-valid minimal payload succeeds without crashing (regression test for the fix in section G).

The pre-existing `login()` helper was updated from the old `(email, organizationSlug)` signature to the new email-first `(email, password)` signature, and the one pre-existing test that depended on slug-based login (`isolates data between organizations and blocks cross-org login`) was rewritten to use email-first login while keeping its original tenant-isolation assertions intact.

## C. Automated Test Results

**36 of 37 tests pass.** The one failure, `records invoice payments and recalculates invoice status`, is pre-existing and unrelated to authentication: it hardcodes an invoice due date of `2026-08-05`, and the system clock advanced past that date (to 2026-10-05) during this session, so the invoice is now correctly computed as `Overdue` instead of the test's hardcoded expectation of `Unpaid`. This is a test-fixture/clock-drift issue in a module this work never touched (invoice/payment lifecycle), not a defect in the auth redesign or a regression introduced here. It was reproduced consistently and its cause confirmed by inspecting the actual assertion failure (`expected: 'Unpaid', actual: 'Overdue'`) after ruling out an initial red herring (leftover rows from repeatedly running the suite myself during this verification, which were cleaned up and are not the root cause of this specific failure).

All 17 new auth-specific tests pass. All pre-existing tests except the one above pass.

## D. Browser Verification

**A full real-browser walkthrough was completed**, not skipped. The environment had no working Playwright browser binary from earlier attempts, but a usable path was found without downloading anything new: Windows already had system Chrome and Edge installed, and a previous (partially-failed) Playwright install had still left a fully-downloaded Chromium binary cached at `~/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe`. `playwright-core` (the driver only, no browser download) was installed from the local pnpm store, pointed at that cached `chrome.exe` via `executablePath`, and removed again afterward (`git diff --stat` on `package.json`/`pnpm-lock.yaml` confirms zero lasting change).

Verified live, headless, against the real running dev servers, with zero console or page errors recorded throughout:

| Step | Result |
|---|---|
| Login page has no slug field | Pass |
| Signup step 1 → step 2, no slug field at either step | Pass |
| Workspace creation → dashboard entry | Pass |
| Onboarding checklist renders with all 4 items on a fresh org | Pass |
| Logout → redirected to `/welcome` | Pass |
| Return login, email + password only | Pass |
| Wrong password shows a generic inline error, button shows a disabled "Signing in…" state (no double-submit possible) | Pass |
| Forgot-password form → generic confirmation screen | Pass |
| Invalid/garbage reset-password token → clean "choose a new password" form shell, not a crash | Pass |
| Direct navigation to a protected route while logged out → redirected to `/welcome` | Pass |
| Invalid/garbage invite token → clean "invitation not found" screen, not a crash | Pass |
| Mobile viewport (390×844) on the login page: no horizontal scroll, form stacks cleanly | Pass |
| Admin invites a staff member via Settings → UI | Pass |
| Invite link (surfaced to the authenticated admin in a toast, since dev SMTP isn't configured — the documented, correct fallback) opened in-browser | Pass |
| Invite-accept page correctly shows the real organization name and role before any password is set | Pass |
| New staff member sets a password, lands in the dashboard under the correct identity | Pass |
| Staff member logs out, logs back in with email + password only | Pass |
| Staff member (Property Manager role) correctly does not see the Settings nav link | Pass |

Not exercised in-browser: the lease-creation flow (unrelated to auth, out of scope for this pass) and real SMTP delivery (see section F).

## E. Security Verification

- **Tenant isolation**: re-confirmed via the rewritten cross-org test — a second organization's properties are invisible to the first and vice versa, a platform admin without an org filter sees both. Unchanged from the prior audit; this redesign never touched `resolveOrgScope`.
- **Enumeration**: unknown email and wrong password return the byte-identical message; a decoy `bcrypt.compare` runs even when zero candidates exist, keeping response timing uniform. Verified via both automated tests and live API calls.
- **Workspace selection**: the selection token is rejected when the requested organization isn't among its pre-verified candidates, when the token itself is garbage, and when it's presented as a normal Bearer access token. Org names are never disclosed before the password has already been proven against each account.
- **Invitations**: organization is always taken from the authenticated inviter's own session, never from the request body (tested explicitly with a forged `organizationId: 999999` in the payload — the invite still lands in the inviter's real org). Tokens are single-use (`consumed_at`), hashed at rest (SHA-256, never the raw value), and purpose-scoped.
- **Reset tokens**: same hashing/single-use/purpose-scoping as invites, and additionally confirmed account-specific: resetting one organization's account sharing an email with another organization does not affect the other account's password.
- **Access tokens — a real gap found and fixed**: `requireAuth` (`server/src/middleware/auth.js`) was verifying the JWT signature and expiry but **not** its issuer or audience, even though every token this app issues carries both claims (`issuer: 'razzoproperty-api'`, `audience: 'razzoproperty-web'`) and the refresh-token verification path already checked both. This had been identified as a P2 recommendation in the original tenancy audit ("add issuer/audience check to requireAuth") but was not actually carried out during the UX redesign — confirmed by reading the code directly rather than assuming the audit's recommendation had been applied. Fixed by adding `{ algorithms: ['HS256'], issuer: 'razzoproperty-api', audience: 'razzoproperty-web' }` to the `jwt.verify` call, with matching `algorithms` pinning added to the refresh-token and workspace-selection-token verification calls for consistency. A real access token issued by this app continues to work exactly as before (confirmed live); a token missing the right issuer, audience, or either claim entirely is now correctly rejected (confirmed live and via a new automated test).
- **Removed endpoints**: `GET /auth/demo-users` and `GET /auth/organizations/:slug/roles` both return 404 — confirmed they no longer exist at all, not merely gated.

## F. SMTP Readiness

The email integration boundary (`server/src/integrations/smtp.client.js`) is correctly abstracted and was not changed in this pass:

- Both invite delivery and password-reset delivery go through the same `sendEmail()` function, which never throws — a missing or incomplete SMTP configuration returns `{status: 'Failed', error: '...'}` gracefully.
- No raw token or reset/invite link is ever logged. On a real SMTP transport failure, only the transport error message is logged (`console.error('SMTP email send failed:', error.message)`) — never the email body or the link it contained.
- The only place an unsent invite link is ever disclosed is back to the **authenticated admin who created it**, in the API response body and the Settings UI's confirmation toast — this is correct and intentional (verified live: the toast read "Invite created for ... but no email could be sent ... Share this link with them directly: ..."), not a production leak. The password-reset endpoint has no equivalent fallback and never discloses anything, by design — it is a public, unauthenticated endpoint, so leaking the link there would let anyone reset anyone's password.
- **What production needs**: a real SMTP provider's credentials (host, port, user, password, from-address) stored per-organization via Settings → Integrations → Email, exactly as the existing integration pattern already supports for every other provider in this app. No code change is required to go live with email delivery — only configuration.

## G. Property Regression (G4 from the original audit)

**Found not actually fixed, and fixed now.** The audit's G4 finding was that creating a property with certain fields missing crashed with an unhandled `TypeError: Bind parameters must not contain undefined` instead of a clean validation error. Checking the current code directly (rather than trusting the audit's note that this had been addressed) showed only some optional fields (`beds`, `baths`, `units`, `documents`, `image`, `notes`, `internetReady`, `sewerType`, `utilityChargeTypes`) had been null-coalesced in `createProperty`/`updateProperty` — `title`, `location`, `owner`, and `price` had not, and reproducing it live confirmed the crash still happened with a minimal payload (`category` + `status` only, the route's actual validation requirement at the time).

Investigating further: `title`, `location`, `owner_name`, and `price_label` are all genuinely `NOT NULL` columns in the database schema — they are not optional data, just previously-unvalidated at the route level. The correct fix was not to null-coalesce them into silently-blank values (which would have traded one ungraceful failure for another, `ER_BAD_NULL_ERROR`, confirmed by testing that exact scenario), but to add them to the route's existing `validateBody({ required: [...] })` list, matching what the schema already requires. This was done for both `POST /properties` and `PUT /properties/:id`, with the null-coalescing kept as defense-in-depth. The frontend's property form already marks these same fields as required, so no real user-facing workflow could have hit this crash through normal use — it was only reachable via a direct, incomplete API call.

Verified live: a payload missing `title`/`location`/`owner`/`price` now returns a clean `400` naming each missing field; a fully-valid minimal payload (no `beds`/`baths`/image/notes/etc.) succeeds with a `201` and sensible defaults. A regression test (`creates a minimal property when optional fields are absent, without crashing`) now covers both cases permanently.

## H. Build Verification

- Backend: `node --check` passes on every file touched in this phase (`auth.routes.js`, `properties.routes.js`, `middleware/auth.js`, `property.repository.js`, `test/api.test.js`, plus every file touched in the original redesign phase).
- Backend tests: 36/37 pass (see section C).
- Frontend: `npx tsc --noEmit` — clean. `npx eslint src/` — clean. `npx vite build` — succeeds (one pre-existing chunk-size-warning, unrelated to this work and present before it).

## I. Remaining Blockers

**P0 — deployment blocker:** none found.

**P1 — should fix before release:**
- No SMTP provider is configured for any environment yet (expected at this stage — see section F for exactly what's needed).
- The pre-existing `records invoice payments and recalculates invoice status` test needs its hardcoded 2026-08 dates refreshed (or made relative to "now") so it stops failing as the system clock continues to advance. Unrelated to auth; flagged here only because it's the one red test in the suite and someone should know why.

**P2 — acceptable follow-up:**
- `server/src/repositories/settings.repository.js`'s `inviteUser` accepts any `roleName` string from the inviting admin with no check that it matches one of the organization's actual defined roles, and the app has no concept of "which roles a given role is allowed to assign" (it's a single flat `role:manage` permission gate). This is pre-existing behavior from before the redesign (confirmed via `git diff` — the old `createUser` function it replaced did the exact same thing), not a regression, and is consistent with the rest of the app's permission model. Worth tightening eventually, not urgent.
- `createOrganizationWithOwner` still accepts an optional client-supplied `organizationSlug` as a *hint* for slug generation (the server still owns uniqueness and dedupes it); the current frontend never sends this field. Not a security issue since slugs carry no authorization meaning anywhere in this system, but if literal server-side-only generation is wanted, that field should be dropped from the signup payload type entirely.
- `.env.example`'s `CLIENT_APP_URL` defaults to `http://127.0.0.1:5173`, but this dev environment's Vite server only answered on `localhost:5173` (not the literal `127.0.0.1` address) — harmless in production where this would be a real domain, but worth using `localhost` in local dev defaults to avoid confusion.

## J. Production Readiness Verdict

**READY FOR DEPLOYMENT REVIEW.**

Every security-critical path (login, workspace selection, invites, password reset, token validation, tenant isolation) has now been proven twice over — once via direct API-level testing in the original redesign phase, and again here via a dedicated automated regression suite plus a genuine, zero-console-error, end-to-end browser walkthrough including the full invite-acceptance lifecycle. The one real gap this pass found (missing issuer/audience validation on access tokens) has been fixed and is now regression-tested. The one other real gap (the G4 property-creation crash) has been fixed and is now regression-tested. No new features were added and no further redesign was performed.

This verdict means the implementation is ready for a human to review before deployment — it is not itself an approval to deploy. No deployment, push, production migration, or production configuration change was made in this pass.
