<?php

namespace App\Http\Requests\CompanyManager;

use Illuminate\Foundation\Http\FormRequest;

class UpdateAttachmentSlotRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'period_id'       => 'sometimes|nullable|integer|exists:attachment_periods,id',
            'department'      => 'sometimes|required|string|max:150',
            'capacity'        => 'sometimes|required|integer|min:1|max:500',
            'required_skills' => 'sometimes|nullable|string|max:500',
            'duration'        => 'sometimes|nullable|string|max:100',
            'has_stipend'     => 'sometimes|boolean',
            'stipend_amount'  => 'sometimes|nullable|numeric|min:0|max:9999999.99',
            'description'     => 'sometimes|nullable|string|max:2000',
            'status'          => 'sometimes|in:open,closed',
        ];
    }
}
