<?php

namespace Tests\Feature\CompanyManager;

use App\Models\AuditLog;
use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\Evaluation;
use App\Models\Placement;
use App\Models\PlacementSupervisorHistory;
use App\Models\Student;
use App\Models\User;
use App\Models\WeeklyLog;
use App\Services\PlacementSupervisorAssignmentService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class Cm1aAssignmentServiceTest extends TestCase
{
    use RefreshDatabase;

    private PlacementSupervisorAssignmentService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = app(PlacementSupervisorAssignmentService::class);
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

    private function createStudent(string $regNumber = 'P15/0001/2026'): Student
    {
        $instId = DB::table('institutions')->insertGetId([
            'name' => 'UoN',
            'domain' => fake()->unique()->domainName(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $studentUser = $this->createUserWithRole('student');

        return Student::create([
            'user_id' => $studentUser->id,
            'institution_id' => $instId,
            'reg_number' => $regNumber,
        ]);
    }

    public function test_initial_assignment_and_reassignment_preserve_logs_evaluations_and_update_access(): void
    {
        $company = Company::create(['name' => 'Safaricom', 'email' => 'hr@saf.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);

        $sup1User = $this->createUserWithRole('company_supervisor');
        $sup2User = $this->createUserWithRole('company_supervisor');
        $sup1 = CompanySupervisor::create(['user_id' => $sup1User->id, 'company_id' => $company->id, 'is_active' => true]);
        $sup2 = CompanySupervisor::create(['user_id' => $sup2User->id, 'company_id' => $company->id, 'is_active' => true]);

        $student = $this->createStudent();
        $placement = Placement::create([
            'student_id' => $student->id,
            'company_id' => $company->id,
            'status' => 'active',
        ]);

        // Initial assignment
        $this->service->assign($manager, $placement->id, $sup1->id, 'Initial onboarding');
        $placement->refresh();

        $this->assertSame($sup1->id, $placement->company_supervisor_id);
        $this->assertTrue($sup1User->can('view', $placement));
        $this->assertFalse($sup2User->can('view', $placement));

        // Create historical weekly log & evaluation authored by sup1
        $log = WeeklyLog::create([
            'placement_id' => $placement->id,
            'company_supervisor_id' => $sup1->id,
            'week_number' => 1,
            'tasks_completed' => 'API integration',
            'conduct_score' => 5,
            'attendance_score' => 5,
        ]);
        $eval = Evaluation::create([
            'placement_id' => $placement->id,
            'evaluator_id' => $sup1User->id,
            'evaluator_type' => 'company_supervisor',
            'score_punctuality' => 5,
            'score_attitude' => 5,
            'score_technical' => 5,
            'score_teamwork' => 5,
            'score_communication' => 5,
            'total_score' => 5.00,
            'submitted_at' => now(),
        ]);

        // Reassign to sup2
        $this->service->assign($manager, $placement->id, $sup2->id, 'Department rotation');
        $placement->refresh();

        $this->assertSame($sup2->id, $placement->company_supervisor_id);
        $this->assertFalse($sup1User->fresh()->can('view', $placement));
        $this->assertTrue($sup2User->fresh()->can('view', $placement));

        // Sup1 can no longer submit weekly logs for the reassigned placement
        Sanctum::actingAs($sup1User);
        $this->postJson('/api/supervisors/weekly-logs', [
            'placement_id' => $placement->id,
            'week_number' => 2,
            'conduct_score' => 4,
            'attendance_score' => 4,
        ])->assertStatus(403);

        // Historical weekly log and evaluation retain original authorship
        $this->assertSame($sup1->id, $log->fresh()->company_supervisor_id);
        $this->assertSame($sup1User->id, $eval->fresh()->evaluator_id);

        // Two history records and two audit logs exist with accurate actor attribution
        $histories = PlacementSupervisorHistory::where('placement_id', $placement->id)->orderBy('id')->get();
        $this->assertCount(2, $histories);
        $this->assertNull($histories[0]->previous_company_supervisor_id);
        $this->assertSame($sup1->id, $histories[0]->new_company_supervisor_id);
        $this->assertSame($sup1->id, $histories[1]->previous_company_supervisor_id);
        $this->assertSame($sup2->id, $histories[1]->new_company_supervisor_id);
        $this->assertSame($manager->id, $histories[1]->changed_by);
        $this->assertSame('Department rotation', $histories[1]->reason);

        $this->assertSame(2, AuditLog::where('company_id', $company->id)->count());
    }

    public function test_cross_company_inactive_unauthorized_and_noop_assignments_are_rejected(): void
    {
        $companyA = Company::create(['name' => 'Company A', 'email' => 'a@test.ke', 'is_verified' => true]);
        $companyB = Company::create(['name' => 'Company B', 'email' => 'b@test.ke', 'is_verified' => true]);

        $managerA = $this->createUserWithRole('company', ['company_id' => $companyA->id]);
        $managerB = $this->createUserWithRole('company', ['company_id' => $companyB->id]);
        $supAUser = $this->createUserWithRole('company_supervisor');
        $supBUser = $this->createUserWithRole('company_supervisor');
        $inactiveSupUser = $this->createUserWithRole('company_supervisor');

        $supA = CompanySupervisor::create(['user_id' => $supAUser->id, 'company_id' => $companyA->id, 'is_active' => true]);
        $supB = CompanySupervisor::create(['user_id' => $supBUser->id, 'company_id' => $companyB->id, 'is_active' => true]);
        $inactiveSup = CompanySupervisor::create(['user_id' => $inactiveSupUser->id, 'company_id' => $companyA->id, 'is_active' => false]);

        $placementA = Placement::create([
            'student_id' => $this->createStudent('P15/0010/2026')->id,
            'company_id' => $companyA->id,
            'status' => 'active',
        ]);

        // Cross-company supervisor rejected
        try {
            $this->service->assign($managerA, $placementA->id, $supB->id);
            $this->fail('Foreign supervisor assignment should fail.');
        } catch (AuthorizationException $e) {
            $this->assertNull($placementA->fresh()->company_supervisor_id);
        }

        // Cross-company manager rejected
        try {
            $this->service->assign($managerB, $placementA->id, $supB->id);
            $this->fail('Foreign manager assignment should fail.');
        } catch (AuthorizationException $e) {
            $this->assertNull($placementA->fresh()->company_supervisor_id);
        }

        // Unauthorized role (supervisor) rejected
        try {
            $this->service->assign($supAUser, $placementA->id, $supA->id);
            $this->fail('Non-manager role should fail.');
        } catch (AuthorizationException $e) {
            $this->assertNull($placementA->fresh()->company_supervisor_id);
        }

        // Inactive supervisor rejected
        try {
            $this->service->assign($managerA, $placementA->id, $inactiveSup->id);
            $this->fail('Inactive supervisor assignment should fail.');
        } catch (ValidationException $e) {
            $this->assertNull($placementA->fresh()->company_supervisor_id);
        }

        // Valid assignment then no-op rejection
        $this->service->assign($managerA, $placementA->id, $supA->id);
        $this->expectException(ValidationException::class);
        $this->service->assign($managerA, $placementA->id, $supA->id);
    }

    public function test_assignment_rolls_back_atomically_if_history_or_audit_fails(): void
    {
        $company = Company::create(['name' => 'Rollback Co', 'email' => 'rb@test.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $supUser = $this->createUserWithRole('company_supervisor');
        $sup = CompanySupervisor::create(['user_id' => $supUser->id, 'company_id' => $company->id, 'is_active' => true]);
        $placement = Placement::create([
            'student_id' => $this->createStudent('P15/0020/2026')->id,
            'company_id' => $company->id,
            'status' => 'active',
        ]);

        // 1. Fail during history creation
        PlacementSupervisorHistory::creating(function () {
            throw new RuntimeException('Simulated history failure');
        });

        try {
            $this->service->assign($manager, $placement->id, $sup->id);
            $this->fail('Expected exception during history creation.');
        } catch (RuntimeException $e) {
            $this->assertNull($placement->fresh()->company_supervisor_id);
            $this->assertSame(0, PlacementSupervisorHistory::count());
            $this->assertSame(0, AuditLog::count());
        } finally {
            PlacementSupervisorHistory::flushEventListeners();
        }

        // 2. Fail during audit log creation
        AuditLog::creating(function () {
            throw new RuntimeException('Simulated audit failure');
        });

        try {
            $this->service->assign($manager, $placement->id, $sup->id);
            $this->fail('Expected exception during audit creation.');
        } catch (RuntimeException $e) {
            $this->assertNull($placement->fresh()->company_supervisor_id);
            $this->assertSame(0, PlacementSupervisorHistory::count());
            $this->assertSame(0, AuditLog::count());
        } finally {
            AuditLog::flushEventListeners();
        }
    }
}
