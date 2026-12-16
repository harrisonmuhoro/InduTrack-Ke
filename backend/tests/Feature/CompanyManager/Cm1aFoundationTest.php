<?php

namespace Tests\Feature\CompanyManager;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\CompanySupervisorInvitation;
use App\Models\Placement;
use App\Models\PlacementSupervisorHistory;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Cm1aFoundationTest extends TestCase
{
    use RefreshDatabase;

    private function seedRole(string $name): int
    {
        $existing = DB::table('roles')->where('name', $name)->value('id');
        if ($existing) {
            return (int) $existing;
        }

        return (int) DB::table('roles')->insertGetId([
            'name' => $name,
            'description' => $name,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function createUserWithRole(string $roleName, array $overrides = []): User
    {
        $user = User::create(array_merge([
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password123'),
            'email_verified_at' => now(),
            'is_active' => true,
        ], $overrides));

        $roleId = $this->seedRole($roleName);
        DB::table('user_roles')->insert([
            'user_id' => $user->id,
            'role_id' => $roleId,
        ]);

        return $user;
    }

    public function test_cm1a_migrations_create_expected_schema_and_roll_back_cleanly(): void
    {
        $this->assertTrue(Schema::hasColumns('users', ['is_active', 'deactivated_at']));
        $this->assertTrue(Schema::hasColumns('company_supervisors', ['is_active', 'deactivated_at', 'deactivated_by']));
        $this->assertTrue(Schema::hasTable('company_supervisor_invitations'));
        $this->assertTrue(Schema::hasTable('placement_supervisor_histories'));
        $this->assertTrue(Schema::hasTable('audit_logs'));

        // Rollback the 5 CM-1A migrations
        Artisan::call('migrate:rollback', ['--step' => 5]);

        $this->assertFalse(Schema::hasTable('audit_logs'));
        $this->assertFalse(Schema::hasTable('placement_supervisor_histories'));
        $this->assertFalse(Schema::hasTable('company_supervisor_invitations'));
        $this->assertFalse(Schema::hasColumn('company_supervisors', 'is_active'));
        $this->assertFalse(Schema::hasColumn('users', 'is_active'));

        // Re-apply so RefreshDatabase finishes cleanly
        Artisan::call('migrate');

        $this->assertTrue(Schema::hasTable('audit_logs'));
        $this->assertTrue(Schema::hasTable('placement_supervisor_histories'));
        $this->assertTrue(Schema::hasTable('company_supervisor_invitations'));
        $this->assertTrue(Schema::hasColumn('company_supervisors', 'is_active'));
        $this->assertTrue(Schema::hasColumn('users', 'is_active'));
    }

    public function test_company_supervisors_enforces_unique_user_id_constraint(): void
    {
        $companyA = Company::create(['name' => 'Company A', 'email' => 'companya@test.ke', 'is_verified' => true]);
        $companyB = Company::create(['name' => 'Company B', 'email' => 'companyb@test.ke', 'is_verified' => true]);
        $user = $this->createUserWithRole('company_supervisor');

        CompanySupervisor::create([
            'user_id' => $user->id,
            'company_id' => $companyA->id,
            'is_active' => true,
        ]);

        $this->expectException(QueryException::class);

        CompanySupervisor::create([
            'user_id' => $user->id,
            'company_id' => $companyB->id,
            'is_active' => true,
        ]);
    }

    public function test_invitation_tokens_are_hashed_at_rest_and_validate_expiration_and_revocation(): void
    {
        $company = Company::create(['name' => 'Safaricom', 'email' => 'hr@saf.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);

        $plainToken = CompanySupervisorInvitation::generateToken();
        $tokenHash = CompanySupervisorInvitation::hashToken($plainToken);

        $invitation = CompanySupervisorInvitation::create([
            'company_id' => $company->id,
            'invited_by' => $manager->id,
            'name' => 'Invited Supervisor',
            'email' => 'sup.invite@saf.ke',
            'department' => 'Engineering',
            'token_hash' => $tokenHash,
            'expires_at' => now()->addHours(48),
        ]);

        $this->assertNotEquals($plainToken, $invitation->token_hash);
        $this->assertSame(64, strlen($invitation->token_hash));
        $this->assertTrue($invitation->isValid());
        $this->assertNull(
            CompanySupervisorInvitation::where('token_hash', $plainToken)->first()
        );
        $this->assertNotNull(
            CompanySupervisorInvitation::where('token_hash', CompanySupervisorInvitation::hashToken($plainToken))->first()
        );

        // Revoked token is invalid
        $invitation->update(['revoked_at' => now()]);
        $this->assertFalse($invitation->fresh()->isValid());

        // Expired token is invalid
        $invitation->update(['revoked_at' => null, 'expires_at' => now()->subMinute()]);
        $this->assertFalse($invitation->fresh()->isValid());

        // Accepted token is invalid
        $invitation->update(['expires_at' => now()->addHour(), 'accepted_at' => now()]);
        $this->assertFalse($invitation->fresh()->isValid());
    }

    public function test_inactive_company_supervisor_cannot_login_or_access_supervisor_routes(): void
    {
        $company = Company::create(['name' => 'KCB', 'email' => 'hr@kcb.ke', 'is_verified' => true]);
        $supervisorUser = $this->createUserWithRole('company_supervisor', [
            'email' => 'inactive.sup@kcb.ke',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);

        $supervisor = CompanySupervisor::create([
            'user_id' => $supervisorUser->id,
            'company_id' => $company->id,
            'is_active' => false,
            'deactivated_at' => now(),
        ]);

        // Login must be rejected with 403
        $loginResponse = $this->postJson('/api/auth/login', [
            'email' => 'inactive.sup@kcb.ke',
            'password' => 'password123',
        ]);
        $loginResponse->assertStatus(403);

        // Even with an existing Sanctum token, supervisor endpoints must reject with 403
        Sanctum::actingAs($supervisorUser);
        $this->getJson('/api/supervisors/students')->assertStatus(403);
        $this->getJson('/api/companies/slots')->assertStatus(403);

        // Policy checks must also deny inactive supervisor
        $studentUser = $this->createUserWithRole('student');
        $instId = DB::table('institutions')->insertGetId([
            'name' => 'UoN',
            'domain' => 'uonbi.ac.ke',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $student = Student::create([
            'user_id' => $studentUser->id,
            'institution_id' => $instId,
            'reg_number' => 'P15/0001/2026',
        ]);
        $placement = Placement::create([
            'student_id' => $student->id,
            'company_id' => $company->id,
            'company_supervisor_id' => $supervisor->id,
            'status' => 'active',
        ]);

        $this->assertFalse($supervisorUser->fresh()->can('view', $placement));
    }

    public function test_placement_supervisor_history_and_audit_log_record_and_link_correctly(): void
    {
        $company = Company::create(['name' => 'Equity', 'email' => 'hr@equity.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $sup1User = $this->createUserWithRole('company_supervisor');
        $sup2User = $this->createUserWithRole('company_supervisor');

        $sup1 = CompanySupervisor::create(['user_id' => $sup1User->id, 'company_id' => $company->id, 'is_active' => true]);
        $sup2 = CompanySupervisor::create(['user_id' => $sup2User->id, 'company_id' => $company->id, 'is_active' => true]);

        $studentUser = $this->createUserWithRole('student');
        $instId = DB::table('institutions')->insertGetId([
            'name' => 'Strathmore',
            'domain' => 'strathmore.edu',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $student = Student::create([
            'user_id' => $studentUser->id,
            'institution_id' => $instId,
            'reg_number' => 'STR/0001/2026',
        ]);

        $placement = Placement::create([
            'student_id' => $student->id,
            'company_id' => $company->id,
            'company_supervisor_id' => $sup1->id,
            'status' => 'active',
        ]);

        $history = PlacementSupervisorHistory::create([
            'placement_id' => $placement->id,
            'previous_company_supervisor_id' => $sup1->id,
            'new_company_supervisor_id' => $sup2->id,
            'changed_by' => $manager->id,
            'reason' => 'Department rotation',
            'assigned_at' => now(),
        ]);

        $audit = AuditLog::record($manager, $company->id, 'placement.supervisor_reassigned', $placement, [
            'previous_supervisor_id' => $sup1->id,
            'new_supervisor_id' => $sup2->id,
        ]);

        $this->assertEquals(1, $placement->supervisorHistories()->count());
        $this->assertEquals($sup1->id, $history->previousSupervisor->id);
        $this->assertEquals($sup2->id, $history->newSupervisor->id);
        $this->assertEquals($manager->id, $history->changedBy->id);
        $this->assertEquals('placement.supervisor_reassigned', $audit->action);
        $this->assertEquals($company->id, $audit->company_id);

        // Retention: deleting referenced supervisor or placement must be restricted
        $sup1Deleted = false;
        try {
            $sup1->delete();
        } catch (QueryException $e) {
            $sup1Deleted = true;
        }
        $this->assertTrue($sup1Deleted, 'Deleting a supervisor referenced in assignment history must be restricted.');

        $placementDeleted = false;
        try {
            $placement->delete();
        } catch (QueryException $e) {
            $placementDeleted = true;
        }
        $this->assertTrue($placementDeleted, 'Deleting a placement referenced in assignment history must be restricted.');
    }
}
