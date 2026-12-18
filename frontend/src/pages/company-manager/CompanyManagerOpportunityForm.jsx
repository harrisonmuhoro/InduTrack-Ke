import { useEffect, useState } from 'react';
import { AlertTriangle, Save, X } from 'lucide-react';
import companyManagerApi from '../../services/companyManagerApi';

const EMPTY_FORM = {
  department: '',
  capacity: 1,
  duration: '',
  required_skills: '',
  has_stipend: false,
  stipend_amount: '',
  period_id: '',
  description: '',
};

export default function CompanyManagerOpportunityForm({
  open,
  opportunity = null,
  onClose,
  onSaved,
}) {
  const isEditing = Boolean(opportunity?.id);
  const hasApplications = (opportunity?.applications_count ?? 0) > 0;
  const acceptedCount = opportunity?.accepted_count ?? 0;

  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setError('');
    setFieldErrors({});
    if (opportunity) {
      setForm({
        department: opportunity.department || '',
        capacity: opportunity.capacity ?? 1,
        duration: opportunity.duration || '',
        required_skills: opportunity.required_skills || '',
        has_stipend: Boolean(opportunity.has_stipend),
        stipend_amount: opportunity.stipend_amount ?? '',
        period_id: opportunity.period_id ?? '',
        description: opportunity.description || '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, opportunity]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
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

    setError('');
    setFieldErrors({});

    const localErrors = {};
    if (!form.department.trim()) {
      localErrors.department = ['Department is required.'];
    }
    const parsedCapacity = Number(form.capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 500) {
      localErrors.capacity = ['Capacity must be a whole number between 1 and 500.'];
    } else if (isEditing && parsedCapacity < acceptedCount) {
      localErrors.capacity = [`Capacity cannot be less than ${acceptedCount} already accepted application(s).`];
    }
    if (form.has_stipend && form.stipend_amount !== '') {
      const parsedStipend = Number(form.stipend_amount);
      if (!Number.isFinite(parsedStipend) || parsedStipend < 0 || parsedStipend > 9999999.99) {
        localErrors.stipend_amount = ['Stipend amount must be a number between 0 and 9,999,999.99.'];
      }
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setError('Please correct the highlighted fields.');
      return;
    }

    const payload = {
      department: form.department.trim(),
      capacity: parsedCapacity,
      duration: form.duration.trim() || null,
      required_skills: form.required_skills.trim() || null,
      has_stipend: Boolean(form.has_stipend),
      stipend_amount: form.has_stipend && form.stipend_amount !== '' ? Number(form.stipend_amount) : null,
      description: form.description.trim() || null,
    };

    if (form.period_id !== '') {
      payload.period_id = Number(form.period_id);
    } else if (!isEditing) {
      payload.period_id = null;
    }

    setSaving(true);
    try {
      const saved = isEditing
        ? await companyManagerApi.updateSlot(opportunity.id, payload)
        : await companyManagerApi.createSlot(payload);
      onSaved?.(saved, isEditing ? 'updated' : 'created');
    } catch (err) {
      const errors = err.response?.data?.errors;
      if (errors && typeof errors === 'object') {
        setFieldErrors(errors);
      }
      setError(err.response?.data?.message || 'Unable to save attachment opportunity.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="opportunity-form-title"
    >
      <div className="bg-white rounded-xl border border-border shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between gap-4">
          <div>
            <h2 id="opportunity-form-title" className="text-lg font-bold text-on-surface">
              {isEditing ? 'Edit Attachment Opportunity' : 'New Attachment Opportunity'}
            </h2>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {isEditing
                ? 'Update opportunity details. Changes are saved immediately.'
                : 'New opportunities are published with Open status.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close opportunity form"
            className="p-1.5 rounded-lg text-on-surface-variant hover:bg-slate-100 disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-900 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="slot-department" className="block text-sm font-medium text-on-surface mb-1">
                Department <span className="text-red-600">*</span>
              </label>
              <input
                id="slot-department"
                name="department"
                type="text"
                maxLength={150}
                required
                value={form.department}
                onChange={handleChange}
                placeholder="e.g. Software Engineering"
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.department?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.department[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="slot-capacity" className="block text-sm font-medium text-on-surface mb-1">
                Capacity <span className="text-red-600">*</span>
              </label>
              <input
                id="slot-capacity"
                name="capacity"
                type="number"
                min={isEditing && acceptedCount > 0 ? acceptedCount : 1}
                max={500}
                step={1}
                required
                value={form.capacity}
                onChange={handleChange}
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {isEditing && acceptedCount > 0 && (
                <p className="text-xs text-on-surface-variant mt-1">
                  Minimum {acceptedCount} (already accepted).
                </p>
              )}
              {fieldErrors.capacity?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.capacity[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="slot-duration" className="block text-sm font-medium text-on-surface mb-1">
                Duration
              </label>
              <input
                id="slot-duration"
                name="duration"
                type="text"
                maxLength={100}
                value={form.duration}
                onChange={handleChange}
                placeholder="e.g. 12 weeks"
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
              />
              {fieldErrors.duration?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.duration[0]}</p>
              )}
            </div>

            <div>
              <label htmlFor="slot-period-id" className="block text-sm font-medium text-on-surface mb-1">
                Attachment Period ID (Optional)
              </label>
              <input
                id="slot-period-id"
                name="period_id"
                type="number"
                min={1}
                step={1}
                disabled={isEditing && hasApplications}
                value={form.period_id}
                onChange={handleChange}
                placeholder="Optional numeric period ID"
                className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37] disabled:bg-slate-100 disabled:text-on-surface-variant"
              />
              {isEditing && hasApplications && (
                <p className="text-xs text-amber-700 mt-1">
                  Locked because applications already exist for this opportunity.
                </p>
              )}
              {fieldErrors.period_id?.[0] && (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.period_id[0]}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="slot-skills" className="block text-sm font-medium text-on-surface mb-1">
              Required Skills
            </label>
            <input
              id="slot-skills"
              name="required_skills"
              type="text"
              maxLength={500}
              value={form.required_skills}
              onChange={handleChange}
              placeholder="e.g. PHP, React, SQL"
              className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            />
            {fieldErrors.required_skills?.[0] && (
              <p className="text-xs text-red-600 mt-1">{fieldErrors.required_skills[0]}</p>
            )}
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-border space-y-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-on-surface cursor-pointer">
              <input
                type="checkbox"
                name="has_stipend"
                checked={form.has_stipend}
                onChange={handleChange}
                className="rounded border-border text-[#064D37] focus:ring-[#064D37]"
              />
              <span>Includes monthly stipend</span>
            </label>

            {form.has_stipend && (
              <div>
                <label htmlFor="slot-stipend-amount" className="block text-sm font-medium text-on-surface mb-1">
                  Stipend Amount (KES)
                </label>
                <input
                  id="slot-stipend-amount"
                  name="stipend_amount"
                  type="number"
                  min={0}
                  max={9999999.99}
                  step="0.01"
                  value={form.stipend_amount}
                  onChange={handleChange}
                  placeholder="e.g. 15000.00"
                  className="w-full sm:w-64 rounded-lg border border-border bg-white px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
                />
                {fieldErrors.stipend_amount?.[0] && (
                  <p className="text-xs text-red-600 mt-1">{fieldErrors.stipend_amount[0]}</p>
                )}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="slot-description" className="block text-sm font-medium text-on-surface mb-1">
              Description
            </label>
            <textarea
              id="slot-description"
              name="description"
              rows={4}
              maxLength={2000}
              value={form.description}
              onChange={handleChange}
              placeholder="Outline key responsibilities, supervision arrangements, and learning outcomes."
              className="w-full rounded-lg border border-border px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#064D37]"
            />
            {fieldErrors.description?.[0] && (
              <p className="text-xs text-red-600 mt-1">{fieldErrors.description[0]}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-lg border border-border text-sm font-medium text-on-surface hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#064D37] text-white text-sm font-semibold hover:bg-[#0a6e4f] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Opportunity'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
