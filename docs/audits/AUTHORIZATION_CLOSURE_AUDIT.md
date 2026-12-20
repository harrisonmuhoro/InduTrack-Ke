# InduTrack-Ke Authorization Closure Audit

**Audited branch:** `feature/cm-1g-authorization-hardening`  
**Audited head:** `231ee085673d1914d2df821b7bf63fcb5765effc`  
**Base:** `main` at `f49a3d885ecb983626dbd99f600aad995d47bf30`  
**Audit status:** Closure review complete. Merge remains subject to the release decisions listed below.

## Scope and method

This audit froze the current branch and reviewed the API route table, role middleware, authentication and profile responses, company and placement resolution, all registered policies, supervisor operations, applicant resources, frontend route guards, the legacy company portal and the regression suites.

The audit considered persisted relationships authoritative. Company manager scope comes from `users.company_id`. Company supervisor scope comes from an active `company_supervisors` row. A mixed-role account is valid only when both relationships identify the same company.

## Authorization matrix

| Operation | student | institution_admin | company | company_supervisor | academic_supervisor | super_admin |
| --- | --- | --- | --- | --- | --- | --- |
| Public verified company and open-slot discovery | allowed | allowed | allowed | allowed | allowed | allowed |
| Own student applications and documents | own records | institution scope where routed | denied | denied | denied | administrative bypass |
| Company slots | denied | denied | own company | assigned company view | denied | company context required on legacy endpoint |
| Legacy company applicant list and slot applicants | denied | denied | own company | denied | denied | company context and own company scope |
| Company Manager B1-B6 routes | denied | denied | own company | denied | denied | denied by route role unless explicitly added |
| Supervisor placement list | denied | institution scope where routed | manager placement scope | assigned active placement only | assigned academic placement | administrative oversight |
| Weekly-log read and write | denied | denied | denied | assigned active placement | denied | supported administrative workflow |
| Logbook view | own placement | institution scope | company manager scope | assigned active placement | assigned academic placement | administrative bypass |
| Company-supervisor evaluation | denied | denied | denied | assigned active placement | denied | supported administrative workflow |
| Academic field visits and grading | denied | institution scope where routed | denied | denied | assigned academic placement | administrative bypass |
| Applicant status decisions | own institution scope where authorized | institution scope | own company | denied | denied | administrative bypass |
| Company profile and slot management | denied | denied | own company | denied | denied | administrative bypass where a company context exists |

## Confirmed controls

- Role middleware rejects unauthenticated users and inactive accounts.
- Supervisor activation requires an active persisted supervisor assignment.
- Mixed-role company scope is checked before company, placement, logbook, student, evaluation and supervisor operations.
- Legacy applicant endpoints are company-scoped and no longer return a global super-admin list.
- Company Manager applicant routes use manager authorization and company-constrained queries.
- Applicant response compatibility preserves both flattened and nested student fields for old and new clients.
- Frontend route guards use the complete role list returned by profile and authentication responses.
- The legacy supervisor portal exposes the supported super-admin weekly-log workflow.
- Inconsistent mixed-role placement failures display an administrator reconciliation message.

## Regression evidence

Local backend suite results were 200 tests, 196 passed and 4 skipped. The skipped tests are the MySQL-only concurrency cases when running the full suite against SQLite. The dedicated MySQL workflow is required for those cases.

Local frontend results were 11 test files and 47 passing tests. The production build passed. Lint completed with existing non-blocking warnings.

The focused CM-1G authorization tests cover persisted companies, applications, placements, supervisor assignments, weekly logs, mixed-role mismatches, role payloads and super-admin weekly-log submission. The frontend tests cover actual `App.jsx` routing, authentication bootstrap, portal redirects, stale applicant 403 handling and both applicant response shapes.

The latest GitHub workflow for the audited branch passed Laravel tests, frontend checks and MySQL concurrency tests. CodeRabbit completed with a neutral result.

## Residual release decisions

### Global super-admin policy

`AppServiceProvider` contains a global `Gate::before` super-admin bypass. This is a broad administrative policy decision. It is currently consistent with the matrix for administrative oversight, but release approval should explicitly accept that super-admins can bypass individual model policies where a route admits them.

### Applicant personal information

Applicant responses include student name, email, registration number, department, institution name and cover letter. This is appropriate only for the approved applicant-management audience. Product ownership must confirm that this field set is the intended minimum disclosure before production acceptance.

### Known validation limitation

The local full suite skips four MySQL-only tests under SQLite. This is acceptable only because the corresponding MySQL concurrency workflow passed. A release must retain that CI check and must not treat the SQLite-only result as complete concurrency evidence.

### Legacy bundle rollout

Deploy the compatibility response and frontend message before enabling the legacy endpoint restriction. Publish a versioned frontend bundle or invalidate the asset cache before rollout. The API continues returning 403 to unauthorized legacy calls. Old cached JavaScript cannot display new error handling, so cache invalidation is a release prerequisite.

## Closure verdict

No new confirmed critical or high-severity authorization defect was identified in the audited CM-1G implementation. The branch has evidence for tenant isolation, mixed-role scope enforcement, supervisor assignment isolation, response compatibility and required CI checks.

Merge should remain blocked until the global super-admin policy and applicant PII field set receive explicit product/security sign-off, the final independent review is recorded against the current head, and the documented deployment rollout is followed.
