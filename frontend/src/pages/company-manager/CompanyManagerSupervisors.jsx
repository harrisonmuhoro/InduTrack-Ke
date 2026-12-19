import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  MailPlus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';
import CompanyManagerSupervisorDetails from './CompanyManagerSupervisorDetails';
import Pagination from './components/Pagination';
import ConfirmDialog from './components/ConfirmDialog';

const EMPTY_INVITE = { name: '', email: '', department: '' };

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return 'N/A';
  return parsed.toLocaleDateString('en-KE', { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function CompanyManagerSupervisors() {
  const [supervisors, setSupervisors] = useState([]);
  const [meta, setMeta] = useState(null);
  const [activeFilter, setActiveFilter] = useState(''); // '' | '1' | '0'
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [selectedSupervisor, setSelectedSupervisor] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [actionError, setActionError] = useState('');

  // Invite modal state
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState(EMPTY_INVITE);
  const [inviting, setInviting] = useState(false);
  const [inviteErrors, setInviteErrors] = useState({});
  const [inviteError, setInviteError] = useState('');
  const [lastInvitation, setLastInvitation] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [invitationMeta, setInvitationMeta] = useState(null);
  const [invitationPage, setInvitationPage] = useState(1);
  const [invitationLoading, setInvitationLoading] = useState(true);
  const [invitationError, setInvitationError] = useState('');
  const [invitationToRevoke, setInvitationToRevoke] = useState(null);
  const [revokingInvitation, setRevokingInvitation] = useState(false);
  const [resendingInvitationId, setResendingInvitationId] = useState(null);

  const loadSupervisors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, per_page: 10 };
      if (activeFilter === '1') params.is_active = 1;
      if (activeFilter === '0') params.is_active = 0;

      const res = await companyManagerApi.getSupervisors(params);
      setSupervisors(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load supervisors.');
    } finally {
      setLoading(false);
    }
  }, [page, activeFilter]);

  useEffect(() => {
    loadSupervisors();
  }, [loadSupervisors]);

  const loadInvitations = useCallback(async () => {
    setInvitationLoading(true);
    setInvitationError('');
    try {
      const res = await companyManagerApi.getSupervisorInvitations({ page: invitationPage, per_page: 10 });
      setInvitations(res.data || []);
      setInvitationMeta(res.meta || null);
    } catch (err) {
      setInvitationError(err.response?.data?.message || 'Unable to load invitation history.');
    } finally {
      setInvitationLoading(false);
    }
  }, [invitationPage]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  const handleToggleActive = async (supervisorId, action, reason) => {
    if (updatingStatus) return;
    setUpdatingStatus(true);
    setActionError('');
    setFeedback(null);

    try {
      const updated =
        action === 'deactivate'
          ? await companyManagerApi.deactivateSupervisor(supervisorId, reason)
          : await companyManagerApi.activateSupervisor(supervisorId, reason);

      setSelectedSupervisor(updated);
      setFeedback({
        type: 'success',
        message:
          action === 'deactivate'
            ? `Supervisor "${updated.user?.name || ''}" has been deactivated.`
            : `Supervisor "${updated.user?.name || ''}" has been activated.`,
      });
      loadSupervisors();
      loadInvitations();
    } catch (err) {
      const msg = err.response?.data?.message || `Failed to ${action} supervisor.`;
      setActionError(msg);
      setFeedback({ type: 'error', message: msg });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const revokeInvitation = async () => {
    if (!invitationToRevoke || revokingInvitation) return;
    setRevokingInvitation(true);
    try {
      await companyManagerApi.revokeSupervisorInvitation(invitationToRevoke.id);
      setInvitationToRevoke(null);
      setFeedback({ type: 'success', message: `Invitation for ${invitationToRevoke.email} was revoked.` });
      loadInvitations();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.message || 'Unable to revoke invitation.' });
      setInvitationToRevoke(null);
    } finally {
      setRevokingInvitation(false);
    }
  };

  const resendInvitation = async (invitation) => {
    if (resendingInvitationId) return;
    setResendingInvitationId(invitation.id);
    try {
      const response = await companyManagerApi.resendSupervisorInvitation(invitation.id);
      setFeedback({ type: 'success', message: response.message || `Invitation resent to ${invitation.email}.` });
      loadInvitations();
    } catch (err) {
      setFeedback({ type: 'error', message: err.response?.data?.message || 'Unable to resend invitation.' });
    } finally {
      setResendingInvitationId(null);
    }
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (inviting) return;

    setInviteError('');
    setInviteErrors({});

    const localErrors = {};
    if (!inviteForm.name.trim()) localErrors.name = ['Full name is required.'];
    if (!inviteForm.email.trim()) localErrors.email = ['Email address is required.'];

    if (Object.keys(localErrors).length > 0) {
      setInviteErrors(localErrors);
      setInviteError('Please provide the required invitation details.');
      return;
    }

    setInviting(true);
    try {
      const res = await companyManagerApi.inviteSupervisor({
        name: inviteForm.name.trim(),
        email: inviteForm.email.trim(),
        department: inviteForm.department.trim() || null,
      });
      setLastInvitation(res.invitation || null);
      setInviteForm(EMPTY_INVITE);
      setInviteOpen(false);
      setFeedback({
        type: 'success',
        message: res.message || 'Supervisor invitation issued successfully.',
      });
      loadSupervisors();
      loadInvitations();
    } catch (err) {
      const errors = err.response?.data?.errors;
      if (errors && typeof errors === 'object') {
        setInviteErrors(errors);
      }
      setInviteError(err.response?.data?.message || 'Unable to send supervisor invitation.');
    } finally {
      setInviting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-border rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-on-surface">Supervisors</h2>
          <p className="text-sm text-on-surface-variant">
            Invite industry supervisors and manage active status across your company.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="supervisors-active-filter" className="sr-only">
            Filter supervisors by status
          </label>
          <select
            id="supervisors-active-filter"
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-border bg-white px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-[#064D37]"
          >
            <option value="">All Supervisors</option>
            <option value="1">Active only</option>
            <option value="0">Inactive only</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setInviteError('');
              setInviteErrors({});
              setInviteOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] transition-colors"
          >
            <MailPlus className="w-4 h-4" />
            <span>Invite Supervisor</span>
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

      {lastInvitation && (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <div>
            <p className="font-semibold text-emerald-950">
              Latest invitation issued to {lastInvitation.name} ({lastInvitation.email})
            </p>
            <p className="text-xs text-emerald-800 mt-0.5">
              {lastInvitation.department ? `Department: ${lastInvitation.department} · ` : ''}
              Expires {formatDate(lastInvitation.expires_at)}. Invitation tokens are never exposed in the portal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLastInvitation(null)}
            aria-label="Dismiss invitation summary"
            className="p-1 rounded text-emerald-800 hover:bg-emerald-100 self-start sm:self-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main List */}
      <div className="bg-white border border-border rounded-xl p-5">
        {loading ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading supervisors">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-lg bg-slate-200/70 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <AlertTriangle className="w-8 h-8 text-red-600" />
            <div>
              <h3 className="text-base font-semibold text-on-surface">Failed to load supervisors</h3>
              <p className="text-sm text-on-surface-variant mt-1">{error}</p>
            </div>
            <button
              type="button"
              onClick={loadSupervisors}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f]"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : supervisors.length === 0 ? (
          <div className="py-10 flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-on-surface">No supervisors found</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                {activeFilter
                  ? 'Try switching the status filter to view all supervisors.'
                  : 'Invite your first industry supervisor to oversee student placements.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wider text-on-surface-variant">
                    <th className="py-3 pr-4 font-semibold">Supervisor</th>
                    <th className="py-3 px-4 font-semibold">Department</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold">Placements</th>
                    <th className="py-3 pl-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {supervisors.map((sup) => (
                    <tr key={sup.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pr-4">
                        <p className="font-semibold text-on-surface">{sup.user?.name || 'Unnamed Supervisor'}</p>
                        <p className="text-xs text-on-surface-variant">{sup.user?.email || 'N/A'}</p>
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant">{sup.department || 'Not specified'}</td>
                      <td className="py-3.5 px-4">
                        {sup.is_active ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-800 border border-red-200">
                            <ShieldAlert className="w-3 h-3" />
                            Inactive
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-on-surface-variant">
                        {sup.active_placements_count ?? 0} active · {sup.total_placements_count ?? 0} total
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError('');
                            setSelectedSupervisor(sup);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-on-surface hover:bg-slate-100"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Manage</span>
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

        <p className="text-xs text-on-surface-variant mt-4 pt-3 border-t border-border">
          Invitation status is tracked here; acceptance is completed from the emailed invitation link.
        </p>
      </div>

      <CompanyManagerSupervisorDetails
        supervisor={selectedSupervisor}
        busy={updatingStatus}
        actionError={actionError}
        onToggleActive={handleToggleActive}
        onClose={() => {
          setSelectedSupervisor(null);
          setActionError('');
        }}
      />

      <section className="bg-white border border-border rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-base font-bold text-on-surface">Invitation History</h3>
          <p className="text-sm text-on-surface-variant">Pending, accepted, expired, and revoked invitations for this company.</p>
        </div>
        {invitationLoading ? (
          <div aria-busy="true" className="h-14 rounded-lg bg-slate-200/70 animate-pulse" />
        ) : invitationError ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 flex items-center justify-between gap-3">
            <span>{invitationError}</span>
            <button type="button" onClick={loadInvitations} className="font-semibold underline">Retry</button>
          </div>
        ) : invitations.length === 0 ? (
          <p className="text-sm text-on-surface-variant">No supervisor invitations have been issued.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead><tr className="border-b border-border text-xs uppercase tracking-wider text-on-surface-variant"><th className="py-2 pr-3">Recipient</th><th className="py-2 px-3">Department</th><th className="py-2 px-3">Status</th><th className="py-2 px-3">Expires</th><th className="py-2 pl-3 text-right">Action</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {invitations.map((invitation) => (
                    <tr key={invitation.id}>
                      <td className="py-3 pr-3"><p className="font-medium text-on-surface">{invitation.name}</p><p className="text-xs text-on-surface-variant">{invitation.email}</p></td>
                      <td className="py-3 px-3 text-on-surface-variant">{invitation.department || 'Not specified'}</td>
                      <td className="py-3 px-3"><StatusPill status={invitation.status} /></td>
                      <td className="py-3 px-3 text-on-surface-variant">{formatDate(invitation.expires_at)}</td>
                      <td className="py-3 pl-3 text-right">
                        <div className="flex justify-end gap-3">
                          {invitation.status !== 'accepted' && <button type="button" disabled={Boolean(resendingInvitationId)} onClick={() => resendInvitation(invitation)} className="text-xs font-semibold text-[#064D37] hover:underline disabled:opacity-50">{resendingInvitationId === invitation.id ? 'Sending...' : 'Resend'}</button>}
                          {invitation.status === 'pending' && <button type="button" onClick={() => setInvitationToRevoke(invitation)} className="text-xs font-semibold text-red-700 hover:underline">Revoke</button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={invitationMeta} onPageChange={setInvitationPage} disabled={invitationLoading} />
          </>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(invitationToRevoke)}
        title="Revoke this invitation?"
        description={`The link sent to ${invitationToRevoke?.email || 'this recipient'} will stop working.`}
        confirmLabel="Revoke Invitation"
        variant="danger"
        busy={revokingInvitation}
        onConfirm={revokeInvitation}
        onCancel={() => !revokingInvitation && setInvitationToRevoke(null)}
      />

      {/* Invite Supervisor Dialog */}
      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-supervisor-title"
        >
          <div className="bg-white rounded-xl border border-border shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4">
              <div>
                <h3 id="invite-supervisor-title" className="text-base font-bold text-on-surface">
                  Invite Industry Supervisor
                </h3>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  Issues a secure invitation linked to your company.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !inviting && setInviteOpen(false)}
                aria-label="Close invite dialog"
                className="p-1.5 rounded-lg text-on-surface-variant hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="px-6 py-5 space-y-4" noValidate>
              {inviteError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{inviteError}</span>
                </div>
              )}

              <div>
                <label htmlFor="invite-name" className="block text-sm font-medium text-on-surface mb-1">
                  Full Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="invite-name"
                  type="text"
                  maxLength={255}
                  required
                  value={inviteForm.name}
                  onChange={(e) => setInviteForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Jane Wanjiku"
                  className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
                />
                {inviteErrors.name?.[0] && (
                  <p className="text-xs text-red-600 mt-1">{inviteErrors.name[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="invite-email" className="block text-sm font-medium text-on-surface mb-1">
                  Work Email <span className="text-red-600">*</span>
                </label>
                <input
                  id="invite-email"
                  type="email"
                  maxLength={255}
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="jane@company.co.ke"
                  className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
                />
                {inviteErrors.email?.[0] && (
                  <p className="text-xs text-red-600 mt-1">{inviteErrors.email[0]}</p>
                )}
              </div>

              <div>
                <label htmlFor="invite-department" className="block text-sm font-medium text-on-surface mb-1">
                  Department (Optional)
                </label>
                <input
                  id="invite-department"
                  type="text"
                  maxLength={150}
                  value={inviteForm.department}
                  onChange={(e) => setInviteForm((prev) => ({ ...prev, department: e.target.value }))}
                  placeholder="e.g. Engineering"
                  className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
                />
                {inviteErrors.department?.[0] && (
                  <p className="text-xs text-red-600 mt-1">{inviteErrors.department[0]}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  disabled={inviting}
                  onClick={() => setInviteOpen(false)}
                  className="px-4 py-2 rounded-lg border border-border text-sm font-medium text-on-surface hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] disabled:opacity-60"
                >
                  <MailPlus className="w-4 h-4" />
                  <span>{inviting ? 'Sending...' : 'Send Invitation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusPill({ status }) {
  const styles = {
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    expired: 'bg-slate-100 text-slate-700 border-slate-300',
    revoked: 'bg-red-50 text-red-800 border-red-200',
  };
  const label = status ? status.charAt(0).toUpperCase() + status.slice(1) : 'Unknown';
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${styles[status] || styles.expired}`}>{label}</span>;
}
