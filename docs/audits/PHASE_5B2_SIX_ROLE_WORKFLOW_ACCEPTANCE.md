# Phase 5B.2 — Six-Role Workflow Entry Acceptance

## Purpose

Add an API-level acceptance matrix that exercises the primary authenticated workflow entry point for each canonical role and verifies that unrelated privileged portal APIs reject cross-role access.

## Canonical role entry points

| Role | Seeded identity | Primary API |
|---|---|---|
| Student | john.doe@student.uonbi.ac.ke | GET /api/students/applications |
| Company manager | hr@safaricom.co.ke | GET /api/company-manager/dashboard |
| Company supervisor | jane.smith@safaricom.co.ke | GET /api/supervisors/students |
| Academic supervisor | supervisor@uonbi.ac.ke | GET /api/supervisors/students |
| Institution admin | admin@uonbi.ac.ke | GET /api/admin/dashboard |
| Super admin | superadmin@indutrack.ke | GET /api/superadmin/dashboard |

The acceptance test asserts the seeded identity has the expected canonical role and receives HTTP 200 from its primary API. A second matrix checks that student, company manager, company supervisor, academic supervisor, and institution admin identities receive HTTP 403 from unrelated privileged portal entry APIs. Super admin is intentionally excluded from the denial matrix because it is explicitly allowed by multiple route groups.

## Existing supporting coverage

The repository already contains dedicated feature suites for:
- Company Manager API lifecycle, company scoping, capacity, and supervisor management.
- Student logbook state transitions and supervision.
- Academic/company supervisor assignment and workflow restrictions.
- Cross-institution isolation for students, placements, documents, flags, and reports.
- Cross-company placement isolation and forged company ownership.
- IDOR and workflow security regressions.

This new test is an entry-point acceptance matrix, not a replacement for those detailed suites.

## Limitations — not a production E2E sign-off

- Authentication uses Laravel Sanctum's test helper; it does not exercise browser cookies, CSRF, login redirects, or a real browser session.
- It does not simulate all six users completing every workflow end to end.
- It does not validate external email/SMS delivery, queue workers, scheduler operation, or production deployment.
- Browser E2E tooling is not currently configured in the frontend package.

## Required CI evidence

The pull request must pass the full backend suite, MySQL 8 concurrency suite, frontend lint/tests, and production build. The API acceptance matrix is considered verified only after its CI test result is green.
