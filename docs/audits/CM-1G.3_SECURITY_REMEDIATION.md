# CM-1G.3 Security Remediation Report

**Project:** InduTrack-Ke  
**Branch:** `feature/cm-1g-authorization-hardening`  
**Scope:** Mixed-role authorization, supervisor placement isolation and authentication role payloads  
**Status:** Implemented, validated and awaiting final independent review

## CM-1G.4 follow-up

The final workflow follow-up also preserves the super-admin weekly-log dashboard through the guarded `/company` supervisor portal, reports mixed-role assignment conflicts explicitly in the UI, and gives legacy applicant bundles a clear replacement message when the retired endpoint returns 403. These changes are covered by `CompanySupervisorWorkflow.test.jsx` and the CM-1G authorization feature tests.

The rollout should deploy the response-shape compatibility and frontend changes before enabling the legacy endpoint restriction, then invalidate the frontend asset cache or release a versioned bundle. The API preserves both flattened and legacy nested student fields for successful responses. Unauthorized legacy calls continue returning 403. A newly deployed bundle shows the appropriate access-denied message. Already-open tabs continue executing their loaded JavaScript and must be manually reloaded (or closed and reopened) to receive the new 403 handling; cache invalidation alone does not replace code already running in an open tab.

## Findings addressed

CM-1G.3 addressed four review findings.

1. Inconsistent mixed-role accounts could reach supervisor placement data through the active supervisor relationship.
2. Supervisor placement listings and write operations did not consistently enforce company scope.
3. Supervisor policies for logbooks, students, evaluations and placements did not all apply the same mixed-role scope rule.
4. Password login and successful two-factor authentication responses returned only the primary role.

## Authorization decision

Mixed-role accounts are supported when the persisted `users.company_id` and active `company_supervisors.company_id` identify the same company. The profile response returns every assigned role. The frontend route guard accepts either valid role, so a consistent mixed-role account can use both its manager and supervisor portals.

An inconsistent mixed-role account is denied supervisor and manager company operations. The account cannot use a supervisor assignment from one company together with a manager relationship from another company.

Legacy applicant endpoints remain company-scoped. A super administrator must have a valid `company_id` context for these legacy endpoints and receives only that company's applicant records.

## Implementation

- `CompanyController` rejects inconsistent mixed-role company relationships before resolving a company.
- `PlacementPolicy`, `CompanyPolicy`, `LogbookEntryPolicy`, `StudentPolicy` and `EvaluationPolicy` enforce consistent company scope for company supervisors.
- `SupervisorController` applies the scope check to placement lists, logbook access, weekly-log submission and student flags.
- `EvaluationController` applies the scope check before allowing supervisor evaluations.
- `AuthController` and `ProfileController` return the complete assigned role list in login, two-factor verification and profile responses.
- `AuthContext` stores all assigned roles and `RoleRouteGuard` authorizes a route against the complete role set.

## Regression evidence

Persisted-record tests cover:

- Company-scoped applicant and slot access.
- Inconsistent mixed-role denial for slots, placement lists, logbook access, weekly-log reads and writes, student flags and evaluations.
- Consistent mixed-role access to manager slots and assigned supervisor workflows.
- Password-login role payloads and successful two-factor role payloads.
- Inactive and unassigned supervisor denial.

## Validation

- Laravel suite: 199 tests, 195 passed, 4 skipped.
- Frontend suite: 10 test files, 41 tests passed.
- Frontend lint: completed with existing warnings only.
- Production frontend build: passed.
- GitHub Actions: Laravel tests, frontend checks and MySQL concurrency tests passed on commit `9bd3ab9`.
- CodeRabbit full review: triggered against the complete CM-1G.3 changeset. Final review output remains pending.

## Remaining notes

The working tree retains a pre-existing local change to `start-all.bat`. It is unrelated to CM-1G.3 and was not modified or committed.
