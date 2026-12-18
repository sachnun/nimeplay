export function AnimeGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="anime-grid">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={`skeleton-${index}`}
          className="aspect-[3/4] w-full max-w-[200px] animate-pulse rounded-t-lg bg-white/10"
        />
      ))}
    </div>
  )
}
