<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CompanySupervisor extends Model
{
    use HasFactory;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'is_active'      => 'boolean',
            'deactivated_at' => 'datetime',
        ];
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }

    public function activate(): bool
    {
        return $this->forceFill([
            'is_active'      => true,
            'deactivated_at' => null,
            'deactivated_by' => null,
        ])->save();
    }

    public function deactivate(User $actor): bool
    {
        return $this->forceFill([
            'is_active'      => false,
            'deactivated_at' => now(),
            'deactivated_by' => $actor->id,
        ])->save();
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function company()
    {
        return $this->belongsTo(Company::class);
    }

    public function deactivatedBy()
    {
        return $this->belongsTo(User::class, 'deactivated_by');
    }

    public function placements()
    {
        return $this->hasMany(Placement::class, 'company_supervisor_id');
    }

    public function activePlacements()
    {
        return $this->hasMany(Placement::class, 'company_supervisor_id')->where('status', 'active');
    }
}
