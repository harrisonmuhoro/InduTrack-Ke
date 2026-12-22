<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_flags', function (Blueprint $table) {
            $table->dropForeign(['flagged_by']);
            $table->unsignedBigInteger('flagged_by')->nullable()->change();
            $table->foreign('flagged_by')
                ->references('id')
                ->on('users')
                ->nullOnDelete();
            $table->string('stakeholders_notified_severity')->nullable()->after('resolved_at');
        });

        Schema::table('placements', function (Blueprint $table) {
            $table->timestamp('last_logbook_reminder_queued_at')->nullable();
        });
    }

    public function down(): void
    {
        if (DB::table('student_flags')->whereNull('flagged_by')->exists()) {
            throw new RuntimeException(
                'Cannot roll back system-generated student flags while rows have no human actor. Resolve or delete those flags first.'
            );
        }

        Schema::table('student_flags', function (Blueprint $table) {
            $table->dropForeign(['flagged_by']);
            $table->unsignedBigInteger('flagged_by')->nullable(false)->change();
            $table->foreign('flagged_by')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();
            $table->dropColumn('stakeholders_notified_severity');
        });

        Schema::table('placements', function (Blueprint $table) {
            $table->dropColumn('last_logbook_reminder_queued_at');
        });
    }
};
