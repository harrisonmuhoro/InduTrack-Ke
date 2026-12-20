<?php

namespace App\Http\Resources\CompanyManager;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ApplicantResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'           => $this->id,
            'slot_id'      => $this->slot_id,
            'status'       => $this->status,
            'cover_letter' => $this->cover_letter,
            'created_at'   => $this->created_at?->toIso8601String(),
            'updated_at'   => $this->updated_at?->toIso8601String(),
            'student'      => $this->whenLoaded('student', function () {
                return [
                    'id'               => $this->student->id,
                    'reg_number'       => $this->student->reg_number,
                    'department'       => $this->student->department,
                    'year_of_study'    => $this->student->year_of_study,
                    'name'             => $this->student->user?->name,
                    'email'            => $this->student->user?->email,
                    // Keep the legacy nested shape while exposing the flattened fields
                    // used by the Company Manager resource.
                    'user'             => $this->student->user ? [
                        'name'  => $this->student->user->name,
                        'email' => $this->student->user->email,
                    ] : null,
                    'institution_name' => $this->student->institution?->name,
                ];
            }),
            'slot'         => $this->whenLoaded('slot', function () {
                return [
                    'id'         => $this->slot->id,
                    'department' => $this->slot->department,
                    'status'     => $this->slot->status,
                    'capacity'   => (int) $this->slot->capacity,
                ];
            }),
        ];
    }
}
