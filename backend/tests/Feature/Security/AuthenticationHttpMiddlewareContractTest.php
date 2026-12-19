<?php

namespace Tests\Feature\Security;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class AuthenticationHttpMiddlewareContractTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('migrate');
        $this->seed(\Database\Seeders\DatabaseSeeder::class);
    }

    public function test_session_dependent_public_auth_routes_have_an_explicit_web_contract(): void
    {
        foreach ([
            '/api/auth/register',
            '/api/auth/login',
            '/api/auth/2fa/setup',
            '/api/auth/2fa/verify',
            '/api/auth/supervisor-invitations/accept',
        ] as $uri) {
            $route = Route::getRoutes()->match(Request::create($uri, 'POST'));

            $this->assertContains('web', $route->middleware(), $uri);
        }
    }

    public function test_login_uses_the_http_session_and_persists_authentication(): void
    {
        $this->withHeader('Origin', 'http://localhost:5173');

        $response = $this->postJson('/api/auth/login', [
            'email' => 'hr@safaricom.co.ke',
            'password' => 'password123',
        ]);

        $response->assertOk()->assertJsonPath('role', 'company');
        $this->assertAuthenticatedAs(User::where('email', 'hr@safaricom.co.ke')->firstOrFail(), 'web');
    }
}
