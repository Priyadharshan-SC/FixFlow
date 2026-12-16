import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button.jsx';

export function Pagination({
  pagination,
  onPageChange,
  onLimitChange,
  pageSizeOptions = [10, 20, 50],
  itemLabel = 'items',
}) {
  if (!pagination || pagination.totalItems === 0) {
    return null;
  }

  const { page, limit, totalItems, totalPages, hasNextPage, hasPreviousPage } = pagination;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-[var(--ff-text-secondary)]">
      <div>
        Showing page <span className="font-medium text-[var(--ff-text)]">{page}</span> of{' '}
        <span className="font-medium text-[var(--ff-text)]">{totalPages}</span> ({totalItems}{' '}
        {itemLabel})
      </div>

      <div className="flex items-center gap-2">
        {onLimitChange && (
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--ff-text-muted)]">Rows:</span>
            <select
              aria-label="Items per page"
              value={limit}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="h-7 px-2 rounded border border-[var(--ff-border)] bg-[var(--ff-surface)] text-[var(--ff-text)] text-xs cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="xs"
            disabled={!hasPreviousPage || page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Prev
          </Button>
          <Button
            variant="secondary"
            size="xs"
            disabled={!hasNextPage || page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
