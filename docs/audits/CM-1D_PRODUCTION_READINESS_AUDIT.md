# CM-1D — Production Readiness & End-to-End Acceptance Audit

**Repository:** InduTrack KE
**Baseline:** `main` at `0285e78` (`feat: complete Company Manager frontend modules`)
**Audit status:** **CM-1D fixes applied and live re-verification passed; broader production acceptance remains ongoing**

## Executive result

The merged CM-1C implementation builds and its automated Company Manager checks are largely green. The first real-browser acceptance attempt exposed a release-blocking defect before any Company Manager workflow can be exercised:

`POST /api/auth/login` returns HTTP 500 with `Session store not set on request.`

`AuthController::login()` calls `$request->session()` and `Auth::guard('web')`, but the public API login route is not assigned the `web` middleware stack. Laravel feature tests pass because the test harness supplies session state; that does not prove the deployed HTTP route works.

## Evidence collected

| Area | Result | Evidence |
|---|---|---|
| Frontend unit/component tests | **PASS** | 6 files, 26 tests, 26 passed |
| Frontend production build | **PASS** | Vite build completed successfully |
| Frontend lint | **PASS WITH WARNINGS** | Completes with existing unused-variable and Fast Refresh warnings |
| Company Manager backend tests | **PASS WITH SKIPS** | 45 tests, 41 passed, 4 skipped, 268 assertions |
| Authentication + 2FA feature tests | **PASS** | 14 tests, 14 passed, 64 assertions |
| Local migration and seed | **PASS** | Fresh MySQL database migrated and seeded successfully |
| Browser landing page | **PASS** | Login page renders at `http://127.0.0.1:5173/` |
| Browser company-manager login | **BLOCKED** | Live request returns HTTP 500: `Session store not set on request.` |
| Invitation email delivery | **NOT RUN** | Blocked by authentication failure; local mail driver is `log` |
| Existing-account / 2FA browser flow | **NOT RUN** | Blocked by authentication failure |
| Report calculations against known records | **NOT RUN** | Blocked by authentication failure |
| Two-company tenant isolation | **NOT RUN** | Automated coverage exists, but live acceptance is blocked |
| Responsive/mobile browser pass | **NOT RUN** | Requires authenticated Company Manager pages |
| Industry Supervisor regression | **NOT RUN** | Requires authenticated portal workflow |
| Production configuration | **NOT READY** | Local `.env` uses debug mode, localhost URLs, database queue/cache, and log mail; no production deployment configuration was validated |

## Live browser mutation pass

After an authenticated Company Manager session was supplied, the following live actions were performed against clearly labeled local test data:

- Created `CM-1D Browser Test Engineering`; verified the new slot appeared as Open with capacity `0/1`.
- Closed that test slot; verified the UI changed it to Closed and removed the close action.
- Issued an invitation to `cm1d.browser.test@example.test`; verified the success message and generated mail content in the local log transport.
- Opened the generated acceptance link, submitted the password setup form, and verified `Invitation accepted`.
- Signed in as the newly created supervisor; verified the Industry Portal dashboard and company context.
- Attempted `/company-manager` as the company-supervisor account; verified redirect to the Industry Portal rather than Company Manager.
- Reassigned John Mwangi Doe from Jane Smith to the new test supervisor; verified the success message and the persisted assignment-history entry with reason.
- Inspected a Draft applicant; verified that no decision actions are offered for an ineligible status.

These actions establish a successful core happy path, but they are not a production-readiness pass by themselves. The created local test supervisor and closed test opportunity remain in the local seeded database.

## Release-blocking finding

### CM-1D-P0 — API login has no usable session middleware

The frontend uses cookie-based Sanctum authentication (`withCredentials: true`) and calls `/api/auth/login`. The controller invalidates/regenerates the session and stores the pending 2FA challenge in the session. The route is currently declared in `routes/api.php` under throttling only, without an explicit `web` middleware stack.

Observed live response:

```text
HTTP 500
Session store not set on request.
```

This prevents all authenticated browser workflows, including Company Manager dashboards, invitation issuance, invitation acceptance verification, reports, and supervisor-portal regression testing.

The remediation must make the session contract explicit and then add a real HTTP/browser regression test. It must also verify that CSRF cookies, session cookies, 2FA challenge state, logout, and Sanctum authentication work across the configured frontend/API origins.

## Additional live findings

### CM-1D-P1 — Supervisor route is not protected by a role guard

While authenticated as a Company Manager, navigating directly to `/supervisor` rendered the Academic Supervisor portal shell. `frontend/src/App.jsx` mounts `SupervisorLayout` without `RoleRouteGuard`, unlike the Company Manager route group. The backend APIs may still reject unauthorized data requests, but exposing the wrong portal shell is a client-side authorization and regression defect. Add an allowed-role guard and a browser regression test.

### CM-1D-P1 — Invitation history remains unavailable after a successful invitation

The invitation was issued successfully and the mail log contained a valid acceptance link, but the live Supervisor page continued to display `No supervisor invitations have been issued` and the note that pending history and in-portal acceptance are not exposed. This contradicts the intended CM-1C supervisor-management acceptance criteria. Verify the deployed API routes/resources and connect the page to the invitation-history endpoint before calling B4/CM-1C complete.

## Remediation verification

Both findings were fixed and rechecked live:

- `/supervisor` is now wrapped in `RoleRouteGuard` for academic, institution, company-supervisor, and super-admin roles. A Company Manager navigating there is redirected to `/company-manager`.
- Invitation issuance now refreshes invitation history immediately, and the stale “not exposed” note was replaced with the actual acceptance behavior. The accepted CM-1D test invitation appeared in the live history table after reload.
- Frontend focused tests: **12 passed**.
- Frontend full suite: **27 passed**.
- Frontend production build: **passed**.

The earlier release-blocking login/session finding and the remaining unexecuted production checks in this report still require separate remediation or evidence before a final production-readiness PASS.

## Environment and migration observations

- A local `indutrack_ke` MySQL database did not exist initially; it was created for this audit and seeded with the repository's documented sample data.
- All current migrations completed successfully on the local MySQL instance.
- The local environment uses `MAIL_MAILER=log`; this is suitable for inspecting generated messages locally but is not evidence of SMTP/Resend delivery.
- The frontend hard-codes `http://localhost:8000/api`, while the browser audit was opened at `http://127.0.0.1:5173`. Production should use an environment-provided API origin and a deliberate same-site/cookie/CORS configuration.
- `start-all.bat` had a pre-existing uncommitted user change; it was not modified by this audit.

## Required next actions

1. Fix the login/session middleware contract and add a browser-level login regression.
2. Re-run authenticated browser acceptance for every Company Manager workflow: dashboard, profile, slots, applicants, placements, supervisors/invitations, assignments, and reports.
3. Exercise invitation email generation through the configured test mail transport and complete acceptance with a real test account; cover existing-account and 2FA paths.
4. Seed known records for two companies and verify both API and browser tenant isolation, including manipulated company/slot/application identifiers.
5. Verify report totals against independently calculated fixtures and test combined filters.
6. Run desktop and mobile viewport passes, then repeat the existing Industry Supervisor portal regression.
7. Validate production settings, migration rollback/forward readiness, queue worker, scheduler, storage link, CORS, cookie domains, mail delivery, and non-debug error responses.

## Verdict

**BLOCKED.** CM-1C automated checks are encouraging, but CM-1D cannot pass until live authentication is repaired and the authenticated workflows are exercised in a realistic browser environment.
