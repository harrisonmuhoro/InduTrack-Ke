<?php

namespace App\Http\Resources\CompanyManager;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PlacementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id'                    => $this->id,
            'company_id'            => $this->company_id,
            'period_id'             => $this->period_id,
            'company_supervisor_id' => $this->company_supervisor_id,
            'status'                => $this->status,
            'academic_grade'        => $this->academic_grade,
            'weekly_logs_count'     => $this->whenCounted('weeklyLogs'),
            'evaluations_count'     => $this->whenCounted('evaluations'),
            'created_at'            => $this->created_at?->toIso8601String(),
            'updated_at'            => $this->updated_at?->toIso8601String(),
            'student'               => $this->whenLoaded('student', function () {
                return [
                    'id'               => $this->student->id,
                    'reg_number'       => $this->student->reg_number,
                    'department'       => $this->student->department,
                    'year_of_study'    => $this->student->year_of_study,
                    'name'             => $this->student->user?->name,
                    'email'            => $this->student->user?->email,
                    'institution_name' => $this->student->institution?->name,
                ];
            }),
            'period'                => $this->whenLoaded('period', function () {
                return $this->period ? [
                    'id'         => $this->period->id,
                    'name'       => $this->period->name,
                    'start_date' => $this->period->start_date,
                    'end_date'   => $this->period->end_date,
                ] : null;
            }),
            'company_supervisor'    => $this->whenLoaded('companySupervisor', function () {
                return $this->companySupervisor ? [
                    'id'         => $this->companySupervisor->id,
                    'department' => $this->companySupervisor->department,
                    'is_active'  => (bool) $this->companySupervisor->is_active,
                    'name'       => $this->companySupervisor->user?->name,
                    'email'      => $this->companySupervisor->user?->email,
                ] : null;
            }),
            'supervisor_histories'  => PlacementSupervisorHistoryResource::collection(
                $this->whenLoaded('supervisorHistories')
            ),
        ];
    }
}
