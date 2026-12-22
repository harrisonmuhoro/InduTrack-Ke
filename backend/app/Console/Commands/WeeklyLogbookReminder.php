<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;

class WeeklyLogbookReminder extends Command
{
    protected $signature = 'logbooks:reminder';
    protected $description = 'Deprecated alias for logbooks:remind';

    public function handle(): int
    {
        $this->warn('logbooks:reminder is deprecated; delegating to logbooks:remind.');
        return Artisan::call('logbooks:remind', [], $this->output);
    }
}
