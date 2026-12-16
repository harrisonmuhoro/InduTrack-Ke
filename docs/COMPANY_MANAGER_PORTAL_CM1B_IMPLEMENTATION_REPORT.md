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
  - Locks `AttachmentSlot` and `Application` (`lockForUpdate()`) inside `DB::transaction`, allows existing `submitted`/`shortlisted` applications to be decided even after slot closure (while `ApplicationController::apply()` blocks new applications to closed slots), prevents double-counting an already-accepted application, and enforces `acceptedCount < slot.capacity` under concurrent requests.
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

## 4. Post-Implementation Security & Concurrency Remediation

1. **Slot Capacity Concurrency (`CompanyManagerSlotController::update()` & `ApplicationDecisionService`)**:
   - Both operations now execute inside `DB::transaction` using a consistent lock order: lock `attachment_slots` row (`lockForUpdate()`) **before** reading/locking `applications` (`lockForUpdate()`).
   - Capacity reduction validates against the locked `acceptedApplications` count inside the same transaction as the update and `AuditLog` write.
2. **Slot Closure vs. Application Submission (`CompanyManagerSlotController::close()` & `ApplicationController::apply()`)**:
   - Both `close()` and `apply()` now lock the `attachment_slots` row (`lockForUpdate()`) inside `DB::transaction`.
   - `apply()` rechecks `$slot->status === 'open'`, duplicate applications (`lockForUpdate()`), and active placements inside the transaction, preventing new applications from racing past slot closure.
3. **Closed-Slot Application Decision Semantics (Resolved)**:
   - **Resolved Rule:** Closing an opportunity stops **new** student applications (`ApplicationController::apply()` returns `422`), while existing `submitted`/`shortlisted` applications submitted prior to closure can still be shortlisted, accepted (within `slot.capacity`), or rejected by the company manager.
   - Explicitly covered by `Cm1bApiTest`.
4. **MySQL 8 / InnoDB Concurrency Verification**:
   - `backend/config/database.php` sets `'engine' => env('DB_ENGINE', 'InnoDB')` so MySQL tables use InnoDB row-level locking and transactions rather than defaulting to MyISAM.
   - Added `Tests\Feature\CompanyManager\Cm1bMySqlConcurrencyTest` (4 tests) using a deterministic file-based readiness/go synchronization barrier (`runWithBarrier`) across separate PHP processes to verify concurrent InnoDB `SELECT ... FOR UPDATE` behavior for: capacity=1 acceptance race, capacity reduction vs. acceptance race, slot closure vs. `apply()` race, and transaction rollback on audit failure.
   - Added a `mysql-concurrency-tests` job to `.github/workflows/backend-tests.yml` running against `mysql:8.0`.
5. **Financial Precision (`CompanyManagerReportController`)**:
   - Removed `(float)` conversion on `committed_stipend_budget`. Computed budget totals using exact fixed-point integer-cent arithmetic (`decimalToCents` / `centsToDecimalString`) so neither PHP float64 nor SQLite `REAL` introduces rounding errors.
   - Added `test_reports_preserve_exact_decimal_precision_without_float_rounding` in `Cm1bApiTest.php` (`99999999.99 * 1000000 + 0.10 + 0.20 = "99999999990000.30"`).
6. **Scope Cleanup**:
   - Reverted unrelated changes to root `README.md`.

---

## 5. Local Tests & Regression Results

| Check | Result | Details |
|---|---|---|
| `php artisan test tests/Feature/CompanyManager/Cm1bMySqlConcurrencyTest.php` (MySQL InnoDB) | **Passed** | **4 passed / 4** (10 assertions, deterministic process barrier) |
| `php artisan test` (SQLite) | **Passed** | **173 passed / 173** (660 assertions; 4 MySQL-only tests skipped on SQLite) |
| `composer validate --strict` | **Passed** | `./composer.json is valid` |
| `npm run lint -- src/` | **Passed** | 0 errors, 42 warnings |
| `npm test` (Vitest) | **Passed** | **3 passed / 3** |
| `npm run build` (Vite) | **Passed** | Built in 4.40s |

---

## 6. Known Limitations & Deferred Work

- **CM-1C / CM-1D Frontend:** No frontend pages, layouts, or UI components were implemented in CM-1B.
- **Public Invitation Acceptance Endpoint:** Deferred until the corresponding frontend acceptance flow is wired, while `SupervisorInvitationService::accept()` remains tested at the service layer.
- **Placements & Slots:** `placements` does not have a `slot_id` column in the audited schema, so slot-level reporting aggregates applications/acceptances per slot and company-wide placements separately.
- **External Automated PR Review:** On PR #5, CodeRabbit skipped automatic review and Copilot could not complete its review due to quota; all 3 GitHub Actions CI jobs (`laravel-tests`, `mysql-concurrency-tests`, `frontend-checks`) passed prior to merge.
