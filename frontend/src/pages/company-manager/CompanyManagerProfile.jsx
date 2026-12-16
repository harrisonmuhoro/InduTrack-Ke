import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Building2, CheckCircle2, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';

const EMPTY_FORM = {
  name: '',
  phone: '',
  industry: '',
  county: '',
  address: '',
  website: '',
  description: '',
};

export default function CompanyManagerProfile() {
  const [company, setCompany] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: string }

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const profile = await companyManagerApi.getCompanyProfile();
      setCompany(profile);
      setForm({
        name: profile.name || '',
        phone: profile.phone || '',
        industry: profile.industry || '',
        county: profile.county || '',
        address: profile.address || '',
        website: profile.website || '',
        description: profile.description || '',
      });
    } catch (err) {
      setLoadError(err.response?.data?.message || 'Failed to load company profile.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    setFeedback(null);
    setFieldErrors({});

    try {
      const updated = await companyManagerApi.updateCompanyProfile({
        name: form.name,
        phone: form.phone || null,
        industry: form.industry || null,
        county: form.county || null,
        address: form.address || null,
        website: form.website || null,
        description: form.description || null,
      });

      setCompany(updated);
      setForm({
        name: updated.name || '',
        phone: updated.phone || '',
        industry: updated.industry || '',
        county: updated.county || '',
        address: updated.address || '',
        website: updated.website || '',
        description: updated.description || '',
      });
      setFeedback({ type: 'success', message: 'Company profile updated successfully.' });
    } catch (err) {
      const errors = err.response?.data?.errors;
      if (errors && typeof errors === 'object') {
        setFieldErrors(errors);
      }
      setFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Unable to update company profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-border rounded-xl p-6 space-y-4" aria-busy="true">
        <div className="h-6 w-48 bg-slate-200/70 rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-12 bg-slate-200/70 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-on-surface">Unable to load company profile</h2>
            <p className="text-sm text-on-surface-variant mt-1">{loadError}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadProfile}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#064D37] text-white text-sm font-medium hover:bg-[#0a6e4f] transition-colors shrink-0"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Protected Organization Metadata (Read-Only) */}
      <section className="bg-white border border-border rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-[#064D37]" />
            <h2 className="text-lg font-bold text-on-surface">Organization Record</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 w-fit">
            <ShieldCheck className="w-3.5 h-3.5" />
            {company?.is_verified ? 'Verified Partner' : 'Pending Verification'}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div className="p-3 rounded-lg bg-slate-50 border border-border">
            <dt className="text-xs text-on-surface-variant">Official Email (Read-only)</dt>
            <dd className="font-medium text-on-surface mt-0.5 break-all">{company?.email || 'N/A'}</dd>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-border">
            <dt className="text-xs text-on-surface-variant">Registration Number (Read-only)</dt>
            <dd className="font-medium text-on-surface mt-0.5">{company?.registration_number || 'Not set'}</dd>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-border">
            <dt className="text-xs text-on-surface-variant">Student Rating</dt>
            <dd className="font-medium text-on-surface mt-0.5">{company?.rating ?? '0.00'} / 5.00</dd>
          </div>
        </dl>
      </section>

      {/* Editable Profile Fields */}
      <section className="bg-white border border-border rounded-xl p-6">
        <h3 className="text-base font-bold text-on-surface mb-1">Editable Company Details</h3>
        <p className="text-sm text-on-surface-variant mb-5">
          Update public organization details visible to institutions and prospective attachés.
        </p>

        {feedback && (
          <div
            role="alert"
            className={`mb-5 px-4 py-3 rounded-lg border text-sm flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cm-name" className="block text-sm font-medium text-on-surface mb-1">
                Company Name <span className="text-red-600">*</span>
              </label>
              <input
                id="cm-name"
                name="name"
                type="text"
                required
                value={form.name}
                onChange={handleChange}
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.name?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.name[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cm-phone" className="block text-sm font-medium text-on-surface mb-1">
                Phone
              </label>
              <input
                id="cm-phone"
                name="phone"
                type="text"
                value={form.phone}
                onChange={handleChange}
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.phone?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.phone[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cm-industry" className="block text-sm font-medium text-on-surface mb-1">
                Industry
              </label>
              <input
                id="cm-industry"
                name="industry"
                type="text"
                value={form.industry}
                onChange={handleChange}
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.industry?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.industry[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cm-county" className="block text-sm font-medium text-on-surface mb-1">
                County
              </label>
              <input
                id="cm-county"
                name="county"
                type="text"
                value={form.county}
                onChange={handleChange}
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.county?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.county[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cm-address" className="block text-sm font-medium text-on-surface mb-1">
                Physical Address
              </label>
              <input
                id="cm-address"
                name="address"
                type="text"
                value={form.address}
                onChange={handleChange}
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.address?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.address[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="cm-website" className="block text-sm font-medium text-on-surface mb-1">
                Website
              </label>
              <input
                id="cm-website"
                name="website"
                type="url"
                placeholder="https://example.co.ke"
                value={form.website}
                onChange={handleChange}
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.website?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.website[0]}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="cm-description" className="block text-sm font-medium text-on-surface mb-1">
              Description
            </label>
            <textarea
              id="cm-description"
              name="description"
              rows={4}
              value={form.description}
              onChange={handleChange}
              className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            />
            {fieldErrors.description?.[0] && (
              <p className="text-xs text-red-600 mt-1">{fieldErrors.description[0]}</p>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
