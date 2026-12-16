<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditLog extends Model
{
    protected $fillable = [
        'user_id',
        'company_id',
        'action',
        'auditable_type',
        'auditable_id',
        'metadata',
        'ip_address',
    ];

    protected function casts(): array
    {
        return [
            'metadata' => 'array',
        ];
    }

    public static function record(
        ?User $actor,
        ?int $companyId,
        string $action,
        ?Model $auditable = null,
        array $metadata = [],
        ?string $ipAddress = null
    ): self {
        return self::create([
            'user_id'        => $actor?->id,
            'company_id'     => $companyId,
            'action'         => $action,
            'auditable_type' => $auditable ? $auditable->getMorphClass() : null,
            'auditable_id'   => $auditable?->getKey(),
            'metadata'       => $metadata,
            'ip_address'     => $ipAddress,
        ]);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function company()
    {
        return $this->belongsTo(Company::class);
    }
}
