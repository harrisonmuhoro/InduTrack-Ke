<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;

class EscalateIssues extends Command
{
    protected $signature = 'app:escalate-issues';
    protected $description = 'Deprecated alias for logbooks:escalate';

    public function handle(): int
    {
        $this->warn('app:escalate-issues is deprecated; delegating to logbooks:escalate.');
        return Artisan::call('logbooks:escalate', [], $this->output);
    }
}
