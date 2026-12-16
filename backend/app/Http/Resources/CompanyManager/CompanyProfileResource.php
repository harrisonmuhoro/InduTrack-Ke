<?php

namespace App\Http\Resources\CompanyManager;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompanyProfileResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                  => $this->id,
            'name'                => $this->name,
            'email'               => $this->email,
            'phone'               => $this->phone,
            'industry'            => $this->industry,
            'county'              => $this->county,
            'address'             => $this->address,
            'registration_number' => $this->registration_number,
            'is_verified'         => (bool) $this->is_verified,
            'is_blacklisted'      => (bool) ($this->is_blacklisted ?? false),
            'description'         => $this->description,
            'website'             => $this->website,
            'logo_path'           => $this->logo_path,
            'rating'              => $this->rating !== null ? (string) $this->rating : '0.00',
            'created_at'          => $this->created_at?->toIso8601String(),
            'updated_at'          => $this->updated_at?->toIso8601String(),
        ];
    }
}
