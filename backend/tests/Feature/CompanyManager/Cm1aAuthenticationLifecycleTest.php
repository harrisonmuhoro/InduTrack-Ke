<?php

namespace Tests\Feature\CompanyManager;

use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\User;
use App\Services\SupervisorInvitationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Cm1aAuthenticationLifecycleTest extends TestCase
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

    private function attachRoles(User $user, array $roles): void
    {
        foreach ($roles as $roleName) {
            $roleId = $this->seedRole($roleName);
            DB::table('user_roles')->insertOrIgnore([
                'user_id' => $user->id,
                'role_id' => $roleId,
            ]);
        }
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

        $this->attachRoles($user, $roles);

        return $user;
    }

    public function test_inactive_supervisor_only_cannot_authenticate_or_access_protected_routes(): void
    {
        $company = Company::create(['name' => 'SupOnly Co', 'email' => 'hr@suponly.ke', 'is_verified' => true]);
        $supUser = $this->createUserWithRoles(['company_supervisor'], ['email' => 'sup.only@suponly.ke']);
        CompanySupervisor::create(['user_id' => $supUser->id, 'company_id' => $company->id, 'is_active' => false]);

        $this->postJson('/api/auth/login', [
            'email' => 'sup.only@suponly.ke',
            'password' => 'password123',
        ])->assertStatus(403);

        // Existing session / actingAs must also be blocked with 403
        Sanctum::actingAs($supUser);
        $this->getJson('/api/supervisors/students')->assertStatus(403);
    }

    public function test_inactive_supervisor_with_company_role_cannot_bypass_activation_check(): void
    {
        $company = Company::create(['name' => 'Mixed Co', 'email' => 'hr@mixed.ke', 'is_verified' => true]);
        $mixedUser = $this->createUserWithRoles(['company', 'company_supervisor'], [
            'email' => 'mixed.co@mixed.ke',
            'company_id' => $company->id,
        ]);
        CompanySupervisor::create(['user_id' => $mixedUser->id, 'company_id' => $company->id, 'is_active' => false]);

        $this->postJson('/api/auth/login', [
            'email' => 'mixed.co@mixed.ke',
            'password' => 'password123',
        ])->assertStatus(403);

        // Existing session must be blocked on both supervisor and company routes
        Sanctum::actingAs($mixedUser);
        $this->getJson('/api/supervisors/students')->assertStatus(403);
        $this->getJson('/api/companies/slots')->assertStatus(403);
    }

    public function test_inactive_supervisor_with_super_admin_role_cannot_bypass_activation_check(): void
    {
        $company = Company::create(['name' => 'Mixed Admin Co', 'email' => 'hr@mixedadmin.ke', 'is_verified' => true]);
        $mixedAdmin = $this->createUserWithRoles(['super_admin', 'company_supervisor'], [
            'email' => 'mixed.admin@mixedadmin.ke',
        ]);
        CompanySupervisor::create(['user_id' => $mixedAdmin->id, 'company_id' => $company->id, 'is_active' => false]);

        $this->postJson('/api/auth/login', [
            'email' => 'mixed.admin@mixedadmin.ke',
            'password' => 'password123',
        ])->assertStatus(403);

        Sanctum::actingAs($mixedAdmin);
        $this->getJson('/api/supervisors/students')->assertStatus(403);
        $this->getJson('/api/superadmin/system-stats')->assertStatus(403);
    }

    public function test_active_supervisor_can_authenticate_and_access_supervisor_routes(): void
    {
        $company = Company::create(['name' => 'Active Co', 'email' => 'hr@active.ke', 'is_verified' => true]);
        $supUser = $this->createUserWithRoles(['company_supervisor'], ['email' => 'active.sup@active.ke']);
        CompanySupervisor::create(['user_id' => $supUser->id, 'company_id' => $company->id, 'is_active' => true]);

        $this->postJson('/api/auth/login', [
            'email' => 'active.sup@active.ke',
            'password' => 'password123',
        ])->assertOk()->assertJsonPath('role', 'company_supervisor');

        $this->getJson('/api/supervisors/students')->assertOk();
    }

    public function test_supervisor_deactivated_between_password_and_2fa_cannot_complete_challenge(): void
    {
        $company = Company::create(['name' => '2FA Co', 'email' => 'hr@2fa.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRoles(['company'], ['company_id' => $company->id]);

        $google2fa = app('pragmarx.google2fa');
        $secret = $google2fa->generateSecretKey();

        $supUser = $this->createUserWithRoles(['company', 'company_supervisor'], [
            'email' => 'sup.2fa@2fa.ke',
            'company_id' => $company->id,
            'password' => Hash::make('password123'),
            'two_factor_enabled' => true,
            'google2fa_secret' => $secret,
        ]);
        $supervisor = CompanySupervisor::create([
            'user_id' => $supUser->id,
            'company_id' => $company->id,
            'is_active' => true,
        ]);

        // Step 1: password login starts pending 2FA challenge
        $this->postJson('/api/auth/login', [
            'email' => 'sup.2fa@2fa.ke',
            'password' => 'password123',
        ])->assertOk()->assertJson(['2fa_required' => true]);

        // Step 2: Manager deactivates supervisor before 2FA OTP is submitted
        app(SupervisorInvitationService::class)->deactivateSupervisor($manager, $supervisor, 'Left company');

        // Step 3: 2FA verification must fail with 403 and must not authenticate
        $otp = $google2fa->getCurrentOtp($secret);
        $this->postJson('/api/auth/2fa/verify', ['otp' => $otp])->assertStatus(403);
        $this->assertGuest();
    }

    public function test_existing_sanctum_token_is_blocked_on_deactivation_and_restored_on_reactivation(): void
    {
        $company = Company::create(['name' => 'Token Co', 'email' => 'hr@tok.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRoles(['company'], ['company_id' => $company->id]);
        $supUser = $this->createUserWithRoles(['company_supervisor'], ['email' => 'sup.tok@tok.ke']);
        $supervisor = CompanySupervisor::create([
            'user_id' => $supUser->id,
            'company_id' => $company->id,
            'is_active' => true,
        ]);

        $plainToken = $supUser->createToken('api')->plainTextToken;

        $this->withHeader('Authorization', 'Bearer ' . $plainToken)
            ->getJson('/api/supervisors/students')
            ->assertOk();

        // Deactivate supervisor (revokes tokens & blocks role middleware)
        $service = app(SupervisorInvitationService::class);
        $service->deactivateSupervisor($manager, $supervisor);
        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', 'Bearer ' . $plainToken)
            ->getJson('/api/supervisors/students')
            ->assertStatus(401);

        // Reactivate supervisor -> login & supervisor endpoints work again
        $service->reactivateSupervisor($manager, $supervisor);

        $this->postJson('/api/auth/login', [
            'email' => 'sup.tok@tok.ke',
            'password' => 'password123',
        ])->assertOk();

        $newToken = $supUser->fresh()->createToken('api')->plainTextToken;
        $this->withHeader('Authorization', 'Bearer ' . $newToken)
            ->getJson('/api/supervisors/students')
            ->assertOk();
    }

    public function test_normal_company_manager_without_supervisor_role_retains_access(): void
    {
        $company = Company::create(['name' => 'Normal Co', 'email' => 'hr@normal.ke', 'is_verified' => true]);
        $this->createUserWithRoles(['company'], [
            'email' => 'manager@normal.ke',
            'company_id' => $company->id,
        ]);

        $this->postJson('/api/auth/login', [
            'email' => 'manager@normal.ke',
            'password' => 'password123',
        ])->assertOk()->assertJsonPath('role', 'company');

        $this->getJson('/api/companies/slots')->assertOk();
    }

    public function test_normal_super_admin_without_supervisor_role_retains_access(): void
    {
        $this->createUserWithRoles(['super_admin'], ['email' => 'sa@indutrack.ke']);

        $this->postJson('/api/auth/login', [
            'email' => 'sa@indutrack.ke',
            'password' => 'password123',
        ])->assertOk()->assertJsonPath('role', 'super_admin');

        $this->getJson('/api/superadmin/system-stats')->assertOk();
    }

    public function test_unrelated_roles_remain_unaffected_by_activation_changes(): void
    {
        $this->createUserWithRoles(['student'], ['email' => 'stu@uonbi.ac.ke']);

        $this->postJson('/api/auth/login', [
            'email' => 'stu@uonbi.ac.ke',
            'password' => 'password123',
        ])->assertOk()->assertJson(['role' => 'student']);
    }
}
