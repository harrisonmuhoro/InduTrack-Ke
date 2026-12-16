<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyManager\PlacementResource;
use App\Models\Placement;
use App\Services\PlacementSupervisorAssignmentService;
use Illuminate\Http\Request;

class CompanyManagerPlacementAssignmentController extends Controller
{
    use ResolvesManagerCompany;

    public function assign(Request $request, int $placementId, PlacementSupervisorAssignmentService $assignmentService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $validated = $request->validate([
            'company_supervisor_id' => 'required|integer|exists:company_supervisors,id',
            'reason'                => 'nullable|string|max:500',
        ]);

        // Ensure target placement belongs to manager's company before delegating
        Placement::where('company_id', $company->id)->findOrFail($placementId);

        $updated = $assignmentService->assign(
            $request->user(),
            $placementId,
            (int) $validated['company_supervisor_id'],
            $validated['reason'] ?? null,
            $request->ip()
        );

        $updated->load([
            'student.user',
            'student.institution',
            'period',
            'companySupervisor.user',
            'supervisorHistories.previousSupervisor.user',
            'supervisorHistories.newSupervisor.user',
            'supervisorHistories.changedBy:id,name',
        ])->loadCount(['weeklyLogs', 'evaluations']);

        return response()->json(new PlacementResource($updated));
    }

    public function unassign(Request $request, int $placementId, PlacementSupervisorAssignmentService $assignmentService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $validated = $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        Placement::where('company_id', $company->id)->findOrFail($placementId);

        $updated = $assignmentService->unassign(
            $request->user(),
            $placementId,
            $validated['reason'] ?? null,
            $request->ip()
        );

        $updated->load([
            'student.user',
            'student.institution',
            'period',
            'companySupervisor.user',
            'supervisorHistories.previousSupervisor.user',
            'supervisorHistories.newSupervisor.user',
            'supervisorHistories.changedBy:id,name',
        ])->loadCount(['weeklyLogs', 'evaluations']);

        return response()->json(new PlacementResource($updated));
    }
}
