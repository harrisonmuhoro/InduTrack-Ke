import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function CompanyManagerDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const payload = await companyManagerApi.getDashboard();
      setData(payload);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load company manager dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
        <div className="h-28 rounded-xl bg-slate-200/70 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-on-surface">Failed to load dashboard</h2>
            <p className="text-sm text-on-surface-variant mt-1">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f] transition-colors shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  const company = data?.company || {};
  const metrics = data?.metrics || {};

  const isEmptyProgram =
    (metrics.active_opportunities ?? 0) === 0 &&
    (metrics.total_applicants ?? 0) === 0 &&
    (metrics.active_placements ?? 0) === 0 &&
    (metrics.completed_placements ?? 0) === 0 &&
    (metrics.active_supervisors ?? 0) === 0;

  const kpiCards = [
    {
      label: 'Active Opportunities',
      value: metrics.active_opportunities ?? 0,
      sub: 'Open attachment slots',
      icon: Briefcase,
      accent: 'text-[#064D37] bg-emerald-50',
    },
    {
      label: 'Total Applicants',
      value: metrics.total_applicants ?? 0,
      sub: `${metrics.pending_applications ?? 0} pending · ${metrics.accepted_applications ?? 0} accepted`,
      icon: Users,
      accent: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Active Placements',
      value: metrics.active_placements ?? 0,
      sub: `${metrics.completed_placements ?? 0} completed`,
      icon: GraduationCap,
      accent: 'text-[#064D37] bg-emerald-50',
    },
    {
      label: 'Active Supervisors',
      value: metrics.active_supervisors ?? 0,
      sub: `${metrics.unassigned_placements ?? 0} unassigned placement(s)`,
      icon: UserCheck,
      accent: 'text-slate-700 bg-slate-100',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome & Company Identity */}
      <section className="bg-white border border-border rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#064D37]">
              <Building2 className="w-4 h-4" />
              <span>{company.industry || 'Industry Partner'}</span>
            </span>
            {company.is_verified ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Company
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                <Clock className="w-3.5 h-3.5" />
                Verification Pending
              </span>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-on-surface truncate">
            {company.name || 'Your Company'}
          </h2>
          <p className="text-sm text-on-surface-variant">
            {[company.county, company.address, company.email].filter(Boolean).join(' · ') ||
              'Manage your organization profile, attachment opportunities, and supervisor assignments.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/company-manager/profile"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f] transition-colors"
          >
            <Building2 className="w-4 h-4" />
            <span>Manage Company Profile</span>
          </Link>
        </div>
      </section>

      {/* KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Operational metrics">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white border border-border rounded-xl p-5 flex flex-col justify-between gap-3 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  {card.label}
                </span>
                <span className={`w-9 h-9 rounded-lg flex items-center justify-center ${card.accent}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div>
                <p className="text-2xl font-bold text-on-surface">{card.value}</p>
                <p className="text-xs text-on-surface-variant mt-1">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </section>

      {isEmptyProgram && (
        <section className="bg-white border border-border rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-on-surface">
              Your attachment programme has no active records yet
            </h3>
            <p className="text-sm text-on-surface-variant">
              Start by reviewing your company profile details so institutions and students have accurate organization information.
            </p>
          </div>
          <Link
            to="/company-manager/profile"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium text-on-surface hover:bg-slate-50 transition-colors shrink-0"
          >
            Review Profile
          </Link>
        </section>
      )}

      {/* Operational Summaries */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-border rounded-xl p-6 space-y-4">
          <h3 className="text-base font-bold text-on-surface">Recruitment & Placement Summary</h3>
          <dl className="divide-y divide-border text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Pending Applications (Submitted / Shortlisted)</dt>
              <dd className="font-semibold text-on-surface">{metrics.pending_applications ?? 0}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Accepted Applications</dt>
              <dd className="font-semibold text-emerald-700">{metrics.accepted_applications ?? 0}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Completed Placements</dt>
              <dd className="font-semibold text-on-surface">{metrics.completed_placements ?? 0}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Placements Without Assigned Supervisor</dt>
              <dd className="font-semibold text-amber-700">{metrics.unassigned_placements ?? 0}</dd>
            </div>
          </dl>
        </div>

        <div className="bg-white border border-border rounded-xl p-6 space-y-4">
          <h3 className="text-base font-bold text-on-surface">Company Profile Snapshot</h3>
          <dl className="divide-y divide-border text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Registration Number</dt>
              <dd className="font-medium text-on-surface">{company.registration_number || 'Not provided'}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Website</dt>
              <dd className="font-medium text-on-surface truncate max-w-[60%]">
                {company.website || 'Not provided'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Contact Phone</dt>
              <dd className="font-medium text-on-surface">{company.phone || 'Not provided'}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-on-surface-variant">Last Updated</dt>
              <dd className="font-medium text-on-surface inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>{formatDate(company.updated_at)}</span>
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
