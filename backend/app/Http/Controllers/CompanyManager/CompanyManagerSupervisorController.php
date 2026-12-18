<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Http\Resources\CompanyManager\CompanySupervisorResource;
use App\Http\Resources\CompanyManager\SupervisorInvitationResource;
use App\Models\CompanySupervisor;
use App\Models\CompanySupervisorInvitation;
use App\Services\SupervisorInvitationService;
use Illuminate\Http\Request;

class CompanyManagerSupervisorController extends Controller
{
    use ResolvesManagerCompany;

    public function index(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $query = CompanySupervisor::where('company_id', $company->id)
            ->with('user')
            ->withCount(['placements', 'activePlacements'])
            ->latest();

        if ($request->has('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);

        return CompanySupervisorResource::collection($query->paginate($perPage));
    }

    public function show(Request $request, int $supervisorId)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $supervisor = CompanySupervisor::where('company_id', $company->id)
            ->with('user')
            ->withCount(['placements', 'activePlacements'])
            ->findOrFail($supervisorId);

        return response()->json(new CompanySupervisorResource($supervisor));
    }

    public function invite(Request $request, SupervisorInvitationService $invitationService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $validated = $request->validate([
            'name'       => 'required|string|max:255',
            'email'      => 'required|email|max:255',
            'department' => 'nullable|string|max:150',
        ]);

        $result = $invitationService->invite(
            $request->user(),
            $validated['name'],
            $validated['email'],
            $validated['department'] ?? null,
            null,
            $request->ip()
        );

        $invitation = $result['invitation'];

        return response()->json([
            'message'    => 'Supervisor invitation issued successfully.',
            'invitation' => [
                'id'         => $invitation->id,
                'company_id' => $invitation->company_id,
                'name'       => $invitation->name,
                'email'      => $invitation->email,
                'department' => $invitation->department,
                'expires_at' => $invitation->expires_at?->toIso8601String(),
            ],
        ], 201);
    }

    public function invitations(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $perPage = min(max((int) $request->input('per_page', 10), 1), 100);

        return SupervisorInvitationResource::collection(
            CompanySupervisorInvitation::where('company_id', $company->id)->latest()->paginate($perPage)
        );
    }

    public function revokeInvitation(Request $request, int $invitationId, SupervisorInvitationService $invitationService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $invitation = CompanySupervisorInvitation::where('company_id', $company->id)->findOrFail($invitationId);
        $revoked = $invitationService->revoke($request->user(), $invitation, $request->ip());

        return response()->json(new SupervisorInvitationResource($revoked));
    }

    public function resendInvitation(Request $request, int $invitationId, SupervisorInvitationService $invitationService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);
        $invitation = CompanySupervisorInvitation::where('company_id', $company->id)->findOrFail($invitationId);

        if ($invitation->accepted_at !== null) {
            return response()->json(['message' => 'Cannot resend an invitation that has already been accepted.'], 422);
        }

        $result = $invitationService->invite(
            $request->user(),
            $invitation->name,
            $invitation->email,
            $invitation->department,
            null,
            $request->ip()
        );

        return response()->json([
            'message'    => 'Supervisor invitation resent successfully.',
            'invitation' => new SupervisorInvitationResource($result['invitation']),
        ], 201);
    }

    public function activate(Request $request, int $supervisorId, SupervisorInvitationService $invitationService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $supervisor = CompanySupervisor::where('company_id', $company->id)->findOrFail($supervisorId);

        $updated = $invitationService->reactivateSupervisor(
            $request->user(),
            $supervisor,
            $request->input('reason'),
            $request->ip()
        );

        $updated->loadCount(['placements', 'activePlacements']);

        return response()->json(new CompanySupervisorResource($updated));
    }

    public function deactivate(Request $request, int $supervisorId, SupervisorInvitationService $invitationService)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $supervisor = CompanySupervisor::where('company_id', $company->id)->findOrFail($supervisorId);

        $updated = $invitationService->deactivateSupervisor(
            $request->user(),
            $supervisor,
            $request->input('reason'),
            $request->ip()
        );

        $updated->loadCount(['placements', 'activePlacements']);

        return response()->json(new CompanySupervisorResource($updated));
    }
}
