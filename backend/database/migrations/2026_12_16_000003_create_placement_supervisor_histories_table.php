<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('placement_supervisor_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('placement_id')->constrained('placements')->cascadeOnDelete();
            $table->unsignedBigInteger('previous_company_supervisor_id')->nullable();
            $table->unsignedBigInteger('new_company_supervisor_id')->nullable();
            $table->foreign('previous_company_supervisor_id', 'psh_prev_sup_fk')
                ->references('id')->on('company_supervisors')->nullOnDelete();
            $table->foreign('new_company_supervisor_id', 'psh_new_sup_fk')
                ->references('id')->on('company_supervisors')->nullOnDelete();
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('reason')->nullable();
            $table->timestamp('assigned_at');
            $table->timestamps();

            $table->index(['placement_id', 'assigned_at'], 'psh_placement_assigned_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('placement_supervisor_histories');
    }
};
