# Company Manager Portal — Implementation Specification

**Status:** Approved scope; implementation not started  
**Branch:** `feature/company-manager-portal`  
**Base:** `main` at `d9b51411ebc6a3f003020e8c18de4ff603c65e02`

## 1. Objective

Deliver a distinct Company Manager experience for the existing `company` role while retaining the current Industry Supervisor experience for `company_supervisor`.

A company manager can manage the organisation's attachment programme and supervisor accounts. A company supervisor can work only with placements explicitly assigned to that supervisor.

This is a role-separated experience within the existing React/Laravel application, not a second application.

## 2. Verified current-state findings

The repository currently has:

- Laravel 11 API, React/Vite frontend, MySQL 8, Sanctum authentication.
- Separate `company` and `company_supervisor` roles.
- Company manager ownership resolved from `users.company_id`.
- Company supervisor ownership resolved from `company_supervisors.user_id` and `company_supervisors.company_id`.
- `CompanyController` endpoints for listing slots, listing applicants, listing slot applicants, and creating slots.
- `ApplicationPolicy::updateStatus` restricts application decisions to the owning company manager (plus institution admin and super admin).
- `PlacementPolicy::view` permits the owning company manager to view a placement.
- `SupervisorController::assignedStudents` scopes company supervisors by `company_supervisor_id`.
- `SupervisorController::submitWeeklyLog` checks that the authenticated company supervisor is assigned to the placement.
- A single `/company` route tree and `CompanyLayout` currently serve both company roles. The current `CompanyOverview` is supervisor-oriented: it loads `/supervisors/students` and supports weekly performance-log submission.
- `CompanySupervisor` model and relationship already exist.

The current Company Manager experience is therefore incomplete. The backend has some manager-only capability, but there is no dedicated manager dashboard or supervisor-management workflow.

## 3. Role and access model

### Company manager — `company`

Company-wide authority, limited to the single company resolved from the authenticated user's persisted `company_id`.

May:
- View and update the company's permitted profile fields.
- View company-wide dashboard metrics and attachment slots.
- Create, edit, close, and manage the company's own attachment slots (subject to existing business rules).
- View applicants for the company's own slots.
- Shortlist, accept, or reject applications for the company's own slots.
- View the company's placements and their progress.
- Create/invite, activate/deactivate, and manage company supervisor accounts belonging to that same company.
- Assign and reassign company supervisors to placements belonging to that company.
- View company-level reports.

Must not:
- Review or submit weekly performance logs as a supervisor.
- Submit supervisor evaluations as if they were an assigned supervisor.
- Access another company's data.
- Assign supervisors from another company.
- Change institution approval decisions or academic grades.

### Company supervisor — `company_supervisor`

Operational authority limited to the authenticated supervisor record and its explicit placement assignments.

May:
- View assigned students and placements only.
- Review relevant student progress and logbook context as allowed by current policy.
- Submit weekly performance logs for assigned placements.
- Submit permitted supervisor evaluations for assigned placements.
- Communicate within permitted workflows.

Must not:
- Manage company profile or company-wide settings.
- Create/manage attachment slots.
- View the entire applicant pipeline or make hiring/placement decisions.
- Create, deactivate, or assign other supervisors.
- View unassigned company placements merely because they belong to the same company.

### Important permission rule

Frontend visibility is not authorization. Every manager and supervisor action must be enforced by Laravel middleware, policies, and company/assignment-scoped queries. Return 403 for authenticated but unauthorized actions; do not leak whether another tenant's resource exists where a 404 is safer.

## 4. Frontend route and layout design

Keep the existing `/company` route prefix, but resolve the authenticated role before rendering:

- `company` → Company Manager Portal.
- `company_supervisor` → Industry Supervisor Portal.

Recommended route trees:

### Company Manager
- `/company` — Overview
- `/company/profile` — Company profile
- `/company/slots` — Attachment opportunities
- `/company/slots/new` — Create opportunity
- `/company/slots/:slotId/edit` — Edit opportunity
- `/company/applicants` — Company-wide applicant inbox
- `/company/placements` — All company placements
- `/company/supervisors` — Supervisor accounts and workload
- `/company/reports` — Company reports

### Industry Supervisor
- Preserve `/company` entry point for compatibility, but route/render a supervisor-specific layout and dashboard.
- Retain the existing weekly-log, assigned-student, evaluation, and messaging workflows.
- Do not expose manager-only navigation.

Use separate layout components and role guards. Do not rely only on login redirects: direct URL access, refresh, stale sessions, and role changes must be handled. Avoid duplicate route definitions that make `/company` ambiguous.

## 5. Company Manager modules

### 5.1 Overview
Show server-derived metrics:
- Active/open attachment slots and remaining capacity.
- Applications grouped by submitted, shortlisted, accepted, and rejected.
- Current placements grouped by active/completed/other valid states.
- Supervisor count and assigned/unassigned placement workload.
- Recent company-scoped activity, if an auditable source exists.

Do not fabricate activity or derive counts from incomplete client-side samples. Use a dedicated aggregate endpoint with bounded queries and pagination where lists are involved.

### 5.2 Company profile
Read/update only explicitly approved company fields. Resolve company from the authenticated manager; never accept `company_id` from request payload. Preserve verification status and protected fields from ordinary profile edits.

