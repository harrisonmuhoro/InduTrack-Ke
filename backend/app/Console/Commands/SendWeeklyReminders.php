<?php

namespace App\Console\Commands;

use App\Models\Placement;
use App\Notifications\LogbookReminder;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('logbooks:remind')]
#[Description('Queue weekly email and in-app logbook reminders for active students with no recent entry')]
class SendWeeklyReminders extends Command
{
    public function handle(): int
    {
        $cutoff = now()->subDays(7);
        $queued = 0;
        $skipped = 0;

        Placement::query()
            ->where('status', 'active')
            ->whereHas('student.user', fn ($query) => $query->whereNotNull('email'))
            ->whereDoesntHave('logbookEntries', fn ($query) => $query->where('created_at', '>=', $cutoff))
            ->with(['student.user'])
            ->chunkById(100, function ($placements) use (&$queued, &$skipped) {
                foreach ($placements as $placement) {
                    $user = $placement->student?->user;

                    if (!$user || blank($user->email)) {
                        $skipped++;
                        continue;
                    }

                    $user->notify(new LogbookReminder());
                    $queued++;
                }
            });

        $this->info("Queued {$queued} logbook reminder notification(s).");

        if ($skipped > 0) {
            $this->warn("Skipped {$skipped} placement(s) without a deliverable student email account.");
        }

        $this->comment('Email delivery depends on the configured mail transport and a running queue worker.');

        return self::SUCCESS;
    }
}
