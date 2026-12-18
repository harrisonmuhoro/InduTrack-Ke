import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye, RefreshCw, Search, Users, X } from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';
import CompanyManagerApplicantDetails from './CompanyManagerApplicantDetails';
import StatusBadge from './components/StatusBadge';
import Pagination from './components/Pagination';

export default function CompanyManagerApplicants() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSlotId = searchParams.get('slot_id') || '';

  const [applicants, setApplicants] = useState([]);
  const [meta, setMeta] = useState(null);
  const [slots, setSlots] = useState([]);

  const [statusFilter, setStatusFilter] = useState('');
  const [slotFilter, setSlotFilter] = useState(initialSlotId);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [selectedApplicant, setSelectedApplicant] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [deciding, setDeciding] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    companyManagerApi
      .getSlots({ per_page: 100 })
      .then((res) => setSlots(res.data || []))
      .catch(() => setSlots([]));
  }, []);

  const loadApplicants = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, per_page: 10 };
      if (statusFilter) params.status = statusFilter;
      if (slotFilter) params.slot_id = slotFilter;
      if (debouncedSearch) params.search = debouncedSearch;

      const res = await companyManagerApi.getApplicants(params);
      setApplicants(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load applicants.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, slotFilter, debouncedSearch]);

  useEffect(() => {
    loadApplicants();
  }, [loadApplicants]);

  const handleSlotFilterChange = (value) => {
    setSlotFilter(value);
    setPage(1);
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set('slot_id', value);
    } else {
      next.delete('slot_id');
    }
    setSearchParams(next, { replace: true });
  };

  const handleDecide = async (applicationId, targetStatus) => {
    if (deciding) return;
    setDeciding(true);
    setActionError('');
    setFeedback(null);

    try {
      const updated = await companyManagerApi.updateApplicantStatus(applicationId, targetStatus);
      setSelectedApplicant(updated);
      setFeedback({
        type: 'success',
        message: `Application updated to "${updated.status}".`,
      });
      loadApplicants();
    } catch (err) {
      const msg =
        err.response?.data?.errors?.status?.[0] ||
        err.response?.data?.message ||
        'Unable to update application status.';
      setActionError(msg);
      setFeedback({ type: 'error', message: msg });
      loadApplicants();
    } finally {
      setDeciding(false);
    }
  };

  const handleReview = async (applicationId) => {
    setDetailLoading(true);
    setDetailError('');
    setSelectedApplicant(null);
    try {
      const detail = await companyManagerApi.getApplicant(applicationId);
      setSelectedApplicant(detail);
    } catch (err) {
      setDetailError(err.response?.data?.message || 'Unable to load applicant details.');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar & Filters */}
      <div className="bg-white border border-border rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Applicants</h2>
          <p className="text-sm text-on-surface-variant">
            Review student applications across your opportunities and record shortlist, accept, or reject decisions.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="applicants-search" className="sr-only">
              Search applicants by student name or registration number
            </label>
            <input
              id="applicants-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name or reg number..."
              className="w-full rounded-lg border border-border pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            />
          </div>

          <div>
            <label htmlFor="applicants-slot-filter" className="sr-only">
              Filter by opportunity
            </label>
            <select
              id="applicants-slot-filter"
              value={slotFilter}
              onChange={(e) => handleSlotFilterChange(e.target.value)}
              className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            >
              <option value="">All Opportunities</option>
              {slots.map((slot) => (
                <option key={slot.id} value={String(slot.id)}>
                  {slot.department} ({slot.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="applicants-status-filter" className="sr-only">
              Filter by status
            </label>
            <select
              id="applicants-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            >
              <option value="">All Statuses</option>
              <option value="submitted">Submitted</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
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

      {/* List */}
      <div className="bg-white border border-border rounded-xl p-5">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading applicants">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-lg bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <AlertTriangle className="w-8 h-8 text-red-600" />
            <div>
              <h3 className="text-base font-semibold text-on-surface">Failed to load applicants</h3>
              <p className="text-sm text-on-surface-variant mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={loadApplicants}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : applicants.length === 0 ? (
          <div className="py-10 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-on-surface">No applicants found</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                {statusFilter || slotFilter || debouncedSearch
                  ? 'Try adjusting your search or filter criteria.'
                  : 'Applications submitted to your opportunities will appear here.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3 pr-4 font-semibold">Student</th>
                    <th className="py-3 px-4 font-semibold">Institution</th>
                    <th className="py-3 px-4 font-semibold">Opportunity</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 pl-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {applicants.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-on-surface">{app.student?.name || 'Unnamed Student'}</p>
                        <p className="text-xs text-on-surface-variant">{app.student?.reg_number || 'N/A'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant">
                        {app.student?.institution_name || 'Unknown'}
                      </td>
                      <td className="py-3.5 px-4 text-on-surface">
                        {app.slot?.department || 'Unknown'}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={app.status} />
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError('');
                            handleReview(app.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-on-surface hover:bg-slate-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Review</span>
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

      <CompanyManagerApplicantDetails
        applicant={selectedApplicant}
        loading={detailLoading}
        error={detailError}
        busy={deciding}
        actionError={actionError}
        onDecide={handleDecide}
        onClose={() => {
          setSelectedApplicant(null);
          setActionError('');
          setDetailError('');
        }}
      />
    </div>
  );
}
