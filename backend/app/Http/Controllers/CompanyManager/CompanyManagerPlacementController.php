<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyManager\PlacementResource;
use App\Models\Placement;
use Illuminate\Http\Request;

class CompanyManagerPlacementController extends Controller
{
    use ResolvesManagerCompany;

    public function index(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $query = Placement::query()
            ->where('company_id', $company->id)
            ->with(['student.user', 'student.institution', 'period', 'companySupervisor.user'])
            ->withCount(['weeklyLogs', 'evaluations'])
            ->latest();

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('company_supervisor_id')) {
            $query->where('company_supervisor_id', (int) $request->company_supervisor_id);
        }

        if ($request->boolean('unassigned')) {
            $query->whereNull('company_supervisor_id');
        }

        if ($request->filled('period_id')) {
            $query->where('period_id', (int) $request->period_id);
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);

        return PlacementResource::collection($query->paginate($perPage));
    }

    public function show(Request $request, int $placementId)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $placement = Placement::where('company_id', $company->id)
            ->with([
                'student.user',
                'student.institution',
                'period',
                'companySupervisor.user',
                'supervisorHistories.previousSupervisor.user',
                'supervisorHistories.newSupervisor.user',
                'supervisorHistories.changedBy:id,name',
            ])
            ->withCount(['weeklyLogs', 'evaluations'])
            ->findOrFail($placementId);

        $this->authorize('view', $placement);

        return response()->json(new PlacementResource($placement));
    }
}
