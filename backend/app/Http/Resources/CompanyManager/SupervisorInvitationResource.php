<?php

namespace App\Http\Resources\CompanyManager;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SupervisorInvitationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $status = $this->accepted_at !== null
            ? 'accepted'
            : ($this->revoked_at !== null
                ? 'revoked'
                : ($this->expires_at?->isPast() ? 'expired' : 'pending'));

        return [
            'id'         => $this->id,
            'name'       => $this->name,
            'email'      => $this->email,
            'department' => $this->department,
            'status'     => $status,
            'expires_at' => $this->expires_at?->toIso8601String(),
            'accepted_at'=> $this->accepted_at?->toIso8601String(),
            'revoked_at' => $this->revoked_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
