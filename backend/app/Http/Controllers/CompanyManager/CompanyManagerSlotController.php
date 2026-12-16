<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Http\Requests\CompanyManager\StoreAttachmentSlotRequest;
use App\Http\Requests\CompanyManager\UpdateAttachmentSlotRequest;
use App\Http\Resources\CompanyManager\ApplicantResource;
use App\Http\Resources\CompanyManager\AttachmentSlotResource;
use App\Models\AttachmentSlot;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CompanyManagerSlotController extends Controller
{
    use ResolvesManagerCompany;

    public function index(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $query = AttachmentSlot::where('company_id', $company->id)
            ->withCount(['applications', 'acceptedApplications'])
            ->latest();

        if ($request->filled('status') && in_array($request->status, ['open', 'closed'], true)) {
            $query->where('status', $request->status);
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);

        return AttachmentSlotResource::collection($query->paginate($perPage));
    }

    public function store(StoreAttachmentSlotRequest $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('createSlot', $company);

        $validated = $request->validated();
        $validated['status'] = 'open';

        $slot = DB::transaction(function () use ($company, $validated, $request) {
            $slot = $company->attachmentSlots()->create($validated);

            AuditLog::record(
                $request->user(),
                $company->id,
                'slot.created',
                $slot,
                ['department' => $slot->department, 'capacity' => $slot->capacity],
                $request->ip()
            );

            return $slot;
        });

        $slot->loadCount(['applications', 'acceptedApplications']);

        return (new AttachmentSlotResource($slot))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, int $slotId)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $slot = AttachmentSlot::where('company_id', $company->id)
            ->withCount(['applications', 'acceptedApplications'])
            ->findOrFail($slotId);

        return response()->json(new AttachmentSlotResource($slot));
    }

    public function update(UpdateAttachmentSlotRequest $request, int $slotId)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $validated = $request->validated();

        $slot = DB::transaction(function () use ($company, $slotId, $validated, $request) {
            // Consistent lock order: lock attachment_slots BEFORE reading/locking applications
            $slot = AttachmentSlot::where('company_id', $company->id)
                ->lockForUpdate()
                ->findOrFail($slotId);

            $hasApplications = $slot->applications()->exists();
            if ($hasApplications && array_key_exists('period_id', $validated) && (int) $validated['period_id'] !== (int) $slot->period_id) {
                throw ValidationException::withMessages([
                    'period_id' => ['Cannot change attachment period for an opportunity that already has applications.'],
                ]);
            }

            if (array_key_exists('capacity', $validated)) {
                $acceptedCount = $slot->acceptedApplications()->lockForUpdate()->count();
                if ((int) $validated['capacity'] < $acceptedCount) {
                    throw ValidationException::withMessages([
                        'capacity' => ["Capacity cannot be reduced below the {$acceptedCount} already accepted application(s)."],
                    ]);
                }
            }

            $slot->forceFill($validated)->save();

            AuditLog::record(
                $request->user(),
                $company->id,
                'slot.updated',
                $slot,
                ['updated_fields' => array_keys($validated)],
                $request->ip()
            );

            return $slot;
        });

        $slot->loadCount(['applications', 'acceptedApplications']);

        return response()->json(new AttachmentSlotResource($slot));
    }

    public function close(Request $request, int $slotId)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $slot = DB::transaction(function () use ($company, $slotId, $request) {
            $slot = AttachmentSlot::where('company_id', $company->id)
                ->lockForUpdate()
                ->findOrFail($slotId);

            if ($slot->status !== 'closed') {
                $slot->forceFill(['status' => 'closed'])->save();

                AuditLog::record(
                    $request->user(),
                    $company->id,
                    'slot.closed',
                    $slot,
                    ['department' => $slot->department],
                    $request->ip()
                );
            }

            return $slot;
        });

        $slot->loadCount(['applications', 'acceptedApplications']);

        return response()->json(new AttachmentSlotResource($slot));
    }

    public function applicants(Request $request, int $slotId)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $slot = AttachmentSlot::where('company_id', $company->id)->findOrFail($slotId);

        $query = $slot->applications()
            ->with(['student.user', 'student.institution', 'slot'])
            ->latest();

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);

        return ApplicantResource::collection($query->paginate($perPage));
    }
}
