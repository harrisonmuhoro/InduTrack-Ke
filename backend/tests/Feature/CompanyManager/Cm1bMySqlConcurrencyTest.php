<?php

namespace Tests\Feature\CompanyManager;

use App\Models\Application;
use App\Models\AttachmentSlot;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\Student;
use App\Models\User;
use App\Services\ApplicationDecisionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;

class Cm1bMySqlConcurrencyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        if (DB::getDriverName() !== 'mysql') {
            $this->markTestSkipped('MySQL InnoDB concurrency tests run only when DB_CONNECTION=mysql.');
        }
    }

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

    private function createUserWithRole(string $role, array $overrides = []): User
    {
        $user = new User();
        $user->forceFill(array_merge([
            'name'              => fake()->name(),
            'email'             => fake()->unique()->safeEmail(),
            'password'          => Hash::make('password123'),
            'email_verified_at' => now(),
            'is_active'         => true,
        ], $overrides))->save();

        DB::table('user_roles')->insertOrIgnore([
            'user_id' => $user->id,
            'role_id' => $this->seedRole($role),
        ]);

        return $user;
    }

    private function createStudent(int $instId, string $reg): Student
    {
        $user = $this->createUserWithRole('student');

        return Student::create([
            'user_id'        => $user->id,
            'institution_id' => $instId,
            'reg_number'     => $reg,
            'department'     => 'Computing',
            'year_of_study'  => 3,
        ]);
    }

    private function mysqlChildEnv(): array
    {
        return array_filter(array_merge($_ENV, $_SERVER, [
            'DB_CONNECTION' => 'mysql',
            'DB_HOST'       => config('database.connections.mysql.host'),
            'DB_PORT'       => (string) config('database.connections.mysql.port'),
            'DB_DATABASE'   => config('database.connections.mysql.database'),
            'DB_USERNAME'   => config('database.connections.mysql.username'),
            'DB_PASSWORD'   => (string) config('database.connections.mysql.password'),
        ]), 'is_scalar');
    }

    /**
     * Launch two PHP worker scripts behind a deterministic readiness/go barrier so both
     * processes finish bootstrapping Laravel and enter their DB transaction simultaneously.
     *
     * @return array{0: array{code: int, out: string}, 1: array{code: int, out: string}}
     */
    private function runWithBarrier(string $code1, array $args1, string $code2, array $args2): array
    {
        $dir = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'indutrack_barrier_' . bin2hex(random_bytes(6));
        mkdir($dir, 0777, true);

        $ready1 = $dir . DIRECTORY_SEPARATOR . 'ready_1';
        $ready2 = $dir . DIRECTORY_SEPARATOR . 'ready_2';
        $goFile = $dir . DIRECTORY_SEPARATOR . 'go';
        $f1 = $dir . DIRECTORY_SEPARATOR . 'w1.php';
        $f2 = $dir . DIRECTORY_SEPARATOR . 'w2.php';

        $wrap = static function (string $body, string $readyPath, string $goPath): string {
            $readyEsc = var_export($readyPath, true);
            $goEsc = var_export($goPath, true);

            return "<?php\n"
                . "require 'vendor/autoload.php';\n"
                . "\$app = require 'bootstrap/app.php';\n"
                . "\$app->make(Illuminate\\Contracts\\Console\\Kernel::class)->bootstrap();\n"
                . "file_put_contents({$readyEsc}, '1');\n"
                . "\$deadline = microtime(true) + 15.0;\n"
                . "while (!file_exists({$goEsc})) {\n"
                . "    if (microtime(true) > \$deadline) { fwrite(STDERR, 'Barrier timeout'); exit(2); }\n"
                . "    usleep(1000);\n"
                . "}\n"
                . $body;
        };

        file_put_contents($f1, $wrap($code1, $ready1, $goFile));
        file_put_contents($f2, $wrap($code2, $ready2, $goFile));

        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $env = $this->mysqlChildEnv();

        $p1 = proc_open(array_merge([PHP_BINARY, $f1], array_map('strval', $args1)), $descriptors, $pipes1, base_path(), $env);
        $p2 = proc_open(array_merge([PHP_BINARY, $f2], array_map('strval', $args2)), $descriptors, $pipes2, base_path(), $env);

        $deadline = microtime(true) + 20.0;
        while ((!file_exists($ready1) || !file_exists($ready2)) && microtime(true) < $deadline) {
            usleep(2000);
        }

        $this->assertTrue(file_exists($ready1) && file_exists($ready2), 'Both worker processes must reach the readiness barrier before release.');

        // Release both processes simultaneously
        file_put_contents($goFile, '1');

        $out1 = (string) stream_get_contents($pipes1[1]);
        $out2 = (string) stream_get_contents($pipes2[1]);
        fclose($pipes1[0]); fclose($pipes1[1]); fclose($pipes1[2]);
        fclose($pipes2[0]); fclose($pipes2[1]); fclose($pipes2[2]);

        $codeExit1 = proc_close($p1);
        $codeExit2 = proc_close($p2);

        @unlink($f1);
        @unlink($f2);
        @unlink($ready1);
        @unlink($ready2);
        @unlink($goFile);
        @rmdir($dir);

        return [
            ['code' => $codeExit1, 'out' => $out1],
            ['code' => $codeExit2, 'out' => $out2],
        ];
    }

    public function test_mysql_innodb_concurrent_acceptance_enforces_capacity_one(): void
    {
        // Commit setup outside RefreshDatabase transaction so child processes see rows
        DB::rollBack();

        $company = Company::create(['name' => 'MySQL Race Co', 'email' => 'mysql-race@test.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $slot = AttachmentSlot::create(['company_id' => $company->id, 'department' => 'IT', 'capacity' => 1, 'status' => 'open']);
        $instId = DB::table('institutions')->insertGetId(['name' => 'UoN', 'domain' => fake()->unique()->domainName(), 'created_at' => now(), 'updated_at' => now()]);
        $s1 = $this->createStudent($instId, 'MYSQL/001/2026');
        $s2 = $this->createStudent($instId, 'MYSQL/002/2026');
        $app1 = Application::create(['student_id' => $s1->id, 'slot_id' => $slot->id, 'status' => 'submitted']);
        $app2 = Application::create(['student_id' => $s2->id, 'slot_id' => $slot->id, 'status' => 'submitted']);

        $workerBody = <<<'PHP'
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

        [$r1, $r2] = $this->runWithBarrier(
            $workerBody,
            [$manager->id, $app1->id],
            $workerBody,
            [$manager->id, $app2->id]
        );

        $this->assertSame(1, ($r1['code'] === 0 ? 1 : 0) + ($r2['code'] === 0 ? 1 : 0), "Out1={$r1['out']} Out2={$r2['out']}");
        $this->assertSame(1, Application::where('slot_id', $slot->id)->where('status', 'accepted')->count());
    }

    public function test_mysql_innodb_concurrent_capacity_reduction_vs_acceptance_never_exceeds_capacity(): void
    {
        DB::rollBack();

        $company = Company::create(['name' => 'MySQL Cap Co', 'email' => 'mysql-cap@test.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $slot = AttachmentSlot::create(['company_id' => $company->id, 'department' => 'IT', 'capacity' => 2, 'status' => 'open']);
        $instId = DB::table('institutions')->insertGetId(['name' => 'UoN', 'domain' => fake()->unique()->domainName(), 'created_at' => now(), 'updated_at' => now()]);
        $s1 = $this->createStudent($instId, 'MYSQL/010/2026');
        $s2 = $this->createStudent($instId, 'MYSQL/011/2026');
        Application::create(['student_id' => $s1->id, 'slot_id' => $slot->id, 'status' => 'accepted']);
        $app2 = Application::create(['student_id' => $s2->id, 'slot_id' => $slot->id, 'status' => 'submitted']);

        $acceptBody = <<<'PHP'
try {
    $manager = App\Models\User::findOrFail((int) $argv[1]);
    $application = App\Models\Application::findOrFail((int) $argv[2]);
    app(App\Services\ApplicationDecisionService::class)->decide($manager, $application, 'accepted');
    exit(0);
} catch (Throwable $e) {
    exit(1);
}
PHP;
        $reduceBody = <<<'PHP'
try {
    $manager = App\Models\User::findOrFail((int) $argv[1]);
    $slotId = (int) $argv[2];
    Laravel\Sanctum\Sanctum::actingAs($manager);
    $req = Illuminate\Http\Request::create("/api/company-manager/slots/{$slotId}", 'PUT', ['capacity' => 1]);
    $req->setUserResolver(fn () => $manager);
    $form = App\Http\Requests\CompanyManager\UpdateAttachmentSlotRequest::createFrom($req);
    $form->setContainer($app)->setRedirector($app->make('redirect'));
    $form->validateResolved();
    $res = app(App\Http\Controllers\CompanyManager\CompanyManagerSlotController::class)->update($form, $slotId);
    exit($res->getStatusCode() === 200 ? 0 : 1);
} catch (Throwable $e) {
    exit(1);
}
PHP;

        $this->runWithBarrier(
            $acceptBody,
            [$manager->id, $app2->id],
            $reduceBody,
            [$manager->id, $slot->id]
        );

        $slot->refresh();
        $acceptedCount = Application::where('slot_id', $slot->id)->where('status', 'accepted')->count();
        $this->assertLessThanOrEqual($slot->capacity, $acceptedCount);
    }

    public function test_mysql_innodb_concurrent_slot_closure_vs_apply_maintains_consistency(): void
    {
        DB::rollBack();

        $company = Company::create(['name' => 'MySQL Close Co', 'email' => 'mysql-close@test.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $slot = AttachmentSlot::create(['company_id' => $company->id, 'department' => 'IT', 'capacity' => 5, 'status' => 'open']);
        $instId = DB::table('institutions')->insertGetId(['name' => 'UoN', 'domain' => fake()->unique()->domainName(), 'created_at' => now(), 'updated_at' => now()]);
        $student = $this->createStudent($instId, 'MYSQL/020/2026');

        $closeBody = <<<'PHP'
$manager = App\Models\User::findOrFail((int) $argv[1]);
$slotId = (int) $argv[2];
Laravel\Sanctum\Sanctum::actingAs($manager);
$req = Illuminate\Http\Request::create("/api/company-manager/slots/{$slotId}/close", 'PATCH');
$req->setUserResolver(fn () => $manager);
$res = app(App\Http\Controllers\CompanyManager\CompanyManagerSlotController::class)->close($req, $slotId);
exit($res->getStatusCode() === 200 ? 0 : 1);
PHP;
        $applyBody = <<<'PHP'
try {
    $studentUser = App\Models\User::findOrFail((int) $argv[1]);
    $slotId = (int) $argv[2];
    Laravel\Sanctum\Sanctum::actingAs($studentUser);
    $req = Illuminate\Http\Request::create('/api/applications', 'POST', ['slot_id' => $slotId]);
    $req->setUserResolver(fn () => $studentUser);
    $res = app(App\Http\Controllers\ApplicationController::class)->apply($req);
    exit($res->getStatusCode() === 201 ? 0 : 1);
} catch (Throwable $e) {
    exit(1);
}
PHP;

        $this->runWithBarrier(
            $closeBody,
            [$manager->id, $slot->id],
            $applyBody,
            [$student->user_id, $slot->id]
        );

        // Slot must be closed now, and any subsequent apply() MUST fail
        $this->assertSame('closed', $slot->fresh()->status);
        $student2 = $this->createStudent($instId, 'MYSQL/021/2026');
        $this->actingAs($student2->user);
        $this->postJson('/api/applications', ['slot_id' => $slot->id])->assertStatus(422);
    }

    public function test_mysql_transaction_rollback_preserves_consistency_on_audit_failure(): void
    {
        $company = Company::create(['name' => 'MySQL RB Co', 'email' => 'mysql-rb@test.ke', 'is_verified' => true]);
        $manager = $this->createUserWithRole('company', ['company_id' => $company->id]);
        $slot = AttachmentSlot::create(['company_id' => $company->id, 'department' => 'IT', 'capacity' => 2, 'status' => 'open']);
        $instId = DB::table('institutions')->insertGetId(['name' => 'UoN', 'domain' => fake()->unique()->domainName(), 'created_at' => now(), 'updated_at' => now()]);
        $student = $this->createStudent($instId, 'MYSQL/030/2026');
        $app = Application::create(['student_id' => $student->id, 'slot_id' => $slot->id, 'status' => 'submitted']);

        AuditLog::creating(function () {
            throw new RuntimeException('Simulated audit failure');
        });

        try {
            app(ApplicationDecisionService::class)->decide($manager, $app, 'accepted');
            $this->fail('Expected exception during audit creation.');
        } catch (RuntimeException $e) {
            $this->assertSame('submitted', $app->fresh()->status);
        } finally {
            AuditLog::flushEventListeners();
        }
    }
}
