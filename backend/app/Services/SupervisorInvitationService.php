<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\CompanySupervisor;
use App\Models\CompanySupervisorInvitation;
use App\Models\User;
use App\Notifications\SupervisorInvitationNotification;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

class SupervisorInvitationService
{
    public const DEFAULT_TTL_HOURS = 48;

    /**
     * Issue a secure single-use invitation for a supervisor in the manager's company.
     *
     * @return array{invitation: CompanySupervisorInvitation, plain_token: string}
     */
    public function invite(
        User $manager,
        string $name,
        string $email,
        ?string $department = null,
        ?int $ttlHours = null,
        ?string $ipAddress = null
    ): array {
        $companyId = $this->requireManagerCompanyId($manager);
        $normalizedEmail = strtolower(trim($email));
        $trimmedName = trim($name);

        if ($trimmedName === '') {
            throw ValidationException::withMessages(['name' => ['Supervisor name is required.']]);
        }

        $existingUser = User::where('email', $normalizedEmail)->first();
        if ($existingUser) {
            $this->assertUserCompatibleWithCompanySupervisor($existingUser, $companyId);

            $existingSupervisor = CompanySupervisor::where('user_id', $existingUser->id)->first();
            if ($existingSupervisor && $existingSupervisor->is_active) {
                throw ValidationException::withMessages([
                    'email' => ['An active supervisor with this email already belongs to your company.'],
                ]);
            }
        }

        $plainToken = CompanySupervisorInvitation::generateToken();
        $tokenHash = CompanySupervisorInvitation::hashToken($plainToken);
        $ttl = $ttlHours ?? (int) config('indutrack.supervisor_invitation_ttl_hours', self::DEFAULT_TTL_HOURS);

        $invitation = DB::transaction(function () use (
            $manager,
            $companyId,
            $existingUser,
            $trimmedName,
            $normalizedEmail,
            $department,
            $tokenHash,
            $ttl,
            $plainToken,
            $ipAddress
        ) {
            // Revoke any prior pending invitations for this company + email
            CompanySupervisorInvitation::where('company_id', $companyId)
                ->where('email', $normalizedEmail)
                ->whereNull('accepted_at')
                ->whereNull('revoked_at')
                ->update(['revoked_at' => now()]);

            $invitation = CompanySupervisorInvitation::create([
                'company_id' => $companyId,
                'invited_by' => $manager->id,
                'user_id'    => $existingUser?->id,
                'name'       => $trimmedName,
                'email'      => $normalizedEmail,
                'department' => $department,
                'token_hash' => $tokenHash,
                'expires_at' => now()->addHours(max(1, $ttl)),
            ]);

            AuditLog::record(
                $manager,
                $companyId,
                'supervisor.invitation_created',
                $invitation,
                [
                    'email'      => $normalizedEmail,
                    'department' => $department,
                    'expires_at' => $invitation->expires_at->toIso8601String(),
                ],
                $ipAddress
            );

            DB::afterCommit(function () use ($invitation, $normalizedEmail, $plainToken) {
                $invitation->loadMissing('company');
                Notification::route('mail', $normalizedEmail)
                    ->notify(new SupervisorInvitationNotification($invitation, $plainToken));
            });

            return $invitation;
        });

        return [
            'invitation'  => $invitation->fresh(['company']),
            'plain_token' => $plainToken,
        ];
    }

    /**
     * Accept a supervisor invitation atomically using row locking on the token record.
     */
    public function accept(
        string $plainToken,
        string $password,
        ?string $name = null,
        ?string $ipAddress = null
    ): CompanySupervisor {
        if (trim($plainToken) === '') {
            throw ValidationException::withMessages(['token' => ['Invitation token is required.']]);
        }

        if (strlen($password) < 8) {
            throw ValidationException::withMessages(['password' => ['Password must be at least 8 characters.']]);
        }

        $tokenHash = CompanySupervisorInvitation::hashToken($plainToken);

        return DB::transaction(function () use ($tokenHash, $password, $name, $ipAddress) {
            $invitation = CompanySupervisorInvitation::where('token_hash', $tokenHash)
                ->lockForUpdate()
                ->first();

            if (!$invitation || !$invitation->isValid()) {
                throw ValidationException::withMessages([
                    'token' => ['This invitation is invalid, expired, or has already been used.'],
                ]);
            }

            $companyId = (int) $invitation->company_id;
            $user = User::where('email', $invitation->email)->lockForUpdate()->first();

            if ($user) {
                $this->assertUserCompatibleWithCompanySupervisor($user, $companyId);

                $user->forceFill([
                    'name'              => $name ? trim($name) : $user->name,
                    'password'          => Hash::make($password),
                    'email_verified_at' => $user->email_verified_at ?? now(),
                ])->save();
                $user->activateAccount();
            } else {
                $user = new User();
                $user->forceFill([
                    'name'              => $name ? trim($name) : $invitation->name,
                    'email'             => $invitation->email,
                    'password'          => Hash::make($password),
                    'email_verified_at' => now(),
                    'is_active'         => true,
                    'deactivated_at'    => null,
                ])->save();
            }

            $this->ensureOnlyCompanySupervisorRole($user);

            $supervisor = CompanySupervisor::where('user_id', $user->id)->lockForUpdate()->first();
            if ($supervisor) {
                if ((int) $supervisor->company_id !== $companyId) {
                    throw ValidationException::withMessages([
                        'email' => ['This account is already linked to another company.'],
                    ]);
                }

                if ($invitation->department !== null) {
                    $supervisor->department = $invitation->department;
                }
                $supervisor->activate();
            } else {
                $supervisor = CompanySupervisor::create([
                    'user_id'    => $user->id,
                    'company_id' => $companyId,
                    'department' => $invitation->department,
                    'is_active'  => true,
                ]);
            }

            $invitation->forceFill([
                'accepted_at' => now(),
                'user_id'     => $user->id,
            ])->save();

            AuditLog::record(
                $user,
                $companyId,
                'supervisor.invitation_accepted',
                $supervisor,
                ['invitation_id' => $invitation->id],
                $ipAddress
            );

            return $supervisor->fresh(['user', 'company']);
        });
    }

