<?php

namespace Tests\Feature\Security\Phase5;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SixRoleWorkflowEntryAcceptanceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(\Database\Seeders\DatabaseSeeder::class);
    }

    /**
     * Each canonical role must reach its own primary authenticated workflow API.
     *
     * These are API-level acceptance checks using Sanctum, not browser/session E2E
     * tests. Tenant isolation and detailed state transitions remain covered by
     * their dedicated feature suites.
     */
    public function test_all_six_canonical_roles_can_reach_their_primary_workflow_api(): void
    {
        $roleEntryPoints = [
            'student' => [
                'email' => 'john.doe@student.uonbi.ac.ke',
                'uri' => '/api/students/applications',
            ],
            'company' => [
                'email' => 'hr@safaricom.co.ke',
                'uri' => '/api/company-manager/dashboard',
            ],
            'company_supervisor' => [
                'email' => 'jane.smith@safaricom.co.ke',
                'uri' => '/api/supervisors/students',
            ],
            'academic_supervisor' => [
                'email' => 'supervisor@uonbi.ac.ke',
                'uri' => '/api/supervisors/students',
            ],
            'institution_admin' => [
                'email' => 'admin@uonbi.ac.ke',
                'uri' => '/api/admin/dashboard',
            ],
            'super_admin' => [
                'email' => 'superadmin@indutrack.ke',
                'uri' => '/api/superadmin/dashboard',
            ],
        ];

        foreach ($roleEntryPoints as $role => $entryPoint) {
            $user = User::where('email', $entryPoint['email'])->first();

            $this->assertNotNull($user, "Seeded acceptance identity for {$role} must exist.");
            $this->assertTrue($user->hasRole($role), "Seeded acceptance identity must have canonical role {$role}.");

            Sanctum::actingAs($user);
            $this->getJson($entryPoint['uri'])
                ->assertOk();
        }
    }

    /**
     * Portal entry APIs must reject authenticated users from unrelated roles.
     */
    public function test_each_role_is_denied_the_other_privileged_portal_entry_apis(): void
    {
        $identities = [
            'student' => 'john.doe@student.uonbi.ac.ke',
            'company' => 'hr@safaricom.co.ke',
            'company_supervisor' => 'jane.smith@safaricom.co.ke',
            'academic_supervisor' => 'supervisor@uonbi.ac.ke',
            'institution_admin' => 'admin@uonbi.ac.ke',
        ];

        $protectedEntryPoints = [
            'company_manager' => '/api/company-manager/dashboard',
            'supervisor' => '/api/supervisors/students',
            'institution_admin' => '/api/admin/dashboard',
            'super_admin' => '/api/superadmin/dashboard',
        ];

        $allowed = [
            'student' => [],
            'company' => ['company_manager'],
            'company_supervisor' => ['supervisor'],
            'academic_supervisor' => ['supervisor'],
            'institution_admin' => ['institution_admin'],
        ];

        foreach ($identities as $role => $email) {
            $user = User::where('email', $email)->first();
            $this->assertNotNull($user, "Seeded acceptance identity for {$role} must exist.");

            foreach ($protectedEntryPoints as $portal => $uri) {
                if (in_array($portal, $allowed[$role], true)) {
                    continue;
                }

                Sanctum::actingAs($user);
                $this->getJson($uri)
                    ->assertForbidden();
            }
        }
    }
}
