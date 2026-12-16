<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyManager\ApplicantResource;
use App\Models\Application;
use App\Services\ApplicationDecisionService;
use Illuminate\Http\Request;

class CompanyManagerApplicantController extends Controller
{
    use ResolvesManagerCompany;

    public function index(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $query = Application::query()
            ->with(['student.user', 'student.institution', 'slot'])
            ->whereHas('slot', fn ($q) => $q->where('company_id', $company->id))
            ->latest();

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('slot_id')) {
            $query->where('slot_id', (int) $request->slot_id);
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->search);
            $query->whereHas('student', function ($sq) use ($search) {
                $sq->where('reg_number', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($uq) => $uq->where('name', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);

        return ApplicantResource::collection($query->paginate($perPage));
    }

    public function show(Request $request, int $applicationId)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $application = Application::with(['student.user', 'student.institution', 'slot'])
            ->whereHas('slot', fn ($q) => $q->where('company_id', $company->id))
            ->findOrFail($applicationId);

        $this->authorize('view', $application);

        return response()->json(new ApplicantResource($application));
    }

    public function updateStatus(Request $request, int $applicationId, ApplicationDecisionService $decisionService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $request->validate([
            'status' => 'required|in:shortlisted,accepted,rejected',
        ]);

        $application = Application::with(['student.user', 'student.institution', 'slot'])
            ->whereHas('slot', fn ($q) => $q->where('company_id', $company->id))
            ->findOrFail($applicationId);

        $this->authorize('updateStatus', $application);

        $updated = $decisionService->decide(
            $request->user(),
            $application,
            $request->status,
            $request->ip()
        );

        $updated->load(['student.user', 'student.institution', 'slot']);

        return response()->json(new ApplicantResource($updated));
    }
}
