<?php

namespace App\Policies;

use App\Models\Application;
use App\Models\User;

class ApplicationPolicy
{
    /**
     * Determine whether the user can view the application.
     */
    public function view(User $user, Application $application): bool
    {
        if ($user->isSuperAdmin()) {
            return true;
        }

        // Student owner
        if ($user->isStudent() && $application->student && $application->student->user_id === $user->id) {
            return true;
        }

        // Company hosting the slot
        if ($user->isCompany() && $user->hasConsistentCompanyScope() && $application->slot) {
            return $user->company_id !== null && $application->slot->company_id === $user->company_id;
        }

        // Institution Admin of the student
        if ($user->isInstitutionAdmin() && $application->student) {
            return $application->student->institution_id === $user->institution_id;
        }

        return false;
    }

    /**
     * Determine whether the user can update the status (shortlist/accept/reject).
     * Restricted to company managers (not company_supervisor), institution admins, and super_admin.
     */
    public function updateStatus(User $user, Application $application): bool
    {
        if ($user->isSuperAdmin()) {
            return true;
        }

        // Only company manager (company_supervisor cannot change application decisions)
        if ($user->isCompany() && $user->hasConsistentCompanyScope() && $application->slot) {
            return $user->company_id !== null && $application->slot->company_id === $user->company_id;
        }

        // Institution Admin of the student
        if ($user->isInstitutionAdmin() && $application->student) {
            return $application->student->institution_id === $user->institution_id;
        }

        return false;
    }

    /**
     * Determine whether the user can view/generate the offer letter.
     */
    public function generateOffer(User $user, Application $application): bool
    {
        if ($user->isSuperAdmin()) {
            return true;
        }

        if ($user->isStudent() && $application->student && $application->student->user_id === $user->id) {
            return true;
        }

        if ($user->isCompany() && $user->hasConsistentCompanyScope() && $application->slot) {
            return $user->company_id !== null && $application->slot->company_id === $user->company_id;
        }

        if ($user->isInstitutionAdmin() && $application->student) {
            return $application->student->institution_id === $user->institution_id;
        }

        return false;
    }
}
