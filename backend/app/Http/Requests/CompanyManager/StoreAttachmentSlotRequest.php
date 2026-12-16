<?php

namespace App\Http\Requests\CompanyManager;

use Illuminate\Foundation\Http\FormRequest;

class StoreAttachmentSlotRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'period_id'       => 'nullable|integer|exists:attachment_periods,id',
            'department'      => 'required|string|max:150',
            'capacity'        => 'required|integer|min:1|max:500',
            'required_skills' => 'nullable|string|max:500',
            'duration'        => 'nullable|string|max:100',
            'has_stipend'     => 'boolean',
            'stipend_amount'  => 'nullable|numeric|min:0|max:9999999.99',
            'description'     => 'nullable|string|max:2000',
        ];
    }
}
