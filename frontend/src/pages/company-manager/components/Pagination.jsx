import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pagination({ meta, onPageChange, disabled = false }) {
  if (!meta || !meta.last_page || meta.last_page <= 1) {
    return null;
  }

  const currentPage = meta.current_page || 1;
  const lastPage = meta.last_page || 1;
  const from = meta.from ?? 0;
  const to = meta.to ?? 0;
  const total = meta.total ?? 0;

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-border text-sm text-on-surface-variant"
    >
      <p>
        Showing <span className="font-medium text-on-surface">{from}</span>–
        <span className="font-medium text-on-surface">{to}</span> of{' '}
        <span className="font-medium text-on-surface">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={disabled || currentPage <= 1}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-on-surface hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>
        <span className="px-2 text-xs font-medium">
          Page {currentPage} of {lastPage}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={disabled || currentPage >= lastPage}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border text-on-surface hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
}
