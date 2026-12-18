import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Eye,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';
import CompanyManagerOpportunityForm from './CompanyManagerOpportunityForm';
import StatusBadge from './components/StatusBadge';
import Pagination from './components/Pagination';
import ConfirmDialog from './components/ConfirmDialog';

function formatStipend(slot) {
  if (!slot.has_stipend) return 'Unpaid';
  if (slot.stipend_amount === null || slot.stipend_amount === undefined) return 'Stipend provided';
  const amount = Number(slot.stipend_amount);
  if (Number.isNaN(amount)) return `KES ${slot.stipend_amount}`;
  return `KES ${amount.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function CompanyManagerOpportunities() {
  const [slots, setSlots] = useState([]);
  const [meta, setMeta] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [slotToClose, setSlotToClose] = useState(null);
  const [closing, setClosing] = useState(false);

  const loadSlots = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, per_page: 10 };
      if (statusFilter) params.status = statusFilter;
      const res = await companyManagerApi.getSlots(params);
      setSlots(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load attachment opportunities.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  const handleOpenCreate = () => {
    setEditingSlot(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (slot) => {
    setEditingSlot(slot);
    setFormOpen(true);
  };

  const handleSaved = (saved, action) => {
    setFormOpen(false);
    setEditingSlot(null);
    setFeedback({
      type: 'success',
      message: action === 'created'
        ? `Opportunity "${saved.department}" created successfully.`
        : `Opportunity "${saved.department}" updated successfully.`,
    });
    if (selectedSlot?.id === saved.id) {
      setSelectedSlot(saved);
    }
    loadSlots();
  };

  const handleConfirmClose = async () => {
    if (!slotToClose || closing) return;
    setClosing(true);
    try {
      const updated = await companyManagerApi.closeSlot(slotToClose.id);
      setFeedback({
        type: 'success',
        message: `Opportunity "${updated.department}" is now closed to new applications.`,
      });
      if (selectedSlot?.id === updated.id) {
        setSelectedSlot(updated);
      }
      setSlotToClose(null);
      loadSlots();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to close opportunity.',
      });
      setSlotToClose(null);
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white border border-border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Attachment Opportunities</h2>
          <p className="text-sm text-on-surface-variant">
            Publish, update, and close your organization&apos;s attachment slots.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="sr-only" htmlFor="opportunities-status-filter">
            Filter opportunities by status
          </label>
          <select
            id="opportunities-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-[#064D37]"
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="closed">Closed</option>
          </select>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Opportunity</span>
          </button>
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

      {/* Main List */}
      <div className="bg-white border border-border rounded-xl p-5">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading opportunities">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-lg bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <AlertTriangle className="w-8 h-8 text-red-600" />
            <div>
              <h3 className="text-base font-semibold text-on-surface">Failed to load opportunities</h3>
              <p className="text-sm text-on-surface-variant mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={loadSlots}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : slots.length === 0 ? (
          <div className="py-10 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <Briefcase className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-on-surface">
                {statusFilter ? `No ${statusFilter} opportunities found` : 'No opportunities published yet'}
              </h3>
              <p className="text-sm text-on-surface-variant mt-1">
                {statusFilter
                  ? 'Try switching the status filter or create a new attachment slot.'
                  : 'Create your first attachment opportunity to start receiving student applications.'}
              </p>
            </div>
            {!statusFilter && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f]"
              >
                <Plus className="w-4 h-4" />
                <span>Create First Opportunity</span>
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3 pr-4 font-semibold">Department</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Capacity</th>
                    <th className="py-3 px-4 font-semibold">Applicants</th>
                    <th className="py-3 px-4 font-semibold">Stipend</th>
                    <th className="py-3 pl-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {slots.map((slot) => (
                    <tr key={slot.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-on-surface">{slot.department}</p>
                        <p className="text-xs text-on-surface-variant">
                          {slot.duration || 'Duration not specified'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={slot.status} />
                      </td>
                      <td className="py-3.5 px-4 text-on-surface font-medium">
                        {slot.accepted_count ?? 0} / {slot.capacity}
                      </td>
                      <td className="py-3.5 px-4">
                        <Link
                          to={`/company-manager/applicants?slot_id=${slot.id}`}
                          className="inline-flex items-center gap-1.5 text-[#064D37] font-medium hover:underline"
                        >
                          <Users className="w-3.5 h-3.5" />
                          <span>{slot.applications_count ?? 0}</span>
                        </Link>
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant">{formatStipend(slot)}</td>
                      <td className="py-3.5 pl-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedSlot(slot)}
                            aria-label={`View ${slot.department}`}
                            className="p-2 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-slate-100"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(slot)}
                            aria-label={`Edit ${slot.department}`}
                            className="p-2 rounded-lg text-on-surface-variant hover:text-[#064D37] hover:bg-emerald-50"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {slot.status === 'open' && (
                            <button
                              type="button"
                              onClick={() => setSlotToClose(slot)}
                              aria-label={`Close ${slot.department}`}
                              className="p-2 rounded-lg text-on-surface-variant hover:text-red-600 hover:bg-red-50"
                            >
                              <Lock className="w-4 h-4" />
                            </button>
                          )}
                        </div>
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

      {/* Details Drawer / Card */}
      {selectedSlot && (
        <section
          aria-label="Opportunity details"
          className="bg-white border border-border rounded-xl p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-lg font-bold text-on-surface">{selectedSlot.department}</h3>
                <StatusBadge status={selectedSlot.status} />
              </div>
              <p className="text-sm text-on-surface-variant mt-1">
                {selectedSlot.duration || 'Duration not specified'} · {formatStipend(selectedSlot)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              aria-label="Close opportunity details"
              className="p-1.5 rounded-lg text-on-surface-variant hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="p-3 rounded-lg bg-slate-50 border border-border">
              <dt className="text-xs text-on-surface-variant">Filled / Capacity</dt>
              <dd className="font-semibold text-on-surface mt-0.5">
                {selectedSlot.accepted_count ?? 0} / {selectedSlot.capacity}
              </dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-border">
              <dt className="text-xs text-on-surface-variant">Total Applications</dt>
              <dd className="font-semibold text-on-surface mt-0.5">
                {selectedSlot.applications_count ?? 0}
              </dd>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-border">
              <dt className="text-xs text-on-surface-variant">Attachment Period ID</dt>
              <dd className="font-semibold text-on-surface mt-0.5">
                {selectedSlot.period_id ?? 'Not assigned'}
              </dd>
            </div>
          </dl>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1">
              Required Skills
            </h4>
            <p className="text-sm text-on-surface">{selectedSlot.required_skills || 'None specified.'}</p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1">
              Description
            </h4>
            <p className="text-sm text-on-surface whitespace-pre-line">
              {selectedSlot.description || 'No description provided.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border">
            <Link
              to={`/company-manager/applicants?slot_id=${selectedSlot.id}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f]"
            >
              <Users className="w-4 h-4" />
              <span>View Applicants</span>
            </Link>
            <button
              type="button"
              onClick={() => handleOpenEdit(selectedSlot)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium text-on-surface hover:bg-slate-50"
            >
              <Pencil className="w-4 h-4" />
              <span>Edit Opportunity</span>
            </button>
            {selectedSlot.status === 'open' && (
              <button
                type="button"
                onClick={() => setSlotToClose(selectedSlot)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-200 text-red-700 text-sm font-medium hover:bg-red-50"
              >
                <Lock className="w-4 h-4" />
                <span>Close Opportunity</span>
              </button>
            )}
          </div>
        </section>
      )}

      <CompanyManagerOpportunityForm
        open={formOpen}
        opportunity={editingSlot}
        onClose={() => {
          setFormOpen(false);
          setEditingSlot(null);
        }}
        onSaved={handleSaved}
      />

      <ConfirmDialog
        open={Boolean(slotToClose)}
        title="Close this opportunity?"
        description={
          slotToClose
            ? `Closing "${slotToClose.department}" stops students from submitting new applications. Existing submitted or shortlisted applications can still be decided within capacity.`
            : ''
        }
        confirmLabel="Close Opportunity"
        variant="danger"
        busy={closing}
        onConfirm={handleConfirmClose}
        onCancel={() => !closing && setSlotToClose(null)}
      />
    </div>
  );
}
