import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  GraduationCap,
  RefreshCw,
  RotateCcw,
  Users,
} from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';
import StatusBadge from './components/StatusBadge';

const EMPTY_FILTERS = {
  from_date: '',
  to_date: '',
  status: '',
  company_supervisor_id: '',
  slot_id: '',
};

function displayValue(value) {
  if (value === null || value === undefined) return 'Unavailable';
  return value;
}

function formatBudget(value) {
  if (value === null || value === undefined || value === '') return 'Unavailable';
  return `KES ${value}`;
}

export default function CompanyManagerReports() {
  const [report, setReport] = useState(null);
  const [slots, setSlots] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_FILTERS);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterError, setFilterError] = useState('');
  const [dateError, setDateError] = useState('');

  useEffect(() => {
    const loadAll = async (loader) => {
      const first = await loader(1);
      const rows = [...(first.data || [])];
      const lastPage = first.meta?.last_page || 1;
      for (let currentPage = 2; currentPage <= lastPage; currentPage += 1) {
        const next = await loader(currentPage);
        rows.push(...(next.data || []));
      }
      return rows;
    };

    Promise.all([
      loadAll((page) => companyManagerApi.getSlots({ page, per_page: 100 })),
      loadAll((page) => companyManagerApi.getSupervisors({ page, per_page: 100 })),
    ])
      .then(([slotRows, supervisorRows]) => {
        setSlots(slotRows);
        setSupervisors(supervisorRows);
      })
      .catch((err) => setFilterError(err.response?.data?.message || 'Some report filters are unavailable.'));
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      Object.entries(appliedFilters).forEach(([key, val]) => {
        if (val) params[key] = val;
      });
      const data = await companyManagerApi.getReports(params);
      setReport(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load company reports.');
    } finally {
      setLoading(false);
    }
  }, [appliedFilters]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleApply = (e) => {
    e.preventDefault();
    if (filters.from_date && filters.to_date && filters.from_date > filters.to_date) {
      setDateError('The start date must be on or before the end date.');
      return;
    }
    setDateError('');
    setAppliedFilters({ ...filters });
  };

  const handleReset = () => {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
  };

  const slotSummary = report?.summary?.slots || {};
  const appSummary = report?.summary?.applications || {};
  const placementSummary = report?.summary?.placements || {};
  const opportunities = report?.opportunities || [];
  const supervisorRows = report?.supervisors || [];
  const filterScopes = report?.filter_scopes || {};

  const isEmptyDataset =
    (slotSummary.total ?? 0) === 0 &&
    (appSummary.total ?? 0) === 0 &&
    (placementSummary.total ?? 0) === 0;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <form
        onSubmit={handleApply}
        className="bg-white border border-border rounded-xl p-5 space-y-4"
      >
        {filterError && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{filterError}</div>}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-on-surface">Company Reports</h2>
            <p className="text-sm text-on-surface-variant">
              Live summaries of opportunities, applicant decisions, placements, and supervisor workload.
            </p>
          </div>
          <span className="text-xs text-on-surface-variant">
            Export is unavailable. Filters apply by section: dates to applications, placements, and supervisor workload; opportunity filters to slots/applications; status and supervisor filters to placements/workload.
          </span>
        </div>

        {Object.keys(filterScopes).length > 0 && (
          <p className="text-xs text-on-surface-variant border-t border-border pt-3">
            This report reflects the backend scopes for the selected filters. Opportunity and application data do not have a direct placement-to-slot relationship in the current schema.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="report-from-date" className="block text-xs font-medium text-on-surface-variant mb-1">
              From Date
            </label>
            <input
              id="report-from-date"
              type="date"
              value={filters.from_date}
              onChange={(e) => setFilters((prev) => ({ ...prev, from_date: e.target.value }))}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            />
            {dateError && <p className="text-xs text-red-600 mt-1">{dateError}</p>}
          </div>

          <div>
            <label htmlFor="report-to-date" className="block text-xs font-medium text-on-surface-variant mb-1">
              To Date
            </label>
            <input
              id="report-to-date"
              type="date"
              value={filters.to_date}
              onChange={(e) => setFilters((prev) => ({ ...prev, to_date: e.target.value }))}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            />
          </div>

          <div>
            <label htmlFor="report-status" className="block text-xs font-medium text-on-surface-variant mb-1">
              Placement Status
            </label>
            <select
              id="report-status"
              value={filters.status}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            >
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="flagged">Flagged</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div>
            <label htmlFor="report-slot" className="block text-xs font-medium text-on-surface-variant mb-1">
              Opportunity
            </label>
            <select
              id="report-slot"
              value={filters.slot_id}
              onChange={(e) => setFilters((prev) => ({ ...prev, slot_id: e.target.value }))}
              className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            >
              <option value="">All Opportunities</option>
              {slots.map((slot) => (
                <option key={slot.id} value={String(slot.id)}>
                  {slot.department}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-supervisor" className="block text-xs font-medium text-on-surface-variant mb-1">
              Supervisor
            </label>
            <select
              id="report-supervisor"
              value={filters.company_supervisor_id}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, company_supervisor_id: e.target.value }))
              }
              className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            >
              <option value="">All Supervisors</option>
              {supervisors.map((sup) => (
                <option key={sup.id} value={String(sup.id)}>
                  {sup.user?.name || `Supervisor #${sup.id}`}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] disabled:opacity-60"
          >
            <BarChart3 className="w-4 h-4" />
            <span>Apply Filters</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium text-on-surface hover:bg-slate-50"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </form>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-busy="true" aria-label="Loading reports">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-white border border-red-200 rounded-xl p-8 flex flex-col items-center text-center gap-3">
          <AlertTriangle className="w-8 h-8 text-red-600" />
          <div>
            <h3 className="text-base font-semibold text-on-surface">Failed to load reports</h3>
            <p className="text-sm text-on-surface-variant mt-1">{error}</p>
          </div>
          <button
            type="button"
            onClick={loadReport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f]"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <>
          {isEmptyDataset && (
            <div className="bg-white border border-border rounded-xl p-6 text-center">
              <h3 className="text-base font-semibold text-on-surface">No reporting data for the selected filters</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                Counts remain zero until opportunities, applications, or placements match these criteria.
              </p>
            </div>
          )}

          {/* Summary Cards */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white border border-border rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-[#064D37]">
                <Briefcase className="w-4 h-4" />
                <h3 className="text-sm font-bold uppercase tracking-wider">Opportunities</h3>
              </div>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-on-surface-variant">Total</dt><dd className="font-semibold">{displayValue(slotSummary.total)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Open</dt><dd className="font-semibold text-emerald-700">{displayValue(slotSummary.open)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Closed</dt><dd className="font-semibold">{displayValue(slotSummary.closed)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Total Capacity</dt><dd className="font-semibold">{displayValue(slotSummary.total_capacity)}</dd></div>
                <div className="flex justify-between pt-1.5 border-t border-border">
                  <dt className="text-on-surface-variant">Committed Stipend</dt>
                  <dd className="font-semibold text-[#064D37]">{formatBudget(slotSummary.committed_stipend_budget)}</dd>
                </div>
              </dl>
            </div>

            <div className="bg-white border border-border rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-amber-700">
                <Users className="w-4 h-4" />
                <h3 className="text-sm font-bold uppercase tracking-wider">Applications</h3>
              </div>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-on-surface-variant">Total</dt><dd className="font-semibold">{displayValue(appSummary.total)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Submitted</dt><dd className="font-semibold">{displayValue(appSummary.submitted)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Shortlisted</dt><dd className="font-semibold text-amber-700">{displayValue(appSummary.shortlisted)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Accepted</dt><dd className="font-semibold text-emerald-700">{displayValue(appSummary.accepted)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Rejected</dt><dd className="font-semibold text-red-700">{displayValue(appSummary.rejected)}</dd></div>
              </dl>
            </div>

            <div className="bg-white border border-border rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-[#064D37]">
                <GraduationCap className="w-4 h-4" />
                <h3 className="text-sm font-bold uppercase tracking-wider">Placements</h3>
              </div>
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-on-surface-variant">Total</dt><dd className="font-semibold">{displayValue(placementSummary.total)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Pending</dt><dd className="font-semibold">{displayValue(placementSummary.pending)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Active</dt><dd className="font-semibold text-emerald-700">{displayValue(placementSummary.active)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Completed</dt><dd className="font-semibold">{displayValue(placementSummary.completed)}</dd></div>
                <div className="flex justify-between"><dt className="text-on-surface-variant">Flagged</dt><dd className="font-semibold text-red-700">{displayValue(placementSummary.flagged)}</dd></div>
                <div className="flex justify-between pt-1.5 border-t border-border">
                  <dt className="text-on-surface-variant">Unassigned</dt>
                  <dd className="font-semibold text-amber-700">{displayValue(placementSummary.unassigned)}</dd>
                </div>
              </dl>
            </div>
          </section>

          {/* Breakdowns */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-border rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-on-surface">Opportunity Breakdown</h3>
              {opportunities.length === 0 ? (
                <p className="text-sm text-on-surface-variant">No opportunities in this report view.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-border text-xs uppercase tracking-wider text-on-surface-variant">
                        <th className="py-2 pr-3 font-semibold">Department</th>
                        <th className="py-2 px-3 font-semibold">Status</th>
                        <th className="py-2 px-3 font-semibold">Accepted / Cap</th>
                        <th className="py-2 pl-3 font-semibold text-right">Apps</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {opportunities.map((row) => (
                        <tr key={row.id}>
                          <td className="py-2.5 pr-3 font-medium text-on-surface">{row.department}</td>
                          <td className="py-2.5 px-3"><StatusBadge status={row.status} /></td>
                          <td className="py-2.5 px-3 text-on-surface-variant">
                            {row.accepted_count ?? 0} / {row.capacity ?? 0}
                          </td>
                          <td className="py-2.5 pl-3 text-right font-medium">{row.applications_count ?? 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white border border-border rounded-xl p-5 space-y-3">
              <h3 className="text-base font-bold text-on-surface">Supervisor Workload</h3>
              {supervisorRows.length === 0 ? (
                <p className="text-sm text-on-surface-variant">No supervisors in this report view.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-border text-xs uppercase tracking-wider text-on-surface-variant">
                        <th className="py-2 pr-3 font-semibold">Supervisor</th>
                        <th className="py-2 px-3 font-semibold">Status</th>
                        <th className="py-2 pl-3 font-semibold text-right">Active / Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {supervisorRows.map((sup) => (
                        <tr key={sup.id}>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium text-on-surface">{sup.name || 'Unnamed'}</p>
                            <p className="text-xs text-on-surface-variant">{sup.department || 'No department'}</p>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${
                                sup.is_active
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-red-50 text-red-800 border-red-200'
                              }`}
                            >
                              {sup.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-2.5 pl-3 text-right text-on-surface-variant font-medium">
                            {sup.active_placements_count ?? 0} / {sup.total_placements_count ?? 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
