<?php

namespace App\Services;

use App\Models\Application;
use App\Models\AttachmentSlot;
use App\Models\AuditLog;
use App\Models\User;
use App\Notifications\ApplicationStatusUpdated;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ApplicationDecisionService
{
    public const ALLOWED_TRANSITIONS = [
        'draft'       => [],
        'submitted'   => ['shortlisted', 'accepted', 'rejected'],
        'shortlisted' => ['accepted', 'rejected'],
        'accepted'    => [],
        'rejected'    => [],
    ];

    /**
     * Authoritatively transition an application's status with row-locked capacity checks and audit logging.
     */
    public function decide(
        User $actor,
        Application $application,
        string $targetStatus,
        ?string $ipAddress = null
    ): Application {
        return DB::transaction(function () use ($actor, $application, $targetStatus, $ipAddress) {
            // Consistent lock order: lock attachment_slots BEFORE applications to prevent deadlocks
            $slot = AttachmentSlot::whereKey($application->slot_id)->lockForUpdate()->firstOrFail();
            $lockedApp = Application::whereKey($application->id)->lockForUpdate()->firstOrFail();

            $currentStatus = (string) $lockedApp->status;
            $allowed = self::ALLOWED_TRANSITIONS[$currentStatus] ?? [];

            if (!in_array($targetStatus, $allowed, true)) {
                throw ValidationException::withMessages([
                    'status' => ["Cannot transition application from '{$currentStatus}' to '{$targetStatus}'."],
                ]);
            }

            if ($targetStatus === 'accepted') {
                if ($slot->status !== 'open') {
                    throw ValidationException::withMessages([
                        'status' => ['Cannot accept an application for a closed attachment slot.'],
                    ]);
                }

                $acceptedCount = Application::where('slot_id', $slot->id)
                    ->where('status', 'accepted')
                    ->where('id', '!=', $lockedApp->id)
                    ->lockForUpdate()
                    ->count();

                if ($acceptedCount >= (int) $slot->capacity) {
                    throw ValidationException::withMessages([
                        'status' => ['Attachment slot has reached its maximum capacity.'],
                    ]);
                }
            }

            $lockedApp->status = $targetStatus;
            $lockedApp->save();

            AuditLog::record(
                $actor,
                (int) $slot->company_id,
                'application.status_updated',
                $lockedApp,
                [
                    'previous_status' => $currentStatus,
                    'new_status'      => $targetStatus,
                    'slot_id'         => $slot->id,
                ],
                $ipAddress
            );

            DB::afterCommit(function () use ($lockedApp) {
                $lockedApp->loadMissing(['student.user', 'slot.company']);
                if ($lockedApp->student?->user) {
                    $lockedApp->student->user->notify(new ApplicationStatusUpdated($lockedApp));
                }
            });

            return $lockedApp->fresh(['student.user', 'slot.company']);
        });
    }
}
