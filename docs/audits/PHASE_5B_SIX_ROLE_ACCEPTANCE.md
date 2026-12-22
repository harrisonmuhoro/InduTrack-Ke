# Phase 5B — Six-Role Acceptance Verification

## Scope and evidence boundary

This phase starts with a repository-level acceptance audit of the six canonical roles:
`student`, `company`, `company_supervisor`, `academic_supervisor`, `institution_admin`, and `super_admin`.

The repository already contains meaningful backend feature and authorization coverage, including Phase 3 logbook/supervision workflows, Phase 4 role and workflow security regressions, Company Manager API/concurrency tests, CM-1G mixed-role authorization tests, and Phase 5A reminder/escalation tests. These tests are valuable but are not equivalent to a single browser-driven, end-to-end acceptance journey across all six roles.

## Verified initial gap

At the start of Phase 5B, the React route tree wrapped the company manager and supervisor portals in `RoleRouteGuard`, but the student, institution administrator, and super-admin portal layouts were mounted without the same client-side role guard. Their backend APIs have role middleware, so this was a frontend route-boundary inconsistency rather than evidence of backend authorization bypass. It could still expose the wrong portal shell and trigger unnecessary API requests for a signed-in user with the wrong role.

## Changes in this branch

- Apply explicit `RoleRouteGuard` role allowlists to the student portal (`student`, `super_admin`), institution portal (`institution_admin`, `super_admin`), and super-admin portal (`super_admin`).
- Add frontend route acceptance tests for allowed student, institution-admin, and super-admin access, denied cross-role navigation, and company-manager/company-supervisor portal separation.

## Acceptance test coverage already present (baseline)

- Student logbook draft, submit, correction, and resubmission UI tests.
- Company supervisor weekly-log and access-denied UI tests.
- Company Manager B1–B6 UI tests, including supervisor-role denial.
- Institution reporting UI test.
- Mixed-role authentication bootstrap tests.
- Backend role denial, placement isolation, IDOR, workflow state-machine, supervision, and Company Manager API tests.

## Remaining Phase 5B verification work

This branch does not claim full six-role production acceptance. Follow-up verification must still exercise real authenticated sessions and seeded data across:
1. Student: apply, placement visibility, logbook submit/correction, documents, evaluation results.
2. Company manager: slot lifecycle, applicant decisions, placement visibility, supervisor invitation/assignment, reports.
3. Company supervisor: assigned-student isolation, weekly logs, concerns/flags, company evaluation.
4. Academic supervisor: assigned-student isolation, logbook review, field visits, academic grading/evaluation.
5. Institution admin: institution-scoped placement approvals, compliance, flag resolution, reports, document review.
6. Super admin: institution/user administration, audit logs, system operations, and explicit company context where required.

For each journey, verify positive access, forbidden cross-role access, cross-company/cross-institution isolation, validation and state transitions, persistence, and UI/API consistency. Browser automation and deployed-environment acceptance are not claimed by this branch.

## Operational boundaries

- Frontend tests are Vitest component/route tests; they do not prove real browser cookie/CSRF behavior or production API integration.
- Backend tests using `Sanctum::actingAs` do not replace full browser login/session acceptance.
- Queue, mail, scheduler, and SMS delivery require separate environment-level verification; Phase 5A explicitly documents these limitations.
- No production deployment or live-user acceptance is claimed.

## Verification status

CI results must be read from the pull request checks after the branch is pushed. No local test execution is claimed in this document.
