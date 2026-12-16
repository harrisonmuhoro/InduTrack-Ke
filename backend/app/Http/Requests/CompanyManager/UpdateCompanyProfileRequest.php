<?php

namespace App\Http\Requests\CompanyManager;

use Illuminate\Foundation\Http\FormRequest;

class UpdateCompanyProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name'        => 'sometimes|required|string|max:255',
            'phone'       => 'nullable|string|max:50',
            'industry'    => 'nullable|string|max:150',
            'county'      => 'nullable|string|max:100',
            'address'     => 'nullable|string|max:255',
            'description' => 'nullable|string|max:2000',
            'website'     => 'nullable|url|max:255',
        ];
    }
}