    public function revoke(
        User $manager,
        CompanySupervisorInvitation $invitation,
        ?string $ipAddress = null
    ): CompanySupervisorInvitation {
        $companyId = $this->requireManagerCompanyId($manager);

        if ((int) $invitation->company_id !== $companyId) {
            throw new AuthorizationException('You cannot revoke invitations for another company.');
        }

        if ($invitation->accepted_at !== null) {
            throw ValidationException::withMessages([
                'invitation' => ['Cannot revoke an invitation that has already been accepted.'],
            ]);
        }

        return DB::transaction(function () use ($manager, $companyId, $invitation, $ipAddress) {
            $locked = CompanySupervisorInvitation::whereKey($invitation->id)->lockForUpdate()->firstOrFail();

            if ($locked->revoked_at === null) {
                $locked->forceFill(['revoked_at' => now()])->save();

                AuditLog::record(
                    $manager,
                    $companyId,
                    'supervisor.invitation_revoked',
                    $locked,
                    ['email' => $locked->email],
                    $ipAddress
                );
            }

            return $locked;
        });
    }

    public function deactivateSupervisor(
        User $manager,
        CompanySupervisor $supervisor,
        ?string $reason = null,
        ?string $ipAddress = null
    ): CompanySupervisor {
        $companyId = $this->requireManagerCompanyId($manager);

        if ((int) $supervisor->company_id !== $companyId) {
            throw new AuthorizationException('You cannot deactivate a supervisor from another company.');
        }

        return DB::transaction(function () use ($manager, $companyId, $supervisor, $reason, $ipAddress) {
            $locked = CompanySupervisor::whereKey($supervisor->id)->lockForUpdate()->firstOrFail();
            $locked->deactivate($manager);

            // Revoke active Sanctum tokens so deactivated supervisor loses API access immediately
            $locked->user?->tokens()->delete();

            AuditLog::record(
                $manager,
                $companyId,
                'supervisor.deactivated',
                $locked,
                ['reason' => $reason],
                $ipAddress
            );

            return $locked->fresh(['user', 'company']);
        });
    }

    public function reactivateSupervisor(
        User $manager,
        CompanySupervisor $supervisor,
        ?string $reason = null,
        ?string $ipAddress = null
    ): CompanySupervisor {
        $companyId = $this->requireManagerCompanyId($manager);

        if ((int) $supervisor->company_id !== $companyId) {
            throw new AuthorizationException('You cannot reactivate a supervisor from another company.');
        }

        return DB::transaction(function () use ($manager, $companyId, $supervisor, $reason, $ipAddress) {
            $locked = CompanySupervisor::whereKey($supervisor->id)->lockForUpdate()->firstOrFail();
            $locked->activate();

            AuditLog::record(
                $manager,
                $companyId,
                'supervisor.reactivated',
                $locked,
                ['reason' => $reason],
                $ipAddress
            );

            return $locked->fresh(['user', 'company']);
        });
    }

    private function requireManagerCompanyId(User $manager): int
    {
        if (!$manager->isAccountActive() || !$manager->isCompany() || !$manager->company_id) {
            throw new AuthorizationException('Only an active company manager can manage company supervisors.');
        }

        return (int) $manager->company_id;
    }

    private function assertUserCompatibleWithCompanySupervisor(User $user, int $companyId): void
    {
        $hasIncompatibleRole = $user->roles()
            ->where('name', '!=', 'company_supervisor')
            ->exists();

        if ($hasIncompatibleRole) {
            throw ValidationException::withMessages([
                'email' => ['This email belongs to an account with an incompatible role.'],
            ]);
        }

        if ($user->company_id !== null && (int) $user->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'email' => ['This account is already associated with another company.'],
            ]);
        }

        $existingSupervisor = CompanySupervisor::where('user_id', $user->id)->first();
        if ($existingSupervisor && (int) $existingSupervisor->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'email' => ['This supervisor is already associated with another company.'],
            ]);
        }
    }

    private function ensureOnlyCompanySupervisorRole(User $user): void
    {
        $roleId = DB::table('roles')->where('name', 'company_supervisor')->value('id');
        if (!$roleId) {
            $roleId = DB::table('roles')->insertGetId([
                'name'        => 'company_supervisor',
                'description' => 'Supervisor from the hosting company',
                'created_at'  => now(),
                'updated_at'  => now(),
            ]);
        }

        DB::table('user_roles')->insertOrIgnore([
            'user_id' => $user->id,
            'role_id' => $roleId,
        ]);
    }
}
