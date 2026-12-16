<?php

namespace App\Http\Controllers\CompanyManager;

use App\Models\Company;
use Illuminate\Http\Request;

trait ResolvesManagerCompany
{
    /**
     * Strictly resolve the authenticated company manager's own company from users.company_id.
     * Never reads company_id from request parameters or payload.
     */
    protected function resolveManagerCompany(Request $request): ?Company
    {
        $user = $request->user();

        if (!$user || !$user->passesActivationRequirements()) {
            return null;
        }

        if ($user->isCompany() && $user->company_id) {
            return Company::find($user->company_id);
        }

        return null;
    }
}
