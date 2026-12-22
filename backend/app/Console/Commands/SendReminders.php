<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;

class SendReminders extends Command
{
    protected $signature = 'app:send-reminders';
    protected $description = 'Deprecated alias for logbooks:remind';

    public function handle(): int
    {
        $this->warn('app:send-reminders is deprecated; delegating to logbooks:remind.');
        return Artisan::call('logbooks:remind', [], $this->output);
    }
}
