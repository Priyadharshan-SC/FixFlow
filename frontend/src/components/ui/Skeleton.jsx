export function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded bg-[var(--ff-elevated)] ${className}`}
    />
  );
}

export function SkeletonTable({ rows = 5 }) {
  return (
    <div className="border border-[var(--ff-border)] rounded-lg bg-[var(--ff-surface)] divide-y divide-[var(--ff-border)]">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-4 px-4 py-3">
          <Skeleton className="h-4 w-24 shrink-0" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-5 w-20 shrink-0" />
          <Skeleton className="h-5 w-16 shrink-0" />
          <Skeleton className="h-4 w-24 hidden sm:block shrink-0" />
        </div>
      ))}
    </div>
  );
}
