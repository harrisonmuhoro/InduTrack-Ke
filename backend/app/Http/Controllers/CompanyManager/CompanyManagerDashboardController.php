<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyManager\CompanyProfileResource;
use App\Models\Application;
use App\Models\AttachmentSlot;
use App\Models\CompanySupervisor;
use App\Models\Placement;
use Illuminate\Http\Request;

class CompanyManagerDashboardController extends Controller
{
    use ResolvesManagerCompany;

    public function index(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $activeOpportunities = AttachmentSlot::where('company_id', $company->id)
            ->where('status', 'open')
            ->count();

        $appStats = Application::query()
            ->join('attachment_slots', 'applications.slot_id', '=', 'attachment_slots.id')
            ->where('attachment_slots.company_id', $company->id)
            ->selectRaw("
                COUNT(*) as total_applicants,
                SUM(CASE WHEN applications.status IN ('submitted', 'shortlisted') THEN 1 ELSE 0 END) as pending_applications,
                SUM(CASE WHEN applications.status = 'accepted' THEN 1 ELSE 0 END) as accepted_applications
            ")
            ->first();

        $placementStats = Placement::where('company_id', $company->id)
            ->selectRaw("
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_placements,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_placements,
                SUM(CASE WHEN company_supervisor_id IS NULL THEN 1 ELSE 0 END) as unassigned_placements
            ")
            ->first();

        $activeSupervisors = CompanySupervisor::where('company_id', $company->id)
            ->where('is_active', true)
            ->count();

        return response()->json([
            'company' => new CompanyProfileResource($company),
            'metrics' => [
                'active_opportunities'  => (int) $activeOpportunities,
                'total_applicants'      => (int) ($appStats->total_applicants ?? 0),
                'pending_applications'  => (int) ($appStats->pending_applications ?? 0),
                'accepted_applications' => (int) ($appStats->accepted_applications ?? 0),
                'active_placements'     => (int) ($placementStats->active_placements ?? 0),
                'completed_placements'  => (int) ($placementStats->completed_placements ?? 0),
                'active_supervisors'    => (int) $activeSupervisors,
                'unassigned_placements' => (int) ($placementStats->unassigned_placements ?? 0),
            ],
        ]);
    }
}
