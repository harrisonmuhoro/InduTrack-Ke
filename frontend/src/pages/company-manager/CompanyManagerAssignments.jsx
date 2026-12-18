import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  History,
  RefreshCw,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';
import StatusBadge from './components/StatusBadge';
import Pagination from './components/Pagination';
import ConfirmDialog from './components/ConfirmDialog';

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function CompanyManagerAssignments() {
  const [placements, setPlacements] = useState([]);
  const [meta, setMeta] = useState(null);
  const [activeSupervisors, setActiveSupervisors] = useState([]);
  const [supervisorLoadError, setSupervisorLoadError] = useState('');

  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [selectedPlacement, setSelectedPlacement] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedSupervisorId, setSelectedSupervisorId] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');

  const [confirmState, setConfirmState] = useState(null); // { type: 'reassign' | 'unassign' }

  const loadPlacements = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, per_page: 10 };
      if (statusFilter) params.status = statusFilter;
      if (unassignedOnly) params.unassigned = 1;

      const res = await companyManagerApi.getPlacements(params);
      setPlacements(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load placements.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, unassignedOnly]);

  const loadActiveSupervisors = useCallback(async () => {
    setSupervisorLoadError('');
    try {
      const first = await companyManagerApi.getSupervisors({ is_active: 1, per_page: 100, page: 1 });
      const all = [...(first.data || [])];
      const lastPage = first.meta?.last_page || 1;
      for (let currentPage = 2; currentPage <= lastPage; currentPage += 1) {
        const next = await companyManagerApi.getSupervisors({ is_active: 1, per_page: 100, page: currentPage });
        all.push(...(next.data || []));
      }
      setActiveSupervisors(all);
    } catch (err) {
      setActiveSupervisors([]);
      setSupervisorLoadError(err.response?.data?.message || 'Unable to load eligible supervisors. Retry before assigning.');
    }
  }, []);

  useEffect(() => {
    loadPlacements();
  }, [loadPlacements]);

  useEffect(() => {
    loadActiveSupervisors();
  }, [loadActiveSupervisors]);

  const openAssignmentPanel = async (placementId) => {
    setDetailLoading(true);
    setActionError('');
    setReason('');
    setSelectedSupervisorId('');
    try {
      const detail = await companyManagerApi.getPlacement(placementId);
      setSelectedPlacement(detail);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Unable to load placement assignment details.',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const executeAssign = async () => {
    if (!selectedPlacement || !selectedSupervisorId || submitting) return;
    setSubmitting(true);
    setActionError('');
    setFeedback(null);
    setConfirmState(null);

    try {
      const updated = await companyManagerApi.assignPlacementSupervisor(selectedPlacement.id, {
        company_supervisor_id: Number(selectedSupervisorId),
        reason: reason.trim() || null,
      });
      setSelectedPlacement(updated);
      setSelectedSupervisorId('');
      setReason('');
      setFeedback({
        type: 'success',
        message: `Supervisor assigned to ${updated.student?.name || 'placement'}.`,
      });
      loadPlacements();
    } catch (err) {
      const msg =
        err.response?.data?.errors?.company_supervisor_id?.[0] ||
        err.response?.data?.message ||
        'Unable to assign supervisor.';
      setActionError(msg);
      setFeedback({ type: 'error', message: msg });
      loadPlacements();
      loadActiveSupervisors();
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignClick = (e) => {
    e.preventDefault();
    if (!selectedPlacement || !selectedSupervisorId) {
      setActionError('Please select an active supervisor.');
      return;
    }
    setActionError('');
    if (selectedPlacement.company_supervisor_id) {
      setConfirmState({ type: 'reassign' });
    } else {
      executeAssign();
    }
  };

  const executeUnassign = async () => {
    if (!selectedPlacement || submitting) return;
    setSubmitting(true);
    setActionError('');
    setFeedback(null);
    setConfirmState(null);

    try {
      const updated = await companyManagerApi.unassignPlacementSupervisor(
        selectedPlacement.id,
        reason.trim() || null
      );
      setSelectedPlacement(updated);
      setReason('');
      setFeedback({
        type: 'success',
        message: `Supervisor removed from ${updated.student?.name || 'placement'}.`,
      });
      loadPlacements();
    } catch (err) {
      const msg =
        err.response?.data?.errors?.company_supervisor_id?.[0] ||
        err.response?.data?.message ||
        'Unable to remove supervisor assignment.';
      setActionError(msg);
      setFeedback({ type: 'error', message: msg });
      loadPlacements();
    } finally {
      setSubmitting(false);
    }
  };

  const eligibleChoices = activeSupervisors.filter(
    (sup) => sup.is_active && sup.id !== selectedPlacement?.company_supervisor_id
  );

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-border rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Supervisor Assignments</h2>
          <p className="text-sm text-on-surface-variant">
            Assign, reassign, or remove active company supervisors for student placements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="assignments-status-filter" className="sr-only">
            Filter placements by status
          </label>
          <select
            id="assignments-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-[#064D37]"
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="flagged">Flagged</option>
          </select>

          <label className="inline-flex items-center gap-2 text-sm text-on-surface cursor-pointer px-3 py-2 rounded-lg border border-border bg-slate-50">
            <input
              type="checkbox"
              checked={unassignedOnly}
              onChange={(e) => {
                setUnassignedOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-border text-[#064D37] focus:ring-[#064D37]"
            />
            <span>Unassigned only</span>
          </label>
        </div>
      </div>

      {feedback && (
        <div
          role="alert"
          className={`px-4 py-3 rounded-lg border text-sm flex items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="p-1 rounded hover:bg-black/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Placement Assignment Table */}
      <div className="bg-white border border-border rounded-xl p-5">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading placements">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-lg bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <AlertTriangle className="w-8 h-8 text-red-600" />
            <div>
              <h3 className="text-base font-semibold text-on-surface">Failed to load assignments</h3>
              <p className="text-sm text-on-surface-variant mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={loadPlacements}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : placements.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <h3 className="text-base font-semibold text-on-surface">No placements match the current filter</h3>
            <p className="text-sm text-on-surface-variant">
              Approved student placements assigned to your company can be managed here.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3 pr-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Current Supervisor</th>
                    <th className="py-3 pl-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {placements.map((placement) => (
                    <tr key={placement.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-on-surface">
                          {placement.student?.name || 'Unnamed Student'}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          {placement.student?.reg_number || 'N/A'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={placement.status} />
                      </td>
                      <td className="py-3.5 px-4">
                        {placement.company_supervisor ? (
                          <span className="font-medium text-on-surface">
                            {placement.company_supervisor.name || 'Assigned'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => openAssignmentPanel(placement.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-on-surface hover:bg-slate-100"
                        >
                          {placement.company_supervisor ? (
                            <>
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>Reassign</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Assign</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination meta={meta} onPageChange={setPage} disabled={loading} />
          </>
        )}
      </div>

      {/* Assignment Editor + History */}
      {(detailLoading || selectedPlacement) && (
        <section
          aria-label="Manage placement supervisor assignment"
          className="bg-white border border-border rounded-xl p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-on-surface">
                {detailLoading
                  ? 'Loading placement...'
                  : `Assign Supervisor — ${selectedPlacement.student?.name || 'Placement'}`}
              </h3>
              {!detailLoading && selectedPlacement && (
                <p className="text-sm text-on-surface-variant mt-0.5">
                  Current supervisor:{' '}
                  <span className="font-medium text-on-surface">
                    {selectedPlacement.company_supervisor?.name || 'Unassigned'}
                  </span>
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedPlacement(null);
                setActionError('');
              }}
              aria-label="Close assignment panel"
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!detailLoading && selectedPlacement && (
            <>
              {actionError && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <form onSubmit={handleAssignClick} className="space-y-4">
                {supervisorLoadError && (
                  <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex items-center justify-between gap-3">
                    <span>{supervisorLoadError}</span>
                    <button type="button" onClick={loadActiveSupervisors} className="font-semibold underline">Retry</button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="assign-supervisor-select"
                      className="block text-sm font-medium text-on-surface mb-1"
                    >
                      Eligible Active Supervisor
                    </label>
                    <select
                      id="assign-supervisor-select"
                      value={selectedSupervisorId}
                      disabled={Boolean(supervisorLoadError)}
                      onChange={(e) => setSelectedSupervisorId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
                    >
                      <option value="">Select a supervisor...</option>
                      {eligibleChoices.map((sup) => (
                        <option key={sup.id} value={String(sup.id)}>
                          {sup.user?.name || 'Supervisor'}
                          {sup.department ? ` (${sup.department})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="assign-reason" className="block text-sm font-medium text-on-surface mb-1">
                      Reason (Optional)
                    </label>
                    <input
                      id="assign-reason"
                      type="text"
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g. Department rotation"
                      className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={submitting || eligibleChoices.length === 0}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {submitting
                        ? 'Saving...'
                        : selectedPlacement.company_supervisor_id
                          ? 'Reassign Supervisor'
                          : 'Assign Supervisor'}
                    </span>
                  </button>

                  {selectedPlacement.company_supervisor_id && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setConfirmState({ type: 'unassign' })}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 disabled:opacity-60"
                    >
                      <UserMinus className="w-4 h-4" />
                      <span>Remove Assignment</span>
                    </button>
                  )}
                </div>
              </form>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-2 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>Assignment History</span>
                </h4>
                {(selectedPlacement.supervisor_histories || []).length === 0 ? (
                  <p className="text-sm text-on-surface-variant p-3 rounded-lg bg-slate-50 border border-border">
                    No assignment history recorded yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-border rounded-lg border border-border overflow-hidden text-sm">
                    {selectedPlacement.supervisor_histories.map((entry) => (
                      <li
                        key={entry.id}
                        className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-medium text-on-surface">
                            {entry.previous_supervisor_name || 'Unassigned'} →{' '}
                            {entry.new_supervisor_name || 'Unassigned'}
                          </p>
                          <p className="text-xs text-on-surface-variant">
                            By {entry.changed_by_name || 'Manager'}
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
            </>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.type === 'unassign' ? 'Remove supervisor assignment?' : 'Reassign supervisor?'}
        description={
          confirmState?.type === 'unassign'
            ? `This leaves ${selectedPlacement?.student?.name || 'this placement'} unassigned until another active supervisor is assigned. Assignment history is preserved.`
            : `This reassigns ${selectedPlacement?.student?.name || 'this placement'} from ${selectedPlacement?.company_supervisor?.name || 'current supervisor'} to the newly selected supervisor.`
        }
        confirmLabel={confirmState?.type === 'unassign' ? 'Confirm Remove' : 'Confirm Reassign'}
        variant={confirmState?.type === 'unassign' ? 'danger' : 'primary'}
        busy={submitting}
        onConfirm={() => {
          if (confirmState?.type === 'unassign') {
            executeUnassign();
          } else {
            executeAssign();
          }
        }}
        onCancel={() => !submitting && setConfirmState(null)}
      />
    </div>
  );
}
