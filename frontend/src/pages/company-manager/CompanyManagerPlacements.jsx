import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Eye, GraduationCap, RefreshCw } from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';
import CompanyManagerPlacementDetails from './CompanyManagerPlacementDetails';
import StatusBadge from './components/StatusBadge';
import Pagination from './components/Pagination';

export default function CompanyManagerPlacements() {
  const [placements, setPlacements] = useState([]);
  const [meta, setMeta] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedPlacement, setSelectedPlacement] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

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

  useEffect(() => {
    loadPlacements();
  }, [loadPlacements]);

  const handleViewDetails = async (placementId) => {
    setDetailLoading(true);
    setDetailError('');
    setSelectedPlacement(null);
    try {
      const detail = await companyManagerApi.getPlacement(placementId);
      setSelectedPlacement(detail);
    } catch (err) {
      setDetailError(err.response?.data?.message || 'Unable to load placement details.');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-border rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Placements</h2>
          <p className="text-sm text-on-surface-variant">
            Monitor student placements, assigned industry supervisors, weekly log activity, and evaluation summaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="placements-status-filter" className="sr-only">
            Filter placements by status
          </label>
          <select
            id="placements-status-filter"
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
            <option value="rejected">Rejected</option>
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

      {/* Main List */}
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
              <h3 className="text-base font-semibold text-on-surface">Failed to load placements</h3>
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
          <div className="py-10 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-on-surface">No placements found</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                {statusFilter || unassignedOnly
                  ? 'Try adjusting your placement filters.'
                  : 'Approved student placements assigned to your company will appear here.'}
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
                    <th className="py-3 px-4 font-semibold">Period</th>
                    <th className="py-3 px-4 font-semibold">Supervisor</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Logs / Evals</th>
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
                          {[placement.student?.reg_number, placement.student?.institution_name]
                            .filter(Boolean)
                            .join(' · ') || 'N/A'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant">
                        {placement.period?.name || 'Not assigned'}
                      </td>
                      <td className="py-3.5 px-4">
                        {placement.company_supervisor ? (
                          <span className="text-on-surface font-medium">
                            {placement.company_supervisor.name || 'Assigned'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={placement.status} />
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant">
                        {placement.weekly_logs_count ?? 0} logs · {placement.evaluations_count ?? 0} evals
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleViewDetails(placement.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-on-surface hover:bg-slate-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Details</span>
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

      <CompanyManagerPlacementDetails
        placement={selectedPlacement}
        loading={detailLoading}
        error={detailError}
        onClose={() => {
          setSelectedPlacement(null);
          setDetailError('');
        }}
      />
    </div>
  );
}