### 5.3 Attachment opportunities
List, create, edit, close/reopen (only if valid in current domain), and inspect slots. Enforce company ownership in every query. Validate capacity changes against existing applications/placements so a manager cannot reduce capacity below committed occupancy without an explicit safe workflow. Do not silently delete opportunities with applications.

### 5.4 Applicant management
Company-wide and per-slot applicant views, with search/filter/status pagination. Company manager can shortlist, accept, or reject through the existing policy-controlled status endpoint. Preserve institution approval workflow and offer-letter lifecycle. Ensure accepting an applicant cannot create duplicate active placements or exceed slot capacity under concurrent requests.

### 5.5 Supervisor account management
Company manager can invite/create multiple supervisors for their own company, list them, view status/workload, and deactivate/reactivate them safely.

- Supervisor user must receive the `company_supervisor` role only through a controlled server-side operation.
- Company relationship must be persisted in `company_supervisors`; never trust a caller-supplied company ID.
- Do not expose passwords or create insecure default credentials.
- Prefer invitation/verification flow with one-time expiring token or established secure account-creation mechanism already present in the project.
- Enforce unique user/supervisor relationships and prevent a supervisor from being attached to multiple companies unless the data model and product rules explicitly support it.
- Deactivation must revoke/disable access without destroying historical weekly logs, evaluations, or placement history.
- Department/team assignment is optional only if supported by a clear data model; do not invent a department column without migration and validation design.

### 5.6 Placement and supervisor assignment
Company manager sees only placements for their company. They may assign/reassign a supervisor only when:
- Placement belongs to the manager's company.
- Supervisor belongs to the same company and is active.
- Assignment is recorded atomically.
- Reassignment preserves previous records and creates an auditable history entry (new history table or existing audit facility after confirming its semantics).
- Existing weekly logs/evaluations remain attributed to the original author and are not rewritten.

A supervisor sees only placements whose `company_supervisor_id` matches their own supervisor record.

### 5.7 Reports
Begin with accurate company-scoped operational summaries. Export only fields the manager is authorized to see. Reports must use server-side filters and bounded queries; do not expose institution-only or other-company information.

## 6. Backend implementation sequence

1. Add regression tests for existing role separation and company isolation before changing controllers.
2. Review migrations/schema, seeder role-permission grants, policy registration, audit-log mechanism, and account invitation/verification flow.
3. Add a dedicated Company Manager controller/service layer for manager dashboard, profile, slot management, supervisor management, assignments, and reports where existing endpoints are insufficient.
4. Use Form Requests or equivalent validated input contracts; wrap multi-record operations in transactions.
5. Add policy methods for each manager action and explicit assignment checks for supervisor actions.
6. Add database constraints/indexes only after reviewing existing data and writing safe forward/rollback migrations.
7. Add audit events for supervisor lifecycle and placement assignment/reassignment.
8. Add feature tests for positive and negative authorization cases.

Do not weaken or bypass existing policies to make the UI work. Avoid broad role middleware that grants a supervisor manager actions.

## 7. Minimum acceptance and security tests

### Company boundary
- Manager A cannot list, view, update, or assign resources belonging to Company B.
- Supervisor A cannot access another company's resources.
- Company ID supplied in request body/query cannot override authenticated ownership.
- Unassigned supervisor cannot view or mutate a placement from their company.

### Manager-only actions
- Company manager can create/manage own slots and applicant decisions.
- Company supervisor receives 403 for manager-only slot, applicant-decision, company-profile, supervisor-management, and assignment actions.
- Institution admin cannot create company supervisors or perform company-manager actions.
- Super admin behavior remains explicit and covered.

### Supervisor lifecycle and assignment
- Manager can create/invite multiple supervisors within own company.
- Manager cannot create a supervisor for another company or assign a foreign supervisor.
- Inactive supervisor cannot sign in or perform supervisor actions.
- Reassignment does not alter historical log authorship or evaluations.
- Duplicate supervisor identities and concurrent assignment conflicts are handled safely.

### Regression
- Student, institution admin, academic supervisor, super admin, and existing company supervisor flows continue to work.
- Login, 2FA, logout, direct navigation, and page refresh preserve role-specific routing.
- Backend test suite, frontend lint, and frontend production build pass.

## 8. Delivery phases

- **CM-0 — Audit and test baseline:** verify schema, routes, seeder grants, policy registration, existing tests, and current frontend role routing.
- **CM-1 — Backend authorization and APIs:** tests first, then manager endpoints and supervisor lifecycle/assignment operations.
- **CM-2 — Company Manager UI:** distinct layout, overview, profile, slots, applicants, supervisors, placements, reports.
- **CM-3 — Integration and regression:** verify both company roles and all other roles; resolve defects before merging.

## 9. Out of scope until explicitly approved

- Multi-company membership for one supervisor.
- Company departments/branch hierarchy and complex org charts.
- Payroll, HR management, procurement, or unrelated ERP features.
- Replacing the existing authentication/2FA system.
- Removing or renaming existing API routes without a compatibility plan.
- Publishing screenshots that imply manager features exist before they are implemented and verified.

## 10. Definition of done

The Company Manager has a genuinely separate, usable portal and can manage company opportunities, applicants, supervisor accounts, and company placements. Company supervisors retain their focused assigned-student workflow. All sensitive operations are enforced server-side, tenant isolation is tested, historical records are preserved, and the complete regression suite passes.
