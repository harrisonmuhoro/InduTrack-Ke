const STYLES = {
  // Opportunity statuses
  open: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  closed: 'bg-slate-100 text-slate-700 border-slate-300',

  // Application statuses
  draft: 'bg-slate-100 text-slate-600 border-slate-200',
  submitted: 'bg-blue-50 text-blue-800 border-blue-200',
  shortlisted: 'bg-amber-50 text-amber-800 border-amber-200',
  accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  rejected: 'bg-red-50 text-red-800 border-red-200',

  // Placement statuses
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  completed: 'bg-sky-50 text-sky-800 border-sky-200',
  flagged: 'bg-red-50 text-red-800 border-red-200',
};

export default function StatusBadge({ status }) {
  const key = String(status || '').toLowerCase();
  const label = key ? key.charAt(0).toUpperCase() + key.slice(1) : 'Unknown';
  const style = STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}>
      {label}
    </span>
  );
}
