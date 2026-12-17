export default function AnimeDetailLoading() {
  return (
    <div className="min-h-dvh px-4 sm:px-6 py-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 h-7 w-20 rounded-full bg-white/10 animate-pulse" />
        <div className="flex items-start gap-4">
          <div className="aspect-[3/4] w-32 shrink-0 rounded-lg bg-white/10 animate-pulse sm:w-40 lg:w-48 xl:w-56" />
          <div className="flex-1 space-y-3">
            <div className="h-8 w-2/3 rounded bg-white/10 animate-pulse" />
            <div className="h-4 w-1/3 rounded bg-white/10 animate-pulse" />
            <div className="h-4 w-1/2 rounded bg-white/10 animate-pulse" />
          </div>
        </div>
        <div className="mt-8 h-3 w-full rounded bg-white/10 animate-pulse" />
        <div className="mt-3 h-3 w-5/6 rounded bg-white/10 animate-pulse" />
      </div>
    </div>
  )
}
