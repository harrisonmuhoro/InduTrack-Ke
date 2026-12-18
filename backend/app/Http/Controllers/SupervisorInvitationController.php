<?php

namespace App\Http\Controllers;

use App\Http\Resources\CompanyManager\CompanySupervisorResource;
use App\Services\SupervisorInvitationService;
use Illuminate\Http\Request;

class SupervisorInvitationController extends Controller
{
    public function accept(Request $request, SupervisorInvitationService $invitationService)
    {
        $validated = $request->validate([
            'token'                 => 'required|string|max:128',
            'password'              => 'required|string|min:8|max:255|same:password_confirmation',
            'password_confirmation' => 'required|string',
            'name'                  => 'nullable|string|max:255',
        ]);

        $supervisor = $invitationService->accept(
            $validated['token'],
            $validated['password'],
            $validated['name'] ?? null,
            $request->ip()
        );

        return response()->json([
            'message'    => 'Invitation accepted. You can now sign in as an Industry Supervisor.',
            'supervisor' => new CompanySupervisorResource($supervisor),
        ], 201);
    }
}
