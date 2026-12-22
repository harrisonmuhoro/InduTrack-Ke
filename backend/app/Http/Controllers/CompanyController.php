<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\CompanySupervisor;
use App\Models\AttachmentSlot;
use App\Models\Application;
use App\Http\Resources\CompanyManager\ApplicantResource;
use Illuminate\Http\Request;

class CompanyController extends Controller
{
    /**
     * Resolve the company for the authenticated user strictly based on their actual role.
     * Uses ONLY persisted database relationships — no email matching, no fallbacks.
     *
     * - company supervisor: strictly via company_supervisors table
     * - company manager: strictly via users.company_id
     */
    private function getCompany(Request $request): ?Company
    {
        $user = $request->user();

        if ($user->isCompany() && $user->isCompanySupervisor() && !$user->hasConsistentCompanyScope()) {
            return null;
        }

        if ($user->isCompany() && $user->hasConsistentCompanyScope()) {
            return $user->company_id ? Company::find($user->company_id) : null;
        }

        if ($user->isActiveCompanySupervisor() && $user->hasConsistentCompanyScope()) {
            return $user->companySupervisor->company;
        }

        if ($user->isSuperAdmin() && $user->company_id) {
            return Company::find($user->company_id);
        }

        return null;
    }

    public function slots(Request $request)
    {
        $company = $this->getCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this user.'], 404);
        }

        $this->authorize('view', $company);

        return response()->json(
            $company->attachmentSlots()->withCount('applications')->get()
        );
    }

    public function createSlot(Request $request)
    {
        $validated = $request->validate([
            'department'      => 'required|string',
            'capacity'        => 'required|integer|min:1',
            'required_skills' => 'nullable|string',
            'duration'        => 'nullable|string',
            'has_stipend'     => 'boolean',
            'stipend_amount'  => 'nullable|numeric|min:0',
            'description'     => 'nullable|string',
        ]);

        $company = $this->getCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this user.'], 404);
        }

        // Authorization: only company manager (not supervisor) may create slots
        $this->authorize('createSlot', $company);

        // Persist ONLY validated fields — not $request->all()
        $slot = $company->attachmentSlots()->create($validated);

        return response()->json($slot, 201);
    }

    public function applicants(Request $request, $slotId)
    {
        $company = $this->getCompany($request);
        abort_unless($company, 403);
        $this->authorize('manage', $company);
        $slot = $company->attachmentSlots()->findOrFail($slotId);

        return response()->json(ApplicantResource::collection(
            $slot->applications()->with(['student.user', 'student.institution', 'slot'])->get()
        )->resolve($request));
    }

    public function allApplicants(Request $request)
    {
        $company = $this->getCompany($request);
        abort_unless($company, 403);
        $this->authorize('manage', $company);
        $query = Application::with(['student.user', 'student.institution', 'slot'])
            ->whereHas('slot', fn ($q) => $q->where('company_id', $company->id));

        return response()->json(ApplicantResource::collection($query->get())->resolve($request));
    }
}
