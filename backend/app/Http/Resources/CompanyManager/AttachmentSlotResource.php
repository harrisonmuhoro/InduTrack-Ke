<?php

namespace App\Http\Resources\CompanyManager;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttachmentSlotResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                 => $this->id,
            'company_id'         => $this->company_id,
            'period_id'          => $this->period_id,
            'department'         => $this->department,
            'capacity'           => (int) $this->capacity,
            'required_skills'    => $this->required_skills,
            'duration'           => $this->duration,
            'has_stipend'        => (bool) $this->has_stipend,
            'stipend_amount'     => $this->stipend_amount !== null ? (string) $this->stipend_amount : null,
            'description'        => $this->description,
            'status'             => $this->status,
            'applications_count' => $this->whenCounted('applications'),
            'accepted_count'     => $this->whenCounted('acceptedApplications'),
            'created_at'         => $this->created_at?->toIso8601String(),
            'updated_at'         => $this->updated_at?->toIso8601String(),
        ];
    }
}
