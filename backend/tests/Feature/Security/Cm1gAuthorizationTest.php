<?php

namespace Tests\Feature\Security;

use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\AttachmentSlot;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Cm1gAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private function actor(string $role, array $attributes = []): User
    {
        $roleId = DB::table('roles')->where('name', $role)->value('id')
            ?? DB::table('roles')->insertGetId(['name' => $role, 'description' => $role, 'created_at' => now(), 'updated_at' => now()]);
        $user = new User();
        $user->forceFill(array_merge(['name' => fake()->name(), 'email' => fake()->unique()->safeEmail(), 'password' => bcrypt('password123'), 'email_verified_at' => now(), 'is_active' => true], $attributes))->save();
        DB::table('user_roles')->insert(['user_id' => $user->id, 'role_id' => $roleId]);
        return $user;
    }

    public function test_legacy_applicant_routes_enforce_role_and_company_scope(): void
    {
        $a = Company::create(['name' => 'A', 'email' => 'a@example.test', 'is_verified' => true]);
        $b = Company::create(['name' => 'B', 'email' => 'b@example.test', 'is_verified' => true]);
        $slot = $b->attachmentSlots()->create(['department' => 'IT', 'capacity' => 2]);
        $manager = $this->actor('company', ['company_id' => $a->id]);
        $supervisor = $this->actor('company_supervisor');
        $assignment = CompanySupervisor::create(['user_id' => $supervisor->id, 'company_id' => $a->id, 'is_active' => true]);
        Sanctum::actingAs($manager);
        $this->getJson('/api/companies/applicants')->assertOk();
        $this->getJson("/api/companies/slots/{$slot->id}/applicants")->assertNotFound();
        Sanctum::actingAs($supervisor);
        $this->getJson('/api/companies/applicants')->assertForbidden();
        $this->getJson("/api/companies/slots/{$slot->id}/applicants")->assertForbidden();
        foreach (['shortlisted', 'accepted', 'rejected'] as $status) {
            $this->putJson('/api/applications/1/status', ['status' => $status])->assertForbidden();
        }
        $assignment->update(['is_active' => false]);
        Sanctum::actingAs($supervisor->fresh());
        $this->getJson('/api/companies/slots')->assertForbidden();
        Sanctum::actingAs($this->actor('super_admin'));
        $this->getJson('/api/companies/applicants')->assertOk();
        $this->getJson("/api/companies/slots/{$slot->id}/applicants")->assertOk();
        foreach (['student', 'institution_admin'] as $role) {
            Sanctum::actingAs($this->actor($role));
            $this->getJson('/api/companies/applicants')->assertForbidden();
        }
    }
}
