<?php

namespace Tests\Feature\Security;

use App\Models\Application;
use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\Institution;
use App\Models\Placement;
use App\Models\Student;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Cm1gAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private function actor(string|array $roles, array $attributes = []): User
    {
        $user = new User();
        $user->forceFill(array_merge([
            'name' => fake()->name(), 'email' => fake()->unique()->safeEmail(),
            'password' => bcrypt('password123'), 'email_verified_at' => now(), 'is_active' => true,
        ], $attributes))->save();
        foreach ((array) $roles as $role) {
            $roleId = DB::table('roles')->where('name', $role)->value('id')
                ?? DB::table('roles')->insertGetId(['name' => $role, 'description' => $role, 'created_at' => now(), 'updated_at' => now()]);
            DB::table('user_roles')->insert(['user_id' => $user->id, 'role_id' => $roleId]);
        }
        return $user->fresh();
    }

    private function company(string $name): Company
    {
        return Company::create(['name' => $name, 'email' => strtolower($name) . '@example.test', 'is_verified' => true]);
    }

    private function student(string $name): Student
    {
        $institution = Institution::create(['name' => $name . ' University', 'domain' => strtolower($name) . '.test']);
        $user = $this->actor('student', ['name' => $name, 'email' => strtolower($name) . '@student.test']);
        return Student::create(['user_id' => $user->id, 'institution_id' => $institution->id, 'reg_number' => strtoupper($name) . '/001/2026', 'department' => 'Computing', 'year_of_study' => '3']);
    }

    private function application(Company $company, Student $student): Application
    {
        $slot = $company->attachmentSlots()->create(['department' => 'Engineering', 'capacity' => 2, 'status' => 'open']);
        return Application::create(['student_id' => $student->id, 'slot_id' => $slot->id, 'status' => 'submitted', 'cover_letter' => 'Real application for authorization testing.']);
    }

    public function test_company_managers_are_isolated_from_real_cross_company_applicants(): void
    {
        $companyA = $this->company('Company A'); $companyB = $this->company('Company B');
        $applicationA = $this->application($companyA, $this->student('Alice'));
        $applicationB = $this->application($companyB, $this->student('Bob'));
        $managerA = $this->actor('company', ['company_id' => $companyA->id]);
        $managerB = $this->actor('company', ['company_id' => $companyB->id]);

        Sanctum::actingAs($managerA);
        $this->getJson('/api/companies/applicants')->assertOk()->assertJsonFragment(['id' => $applicationA->id])->assertJsonMissing(['id' => $applicationB->id])->assertJsonFragment(['name' => 'Alice'])->assertJsonFragment(['user' => ['name' => 'Alice', 'email' => 'alice@student.test']])->assertJsonMissing(['name' => 'Bob']);
        $this->getJson("/api/companies/slots/{$applicationA->slot_id}/applicants")->assertOk()->assertJsonFragment(['id' => $applicationA->id]);
        $this->getJson("/api/companies/slots/{$applicationB->slot_id}/applicants")->assertNotFound()->assertJsonMissing(['name' => 'Bob']);
        $this->putJson("/api/applications/{$applicationB->id}/status", ['status' => 'accepted'])->assertForbidden();

        Sanctum::actingAs($managerB);
        $this->getJson('/api/companies/applicants')->assertOk()->assertJsonFragment(['id' => $applicationB->id])->assertJsonMissing(['id' => $applicationA->id]);
        $this->getJson("/api/companies/slots/{$applicationA->slot_id}/applicants")->assertNotFound();
    }

    public function test_supervisor_cannot_read_or_decide_real_applications(): void
    {
        $company = $this->company('Company A'); $application = $this->application($company, $this->student('Alice'));
        $supervisor = $this->actor('company_supervisor');
        CompanySupervisor::create(['user_id' => $supervisor->id, 'company_id' => $company->id, 'is_active' => true]);
        Sanctum::actingAs($supervisor);
        $this->getJson('/api/companies/applicants')->assertForbidden();
        $this->getJson("/api/companies/slots/{$application->slot_id}/applicants")->assertForbidden();
        foreach (['shortlisted', 'accepted', 'rejected'] as $status) {
            $this->putJson("/api/applications/{$application->id}/status", ['status' => $status])->assertForbidden();
            $this->assertSame('submitted', $application->fresh()->status);
        }
        $this->getJson("/api/applications/{$application->id}/offer")->assertForbidden();
    }

    public function test_super_admin_requires_company_context_and_stays_company_scoped(): void
    {
        $companyA = $this->company('Company A'); $companyB = $this->company('Company B');
        $applicationA = $this->application($companyA, $this->student('Alice')); $applicationB = $this->application($companyB, $this->student('Bob'));
        $admin = $this->actor('super_admin');
        Sanctum::actingAs($admin);
        $this->getJson('/api/companies/applicants')->assertForbidden();

        $admin->forceFill(['company_id' => $companyB->id])->save();
        Sanctum::actingAs($admin->fresh());
        $this->getJson('/api/companies/applicants')->assertOk()->assertJsonMissing(['id' => $applicationA->id])->assertJsonFragment(['id' => $applicationB->id]);
        $this->getJson("/api/companies/slots/{$applicationA->slot_id}/applicants")->assertNotFound();
        $this->getJson("/api/companies/slots/{$applicationB->slot_id}/applicants")->assertOk()->assertJsonFragment(['id' => $applicationB->id]);
    }

    public function test_assigned_supervisor_retains_placement_and_weekly_log_access(): void
    {
        $company = $this->company('Company A'); $otherCompany = $this->company('Company B');
        $student = $this->student('Alice'); $otherStudent = $this->student('Bob');
        $supervisor = $this->actor('company_supervisor'); $otherSupervisor = $this->actor('company_supervisor');
        $assignment = CompanySupervisor::create(['user_id' => $supervisor->id, 'company_id' => $company->id, 'is_active' => true]);
        $otherAssignment = CompanySupervisor::create(['user_id' => $otherSupervisor->id, 'company_id' => $otherCompany->id, 'is_active' => true]);
        $placement = Placement::create(['student_id' => $student->id, 'company_id' => $company->id, 'company_supervisor_id' => $assignment->id, 'status' => 'active']);
        $otherPlacement = Placement::create(['student_id' => $otherStudent->id, 'company_id' => $otherCompany->id, 'company_supervisor_id' => $otherAssignment->id, 'status' => 'active']);
        Sanctum::actingAs($supervisor);
        $this->getJson('/api/supervisors/students')->assertOk()->assertJsonFragment(['id' => $placement->id]);
        $this->getJson("/api/supervisors/placements/{$placement->id}/weekly-logs")->assertOk();
        $this->postJson('/api/supervisors/weekly-logs', ['placement_id' => $placement->id, 'week_number' => 1, 'conduct_score' => 4, 'attendance_score' => 5, 'tasks_completed' => 'Completed assigned work'])->assertCreated();
        $this->getJson("/api/supervisors/placements/{$otherPlacement->id}/weekly-logs")->assertForbidden();
        $this->postJson('/api/supervisors/weekly-logs', ['placement_id' => $otherPlacement->id, 'week_number' => 1, 'conduct_score' => 4, 'attendance_score' => 5])->assertForbidden();
        $this->assertDatabaseHas('weekly_logs', ['placement_id' => $placement->id, 'week_number' => 1]);
        $this->assertDatabaseMissing('weekly_logs', ['placement_id' => $otherPlacement->id]);
    }

    public function test_inactive_and_inconsistent_mixed_role_accounts_are_denied(): void
    {
        $companyA = $this->company('Company A'); $companyB = $this->company('Company B');
        $applicationB = $this->application($companyB, $this->student('Bob'));
        $mixed = $this->actor(['company', 'company_supervisor'], ['company_id' => $companyB->id]);
        CompanySupervisor::create(['user_id' => $mixed->id, 'company_id' => $companyA->id, 'is_active' => true]);
        Sanctum::actingAs($mixed);
        $this->getJson('/api/profile')->assertOk()->assertJsonPath('roles', ['company', 'company_supervisor']);
        $this->getJson('/api/companies/applicants')->assertForbidden();
        $this->getJson("/api/applications/{$applicationB->id}/offer")->assertForbidden();

        $inactive = $this->actor(['company', 'company_supervisor'], ['company_id' => $companyA->id]);
        CompanySupervisor::create(['user_id' => $inactive->id, 'company_id' => $companyA->id, 'is_active' => false]);
        Sanctum::actingAs($inactive);
        $this->getJson('/api/companies/slots')->assertForbidden();
        $this->getJson('/api/company-manager/dashboard')->assertForbidden();
    }

    public function test_inconsistent_mixed_role_is_denied_across_supervisor_operations(): void
    {
        $companyA = $this->company('Company A');
        $companyB = $this->company('Company B');
        $student = $this->student('Alice');
        $mixed = $this->actor(['company', 'company_supervisor', 'academic_supervisor'], ['company_id' => $companyB->id]);
        $assignment = CompanySupervisor::create(['user_id' => $mixed->id, 'company_id' => $companyA->id, 'is_active' => true]);
        $placement = Placement::create([
            'student_id' => $student->id, 'company_id' => $companyA->id,
            'company_supervisor_id' => $assignment->id, 'academic_supervisor_id' => $mixed->id, 'status' => 'active',
        ]);

        Sanctum::actingAs($mixed);
        $this->getJson('/api/companies/slots')->assertNotFound();
        $this->getJson('/api/supervisors/students')->assertForbidden();
        $this->getJson("/api/supervisors/placements/{$placement->id}/logbook")->assertForbidden();
        $this->getJson("/api/supervisors/placements/{$placement->id}/weekly-logs")->assertForbidden();
        $this->postJson('/api/supervisors/weekly-logs', [
            'placement_id' => $placement->id, 'week_number' => 1,
            'conduct_score' => 4, 'attendance_score' => 5,
        ])->assertForbidden();
        $this->postJson('/api/supervisors/flag', [
            'placement_id' => $placement->id, 'severity' => 'warning',
            'reason' => 'scope test',
        ])->assertForbidden();
        $this->postJson('/api/evaluations', [
            'placement_id' => $placement->id, 'score_punctuality' => 4,
            'score_attitude' => 4, 'score_technical' => 4,
            'score_teamwork' => 4, 'score_communication' => 4,
            'would_accept_again' => true,
        ])->assertForbidden();
        $this->assertDatabaseMissing('weekly_logs', ['placement_id' => $placement->id]);
        $this->assertDatabaseMissing('student_flags', ['placement_id' => $placement->id]);
        $this->assertDatabaseMissing('evaluations', ['placement_id' => $placement->id, 'evaluator_id' => $mixed->id]);
    }

    public function test_consistent_mixed_role_retains_manager_and_supervisor_permissions(): void
    {
        $company = $this->company('Company A');
        $student = $this->student('Alice');
        $mixed = $this->actor(['company', 'company_supervisor'], ['company_id' => $company->id]);
        $assignment = CompanySupervisor::create(['user_id' => $mixed->id, 'company_id' => $company->id, 'is_active' => true]);
        $placement = Placement::create([
            'student_id' => $student->id, 'company_id' => $company->id,
            'company_supervisor_id' => $assignment->id, 'status' => 'active',
        ]);

        Sanctum::actingAs($mixed);
        $this->getJson('/api/companies/slots')->assertOk();
        $this->getJson('/api/supervisors/students')->assertOk()->assertJsonFragment(['id' => $placement->id]);
        $this->postJson('/api/supervisors/weekly-logs', [
            'placement_id' => $placement->id, 'week_number' => 1,
            'conduct_score' => 4, 'attendance_score' => 5,
        ])->assertCreated();
    }

    public function test_password_login_returns_all_assigned_roles(): void
    {
        $company = $this->company('Company A');
        $user = $this->actor(['company', 'company_supervisor'], ['company_id' => $company->id, 'password' => bcrypt('password123')]);
        CompanySupervisor::create(['user_id' => $user->id, 'company_id' => $company->id, 'is_active' => true]);
        Sanctum::actingAs($user);
        $response = $this->postJson('/api/auth/login', ['email' => $user->email, 'password' => 'password123']);
        $response->assertOk()->assertJsonPath('roles', ['company', 'company_supervisor']);
    }

    public function test_super_admin_can_submit_weekly_log_for_an_assigned_placement(): void
    {
        $company = $this->company('Company A');
        $student = $this->student('Alice');
        $supervisor = $this->actor('company_supervisor');
        $assignment = CompanySupervisor::create(['user_id' => $supervisor->id, 'company_id' => $company->id, 'is_active' => true]);
        $placement = Placement::create([
            'student_id' => $student->id, 'company_id' => $company->id,
            'company_supervisor_id' => $assignment->id, 'status' => 'active',
        ]);
        $admin = $this->actor('super_admin', ['password' => bcrypt('password123')]);
        $this->postJson('/api/auth/login', [
            'email' => $admin->email, 'password' => 'password123',
        ])->assertOk()->assertJsonPath('role', 'super_admin');
        $this->postJson('/api/supervisors/weekly-logs', [
            'placement_id' => $placement->id, 'week_number' => 1,
            'conduct_score' => 4, 'attendance_score' => 4,
        ])->assertCreated();
        $this->assertDatabaseHas('weekly_logs', ['placement_id' => $placement->id, 'company_supervisor_id' => $assignment->id]);
    }
}
