# Company Manager Portal — CM-1B Implementation Report

**Branch:** `feature/company-manager-api`  
**Phase:** CM-1B (Company Manager Backend API)  
**Baseline:** `main` at `a45a82b` (CM-1A merged)

---

## 1. Endpoints Implemented (`/api/company-manager/*`)

All routes are protected by `auth:sanctum` and `role:company` middleware (which enforces `User::passesActivationRequirements()` and rejects `company_supervisor`, `student`, `institution_admin`, and `academic_supervisor` with `403`).

| Method | URI | Controller / Action |
|---|---|---|
| `GET` | `/api/company-manager/dashboard` | `CompanyManagerDashboardController@index` |
| `GET` | `/api/company-manager/company` | `CompanyManagerProfileController@show` |
| `PUT` | `/api/company-manager/company` | `CompanyManagerProfileController@update` |
| `GET` | `/api/company-manager/slots` | `CompanyManagerSlotController@index` |
| `POST` | `/api/company-manager/slots` | `CompanyManagerSlotController@store` |
| `GET` | `/api/company-manager/slots/{slot}` | `CompanyManagerSlotController@show` |
| `PUT` | `/api/company-manager/slots/{slot}` | `CompanyManagerSlotController@update` |
| `PATCH` | `/api/company-manager/slots/{slot}/close` | `CompanyManagerSlotController@close` |
| `GET` | `/api/company-manager/slots/{slot}/applicants` | `CompanyManagerSlotController@applicants` |
| `GET` | `/api/company-manager/applicants` | `CompanyManagerApplicantController@index` |
| `GET` | `/api/company-manager/applicants/{application}` | `CompanyManagerApplicantController@show` |
| `PATCH` | `/api/company-manager/applicants/{application}/status` | `CompanyManagerApplicantController@updateStatus` |
| `GET` | `/api/company-manager/placements` | `CompanyManagerPlacementController@index` |
| `GET` | `/api/company-manager/placements/{placement}` | `CompanyManagerPlacementController@show` |
| `PUT` | `/api/company-manager/placements/{placement}/supervisor` | `CompanyManagerPlacementAssignmentController@assign` |
| `DELETE` | `/api/company-manager/placements/{placement}/supervisor` | `CompanyManagerPlacementAssignmentController@unassign` |
| `GET` | `/api/company-manager/supervisors` | `CompanyManagerSupervisorController@index` |
| `GET` | `/api/company-manager/supervisors/{supervisor}` | `CompanyManagerSupervisorController@show` |
| `POST` | `/api/company-manager/supervisors/invitations` | `CompanyManagerSupervisorController@invite` |
| `PATCH` | `/api/company-manager/supervisors/{supervisor}/activate` | `CompanyManagerSupervisorController@activate` |
| `PATCH` | `/api/company-manager/supervisors/{supervisor}/deactivate` | `CompanyManagerSupervisorController@deactivate` |
| `GET` | `/api/company-manager/reports` | `CompanyManagerReportController@index` |

---

## 2. Services, Resources & Validation

- **`App\Services\ApplicationDecisionService`** (authoritative shared service used by both `CompanyManagerApplicantController::updateStatus` and legacy `ApplicationController::updateStatus`):
  - Enforces valid transitions (`submitted` → `shortlisted|accepted|rejected`, `shortlisted` → `accepted|rejected`; `draft`, `accepted`, `rejected` are non-transitionable).
  - Locks `AttachmentSlot` with `lockForUpdate()` inside `DB::transaction`, verifies `slot.status === 'open'`, prevents double-counting an already-accepted application, and enforces `acceptedCount < slot.capacity` under concurrent requests.
  - Writes `AuditLog` (`application.status_updated`) with authenticated actor and dispatches `ApplicationStatusUpdated` notification after commit.
- **`ApplicationController::apply()`**: Rejects applications to closed slots (`status !== 'open'`) with `422`.
- **`App\Services\PlacementSupervisorAssignmentService::unassign()`**: Row-locks `Placement`, verifies company ownership, sets `company_supervisor_id = null`, creates `PlacementSupervisorHistory` and `AuditLog` atomically, preserves historical `weekly_logs` and `evaluations`, and rejects repeated unassignment with `422`.
- **`App\Services\SupervisorInvitationService`** (reused from CM-1A): Powers supervisor invitations, activation, and deactivation.
- **API Resources** (`backend/app/Http/Resources/CompanyManager/`): `CompanyProfileResource`, `AttachmentSlotResource`, `ApplicantResource`, `PlacementResource`, `CompanySupervisorResource`, `PlacementSupervisorHistoryResource` — explicit allowlisted serialization preventing exposure of password hashes, 2FA secrets, or invitation token hashes.
- **Form Requests** (`backend/app/Http/Requests/CompanyManager/`): `UpdateCompanyProfileRequest`, `StoreAttachmentSlotRequest`, `UpdateAttachmentSlotRequest`.

---

## 3. Authorization, Tenant Isolation & Query Optimization

- Every controller uses `ResolvesManagerCompany::resolveManagerCompany()` which resolves `$user->company_id` strictly from the authenticated `company` user and ignores any client-supplied `company_id`.
- Cross-company resource lookups scope by `where('company_id', $company->id)` before `findOrFail()`, returning `404` without leaking whether another tenant's resource exists.
- Mixed-role accounts (`company` + `company_supervisor`) with an inactive supervisor record remain blocked by `RoleMiddleware` and `User::passesActivationRequirements()`.
- Dashboard and report endpoints use single-query SQL aggregates (`COUNT`, `SUM(CASE WHEN ...)`) and `withCount(...)` / eager loading to avoid N+1 queries and floating-point arithmetic errors on `stipend_amount`.

---

## 4. Local Tests & Regression Results

| Check | Result | Details |
|---|---|---|
| `php artisan test tests/Feature/CompanyManager` | **Passed** | **29 passed / 29** (201 assertions) |
| `php artisan test` | **Passed** | **172 passed / 172** (657 assertions) |
| `composer validate --strict` | **Passed** | `./composer.json is valid` |
| `npm run lint -- src/` | **Passed** | 0 errors, 42 warnings |
| `npm test` (Vitest) | **Passed** | **3 passed / 3** |
| `npm run build` (Vite) | **Passed** | Built in 2.13s |

---

## 5. Known Limitations & Deferred Work

- **CM-1C / CM-1D Frontend:** No frontend pages, layouts, or UI components were implemented in CM-1B.
- **Public Invitation Acceptance Endpoint:** Deferred until the corresponding frontend acceptance flow is wired, while `SupervisorInvitationService::accept()` remains tested at the service layer.
- **Placements & Slots:** `placements` does not have a `slot_id` column in the audited schema, so slot-level reporting aggregates applications/acceptances per slot and company-wide placements separately.
