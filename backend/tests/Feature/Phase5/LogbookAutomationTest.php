<?php

namespace Tests\Feature\Phase5;

use App\Models\Placement;
use App\Models\User;
use App\Notifications\LogbookReminder;
use App\Notifications\StudentFlagged;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class LogbookAutomationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $this->artisan('migrate:fresh');
        $this->seed(\Database\Seeders\DatabaseSeeder::class);
    }

    public function test_weekly_reminder_queues_notification_for_active_student_without_recent_entry(): void
    {
        Notification::fake();

        $placement = Placement::query()->where('status', 'active')->firstOrFail();
        $placement->logbookEntries()->delete();

        $this->artisan('logbooks:remind')->assertSuccessful();

        Notification::assertSentTo($placement->student->user, LogbookReminder::class);
    }

    public function test_weekly_reminder_is_idempotent_within_seven_day_window(): void
    {
        Notification::fake();

        $placement = Placement::query()->where('status', 'active')->firstOrFail();
        $placement->logbookEntries()->delete();

        $this->artisan('logbooks:remind')->assertSuccessful();
        $this->artisan('logbooks:remind')->assertSuccessful();

        Notification::assertSentToTimes($placement->student->user, LogbookReminder::class, 1);
        $this->assertNotNull($placement->fresh()->last_logbook_reminder_queued_at);
    }

    public function test_weekly_reminder_skips_student_with_recent_logbook_entry(): void
    {
        Notification::fake();

        $placement = Placement::query()->where('status', 'active')->firstOrFail();
        $placement->logbookEntries()->delete();
        $placement->logbookEntries()->create([
            'entry_date' => now()->toDateString(),
            'week_number' => 999,
            'activities' => 'Recent logbook activity for reminder test.',
        ]);

        $this->artisan('logbooks:remind')->assertSuccessful();

        Notification::assertNotSentTo($placement->student->user, LogbookReminder::class);
    }

    public function test_two_week_escalation_creates_system_flag_and_notifies_institution_stakeholders(): void
    {
        Notification::fake();

        $placement = Placement::query()->where('status', 'active')->firstOrFail();
        $placement->logbookEntries()->delete();

        DB::table('placements')
            ->where('id', $placement->id)
            ->update(['created_at' => now()->subDays(15)]);

        $this->artisan('logbooks:escalate')->assertSuccessful();

        $this->assertDatabaseHas('student_flags', [
            'placement_id' => $placement->id,
            'flagged_by' => null,
            'severity' => 'warning',
            'reason' => 'Missing logbooks for 2 consecutive weeks',
            'resolved' => false,
        ]);

        $admin = User::query()
            ->where('institution_id', $placement->student->institution_id)
            ->whereHas('roles', fn ($query) => $query->where('name', 'institution_admin'))
            ->firstOrFail();

        Notification::assertSentTo($admin, StudentFlagged::class);
        if ($placement->academicSupervisor) {
            Notification::assertSentTo($placement->academicSupervisor, StudentFlagged::class);
        }
    }

    public function test_three_week_escalation_upgrades_existing_warning_instead_of_creating_duplicate(): void
    {
        Notification::fake();

        $placement = Placement::query()->where('status', 'active')->firstOrFail();
        $placement->logbookEntries()->delete();

        DB::table('placements')
            ->where('id', $placement->id)
            ->update(['created_at' => now()->subDays(15)]);

        $this->artisan('logbooks:escalate')->assertSuccessful();

        $this->travel(7)->days();

        $this->artisan('logbooks:escalate')->assertSuccessful();

        $this->assertSame(
            1,
            $placement->flags()->where('reason', 'like', 'Missing logbooks%')->where('resolved', false)->count()
        );
        $flag = $placement->flags()
            ->where('reason', 'like', 'Missing logbooks%')
            ->where('resolved', false)
            ->firstOrFail();

        $this->assertSame('critical', $flag->severity);
        $this->assertSame('Missing logbooks for 3+ consecutive weeks', $flag->reason);
        $this->assertNull($flag->flagged_by);
    }

    public function test_escalation_command_is_idempotent_when_run_repeatedly_at_same_threshold(): void
    {
        $placement = Placement::query()->where('status', 'active')->firstOrFail();
        $placement->logbookEntries()->delete();

        DB::table('placements')
            ->where('id', $placement->id)
            ->update(['created_at' => now()->subDays(15)]);

        $this->artisan('logbooks:escalate')->assertSuccessful();
        $this->artisan('logbooks:escalate')->assertSuccessful();

        $this->assertSame(
            1,
            $placement->flags()->where('reason', 'like', 'Missing logbooks%')->where('resolved', false)->count()
        );
    }
}
