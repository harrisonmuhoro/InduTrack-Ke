<?php

namespace App\Http\Controllers\CompanyManager;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\AttachmentSlot;
use App\Models\CompanySupervisor;
use App\Models\Placement;
use Illuminate\Http\Request;

class CompanyManagerReportController extends Controller
{
    use ResolvesManagerCompany;

    public function index(Request $request)
    {
        $company = $this->resolveManagerCompany($request);
        if (!$company) {
            return response()->json(['message' => 'No company profile found for this manager.'], 404);
        }

        $this->authorize('manage', $company);

        $validated = $request->validate([
            'from_date'             => 'nullable|date',
            'to_date'               => 'nullable|date|after_or_equal:from_date',
            'status'                => 'nullable|in:pending,active,completed,flagged,rejected',
            'company_supervisor_id' => 'nullable|integer|exists:company_supervisors,id',
            'period_id'             => 'nullable|integer|exists:attachment_periods,id',
            'slot_id'               => 'nullable|integer|exists:attachment_slots,id',
        ]);

        // Ensure supervisor filter belongs to this company if supplied
        if (!empty($validated['company_supervisor_id'])) {
            CompanySupervisor::where('company_id', $company->id)
                ->findOrFail((int) $validated['company_supervisor_id']);
        }

        if (!empty($validated['slot_id'])) {
            AttachmentSlot::where('company_id', $company->id)
                ->findOrFail((int) $validated['slot_id']);
        }

        $slotQuery = AttachmentSlot::where('company_id', $company->id);
        if (!empty($validated['period_id'])) {
            $slotQuery->where('period_id', (int) $validated['period_id']);
        }
        if (!empty($validated['slot_id'])) {
            $slotQuery->where('id', (int) $validated['slot_id']);
        }

        $slotAgg = (clone $slotQuery)->selectRaw("
            COUNT(*) as total_slots,
            SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_slots,
            SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed_slots,
            COALESCE(SUM(capacity), 0) as total_capacity
        ")->first();

        $appQuery = Application::query()
            ->join('attachment_slots', 'applications.slot_id', '=', 'attachment_slots.id')
            ->where('attachment_slots.company_id', $company->id);

        if (!empty($validated['period_id'])) {
            $appQuery->where('attachment_slots.period_id', (int) $validated['period_id']);
        }
        if (!empty($validated['slot_id'])) {
            $appQuery->where('applications.slot_id', (int) $validated['slot_id']);
        }
        if (!empty($validated['from_date'])) {
            $appQuery->whereDate('applications.created_at', '>=', $validated['from_date']);
        }
        if (!empty($validated['to_date'])) {
            $appQuery->whereDate('applications.created_at', '<=', $validated['to_date']);
        }

        $appAgg = $appQuery->selectRaw("
            COUNT(*) as total,
            SUM(CASE WHEN applications.status = 'submitted' THEN 1 ELSE 0 END) as submitted,
            SUM(CASE WHEN applications.status = 'shortlisted' THEN 1 ELSE 0 END) as shortlisted,
            SUM(CASE WHEN applications.status = 'accepted' THEN 1 ELSE 0 END) as accepted,
            SUM(CASE WHEN applications.status = 'rejected' THEN 1 ELSE 0 END) as rejected
        ")->first();

        $placementQuery = Placement::where('company_id', $company->id);
        if (!empty($validated['status'])) {
            $placementQuery->where('status', $validated['status']);
        }
        if (!empty($validated['company_supervisor_id'])) {
            $placementQuery->where('company_supervisor_id', (int) $validated['company_supervisor_id']);
        }
        if (!empty($validated['period_id'])) {
            $placementQuery->where('period_id', (int) $validated['period_id']);
        }
        if (!empty($validated['from_date'])) {
            $placementQuery->whereDate('created_at', '>=', $validated['from_date']);
        }
        if (!empty($validated['to_date'])) {
            $placementQuery->whereDate('created_at', '<=', $validated['to_date']);
        }

        $placementAgg = (clone $placementQuery)->selectRaw("
            COUNT(*) as total,
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
            SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active,
            SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
            SUM(CASE WHEN status = 'flagged' THEN 1 ELSE 0 END) as flagged,
            SUM(CASE WHEN company_supervisor_id IS NULL THEN 1 ELSE 0 END) as unassigned
        ")->first();

        $slotRows = (clone $slotQuery)
            ->withCount(['applications', 'acceptedApplications'])
            ->orderBy('department')
            ->get();

        $committedCents = 0;
        foreach ($slotRows as $slot) {
            if ($slot->has_stipend && $slot->stipend_amount !== null) {
                $committedCents += $this->decimalToCents((string) $slot->stipend_amount) * (int) $slot->capacity;
            }
        }

        $opportunities = $slotRows
            ->map(fn ($slot) => [
                'id'                 => $slot->id,
                'department'         => $slot->department,
                'status'             => $slot->status,
                'capacity'           => (int) $slot->capacity,
                'applications_count' => (int) $slot->applications_count,
                'accepted_count'     => (int) $slot->accepted_applications_count,
            ]);

        $supervisors = CompanySupervisor::where('company_id', $company->id)
            ->with('user:id,name,email')
            ->get()
            ->map(function ($sup) use ($placementQuery) {
                $counts = (clone $placementQuery)
                    ->where('company_supervisor_id', $sup->id)
                    ->selectRaw("COUNT(*) as total, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active")
                    ->first();

                return [
                'id'                      => $sup->id,
                'name'                    => $sup->user?->name,
                'email'                   => $sup->user?->email,
                'department'              => $sup->department,
                'is_active'               => (bool) $sup->is_active,
                'total_placements_count'  => (int) ($counts->total ?? 0),
                'active_placements_count' => (int) ($counts->active ?? 0),
                ];
            });

        return response()->json([
            'filters' => $validated,
            'filter_scopes' => [
                'from_date' => ['applications', 'placements', 'supervisor_workload'],
                'to_date' => ['applications', 'placements', 'supervisor_workload'],
                'status' => ['placements', 'supervisor_workload'],
                'company_supervisor_id' => ['placements', 'supervisor_workload'],
                'slot_id' => ['slots', 'applications'],
                'period_id' => ['slots', 'applications', 'placements', 'supervisor_workload'],
            ],
            'summary' => [
                'slots' => [
                    'total'                    => (int) ($slotAgg->total_slots ?? 0),
                    'open'                     => (int) ($slotAgg->open_slots ?? 0),
                    'closed'                   => (int) ($slotAgg->closed_slots ?? 0),
                    'total_capacity'           => (int) ($slotAgg->total_capacity ?? 0),
                    'committed_stipend_budget' => $this->centsToDecimalString($committedCents),
                ],
                'applications' => [
                    'total'       => (int) ($appAgg->total ?? 0),
                    'submitted'   => (int) ($appAgg->submitted ?? 0),
                    'shortlisted' => (int) ($appAgg->shortlisted ?? 0),
                    'accepted'    => (int) ($appAgg->accepted ?? 0),
                    'rejected'    => (int) ($appAgg->rejected ?? 0),
                ],
                'placements' => [
                    'total'      => (int) ($placementAgg->total ?? 0),
                    'pending'    => (int) ($placementAgg->pending ?? 0),
                    'active'     => (int) ($placementAgg->active ?? 0),
                    'completed'  => (int) ($placementAgg->completed ?? 0),
                    'flagged'    => (int) ($placementAgg->flagged ?? 0),
                    'unassigned' => (int) ($placementAgg->unassigned ?? 0),
                ],
            ],
            'opportunities' => $opportunities,
            'supervisors'   => $supervisors,
        ]);
    }

    /**
     * Convert a decimal string (e.g. "15000.50") to exact integer cents without float math.
     */
    private function decimalToCents(string $value): int
    {
        $raw = trim($value);
        $negative = str_starts_with($raw, '-');
        if ($negative || str_starts_with($raw, '+')) {
            $raw = substr($raw, 1);
        }

        $parts = explode('.', $raw, 2);
        $whole = (int) (preg_replace('/[^0-9]/', '', $parts[0]) ?: '0');
        $frac = isset($parts[1]) ? preg_replace('/[^0-9]/', '', $parts[1]) : '';
        $cents = (int) str_pad(substr($frac, 0, 2), 2, '0');

        $total = ($whole * 100) + $cents;
        return $negative ? -$total : $total;
    }

    /**
     * Format exact integer cents into a 2-decimal string without float conversion.
     */
    private function centsToDecimalString(int $totalCents): string
    {
        $negative = $totalCents < 0;
        $abs = abs($totalCents);
        $whole = intdiv($abs, 100);
        $cents = str_pad((string) ($abs % 100), 2, '0', STR_PAD_LEFT);

        return ($negative ? '-' : '') . $whole . '.' . $cents;
    }
}
