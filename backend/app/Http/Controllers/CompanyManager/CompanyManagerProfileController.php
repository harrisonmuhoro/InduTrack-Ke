<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Http\Requests\CompanyManager\UpdateCompanyProfileRequest;
use App\Http\Resources\CompanyManager\CompanyProfileResource;
use App\Models\AuditLog;
use Illuminate\Http\Request;

class CompanyManagerProfileController extends Controller
{
    use ResolvesManagerCompany;

    public function show(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        return response()->json(new CompanyProfileResource($company));
    }

    public function update(UpdateCompanyProfileRequest $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $validated = $request->validated();
        $company->forceFill($validated)->save();

        AuditLog::record(
            $request->user(),
            $company->id,
            'company.profile_updated',
            $company,
            ['updated_fields' => array_keys($validated)],
            $request->ip()
        );

        return response()->json(new CompanyProfileResource($company->fresh()));
    }
}
