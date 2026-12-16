<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $isSqlite = DB::getDriverName() === 'sqlite';

        Schema::table('placement_supervisor_histories', function (Blueprint $table) use ($isSqlite) {
            $table->dropForeign(['placement_id']);
            $table->dropForeign($isSqlite ? ['previous_company_supervisor_id'] : 'psh_prev_sup_fk');
            $table->dropForeign($isSqlite ? ['new_company_supervisor_id'] : 'psh_new_sup_fk');
            $table->dropForeign(['changed_by']);

            $table->foreign('placement_id', 'psh_placement_restrict_fk')
                ->references('id')->on('placements')->restrictOnDelete();
            $table->foreign('previous_company_supervisor_id', 'psh_prev_sup_fk')
                ->references('id')->on('company_supervisors')->restrictOnDelete();
            $table->foreign('new_company_supervisor_id', 'psh_new_sup_fk')
                ->references('id')->on('company_supervisors')->restrictOnDelete();
            $table->foreign('changed_by', 'psh_changed_by_restrict_fk')
                ->references('id')->on('users')->restrictOnDelete();
        });

        Schema::table('audit_logs', function (Blueprint $table) {
            $table->dropForeign(['user_id']);
            $table->dropForeign(['company_id']);

            $table->foreign('user_id', 'audit_logs_user_restrict_fk')
                ->references('id')->on('users')->restrictOnDelete();
            $table->foreign('company_id', 'audit_logs_company_restrict_fk')
                ->references('id')->on('companies')->restrictOnDelete();
        });

        Schema::table('company_supervisor_invitations', function (Blueprint $table) {
            $table->dropForeign(['company_id']);
            $table->dropForeign(['invited_by']);

            $table->foreign('company_id', 'csi_company_restrict_fk')
                ->references('id')->on('companies')->restrictOnDelete();
            $table->foreign('invited_by', 'csi_invited_by_restrict_fk')
                ->references('id')->on('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        $isSqlite = DB::getDriverName() === 'sqlite';

        Schema::table('company_supervisor_invitations', function (Blueprint $table) use ($isSqlite) {
            $table->dropForeign($isSqlite ? ['company_id'] : 'csi_company_restrict_fk');
            $table->dropForeign($isSqlite ? ['invited_by'] : 'csi_invited_by_restrict_fk');

            $table->foreign('company_id')->references('id')->on('companies')->cascadeOnDelete();
            $table->foreign('invited_by')->references('id')->on('users')->nullOnDelete();
        });

        Schema::table('audit_logs', function (Blueprint $table) use ($isSqlite) {
            $table->dropForeign($isSqlite ? ['user_id'] : 'audit_logs_user_restrict_fk');
            $table->dropForeign($isSqlite ? ['company_id'] : 'audit_logs_company_restrict_fk');

            $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();
            $table->foreign('company_id')->references('id')->on('companies')->nullOnDelete();
        });

        Schema::table('placement_supervisor_histories', function (Blueprint $table) use ($isSqlite) {
            $table->dropForeign($isSqlite ? ['placement_id'] : 'psh_placement_restrict_fk');
            $table->dropForeign($isSqlite ? ['previous_company_supervisor_id'] : 'psh_prev_sup_fk');
            $table->dropForeign($isSqlite ? ['new_company_supervisor_id'] : 'psh_new_sup_fk');
            $table->dropForeign($isSqlite ? ['changed_by'] : 'psh_changed_by_restrict_fk');

            $table->foreign('placement_id')->references('id')->on('placements')->cascadeOnDelete();
            $table->foreign('previous_company_supervisor_id', 'psh_prev_sup_fk')
                ->references('id')->on('company_supervisors')->nullOnDelete();
            $table->foreign('new_company_supervisor_id', 'psh_new_sup_fk')
                ->references('id')->on('company_supervisors')->nullOnDelete();
            $table->foreign('changed_by')->references('id')->on('users')->nullOnDelete();
        });
    }
};
