<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\CompanySupervisor;
use App\Models\Placement;
use App\Models\PlacementSupervisorHistory;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PlacementSupervisorAssignmentService
{
    /**
     * Atomically assign or reassign a company supervisor to a placement.
     */
    public function assign(
        User $manager,
        int $placementId,
        int $supervisorId,
        ?string $reason = null,
        ?string $ipAddress = null
    ): Placement {
        if (!$manager->isAccountActive() || !$manager->isCompany() || !$manager->company_id) {
            throw new AuthorizationException('Only an active company manager can assign placement supervisors.');
        }

        $companyId = (int) $manager->company_id;

        return DB::transaction(function () use ($manager, $companyId, $placementId, $supervisorId, $reason, $ipAddress) {
            $placement = Placement::whereKey($placementId)->lockForUpdate()->firstOrFail();

            if ((int) $placement->company_id !== $companyId) {
                throw new AuthorizationException('You cannot assign supervisors to placements belonging to another company.');
            }

            $supervisor = CompanySupervisor::with('user')->whereKey($supervisorId)->lockForUpdate()->firstOrFail();

            if ((int) $supervisor->company_id !== $companyId) {
                throw new AuthorizationException('The selected supervisor does not belong to your company.');
            }

            if (!$supervisor->is_active || !$supervisor->user?->isAccountActive()) {
                throw ValidationException::withMessages([
                    'company_supervisor_id' => ['Cannot assign an inactive supervisor to a placement.'],
                ]);
            }

            if ((int) $placement->company_supervisor_id === (int) $supervisor->id) {
                throw ValidationException::withMessages([
                    'company_supervisor_id' => ['This supervisor is already assigned to the placement.'],
                ]);
            }

            $previousSupervisorId = $placement->company_supervisor_id;
            $assignedAt = now();

            $placement->company_supervisor_id = $supervisor->id;
            $placement->save();

            PlacementSupervisorHistory::create([
                'placement_id'                   => $placement->id,
                'previous_company_supervisor_id' => $previousSupervisorId,
                'new_company_supervisor_id'      => $supervisor->id,
                'changed_by'                     => $manager->id,
                'reason'                         => $reason,
                'assigned_at'                    => $assignedAt,
            ]);

            $action = $previousSupervisorId === null
                ? 'placement.supervisor_assigned'
                : 'placement.supervisor_reassigned';

            AuditLog::record(
                $manager,
                $companyId,
                $action,
                $placement,
                [
                    'previous_company_supervisor_id' => $previousSupervisorId,
                    'new_company_supervisor_id'      => $supervisor->id,
                    'reason'                         => $reason,
                ],
                $ipAddress
            );

            return $placement->fresh(['companySupervisor.user', 'supervisorHistories']);
        });
    }

    /**
     * Atomically remove the assigned company supervisor from a placement.
     */
    public function unassign(
        User $manager,
        int $placementId,
        ?string $reason = null,
        ?string $ipAddress = null
    ): Placement {
        if (!$manager->isAccountActive() || !$manager->isCompany() || !$manager->company_id) {
            throw new AuthorizationException('Only an active company manager can unassign placement supervisors.');
        }

        $companyId = (int) $manager->company_id;

        return DB::transaction(function () use ($manager, $companyId, $placementId, $reason, $ipAddress) {
            $placement = Placement::whereKey($placementId)->lockForUpdate()->firstOrFail();

            if ((int) $placement->company_id !== $companyId) {
                throw new AuthorizationException('You cannot unassign supervisors for placements belonging to another company.');
            }

            if ($placement->company_supervisor_id === null) {
                throw ValidationException::withMessages([
                    'company_supervisor_id' => ['Placement does not currently have an assigned supervisor.'],
                ]);
            }

            $previousSupervisorId = $placement->company_supervisor_id;
            $assignedAt = now();

            $placement->company_supervisor_id = null;
            $placement->save();

            PlacementSupervisorHistory::create([
                'placement_id'                   => $placement->id,
                'previous_company_supervisor_id' => $previousSupervisorId,
                'new_company_supervisor_id'      => null,
                'changed_by'                     => $manager->id,
                'reason'                         => $reason,
                'assigned_at'                    => $assignedAt,
            ]);

            AuditLog::record(
                $manager,
                $companyId,
                'placement.supervisor_unassigned',
                $placement,
                [
                    'previous_company_supervisor_id' => $previousSupervisorId,
                    'new_company_supervisor_id'      => null,
                    'reason'                         => $reason,
                ],
                $ipAddress
            );

            return $placement->fresh(['companySupervisor.user', 'supervisorHistories']);
        });
    }
}
