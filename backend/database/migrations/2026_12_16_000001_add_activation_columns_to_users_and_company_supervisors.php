<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_active')->default(true)->after('two_factor_enabled');
            $table->timestamp('deactivated_at')->nullable()->after('is_active');
        });

        Schema::table('company_supervisors', function (Blueprint $table) {
            $table->boolean('is_active')->default(true)->after('department');
            $table->timestamp('deactivated_at')->nullable()->after('is_active');
            $table->foreignId('deactivated_by')->nullable()->after('deactivated_at')
                ->constrained('users')->nullOnDelete();

            $table->unique('user_id', 'company_supervisors_user_id_unique');
            $table->index(['company_id', 'is_active'], 'company_supervisors_company_active_idx');
        });
    }

    public function down(): void
    {
        Schema::table('company_supervisors', function (Blueprint $table) {
            $table->dropForeign(['deactivated_by']);
            $table->dropIndex('company_supervisors_company_active_idx');
            $table->dropUnique('company_supervisors_user_id_unique');
            $table->dropColumn(['is_active', 'deactivated_at', 'deactivated_by']);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['is_active', 'deactivated_at']);
        });
    }
};
