# Company Manager Portal — CM-1A Implementation Report

**Branch:** `feature/company-manager-portal`  
**Phase:** CM-1A (Database & Security Foundations)  
**Status:** Completed and verified

---

## 1. Completed Functionality

1. **Purpose-Specific Supervisor Invitation Workflow**
   - `App\Services\SupervisorInvitationService` + `App\Notifications\SupervisorInvitationNotification`
   - Generates 256-bit cryptographically secure tokens (`bin2hex(random_bytes(32))`), stores only SHA-256 `token_hash` at rest, enforces configurable expiration (`48h` default), revokes prior pending invitations on replacement, and dispatches email notifications after commit.
   - Single-use acceptance acquires a row-level lock (`lockForUpdate()`) inside `DB::transaction`, validates token state (not expired, not revoked, not accepted), sets password with `Hash::make()`, activates `User` and `CompanySupervisor` atomically, assigns strictly the `company_supervisor` role, derives `company_id` exclusively from the invitation record, and rejects incompatible roles or cross-company account links.
   - Provides manager-scoped `revoke()`, `deactivateSupervisor()`, and `reactivateSupervisor()` operations with Sanctum token revocation on deactivation.

2. **Transactional Placement Supervisor Assignment & History**
   - `App\Services\PlacementSupervisorAssignmentService`
   - Locks the target `Placement` and `CompanySupervisor` rows inside `DB::transaction`, verifies the authenticated manager owns the placement's company, verifies the target supervisor belongs to the same company and is active, rejects no-op assignments, updates `placements.company_supervisor_id`, inserts a `PlacementSupervisorHistory` record with `previous_company_supervisor_id`, `new_company_supervisor_id`, `changed_by`, `reason`, and `assigned_at`, and records an `AuditLog` event atomically.
   - Preserves historical `weekly_logs` and `evaluations` authorship unchanged.

3. **Authentication & 2FA Activation Enforcement**
   - `AuthController` (`login`, `setup2fa`, `verify2fa`, `profile`) enforces `canAuthenticate()` (global `users.is_active` and supervisor `company_supervisors.is_active` for `company_supervisor` accounts) both at initial login and before completing a pending 2FA challenge, returning a non-leaking `403` response and clearing pending 2FA session keys.
   - `RoleMiddleware`, `SupervisorController`, `CompanyPolicy`, `PlacementPolicy`, `ApplicationPolicy`, `EvaluationPolicy`, `LogbookEntryPolicy`, and `StudentPolicy` enforce active supervisor status on protected requests.

4. **Model Activation & Mass-Assignment Protection**
   - `User` keeps `is_active` and `deactivated_at` out of `#[Fillable]` so ordinary profile requests cannot mutate activation state, while exposing scoped `activateAccount()` and `deactivateAccount()` helpers.
   - `CompanySupervisor` exposes `activate()` and `deactivate(User $actor)` helpers.

---

## 2. Migration Decisions & Historical Retention

- `2026_12_16_000001_add_activation_columns_to_users_and_company_supervisors.php`: Adds `is_active` (default `true`) and `deactivated_at` to `users` and `company_supervisors` (plus `deactivated_by`), adds `unique(user_id)` on `company_supervisors` (verified zero duplicates in local `indutrack_ke`), and indexes `(company_id, is_active)`.
- `2026_12_16_000002_create_company_supervisor_invitations_table.php`: Dedicated invitation token table with `unique(token_hash)` and `(company_id, email)` / `expires_at` indexes.
- `2026_12_16_000003_create_placement_supervisor_histories_table.php`: Dedicated placement supervisor history table with short explicit FK names (`psh_prev_sup_fk`, `psh_new_sup_fk`) for MySQL 64-char identifier compatibility.
- `2026_12_16_000004_create_audit_logs_table.php`: Dedicated `audit_logs` table compatible with `SuperAdminController::auditLogs()`.
- `2026_12_16_000005_harden_cm1a_historical_foreign_keys.php`: Replaces `cascadeOnDelete`/`nullOnDelete` with `restrictOnDelete()` on `placement_supervisor_histories`, `audit_logs`, and `company_supervisor_invitations` (`company_id`, `invited_by`) so referenced historical records cannot be silently erased. Supports both MySQL and SQLite in `up()` and `down()`.

---

## 3. Tests Executed & Results

| Suite / Command | Result | Details |
|---|---|---|
| `php artisan test tests/Feature/CompanyManager` | **Passed** | **16 passed / 16** (95 assertions) — covers migrations/rollback, FK retention restrictions, token hashing/expiry/revocation/replacement, concurrent child-process acceptance, assignment/reassignment atomicity & rollback, cross-company/inactive/role rejections, 2FA deactivation mid-challenge, Sanctum token revocation, and reactivation. |
| `php artisan test` | **Passed** | **159 passed / 159** (551 assertions) — full backend suite including Phase 3, Phase 4 security isolation, 2FA, and CM-1A tests. |

---

## 4. CI Workflow Results

- Pushed to `feature/company-manager-portal` (`9c7abf4`).
- No GitHub Actions workflow run was triggered for `feature/company-manager-portal` because [.github/workflows/backend-tests.yml](file:///d:/wamp64/www/InduTrack/.github/workflows/backend-tests.yml) currently triggers only on pushes to `main` / `codex/**` and pull requests targeting `main` (verified via GitHub Actions API: 0 runs for `feature/company-manager-portal`).

---

## 5. Remaining Limitations (Deferred to CM-1B / CM-1D)

- No Company Manager HTTP endpoints or controllers are exposed yet (scheduled for **CM-1B**).
- No separate Company Manager frontend portal is built yet (scheduled for **CM-1D**).
- Invitation acceptance endpoint/UI is intentionally deferred until **CM-1B / CM-1D**; the backend service is implemented and tested.
