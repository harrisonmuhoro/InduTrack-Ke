import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, UserCheck, X, XCircle } from 'lucide-react';
import StatusBadge from './components/StatusBadge';
import ConfirmDialog from './components/ConfirmDialog';

const ALLOWED_TRANSITIONS = {
  submitted: ['shortlisted', 'accepted', 'rejected'],
  shortlisted: ['accepted', 'rejected'],
};

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function CompanyManagerApplicantDetails({
  applicant,
  loading = false,
  error = '',
  busy = false,
  actionError = '',
  onDecide,
  onClose,
}) {
  const [pendingDecision, setPendingDecision] = useState(null);

  if (!applicant && !loading && !error) return null;

  if (loading || error) {
    return (
      <section aria-label="Applicant details" className="bg-white border border-border rounded-xl p-6">
        {loading ? (
          <div aria-busy="true" className="space-y-3"><div className="h-8 rounded-lg bg-slate-200/70 animate-pulse" /><div className="h-24 rounded-lg bg-slate-200/70 animate-pulse" /></div>
        ) : (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">{error}</div>
        )}
      </section>
    );
  }

  const allowed = ALLOWED_TRANSITIONS[applicant.status] || [];
  const isFinal = applicant.status === 'accepted' || applicant.status === 'rejected';
  const student = applicant.student || {};
  const slot = applicant.slot || {};

  const requestDecision = (status) => {
    if (busy) return;
    if (status === 'accepted' || status === 'rejected') {
      setPendingDecision(status);
    } else {
      onDecide?.(applicant.id, status);
    }
  };

  const confirmDecision = () => {
    if (!pendingDecision) return;
    const status = pendingDecision;
    setPendingDecision(null);
    onDecide?.(applicant.id, status);
  };

  return (
    <section
      aria-label="Applicant details"
      className="bg-white border border-border rounded-xl p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-lg font-bold text-on-surface">{student.name || 'Unnamed Student'}</h3>
            <StatusBadge status={applicant.status} />
          </div>
          <p className="text-sm text-on-surface-variant">
            {[student.reg_number, student.institution_name].filter(Boolean).join(' · ') || 'Student record'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close applicant details"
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
          <dt className="text-xs text-on-surface-variant">Email</dt>
          <dd className="font-medium text-on-surface mt-0.5 break-all">{student.email || 'Not provided'}</dd>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-border">
          <dt className="text-xs text-on-surface-variant">Department / Year</dt>
          <dd className="font-medium text-on-surface mt-0.5">
            {[student.department, student.year_of_study].filter(Boolean).join(' · ') || 'Not specified'}
          </dd>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-border">
          <dt className="text-xs text-on-surface-variant">Opportunity</dt>
          <dd className="font-medium text-on-surface mt-0.5">
            {slot.department || 'Unknown'} {slot.status ? `(${slot.status})` : ''}
          </dd>
        </div>
        <div className="p-3 rounded-lg bg-slate-50 border border-border">
          <dt className="text-xs text-on-surface-variant">Submitted / Updated</dt>
          <dd className="font-medium text-on-surface mt-0.5">
            {formatDate(applicant.created_at)}
          </dd>
        </div>
      </dl>

      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant mb-1.5">
          Cover Letter
        </h4>
        <div className="p-4 rounded-lg bg-slate-50 border border-border text-sm text-on-surface whitespace-pre-line">
          {applicant.cover_letter || 'No cover letter submitted.'}
        </div>
      </div>

      {/* Institutional Approval Lifecycle Notice */}
      <div className="p-3.5 rounded-lg bg-slate-50 border border-border text-xs text-on-surface-variant flex items-start gap-2">
        <Clock className="w-4 h-4 shrink-0 mt-0.5 text-[#064D37]" />
        <span>
          Accepting an applicant records your company&apos;s decision and notifies the student within slot capacity.
          Placement activation continues to follow institutional approval.
        </span>
      </div>

      {/* Decision Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
        <p className="text-xs text-on-surface-variant">
          {isFinal
            ? `Final decision recorded (${applicant.status}). No further status transitions are permitted.`
            : allowed.length === 0
              ? 'No decision actions are currently available for this status.'
              : `Last updated ${formatDate(applicant.updated_at)}.`}
        </p>

        {allowed.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {allowed.includes('shortlisted') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => requestDecision('shortlisted')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm font-medium hover:bg-amber-100 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <UserCheck className="w-4 h-4" />
                <span>{busy ? 'Updating...' : 'Shortlist'}</span>
              </button>
            )}
            {allowed.includes('accepted') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => requestDecision('accepted')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Accept</span>
              </button>
            )}
            {allowed.includes('rejected') && (
              <button
                type="button"
                disabled={busy}
                onClick={() => requestDecision('rejected')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <XCircle className="w-4 h-4" />
                <span>Reject</span>
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        title={pendingDecision === 'accepted' ? 'Accept this applicant?' : 'Reject this applicant?'}
        description={
          pendingDecision === 'accepted'
            ? `This marks ${student.name || 'this student'} as accepted for "${slot.department || 'this opportunity'}" and uses one slot capacity. This final decision cannot be reversed.`
            : `This marks ${student.name || 'this student'} as rejected for "${slot.department || 'this opportunity'}". This final decision cannot be reversed.`
        }
        confirmLabel={pendingDecision === 'accepted' ? 'Confirm Accept' : 'Confirm Reject'}
        variant={pendingDecision === 'accepted' ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={confirmDecision}
        onCancel={() => !busy && setPendingDecision(null)}
      />
    </section>
  );
}
