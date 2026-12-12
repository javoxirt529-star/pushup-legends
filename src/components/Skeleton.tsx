interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function SkeletonLine({ width }: { width?: 'w-60' | 'w-40' }) {
  return <div className={`skeleton skeleton-line ${width ?? ''}`} aria-hidden="true" />;
}

export function SkeletonCard() {
  return <div className="skeleton skeleton-card" aria-hidden="true" />;
}

export function SkeletonStatGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-4 mb-18">
      {Array.from({ length: count }).map((_, i) => (
        <div className="card stat" key={i}>
          <SkeletonLine width="w-40" />
          <div style={{ height: 6 }} />
          <div className="skeleton" style={{ height: 28, width: '70%', borderRadius: 6 }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonBossGrid({ count = 8 }: { count?: number }) {
  return (
    <div className="grid grid-auto">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}
