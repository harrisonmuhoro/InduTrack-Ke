# CM-1E — Authentication & Production Readiness Remediation

**Branch:** `codex/cm-1e-authentication`
**Baseline:** merged `main` at `e231dcd`
**Status:** **Authentication remediation implemented and locally verified**

## Remediation

Session-dependent public API routes now explicitly use Laravel's `web` middleware contract:

- `/api/auth/register`
- `/api/auth/login`
- `/api/auth/2fa/setup`
- `/api/auth/2fa/verify`
- `/api/auth/supervisor-invitations/accept`

The invitation-acceptance page now obtains `/sanctum/csrf-cookie` before posting the password setup request, matching the login and registration flows.

The frontend authentication provider now avoids probing the protected `/profile`
endpoint on public-page loads. It only restores a session after this browser
has completed login, preventing expected unauthenticated 401 responses from
polluting the browser console.

This makes the session and CSRF requirements explicit rather than relying only on conditional `statefulApi` behavior.

## Verification evidence

- HTTP request without a CSRF contract: `419 CSRF token mismatch` (expected rejection, no session-store 500).
- HTTP CSRF-cookie exchange followed by login: `200`, authenticated Company Manager response, persisted web session.
- Browser login with `hr@safaricom.co.ke`: succeeded and returned to the authenticated Company Manager portal.
- Authentication middleware contract tests: **7 passed, 47 assertions**.
- Full Laravel suite: **190 tests, 186 passed, 4 skipped, 734 assertions**.
- MySQL/InnoDB concurrency suite: **4 passed, 10 assertions**.
- MySQL invitation-acceptance concurrency test: **1 passed, 3 assertions**.
- Frontend tests: **28 passed**.
- Frontend production build: **passed**.
- Frontend lint: **passed** with pre-existing warnings only.
- All migrations: **ran** in the local application database.
- Auth route inspection: session-dependent routes expose `StartSession` and CSRF middleware.
- Company Manager attempting `/supervisor` in the live browser was redirected to `/login`.
- Explicit tenant-isolation and Company Manager authorization regression set: **56 passed, 223 assertions**.

## Important contract

First-party browser clients must:

1. Request `/sanctum/csrf-cookie`.
2. Preserve the returned cookies.
3. Send the decoded `XSRF-TOKEN` value as `X-XSRF-TOKEN` on state-changing requests.
4. Use a configured stateful frontend origin, not a mixed `localhost`/`127.0.0.1` origin.

## Remaining CM-1E work

The following production-readiness checks remain separate from this focused fix:

- Browser 2FA setup, expiry and OTP transition with a real authenticator fixture.
- Existing-account invitation acceptance and ownership checks.
- Two-company tenant-isolation browser tests.
- Production CORS, cookie-domain, mail, queue, storage, migration and deployment validation.
- Full Industry Supervisor portal regression.

## Local-environment limitations observed

The current `.env` is a development configuration (`APP_ENV=local`, `APP_DEBUG=true`, log mail, database queue, and an unlinked local storage directory). These values are appropriate for this workstation but are not production deployment evidence. Production deployment must provide its own hardened environment values, queue worker, mail transport, storage link, cookie/CORS domain configuration, and cached configuration.
