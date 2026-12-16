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
        $workerFile = tempnam(sys_get_temp_dir(), 'mysql_acc_') . '.php';
        file_put_contents($workerFile, "<?php\n" . $workerCode);

        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $env = $this->mysqlChildEnv();

        $p1 = proc_open([PHP_BINARY, $workerFile, (string) $manager->id, (string) $app1->id], $descriptors, $pipes1, base_path(), $env);
        $p2 = proc_open([PHP_BINARY, $workerFile, (string) $manager->id, (string) $app2->id], $descriptors, $pipes2, base_path(), $env);

        $out1 = stream_get_contents($pipes1[1]);
        $out2 = stream_get_contents($pipes2[1]);
        fclose($pipes1[0]); fclose($pipes1[1]); fclose($pipes1[2]);
        fclose($pipes2[0]); fclose($pipes2[1]); fclose($pipes2[2]);

        $code1 = proc_close($p1);
        $code2 = proc_close($p2);
        @unlink($workerFile);

        $this->assertSame(1, ($code1 === 0 ? 1 : 0) + ($code2 === 0 ? 1 : 0), "Out1={$out1} Out2={$out2}");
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

        $acceptCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
try {
    $manager = App\Models\User::findOrFail((int) $argv[1]);
    $application = App\Models\Application::findOrFail((int) $argv[2]);
    app(App\Services\ApplicationDecisionService::class)->decide($manager, $application, 'accepted');
    exit(0);
} catch (Throwable $e) {
    exit(1);
}
PHP;
        $reduceCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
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
        $f1 = tempnam(sys_get_temp_dir(), 'm_acc_') . '.php';
        $f2 = tempnam(sys_get_temp_dir(), 'm_red_') . '.php';
        file_put_contents($f1, "<?php\n" . $acceptCode);
        file_put_contents($f2, "<?php\n" . $reduceCode);

        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $env = $this->mysqlChildEnv();

        $p1 = proc_open([PHP_BINARY, $f1, (string) $manager->id, (string) $app2->id], $descriptors, $pipes1, base_path(), $env);
        $p2 = proc_open([PHP_BINARY, $f2, (string) $manager->id, (string) $slot->id], $descriptors, $pipes2, base_path(), $env);

        fclose($pipes1[0]); fclose($pipes1[1]); fclose($pipes1[2]);
        fclose($pipes2[0]); fclose($pipes2[1]); fclose($pipes2[2]);

        proc_close($p1);
        proc_close($p2);
        @unlink($f1);
        @unlink($f2);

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

        $closeCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$manager = App\Models\User::findOrFail((int) $argv[1]);
$slotId = (int) $argv[2];
Laravel\Sanctum\Sanctum::actingAs($manager);
$req = Illuminate\Http\Request::create("/api/company-manager/slots/{$slotId}/close", 'PATCH');
$req->setUserResolver(fn () => $manager);
$res = app(App\Http\Controllers\CompanyManager\CompanyManagerSlotController::class)->close($req, $slotId);
exit($res->getStatusCode() === 200 ? 0 : 1);
PHP;
        $applyCode = <<<'PHP'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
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
        $f1 = tempnam(sys_get_temp_dir(), 'm_cls_') . '.php';
        $f2 = tempnam(sys_get_temp_dir(), 'm_app_') . '.php';
        file_put_contents($f1, "<?php\n" . $closeCode);
        file_put_contents($f2, "<?php\n" . $applyCode);

        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $env = $this->mysqlChildEnv();

        $p1 = proc_open([PHP_BINARY, $f1, (string) $manager->id, (string) $slot->id], $descriptors, $pipes1, base_path(), $env);
        $p2 = proc_open([PHP_BINARY, $f2, (string) $student->user_id, (string) $slot->id], $descriptors, $pipes2, base_path(), $env);

        fclose($pipes1[0]); fclose($pipes1[1]); fclose($pipes1[2]);
        fclose($pipes2[0]); fclose($pipes2[1]); fclose($pipes2[2]);

        proc_close($p1);
        proc_close($p2);
        @unlink($f1);
        @unlink($f2);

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
