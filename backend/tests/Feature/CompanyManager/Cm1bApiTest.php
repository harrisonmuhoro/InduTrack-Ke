<?php

namespace Tests\Feature\CompanyManager;

use App\Models\Application;
use App\Models\AttachmentPeriod;
use App\Models\AttachmentSlot;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\Evaluation;
use App\Models\Placement;
use App\Models\PlacementSupervisorHistory;
use App\Models\Student;
use App\Models\User;
use App\Models\WeeklyLog;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Cm1bApiTest extends TestCase
{
    use RefreshDatabase;

    private function seedRole(string $name): int
    {
        $existing = DB::table('roles')->where('name', $name)->value('id');
        if ($existing) {
            return (int) $existing;
        }

        return (int) DB::table('roles')->insertGetId([
            'name'        => $name,
            'description' => $name,
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);
    }

    private function createUserWithRoles(array $roles, array $overrides = []): User
    {
        $user = new User();
        $user->forceFill(array_merge([
            'name'              => fake()->name(),
            'email'             => fake()->unique()->safeEmail(),
            'password'          => Hash::make('password123'),
            'email_verified_at' => now(),
            'is_active'         => true,
        ], $overrides))->save();

        foreach ($roles as $roleName) {
            DB::table('user_roles')->insertOrIgnore([
                'user_id' => $user->id,
                'role_id' => $this->seedRole($roleName),
            ]);
        }

        return $user;
    }

    private function createStudent(?string $regNumber = null): Student
    {
        $instId = DB::table('institutions')->insertGetId([
            'name'       => 'University of Nairobi',
            'domain'     => fake()->unique()->domainName(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $user = $this->createUserWithRoles(['student']);

        return Student::create([
            'user_id'        => $user->id,
            'institution_id' => $instId,
            'reg_number'     => $regNumber ?? ('P15/' . fake()->unique()->numerify('####') . '/2026'),
            'department'     => 'Computing',
            'year_of_study'  => 3,
        ]);
    }

    public function test_unauthenticated_and_non_manager_roles_are_rejected_across_manager_endpoints(): void
    {
        $company = Company::create(['name' => 'Safaricom', 'email' => 'hr@saf.ke', 'is_verified' => true]);
        $supervisorUser = $this->createUserWithRoles(['company_supervisor']);
        CompanySupervisor::create(['user_id' => $supervisorUser->id, 'company_id' => $company->id, 'is_active' => true]);

        $studentUser = $this->createUserWithRoles(['student']);
        $instAdmin = $this->createUserWithRoles(['institution_admin']);

        // Unauthenticated
        $this->getJson('/api/company-manager/dashboard')->assertStatus(401);
        $this->getJson('/api/company-manager/company')->assertStatus(401);

        // Industry supervisor blocked from all manager endpoints
        Sanctum::actingAs($supervisorUser);
        $this->getJson('/api/company-manager/dashboard')->assertStatus(403);
        $this->getJson('/api/company-manager/company')->assertStatus(403);
        $this->postJson('/api/company-manager/slots', ['department' => 'IT', 'capacity' => 2])->assertStatus(403);
        $this->getJson('/api/company-manager/applicants')->assertStatus(403);
        $this->getJson('/api/company-manager/placements')->assertStatus(403);
        $this->getJson('/api/company-manager/supervisors')->assertStatus(403);
        $this->getJson('/api/company-manager/reports')->assertStatus(403);

        // Student and Institution Admin blocked
        Sanctum::actingAs($studentUser);
        $this->getJson('/api/company-manager/dashboard')->assertStatus(403);

        Sanctum::actingAs($instAdmin);
        $this->getJson('/api/company-manager/dashboard')->assertStatus(403);

        // Inactive mixed-role user (company + company_supervisor) blocked
        $mixed = $this->createUserWithRoles(['company', 'company_supervisor'], ['company_id' => $company->id]);
        CompanySupervisor::create(['user_id' => $mixed->id, 'company_id' => $company->id, 'is_active' => false]);
        Sanctum::actingAs($mixed);
        $this->getJson('/api/company-manager/dashboard')->assertStatus(403);
    }

    public function test_company_profile_retrieval_allowlisted_updates_and_cross_company_isolation(): void
    {
        $companyA = Company::create(['name' => 'Company A', 'email' => 'a@test.ke', 'is_verified' => false]);
        $companyB = Company::create(['name' => 'Company B', 'email' => 'b@test.ke', 'is_verified' => true]);
        $managerA = $this->createUserWithRoles(['company'], ['company_id' => $companyA->id]);

        Sanctum::actingAs($managerA);

        $this->getJson('/api/company-manager/company')
            ->assertOk()
            ->assertJsonPath('id', $companyA->id)
            ->assertJsonPath('name', 'Company A');

        // Attempt to mutate privileged fields (is_verified, id, email) alongside valid fields
        $this->putJson('/api/company-manager/company', [
            'id'          => $companyB->id,
            'name'        => 'Company A Updated',
            'county'      => 'Nairobi',
            'website'     => 'https://companya.co.ke',
            'is_verified' => true,
            'email'       => 'hijack@test.ke',
        ])
            ->assertOk()
            ->assertJsonPath('id', $companyA->id)
            ->assertJsonPath('name', 'Company A Updated')
            ->assertJsonPath('county', 'Nairobi')
            ->assertJsonPath('is_verified', false)
            ->assertJsonPath('email', 'a@test.ke');

        $this->assertSame('Company B', $companyB->fresh()->name);
    }

    public function test_slots_crud_closure_capacity_guards_and_closed_slot_application_rejection(): void
    {
        $companyA = Company::create(['name' => 'Company A', 'email' => 'a@test.ke', 'is_verified' => true]);
        $companyB = Company::create(['name' => 'Company B', 'email' => 'b@test.ke', 'is_verified' => true]);
        $managerA = $this->createUserWithRoles(['company'], ['company_id' => $companyA->id]);
        $managerB = $this->createUserWithRoles(['company'], ['company_id' => $companyB->id]);

        $slotB = AttachmentSlot::create([
            'company_id' => $companyB->id,
            'department' => 'Finance',
            'capacity'   => 3,
            'status'     => 'open',
        ]);

        Sanctum::actingAs($managerA);

        // Create slot (ignores client-supplied company_id)
        $createRes = $this->postJson('/api/company-manager/slots', [
            'company_id'     => $companyB->id,
            'department'     => 'Software Engineering',
            'capacity'       => 2,
            'has_stipend'    => true,
            'stipend_amount' => 25000,
        ])->assertStatus(201);

        $slotAId = $createRes->json('data.id');
        $this->assertSame($companyA->id, AttachmentSlot::findOrFail($slotAId)->company_id);

        // Cross-company slot access denied (404 to prevent ID enumeration)
        $this->getJson("/api/company-manager/slots/{$slotB->id}")->assertStatus(404);
        $this->putJson("/api/company-manager/slots/{$slotB->id}", ['capacity' => 10])->assertStatus(404);
        $this->patchJson("/api/company-manager/slots/{$slotB->id}/close")->assertStatus(404);

        // Student applies to slot A
        $student1 = $this->createStudent();
        $student2 = $this->createStudent();
        Sanctum::actingAs($student1->user);
        $this->postJson('/api/applications', ['slot_id' => $slotAId])->assertStatus(201);
        $app1 = Application::where('student_id', $student1->id)->firstOrFail();

        // Manager A accepts student1 -> capacity 2, accepted 1
        Sanctum::actingAs($managerA);
        $this->patchJson("/api/company-manager/applicants/{$app1->id}/status", ['status' => 'accepted'])
            ->assertOk()
            ->assertJsonPath('status', 'accepted');

        // Cannot reduce capacity below 1 accepted application
        $this->putJson("/api/company-manager/slots/{$slotAId}", ['capacity' => 0])->assertStatus(422);

        // Close slot A -> preserves existing application, does not delete or mutate it
        $this->patchJson("/api/company-manager/slots/{$slotAId}/close")
            ->assertOk()
            ->assertJsonPath('status', 'closed');
        $this->assertSame('accepted', $app1->fresh()->status);

        // New application to closed slot is rejected
        Sanctum::actingAs($student2->user);
        $this->postJson('/api/applications', ['slot_id' => $slotAId])->assertStatus(422);

        // Resolved rule: existing pending applications submitted before closure can still be accepted within capacity
        $pendingStudent = $this->createStudent();
        $pendingApp = Application::create([
            'student_id' => $pendingStudent->id,
            'slot_id'    => $slotAId,
            'status'     => 'submitted',
        ]);
        Sanctum::actingAs($managerA);
        $this->patchJson("/api/company-manager/applicants/{$pendingApp->id}/status", ['status' => 'accepted'])
            ->assertOk()
            ->assertJsonPath('status', 'accepted');

        // Manager B sees only Company B slots
        Sanctum::actingAs($managerB);
        $this->getJson('/api/company-manager/slots')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $slotB->id);
    }

    public function test_application_transitions_serialization_and_concurrent_capacity_enforcement(): void
    {
        $company = Company::create(['name' => 'Cap Co', 'email' => 'hr@cap.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRoles(['company'], ['company_id' => $company->id]);
        $slot = AttachmentSlot::create([
            'company_id' => $company->id,
            'department' => 'Cloud',
            'capacity'   => 1,
            'status'     => 'open',
        ]);

        $s1 = $this->createStudent();
        $s2 = $this->createStudent();
        $app1 = Application::create(['student_id' => $s1->id, 'slot_id' => $slot->id, 'status' => 'submitted']);
        $app2 = Application::create(['student_id' => $s2->id, 'slot_id' => $slot->id, 'status' => 'submitted']);

        Sanctum::actingAs($manager);

        // Serialization check: no password/2FA/token leaks
        $detail = $this->getJson("/api/company-manager/applicants/{$app1->id}")
            ->assertOk()
            ->assertJsonMissingPath('student.user.password')
            ->assertJsonMissingPath('student.user.google2fa_secret');
        $this->assertSame($s1->reg_number, $detail->json('student.reg_number'));

        // Accept app1 -> 200 and creates AuditLog
        $this->patchJson("/api/company-manager/applicants/{$app1->id}/status", ['status' => 'accepted'])
            ->assertOk()
            ->assertJsonPath('status', 'accepted');
        $this->assertSame(1, AuditLog::where('action', 'application.status_updated')->count());

        // Invalid backward transition (accepted -> shortlisted) -> 422
        $this->patchJson("/api/company-manager/applicants/{$app1->id}/status", ['status' => 'shortlisted'])
            ->assertStatus(422);

        // Second acceptance exceeds capacity 1 -> 422
        $this->patchJson("/api/company-manager/applicants/{$app2->id}/status", ['status' => 'accepted'])
            ->assertStatus(422);
    }

    public function test_concurrent_application_acceptance_respects_slot_capacity(): void
    {
        $dbPath = tempnam(sys_get_temp_dir(), 'indutrack_cap_') . '.sqlite';
        touch($dbPath);

        try {
            $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
            $procEnv = array_filter(array_merge($_ENV, $_SERVER, [
                'DB_CONNECTION' => 'sqlite',
                'DB_DATABASE'   => $dbPath,
            ]), 'is_scalar');

            $setupCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
Illuminate\Support\Facades\Artisan::call('migrate:fresh');
$company = App\Models\Company::create(['name' => 'Race Cap Co', 'email' => 'hr@racecap.ke', 'is_verified' => true]);
$manager = new App\Models\User();
$manager->forceFill([
    'name' => 'Manager', 'email' => 'mgr@racecap.ke',
    'password' => Illuminate\Support\Facades\Hash::make('password123'),
    'email_verified_at' => now(), 'company_id' => $company->id, 'is_active' => true,
])->save();
$slot = App\Models\AttachmentSlot::create([
    'company_id' => $company->id, 'department' => 'Security', 'capacity' => 1, 'status' => 'open',
]);
$instId = Illuminate\Support\Facades\DB::table('institutions')->insertGetId([
    'name' => 'UoN', 'domain' => 'uon.ac.ke', 'created_at' => now(), 'updated_at' => now(),
]);
$apps = [];
foreach (['s1@uon.ac.ke' => 'P15/1001/2026', 's2@uon.ac.ke' => 'P15/1002/2026'] as $email => $reg) {
    $u = new App\Models\User();
    $u->forceFill(['name' => $reg, 'email' => $email, 'password' => Illuminate\Support\Facades\Hash::make('password123'), 'email_verified_at' => now(), 'is_active' => true])->save();
    $s = App\Models\Student::create(['user_id' => $u->id, 'institution_id' => $instId, 'reg_number' => $reg]);
    $apps[] = App\Models\Application::create(['student_id' => $s->id, 'slot_id' => $slot->id, 'status' => 'submitted'])->id;
}
echo json_encode(['manager_id' => $manager->id, 'app1_id' => $apps[0], 'app2_id' => $apps[1]]);
PHP;
            $setupFile = tempnam(sys_get_temp_dir(), 'cap_setup_') . '.php';
            file_put_contents($setupFile, "<?php\n" . $setupCode);
            $sp = proc_open([PHP_BINARY, $setupFile], $descriptors, $spPipes, base_path(), $procEnv);
            $setupOut = trim((string) stream_get_contents($spPipes[1]));
            $setupErr = stream_get_contents($spPipes[2]);
            fclose($spPipes[0]); fclose($spPipes[1]); fclose($spPipes[2]);
            $setupExit = proc_close($sp);
            @unlink($setupFile);
            $this->assertSame(0, $setupExit, "Setup failed: {$setupErr}");
            $ids = json_decode($setupOut, true);

            $workerCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
try {
    $manager = App\Models\User::findOrFail((int) $argv[1]);
    $application = App\Models\Application::findOrFail((int) $argv[2]);
    app(App\Services\ApplicationDecisionService::class)->decide($manager, $application, 'accepted');
    echo "OK\n";
    exit(0);
} catch (Throwable $e) {
    echo "ERR:" . $e->getMessage() . "\n";
    exit(1);
}
PHP;
            $workerFile = tempnam(sys_get_temp_dir(), 'cap_worker_') . '.php';
            file_put_contents($workerFile, "<?php\n" . $workerCode);

            $p1 = proc_open([PHP_BINARY, $workerFile, (string) $ids['manager_id'], (string) $ids['app1_id']], $descriptors, $pipes1, base_path(), $procEnv);
            $p2 = proc_open([PHP_BINARY, $workerFile, (string) $ids['manager_id'], (string) $ids['app2_id']], $descriptors, $pipes2, base_path(), $procEnv);

            $out1 = stream_get_contents($pipes1[1]);
            $out2 = stream_get_contents($pipes2[1]);
            fclose($pipes1[0]); fclose($pipes1[1]); fclose($pipes1[2]);
            fclose($pipes2[0]); fclose($pipes2[1]); fclose($pipes2[2]);

            $code1 = proc_close($p1);
            $code2 = proc_close($p2);
            @unlink($workerFile);

            $successes = ($code1 === 0 ? 1 : 0) + ($code2 === 0 ? 1 : 0);
            $this->assertSame(1, $successes, "Expected exactly 1 concurrent acceptance to succeed. Out1={$out1} Out2={$out2}");
        } finally {
            @unlink($dbPath);
        }
    }

    public function test_supervisor_lifecycle_assignment_unassignment_and_manager_restrictions(): void
    {
        Notification::fake();

        $companyA = Company::create(['name' => 'Company A', 'email' => 'a@test.ke', 'is_verified' => true]);
        $companyB = Company::create(['name' => 'Company B', 'email' => 'b@test.ke', 'is_verified' => true]);
        $managerA = $this->createUserWithRoles(['company'], ['company_id' => $companyA->id]);

        $supA1User = $this->createUserWithRoles(['company_supervisor']);
        $supA1 = CompanySupervisor::create(['user_id' => $supA1User->id, 'company_id' => $companyA->id, 'is_active' => true]);
        $supBUser = $this->createUserWithRoles(['company_supervisor']);
        $supB = CompanySupervisor::create(['user_id' => $supBUser->id, 'company_id' => $companyB->id, 'is_active' => true]);

        $student = $this->createStudent();
        $placementA = Placement::create(['student_id' => $student->id, 'company_id' => $companyA->id, 'status' => 'active']);
        $placementB = Placement::create(['student_id' => $this->createStudent()->id, 'company_id' => $companyB->id, 'status' => 'active']);

        Sanctum::actingAs($managerA);

        // Manager cannot submit supervisor weekly logs or evaluations
        $this->postJson('/api/supervisors/weekly-logs', [
            'placement_id'     => $placementA->id,
            'week_number'      => 1,
            'conduct_score'    => 5,
            'attendance_score' => 5,
        ])->assertStatus(403);

        // Invite supervisor via API (raw token never returned in response)
        $inviteRes = $this->postJson('/api/company-manager/supervisors/invitations', [
            'name'       => 'New Sup',
            'email'      => 'newsup@companya.ke',
            'department' => 'Engineering',
        ])->assertStatus(201);
        $inviteRes->assertJsonMissingPath('invitation.token_hash')
            ->assertJsonMissingPath('plain_token');

        // Assign supA1 to placementA
        $this->putJson("/api/company-manager/placements/{$placementA->id}/supervisor", [
            'company_supervisor_id' => $supA1->id,
            'reason'                => 'Initial assignment',
        ])->assertOk()->assertJsonPath('company_supervisor_id', $supA1->id);

        // Create weekly log & evaluation authored by supA1
        $log = WeeklyLog::create([
            'placement_id'          => $placementA->id,
            'company_supervisor_id' => $supA1->id,
            'week_number'           => 1,
            'conduct_score'         => 5,
            'attendance_score'      => 5,
        ]);
        $eval = Evaluation::create([
            'placement_id'       => $placementA->id,
            'evaluator_id'       => $supA1User->id,
            'evaluator_type'     => 'company_supervisor',
            'score_punctuality'  => 5,
            'score_attitude'     => 5,
            'score_technical'    => 5,
            'score_teamwork'     => 5,
            'score_communication'=> 5,
            'total_score'        => 5.00,
            'submitted_at'       => now(),
        ]);

        // Cross-company assignment rejected
        $this->putJson("/api/company-manager/placements/{$placementA->id}/supervisor", [
            'company_supervisor_id' => $supB->id,
        ])->assertStatus(403);
        $this->putJson("/api/company-manager/placements/{$placementB->id}/supervisor", [
            'company_supervisor_id' => $supA1->id,
        ])->assertStatus(404);

        // Unassign supervisor -> history recorded, weekly log & evaluation preserved
        $this->deleteJson("/api/company-manager/placements/{$placementA->id}/supervisor", [
            'reason' => 'Reorganizing team',
        ])->assertOk()->assertJsonPath('company_supervisor_id', null);

        // Repeated unassignment rejected with 422
        $this->deleteJson("/api/company-manager/placements/{$placementA->id}/supervisor")
            ->assertStatus(422);

        $this->assertSame(2, PlacementSupervisorHistory::where('placement_id', $placementA->id)->count());
        $this->assertSame($supA1->id, $log->fresh()->company_supervisor_id);
        $this->assertSame($supA1User->id, $eval->fresh()->evaluator_id);

        // Deactivate & reactivate supA1
        $this->patchJson("/api/company-manager/supervisors/{$supA1->id}/deactivate", ['reason' => 'On leave'])
            ->assertOk()
            ->assertJsonPath('is_active', false);

        // Inactive supervisor cannot be assigned
        $this->putJson("/api/company-manager/placements/{$placementA->id}/supervisor", [
            'company_supervisor_id' => $supA1->id,
        ])->assertStatus(422);

        $this->patchJson("/api/company-manager/supervisors/{$supA1->id}/activate")
            ->assertOk()
            ->assertJsonPath('is_active', true);
    }

    public function test_dashboard_and_reports_return_accurate_company_scoped_aggregates_and_validate_filters(): void
    {
        $companyA = Company::create(['name' => 'Alpha Co', 'email' => 'alpha@test.ke', 'is_verified' => true]);
        $companyB = Company::create(['name' => 'Beta Co', 'email' => 'beta@test.ke', 'is_verified' => true]);
        $managerA = $this->createUserWithRoles(['company'], ['company_id' => $companyA->id]);

        $instId = DB::table('institutions')->insertGetId([
            'name'       => 'UoN Report',
            'domain'     => 'uon-report.ac.ke',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        $periodId = DB::table('attachment_periods')->insertGetId([
            'institution_id' => $instId,
            'name'           => '2026 Q3',
            'start_date'     => '2026-07-01',
            'end_date'       => '2026-09-30',
            'is_active'      => true,
            'created_at'     => now(),
            'updated_at'     => now(),
        ]);
        $period = AttachmentPeriod::findOrFail($periodId);

        Sanctum::actingAs($managerA);

        // Empty-state check
        $this->getJson('/api/company-manager/dashboard')
            ->assertOk()
            ->assertJsonPath('metrics.active_opportunities', 0)
            ->assertJsonPath('metrics.total_applicants', 0)
            ->assertJsonPath('metrics.active_placements', 0);

        // Populate Company A and Company B data
        $slotA = AttachmentSlot::create([
            'company_id'     => $companyA->id,
            'period_id'      => $period->id,
            'department'     => 'Engineering',
            'capacity'       => 2,
            'has_stipend'    => true,
            'stipend_amount' => 15000.50,
            'status'         => 'open',
        ]);
        $slotB = AttachmentSlot::create([
            'company_id' => $companyB->id,
            'department' => 'Sales',
            'capacity'   => 5,
            'status'     => 'open',
        ]);

        $supA = CompanySupervisor::create([
            'user_id'    => $this->createUserWithRoles(['company_supervisor'])->id,
            'company_id' => $companyA->id,
            'is_active'  => true,
        ]);
        $supB = CompanySupervisor::create([
            'user_id'    => $this->createUserWithRoles(['company_supervisor'])->id,
            'company_id' => $companyB->id,
            'is_active'  => true,
        ]);

        Application::create(['student_id' => $this->createStudent()->id, 'slot_id' => $slotA->id, 'status' => 'submitted']);
        Application::create(['student_id' => $this->createStudent()->id, 'slot_id' => $slotA->id, 'status' => 'accepted']);
        Application::create(['student_id' => $this->createStudent()->id, 'slot_id' => $slotB->id, 'status' => 'accepted']);

        Placement::create([
            'student_id'            => $this->createStudent()->id,
            'company_id'            => $companyA->id,
            'period_id'             => $period->id,
            'company_supervisor_id' => $supA->id,
            'status'                => 'active',
        ]);
        Placement::create([
            'student_id' => $this->createStudent()->id,
            'company_id' => $companyA->id,
            'period_id'  => $period->id,
            'status'     => 'completed',
        ]);
        Placement::create([
            'student_id' => $this->createStudent()->id,
            'company_id' => $companyB->id,
            'status'     => 'active',
        ]);

        $this->getJson('/api/company-manager/dashboard')
            ->assertOk()
            ->assertJsonPath('metrics.active_opportunities', 1)
            ->assertJsonPath('metrics.total_applicants', 2)
            ->assertJsonPath('metrics.pending_applications', 1)
            ->assertJsonPath('metrics.accepted_applications', 1)
            ->assertJsonPath('metrics.active_placements', 1)
            ->assertJsonPath('metrics.completed_placements', 1)
            ->assertJsonPath('metrics.active_supervisors', 1)
            ->assertJsonPath('metrics.unassigned_placements', 1);

        $this->getJson("/api/company-manager/reports?period_id={$period->id}")
            ->assertOk()
            ->assertJsonPath('summary.slots.total', 1)
            ->assertJsonPath('summary.slots.committed_stipend_budget', '30001.00')
            ->assertJsonPath('summary.applications.total', 2)
            ->assertJsonPath('summary.placements.total', 2)
            ->assertJsonPath('filter_scopes.company_supervisor_id.0', 'placements')
            ->assertJsonPath('filter_scopes.company_supervisor_id.1', 'supervisor_workload');

        $this->getJson("/api/company-manager/reports?period_id={$period->id}&company_supervisor_id={$supA->id}&status=active")
            ->assertOk()
            ->assertJsonPath('summary.placements.total', 1)
            ->assertJsonPath('summary.placements.active', 1)
            ->assertJsonPath('supervisors.0.active_placements_count', 1)
            ->assertJsonPath('supervisors.0.total_placements_count', 1);

        // Invalid filter combinations rejected
        $this->getJson('/api/company-manager/reports?from_date=2026-10-01&to_date=2026-09-01')
            ->assertStatus(422);
        $this->getJson("/api/company-manager/reports?company_supervisor_id={$supB->id}")
            ->assertStatus(404);
    }

    public function test_reports_preserve_exact_decimal_precision_without_float_rounding(): void
    {
        $company = Company::create(['name' => 'Decimal Co', 'email' => 'dec@test.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRoles(['company'], ['company_id' => $company->id]);

        // Values that expose IEEE-754 float64 precision loss:
        // 99999999.99 * 1000000 = 99999999990000.00
        // + 0.10 * 1 + 0.20 * 1 = 99999999990000.30 (float64 loses the .30 cents)
        AttachmentSlot::create([
            'company_id'     => $company->id,
            'department'     => 'Treasury',
            'capacity'       => 1000000,
            'has_stipend'    => true,
            'stipend_amount' => '99999999.99',
            'status'         => 'open',
        ]);
        AttachmentSlot::create([
            'company_id'     => $company->id,
            'department'     => 'Audit',
            'capacity'       => 1,
            'has_stipend'    => true,
            'stipend_amount' => '0.10',
            'status'         => 'open',
        ]);
        AttachmentSlot::create([
            'company_id'     => $company->id,
            'department'     => 'Risk',
            'capacity'       => 1,
            'has_stipend'    => true,
            'stipend_amount' => '0.20',
            'status'         => 'open',
        ]);

        Sanctum::actingAs($manager);

        $response = $this->getJson('/api/company-manager/reports')
            ->assertOk();

        $this->assertSame('99999999990000.30', $response->json('summary.slots.committed_stipend_budget'));
    }
}
