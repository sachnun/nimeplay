'use client'

import { usePathname } from 'next/navigation'
import { useCursedAnime } from '@/shared/easter-egg'

const EPISODE_PLACEHOLDER_COUNT = 12

interface AnimeDetailSkeletonProps {
  cursed?: boolean
}

function EpisodeGridSkeleton({ blockClass }: { blockClass: string }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2 py-2 -mx-1.5 px-1.5">
      {Array.from({ length: EPISODE_PLACEHOLDER_COUNT }, (_, index) => (
        <div key={index} className={`h-9 rounded ${blockClass}`} />
      ))}
    </div>
  )
}

export function AnimeDetailSkeleton({ cursed = false }: AnimeDetailSkeletonProps) {
  const blockClass = cursed ? 'cursed-skeleton' : 'bg-white/10 animate-pulse'
  return (
    <div className={`min-h-dvh${cursed ? ' animate-pulse' : ''}`}>
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="mb-4">
          <div className={`h-7 w-20 rounded-full ${blockClass}`} />
        </div>
        <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] md:gap-8 xl:gap-10">
          <div className="flex min-w-0 items-start gap-4 md:col-start-1 md:row-start-1">
            <div className={`aspect-[3/4] w-32 shrink-0 rounded-lg sm:w-40 lg:w-48 xl:w-56 ${blockClass}`} />
            <div className="min-w-0 flex-1">
              <div className="detail-title">
                <div className={`h-[1.25em] w-2/3 rounded ${blockClass}`} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <div className={`h-5 w-12 rounded-full ${blockClass}`} />
                <div className={`h-5 w-16 rounded-full ${blockClass}`} />
                <div className={`h-5 w-14 rounded-full ${blockClass}`} />
              </div>
              <div className="mt-2 flex items-center gap-1.5 md:hidden">
                <div className={`h-4 w-24 rounded ${blockClass}`} />
              </div>
              <div className="hidden md:block md:mt-5">
                <div className="flex flex-wrap gap-x-8 gap-y-3">
                  <div className="flex flex-col">
                    <div className={`h-5 w-14 rounded ${blockClass}`} />
                    <div className={`h-5 w-28 rounded ${blockClass}`} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="md:hidden">
            <div className={`mb-2 h-4 w-16 rounded ${blockClass}`} />
            <EpisodeGridSkeleton blockClass={blockClass} />
          </div>

          <div className="hidden md:block md:col-start-2 md:row-start-1">
            <div className={`mb-3 h-4 w-16 rounded ${blockClass}`} />
            <EpisodeGridSkeleton blockClass={blockClass} />
          </div>

          <div className="min-w-0 md:col-span-2 md:row-start-2">
            <div className="mb-3 flex items-center gap-3">
              <div className={`h-4 w-16 rounded ${blockClass}`} />
            </div>
            <div className="flex flex-col gap-2">
              <div className={`h-3.5 w-full rounded ${blockClass}`} />
              <div className={`h-3.5 w-full rounded ${blockClass}`} />
              <div className={`h-3.5 w-11/12 rounded ${blockClass}`} />
              <div className={`h-3.5 w-3/4 rounded ${blockClass}`} />
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export function AnimeDetailLoading() {
  const pathname = usePathname()
  const match = /^\/anime\/(\d+)\/?$/.exec(pathname)
  const malId = match ? Number(match[1]) : 0
  const cursed = useCursedAnime(malId)
  return <AnimeDetailSkeleton cursed={malId > 0 && cursed} />
}
