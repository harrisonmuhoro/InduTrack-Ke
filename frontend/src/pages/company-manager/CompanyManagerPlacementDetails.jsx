import { AlertTriangle, BookOpen, ClipboardCheck, GraduationCap, History, UserCheck, X } from 'lucide-react';
import StatusBadge from './components/StatusBadge';

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function CompanyManagerPlacementDetails({
  placement,
  loading = false,
  error = '',
  onClose,
}) {
  if (!placement && !loading && !error) return null;

  const student = placement?.student || {};
  const period = placement?.period || null;
  const supervisor = placement?.company_supervisor || null;
  const histories = placement?.supervisor_histories || [];

  return (
    <section
      aria-label="Placement details"
      className="bg-white border border-border rounded-xl p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-lg font-bold text-on-surface">
              {loading ? 'Loading placement...' : student.name || 'Placement Details'}
            </h3>
            {placement && <StatusBadge status={placement.status} />}
          </div>
          {placement && (
            <p className="text-sm text-on-surface-variant">
              {[student.reg_number, student.institution_name].filter(Boolean).join(' · ') || 'Student record'}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close placement details"
          className="p-1.5 rounded-lg text-on-surface-variant hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {loading ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-20 rounded-lg bg-slate-200/70 animate-pulse" />
          <div className="h-24 rounded-lg bg-slate-200/70 animate-pulse" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="p-3 rounded-lg bg-slate-50 border border-border">
              <dt className="text-xs text-on-surface-variant">Attachment Period</dt>
              <dd className="font-medium text-on-surface mt-0.5">
                {period ? period.name : 'Not assigned'}
              </dd>
              {period && (period.start_date || period.end_date) && (
                <dd className="text-xs text-on-surface-variant mt-0.5">
                  {formatDate(period.start_date)} – {formatDate(period.end_date)}
                </dd>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-border">
              <dt className="text-xs text-on-surface-variant flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Assigned Supervisor</span>
              </dt>
              <dd className="font-medium text-on-surface mt-0.5">
                {supervisor ? supervisor.name || 'Assigned' : 'Unassigned'}
              </dd>
              {supervisor && (
                <dd className="text-xs text-on-surface-variant mt-0.5">
                  {[supervisor.department, supervisor.is_active ? 'Active' : 'Inactive']
                    .filter(Boolean)
                    .join(' · ')}
                </dd>
              )}
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-border">
              <dt className="text-xs text-on-surface-variant flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Weekly Logs</span>
              </dt>
              <dd className="font-semibold text-on-surface mt-0.5">
                {placement.weekly_logs_count ?? 0}
              </dd>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-border">
              <dt className="text-xs text-on-surface-variant flex items-center gap-1">
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Evaluations / Grade</span>
              </dt>
              <dd className="font-semibold text-on-surface mt-0.5">
                {placement.evaluations_count ?? 0} evaluation(s)
              </dd>
              <dd className="text-xs text-on-surface-variant mt-0.5 flex items-center gap-1">
                <GraduationCap className="w-3 h-3" />
                <span>Academic grade: {placement.academic_grade ?? 'Pending'}</span>
              </dd>
            </div>
          </dl>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-2 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Supervisor Assignment History</span>
            </h4>
            {histories.length === 0 ? (
              <p className="text-sm text-on-surface-variant p-3 rounded-lg bg-slate-50 border border-border">
                No supervisor assignment changes recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border overflow-hidden text-sm">
                {histories.map((entry) => (
                  <li key={entry.id} className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-on-surface">
                        {entry.previous_supervisor_name || 'Unassigned'} →{' '}
                        {entry.new_supervisor_name || 'Unassigned'}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        Changed by {entry.changed_by_name || 'Manager'}
                        {entry.reason ? ` · "${entry.reason}"` : ''}
                      </p>
                    </div>
                    <span className="text-xs text-on-surface-variant shrink-0">
                      {formatDate(entry.assigned_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-xs text-on-surface-variant pt-2 border-t border-border">
            Company managers have read-only visibility into placement progress and evaluations. Academic grading and
            supervisor log submissions remain restricted to assigned supervisors and institutions.
          </p>
        </>
      )}
    </section>
  );
}
