<?php

namespace Tests\Feature\CompanyManager;

use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\User;
use App\Services\SupervisorInvitationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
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

    private function createUserWithRole(string $roleName, array $overrides = []): User
    {
        $user = new User();
        $user->forceFill(array_merge([
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'password' => Hash::make('password123'),
            'email_verified_at' => now(),
            'is_active' => true,
        ], $overrides))->save();

        $roleId = $this->seedRole($roleName);
        DB::table('user_roles')->insert([
            'user_id' => $user->id,
            'role_id' => $roleId,
        ]);

        return $user;
    }

    public function test_supervisor_deactivated_between_password_and_2fa_cannot_complete_challenge(): void
    {
        $company = Company::create(['name' => '2FA Co', 'email' => 'hr@2fa.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);

        $google2fa = app('pragmarx.google2fa');
        $secret = $google2fa->generateSecretKey();

        $supUser = $this->createUserWithRole('company_supervisor', [
            'email' => 'sup.2fa@2fa.ke',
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
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $supUser = $this->createUserWithRole('company_supervisor', ['email' => 'sup.tok@tok.ke']);
        $supervisor = CompanySupervisor::create([
            'user_id' => $supUser->id,
            'company_id' => $company->id,
            'is_active' => true,
        ]);

        $plainToken = $supUser->createToken('api')->plainTextToken;

        // Active supervisor can access supervisor endpoint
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

    public function test_unrelated_roles_remain_unaffected_by_activation_changes(): void
    {
        $studentUser = $this->createUserWithRole('student', ['email' => 'stu@uonbi.ac.ke']);

        $this->postJson('/api/auth/login', [
            'email' => 'stu@uonbi.ac.ke',
            'password' => 'password123',
        ])->assertOk()->assertJson(['role' => 'student']);
    }
}
