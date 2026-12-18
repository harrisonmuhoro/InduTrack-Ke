<?php

namespace Tests\Feature\CompanyManager;

use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\CompanySupervisorInvitation;
use App\Models\User;
use App\Notifications\SupervisorInvitationNotification;
use App\Services\SupervisorInvitationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class Cm1aInvitationWorkflowTest extends TestCase
{
    use RefreshDatabase;

    private SupervisorInvitationService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = app(SupervisorInvitationService::class);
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

    public function test_manager_can_invite_and_supervisor_can_accept_with_secure_password_and_role(): void
    {
        Notification::fake();

        $company = Company::create(['name' => 'Safaricom PLC', 'email' => 'hr@saf.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);

        $issued = $this->service->invite($manager, 'Alice Supervisor', 'alice.sup@saf.ke', 'Engineering');
        $invitation = $issued['invitation'];
        $plainToken = $issued['plain_token'];

        // Notification dispatched
        Notification::assertSentOnDemand(SupervisorInvitationNotification::class);

        // Token is hashed at rest
        $this->assertNotEquals($plainToken, $invitation->token_hash);
        $this->assertSame(CompanySupervisorInvitation::hashToken($plainToken), $invitation->token_hash);

        // Accept invitation
        $supervisor = $this->service->accept($plainToken, 'StrongPass#2026');

        $this->assertTrue($supervisor->is_active);
        $this->assertSame($company->id, $supervisor->company_id);
        $this->assertSame('Engineering', $supervisor->department);
        $this->assertTrue(Hash::check('StrongPass#2026', $supervisor->user->password));
        $this->assertNotNull($supervisor->user->email_verified_at);

        // Only company_supervisor role is assigned
        $roles = $supervisor->user->roles()->pluck('name')->all();
        $this->assertSame(['company_supervisor'], $roles);

        // Invitation is marked accepted and cannot be replayed
        $this->assertNotNull($invitation->fresh()->accepted_at);
        $this->expectException(ValidationException::class);
        $this->service->accept($plainToken, 'AnotherPass#2026');
    }

    public function test_public_acceptance_endpoint_completes_invitation_onboarding(): void
    {
        Notification::fake();

        $company = Company::create(['name' => 'Endpoint Co', 'email' => 'hr@endpoint.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $issued = $this->service->invite($manager, 'Endpoint Supervisor', 'endpoint.sup@company.ke', 'Operations');

        $response = $this->postJson('/api/auth/supervisor-invitations/accept', [
            'token'                 => $issued['plain_token'],
            'name'                  => 'Endpoint Supervisor',
            'password'              => 'StrongPass#2026',
            'password_confirmation' => 'StrongPass#2026',
        ]);

        $response->assertCreated()
            ->assertJsonPath('message', 'Invitation accepted. You can now sign in as an Industry Supervisor.')
            ->assertJsonPath('supervisor.department', 'Operations');

        $this->assertDatabaseHas('company_supervisor_invitations', [
            'id' => $issued['invitation']->id,
        ]);
        $this->assertNotNull($issued['invitation']->fresh()->accepted_at);
    }

    public function test_manager_can_resend_an_unaccepted_invitation_and_previous_link_is_revoked(): void
    {
        Notification::fake();

        $company = Company::create(['name' => 'Resend Co', 'email' => 'hr@resend.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $issued = $this->service->invite($manager, 'Resend Supervisor', 'resend.sup@company.ke', 'Operations');

        \Laravel\Sanctum\Sanctum::actingAs($manager);
        $response = $this->patchJson("/api/company-manager/supervisor-invitations/{$issued['invitation']->id}/resend");

        $response->assertCreated()
            ->assertJsonPath('message', 'Supervisor invitation resent successfully.')
            ->assertJsonPath('invitation.email', 'resend.sup@company.ke');
        $this->assertNotNull($issued['invitation']->fresh()->revoked_at);
        $this->assertDatabaseCount('company_supervisor_invitations', 2);
    }

    public function test_expired_and_revoked_invitations_are_rejected_and_do_not_activate_account(): void
    {
        Notification::fake();

        $company = Company::create(['name' => 'KCB', 'email' => 'hr@kcb.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);

        $expired = $this->service->invite($manager, 'Expired Sup', 'expired@kcb.ke');
        $expired['invitation']->update(['expires_at' => now()->subMinute()]);

        try {
            $this->service->accept($expired['plain_token'], 'StrongPass#2026');
            $this->fail('Expired invitation should be rejected.');
        } catch (ValidationException $e) {
            $this->assertNull(User::where('email', 'expired@kcb.ke')->first());
        }

        $revoked = $this->service->invite($manager, 'Revoked Sup', 'revoked@kcb.ke');
        $this->service->revoke($manager, $revoked['invitation']);

        try {
            $this->service->accept($revoked['plain_token'], 'StrongPass#2026');
            $this->fail('Revoked invitation should be rejected.');
        } catch (ValidationException $e) {
            $this->assertNull(User::where('email', 'revoked@kcb.ke')->first());
        }
    }

    public function test_replacing_invitation_invalidates_previous_token(): void
    {
        Notification::fake();

        $company = Company::create(['name' => 'Equity', 'email' => 'hr@equity.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);

        $first = $this->service->invite($manager, 'Sup One', 'sup1@equity.ke');
        $second = $this->service->invite($manager, 'Sup One', 'sup1@equity.ke');

        $this->assertNotNull($first['invitation']->fresh()->revoked_at);
        $this->assertNull($second['invitation']->fresh()->revoked_at);

        // First token must fail
        try {
            $this->service->accept($first['plain_token'], 'StrongPass#2026');
            $this->fail('Replaced invitation token should be invalid.');
        } catch (ValidationException $e) {
            $this->assertNull(User::where('email', 'sup1@equity.ke')->first());
        }

        // Second token succeeds
        $supervisor = $this->service->accept($second['plain_token'], 'StrongPass#2026');
        $this->assertTrue($supervisor->is_active);
    }

    public function test_cannot_invite_existing_account_with_incompatible_role_or_foreign_company(): void
    {
        Notification::fake();

        $companyA = Company::create(['name' => 'Company A', 'email' => 'hra@test.ke', 'is_verified' => true]);
        $companyB = Company::create(['name' => 'Company B', 'email' => 'hrb@test.ke', 'is_verified' => true]);
        $managerA = $this->createUserWithRole('company', ['company_id' => $companyA->id]);

        // Existing student cannot be invited as supervisor
        $this->createUserWithRole('student', ['email' => 'student@uonbi.ac.ke']);
        try {
            $this->service->invite($managerA, 'Student', 'student@uonbi.ac.ke');
            $this->fail('Student account should not be invitable as supervisor.');
        } catch (ValidationException $e) {
            $this->assertArrayHasKey('email', $e->errors());
        }

        // Existing supervisor at Company B cannot be invited by Company A
        $supBUser = $this->createUserWithRole('company_supervisor', ['email' => 'supb@companyb.ke']);
        CompanySupervisor::create(['user_id' => $supBUser->id, 'company_id' => $companyB->id, 'is_active' => true]);

        $this->expectException(ValidationException::class);
        $this->service->invite($managerA, 'Foreign Sup', 'supb@companyb.ke');
    }

    public function test_single_use_acceptance_under_concurrent_processes(): void
    {
        Notification::fake();

        $useMysql = env('CM_INVITATION_CONCURRENCY_DB') === 'mysql';
        $dbPath = $useMysql ? null : tempnam(sys_get_temp_dir(), 'indutrack_concurrent_') . '.sqlite';
        if ($dbPath) {
            touch($dbPath);
        }

        try {
            $env = [
                'DB_CONNECTION' => $useMysql ? 'mysql' : 'sqlite',
                'DB_DATABASE' => $useMysql ? env('DB_DATABASE') : $dbPath,
            ];
            $procEnv = array_filter(array_merge($_ENV, $_SERVER, $env), 'is_scalar');

            // Setup schema & invitation in an isolated child process so RefreshDatabase's :memory: DB is untouched
            $setupCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
Illuminate\Support\Facades\Artisan::call('migrate:fresh');
$company = App\Models\Company::create(['name' => 'Concurrent Co', 'email' => 'hr@conc.ke', 'is_verified' => true]);
$manager = new App\Models\User();
$manager->forceFill([
    'name' => 'Manager',
    'email' => 'mgr@conc.ke',
    'password' => Illuminate\Support\Facades\Hash::make('password123'),
    'email_verified_at' => now(),
    'company_id' => $company->id,
    'is_active' => true,
])->save();
$roleId = Illuminate\Support\Facades\DB::table('roles')->insertGetId([
    'name' => 'company', 'description' => 'company', 'created_at' => now(), 'updated_at' => now(),
]);
Illuminate\Support\Facades\DB::table('user_roles')->insert(['user_id' => $manager->id, 'role_id' => $roleId]);
Illuminate\Support\Facades\Notification::fake();
$issued = app(App\Services\SupervisorInvitationService::class)->invite($manager, 'Race Sup', 'race@conc.ke');
echo $issued['plain_token'];
PHP;
            $setupFile = tempnam(sys_get_temp_dir(), 'setup_worker_') . '.php';
            file_put_contents($setupFile, "<?php\n" . $setupCode);
            $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
            $sp = proc_open([PHP_BINARY, $setupFile], $descriptors, $spPipes, base_path(), $procEnv);
            $token = trim((string) stream_get_contents($spPipes[1]));
            $setupErr = stream_get_contents($spPipes[2]);
            fclose($spPipes[0]); fclose($spPipes[1]); fclose($spPipes[2]);
            $setupCodeExit = proc_close($sp);
            @unlink($setupFile);
            $this->assertSame(0, $setupCodeExit, "Setup failed: {$setupErr}");
            $this->assertNotEmpty($token);

            // Spawn two concurrent PHP processes attempting to accept the same token simultaneously
            $workerCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
try {
    app(App\Services\SupervisorInvitationService::class)->accept($argv[1], 'StrongPass#2026');
    echo "OK\n";
    exit(0);
} catch (Throwable $e) {
    echo "ERR:" . $e->getMessage() . "\n";
    exit(1);
}
PHP;
            $workerFile = tempnam(sys_get_temp_dir(), 'accept_worker_') . '.php';
            file_put_contents($workerFile, "<?php\n" . $workerCode);

            $p1 = proc_open([PHP_BINARY, $workerFile, $token], $descriptors, $pipes1, base_path(), $procEnv);
            $p2 = proc_open([PHP_BINARY, $workerFile, $token], $descriptors, $pipes2, base_path(), $procEnv);

            $out1 = stream_get_contents($pipes1[1]);
            $out2 = stream_get_contents($pipes2[1]);
            fclose($pipes1[0]); fclose($pipes1[1]); fclose($pipes1[2]);
            fclose($pipes2[0]); fclose($pipes2[1]); fclose($pipes2[2]);

            $code1 = proc_close($p1);
            $code2 = proc_close($p2);

            @unlink($workerFile);

            $successCount = ($code1 === 0 ? 1 : 0) + ($code2 === 0 ? 1 : 0);
            $this->assertSame(1, $successCount, "Expected exactly 1 concurrent acceptance to succeed. Out1={$out1} Out2={$out2}");
        } finally {
            if ($dbPath) {
                @unlink($dbPath);
            }
        }
    }
}
