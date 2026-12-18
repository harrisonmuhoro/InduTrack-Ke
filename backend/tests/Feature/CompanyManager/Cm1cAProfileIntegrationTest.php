<?php

namespace Tests\Feature\CompanyManager;

use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\Institution;
use App\Models\InstitutionSupervisor;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Cm1cAProfileIntegrationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Origin', 'http://localhost:5173');
    }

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

    private function createUserWithRoles(array $roles, array $overrides = []): User
    {
        $user = new User();
        $user->forceFill(array_merge([
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password123'),
            'email_verified_at' => now(),
            'is_active' => true,
        ], $overrides))->save();

        foreach ($roles as $roleName) {
            $roleId = $this->seedRole($roleName);
            DB::table('user_roles')->insertOrIgnore([
                'user_id' => $user->id,
                'role_id' => $roleId,
            ]);
        }

        return $user;
    }

    public function test_active_company_manager_loads_profile_with_role_and_context(): void
    {
        $company = Company::create(['name' => 'Safaricom Test', 'email' => 'hr@sftest.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRoles(['company'], [
            'name' => 'Safaricom Manager',
            'email' => 'mgr@sftest.ke',
            'company_id' => $company->id,
        ]);

        Sanctum::actingAs($manager);
        $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('user.id', $manager->id)
            ->assertJsonPath('role', 'company')
            ->assertJsonPath('context', 'Safaricom Manager')
            ->assertJsonPath('company.id', $company->id);
    }

    public function test_active_company_supervisor_loads_profile_with_role_and_context(): void
    {
        $company = Company::create(['name' => 'KCB Test', 'email' => 'hr@kcbtest.ke', 'is_verified' => true]);
        $supervisor = $this->createUserWithRoles(['company_supervisor'], [
            'name' => 'Jane Supervisor',
            'email' => 'jane@kcbtest.ke',
        ]);
        CompanySupervisor::create([
            'user_id' => $supervisor->id,
            'company_id' => $company->id,
            'is_active' => true,
        ]);

        Sanctum::actingAs($supervisor);
        $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('user.id', $supervisor->id)
            ->assertJsonPath('role', 'company_supervisor')
            ->assertJsonPath('context', 'Jane Supervisor (KCB Test)')
            ->assertJsonPath('company_supervisor.company.id', $company->id);
    }

    public function test_inactive_supervisor_with_mixed_roles_is_rejected_on_profile(): void
    {
        $company = Company::create(['name' => 'Mixed Test Co', 'email' => 'hr@mixedtest.ke', 'is_verified' => true]);
        $mixedManager = $this->createUserWithRoles(['company', 'company_supervisor'], [
            'email' => 'mixed.mgr@mixedtest.ke',
            'company_id' => $company->id,
        ]);
        CompanySupervisor::create([
            'user_id' => $mixedManager->id,
            'company_id' => $company->id,
            'is_active' => false,
        ]);

        Sanctum::actingAs($mixedManager);
        $this->getJson('/api/profile')
            ->assertStatus(403)
            ->assertJsonPath('message', 'Account is inactive or unavailable.');

        $mixedAdmin = $this->createUserWithRoles(['super_admin', 'company_supervisor'], [
            'email' => 'mixed.admin@mixedtest.ke',
        ]);
        CompanySupervisor::create([
            'user_id' => $mixedAdmin->id,
            'company_id' => $company->id,
            'is_active' => false,
        ]);

        Sanctum::actingAs($mixedAdmin);
        $this->getJson('/api/profile')
            ->assertStatus(403)
            ->assertJsonPath('message', 'Account is inactive or unavailable.');
    }

    public function test_student_academic_supervisor_and_institution_admin_retain_profile_access(): void
    {
        $institution = Institution::create([
            'name' => 'University of Nairobi Test',
            'email' => 'info@uonbi-test.ac.ke',
        ]);

        $studentUser = $this->createUserWithRoles(['student'], [
            'name' => 'John Student',
            'email' => 'john@student-test.ac.ke',
            'institution_id' => $institution->id,
        ]);
        Student::create([
            'user_id' => $studentUser->id,
            'institution_id' => $institution->id,
            'reg_number' => 'SCT-001',
            'program' => 'Computer Science',
        ]);

        Sanctum::actingAs($studentUser);
        $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('role', 'student')
            ->assertJsonPath('context', 'John Student (University of Nairobi Test)')
            ->assertJsonPath('student.user_id', $studentUser->id);

        $academicUser = $this->createUserWithRoles(['academic_supervisor'], [
            'name' => 'Dr. Alan',
            'email' => 'alan@uonbi-test.ac.ke',
            'institution_id' => $institution->id,
        ]);
        InstitutionSupervisor::create([
            'user_id' => $academicUser->id,
            'institution_id' => $institution->id,
            'department' => 'Computer Science',
        ]);

        Sanctum::actingAs($academicUser);
        $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('role', 'academic_supervisor')
            ->assertJsonPath('context', 'Dr. Alan (University of Nairobi Test)')
            ->assertJsonPath('academic_supervisor.user_id', $academicUser->id);

        $adminUser = $this->createUserWithRoles(['institution_admin'], [
            'name' => 'Admin User',
            'email' => 'admin@uonbi-test.ac.ke',
            'institution_id' => $institution->id,
        ]);

        Sanctum::actingAs($adminUser);
        $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('role', 'institution_admin')
            ->assertJsonPath('context', 'Admin User (University of Nairobi Test)')
            ->assertJsonPath('user.id', $adminUser->id);
    }

    public function test_active_company_manager_profile_update_continues_to_work(): void
    {
        $company = Company::create(['name' => 'Update Co', 'email' => 'hr@updateco.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRoles(['company'], [
            'name' => 'Original Manager',
            'email' => 'mgr@updateco.ke',
            'company_id' => $company->id,
        ]);

        Sanctum::actingAs($manager);
        $this->putJson('/api/profile', [
            'name' => 'Updated Manager',
            'phone' => '+254712345678',
            'description' => 'Updated description',
        ])->assertOk();

        $this->assertSame('Updated Manager', $manager->fresh()->name);
        $this->assertSame('Updated description', $company->fresh()->description);
    }

    public function test_active_mixed_role_account_resolves_primary_role_deterministically_supervisor_first(): void
    {
        $company = Company::create(['name' => 'Deterministic Co', 'email' => 'hr@detco.ke', 'is_verified' => true]);

        $supervisorFirst = $this->createUserWithRoles(['company_supervisor', 'company'], [
            'name' => 'Mixed Manager One',
            'email' => 'mixed1@detco.ke',
            'company_id' => $company->id,
        ]);
        CompanySupervisor::create([
            'user_id' => $supervisorFirst->id,
            'company_id' => $company->id,
            'is_active' => true,
        ]);

        $loginOne = $this->postJson('/api/auth/login', [
            'email' => 'mixed1@detco.ke',
            'password' => 'password123',
        ])->assertOk()
          ->assertJsonPath('role', 'company');

        Sanctum::actingAs($supervisorFirst);
        $profileOne = $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('role', 'company');

        $this->assertSame($loginOne->json('role'), $profileOne->json('role'));
        $this->assertSame($loginOne->json('context'), $profileOne->json('context'));
    }

    public function test_active_mixed_role_account_resolves_primary_role_deterministically_company_first(): void
    {
        $company = Company::create(['name' => 'Deterministic Co 2', 'email' => 'hr@detco2.ke', 'is_verified' => true]);

        $companyFirst = $this->createUserWithRoles(['company', 'company_supervisor'], [
            'name' => 'Mixed Manager Two',
            'email' => 'mixed2@detco.ke',
            'company_id' => $company->id,
        ]);
        CompanySupervisor::create([
            'user_id' => $companyFirst->id,
            'company_id' => $company->id,
            'is_active' => true,
        ]);

        $loginTwo = $this->postJson('/api/auth/login', [
            'email' => 'mixed2@detco.ke',
            'password' => 'password123',
        ])->assertOk()
          ->assertJsonPath('role', 'company');

        Sanctum::actingAs($companyFirst);
        $profileTwo = $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('role', 'company');

        $this->assertSame($loginTwo->json('role'), $profileTwo->json('role'));
        $this->assertSame($loginTwo->json('context'), $profileTwo->json('context'));
    }

    public function test_higher_scope_precedence_selects_super_admin_over_company_and_supervisor(): void
    {
        $company = Company::create(['name' => 'Precedence Co', 'email' => 'hr@prec.ke', 'is_verified' => true]);

        $superMixed = $this->createUserWithRoles(['company_supervisor', 'company', 'super_admin'], [
            'name' => 'Super Mixed',
            'email' => 'supermixed@detco.ke',
            'company_id' => $company->id,
        ]);
        CompanySupervisor::create([
            'user_id' => $superMixed->id,
            'company_id' => $company->id,
            'is_active' => true,
        ]);

        Sanctum::actingAs($superMixed);
        $this->getJson('/api/profile')
            ->assertOk()
            ->assertJsonPath('role', 'super_admin');
    }

    public function test_deactivating_supervisor_on_mixed_role_account_blocks_login_and_profile(): void
    {
        $company = Company::create(['name' => 'Deact Co', 'email' => 'hr@deactco.ke', 'is_verified' => true]);
        $mixed = $this->createUserWithRoles(['company_supervisor', 'company'], [
            'name' => 'Deactivated Mixed',
            'email' => 'deact@detco.ke',
            'company_id' => $company->id,
        ]);
        $supRecord = CompanySupervisor::create([
            'user_id' => $mixed->id,
            'company_id' => $company->id,
            'is_active' => false,
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'deact@detco.ke',
            'password' => 'password123',
        ])->assertStatus(403);

        Sanctum::actingAs($mixed->fresh());
        $this->getJson('/api/profile')->assertStatus(403);

        $this->assertFalse((bool) $supRecord->fresh()->is_active);
    }
}
