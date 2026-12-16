<?php

namespace App\Http\Resources\CompanyManager;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PlacementSupervisorHistoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                             => $this->id,
            'placement_id'                   => $this->placement_id,
            'previous_company_supervisor_id' => $this->previous_company_supervisor_id,
            'new_company_supervisor_id'      => $this->new_company_supervisor_id,
            'changed_by'                     => $this->changed_by,
            'reason'                         => $this->reason,
            'assigned_at'                    => $this->assigned_at?->toIso8601String(),
            'previous_supervisor_name'       => $this->whenLoaded('previousSupervisor', fn () => $this->previousSupervisor?->user?->name),
            'new_supervisor_name'            => $this->whenLoaded('newSupervisor', fn () => $this->newSupervisor?->user?->name),
            'changed_by_name'                => $this->whenLoaded('changedBy', fn () => $this->changedBy?->name),
        ];
    }
}
