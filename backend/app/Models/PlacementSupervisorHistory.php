<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlacementSupervisorHistory extends Model
{
    protected $fillable = [
        'placement_id',
        'previous_company_supervisor_id',
        'new_company_supervisor_id',
        'changed_by',
        'reason',
        'assigned_at',
    ];

    protected function casts(): array
    {
        return [
            'assigned_at' => 'datetime',
        ];
    }

    public function placement()
    {
        return $this->belongsTo(Placement::class);
    }

    public function previousSupervisor()
    {
        return $this->belongsTo(CompanySupervisor::class, 'previous_company_supervisor_id');
    }

    public function newSupervisor()
    {
        return $this->belongsTo(CompanySupervisor::class, 'new_company_supervisor_id');
    }

    public function changedBy()
    {
        return $this->belongsTo(User::class, 'changed_by');
    }
}
