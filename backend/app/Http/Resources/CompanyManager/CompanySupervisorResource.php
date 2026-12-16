<?php

namespace App\Http\Resources\CompanyManager;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompanySupervisorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                      => $this->id,
            'company_id'              => $this->company_id,
            'department'              => $this->department,
            'is_active'               => (bool) $this->is_active,
            'deactivated_at'          => $this->deactivated_at?->toIso8601String(),
            'active_placements_count' => $this->whenCounted('activePlacements'),
            'total_placements_count'  => $this->whenCounted('placements'),
            'created_at'              => $this->created_at?->toIso8601String(),
            'updated_at'              => $this->updated_at?->toIso8601String(),
            'user'                    => $this->whenLoaded('user', function () {
                return [
                    'id'        => $this->user->id,
                    'name'      => $this->user->name,
                    'email'     => $this->user->email,
                    'phone'     => $this->user->phone,
                    'is_active' => (bool) ($this->user->is_active ?? true),
                ];
            }),
        ];
    }
}
