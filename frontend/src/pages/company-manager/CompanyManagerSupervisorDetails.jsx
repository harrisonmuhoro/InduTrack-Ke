import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert, UserCheck, UserX, X } from 'lucide-react';
import ConfirmDialog from './components/ConfirmDialog';

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function CompanyManagerSupervisorDetails({
  supervisor,
  busy = false,
  actionError = '',
  onToggleActive,
  onClose,
}) {
  const [reason, setReason] = useState('');
  const [pendingAction, setPendingAction] = useState(null); // 'activate' | 'deactivate' | null

  if (!supervisor) return null;

  const user = supervisor.user || {};
  const isActive = Boolean(supervisor.is_active);

  const handleConfirm = () => {
    if (!pendingAction) return;
    const action = pendingAction;
    const trimmedReason = reason.trim() || null;
    setPendingAction(null);
    setReason('');
    onToggleActive?.(supervisor.id, action, trimmedReason);
  };

  return (
    <section
      aria-label="Supervisor details"
      className="bg-white border border-border rounded-xl p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-lg font-bold text-on-surface">{user.name || 'Unnamed Supervisor'}</h3>
            {isActive ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Active
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-800 border border-red-200">
                <ShieldAlert className="w-3.5 h-3.5" />
                Inactive
              </span>
            )}
          </div>
          <p className="text-sm text-on-surface-variant">{user.email || 'No email provided'}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close supervisor details"
          className="p-1.5 rounded-lg text-on-surface-variant hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
        <div className="p-3 rounded-lg bg-slate-50 border border-border">
          <dt className="text-xs text-on-surface-variant">Department</dt>
          <dd className="font-medium text-on-surface mt-0.5">{supervisor.department || 'Not specified'}</dd>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-border">
          <dt className="text-xs text-on-surface-variant">Phone</dt>
          <dd className="font-medium text-on-surface mt-0.5">{user.phone || 'Not provided'}</dd>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-border">
          <dt className="text-xs text-on-surface-variant">Active / Total Placements</dt>
          <dd className="font-semibold text-on-surface mt-0.5">
            {supervisor.active_placements_count ?? 0} active · {supervisor.total_placements_count ?? 0} total
          </dd>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-border">
          <dt className="text-xs text-on-surface-variant">
            {isActive ? 'Added On' : 'Deactivated On'}
          </dt>
          <dd className="font-medium text-on-surface mt-0.5">
            {formatDate(isActive ? supervisor.created_at : supervisor.deactivated_at)}
          </dd>
        </div>
      </dl>

      <div className="p-4 rounded-lg bg-slate-50 border border-border space-y-3">
        <div>
          <label htmlFor="supervisor-status-reason" className="block text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1">
            Reason (Optional)
          </label>
          <input
            id="supervisor-status-reason"
            type="text"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              isActive
                ? 'e.g. Leaving company or role reassignment'
                : 'e.g. Returning from leave'
            }
            className="w-full rounded-lg border border-border bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-on-surface-variant">
            {isActive
              ? 'Deactivating revokes supervisor portal access (including mixed-role accounts) while preserving all historical evaluations and logs.'
              : 'Reactivating restores supervisor eligibility for assignments and login access.'}
          </p>

          {isActive ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setPendingAction('deactivate')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 disabled:opacity-60 shrink-0"
            >
              <UserX className="w-4 h-4" />
              <span>Deactivate Supervisor</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => setPendingAction('activate')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] disabled:opacity-60 shrink-0"
            >
              <UserCheck className="w-4 h-4" />
              <span>Activate Supervisor</span>
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction === 'deactivate' ? 'Deactivate this supervisor?' : 'Activate this supervisor?'}
        description={
          pendingAction === 'deactivate'
            ? `Deactivating ${user.name || 'this supervisor'} immediately revokes their supervisor access and blocks new placement assignments. All historical placement, log, and evaluation records are preserved.`
            : `Activating ${user.name || 'this supervisor'} allows them to authenticate and be assigned to your company's placements again.`
        }
        confirmLabel={pendingAction === 'deactivate' ? 'Confirm Deactivate' : 'Confirm Activate'}
        variant={pendingAction === 'deactivate' ? 'danger' : 'primary'}
        busy={busy}
        onConfirm={handleConfirm}
        onCancel={() => !busy && setPendingAction(null)}
      />
    </section>
  );
}
