'use client'

import { usePathname } from 'next/navigation'
import { useCursedAnime } from '@/shared/easter-egg'

interface AnimeDetailSkeletonProps {
  cursed?: boolean
}

export function AnimeDetailSkeleton({ cursed = false }: AnimeDetailSkeletonProps) {
  const blockClass = cursed ? 'cursed-skeleton' : 'bg-white/10 animate-pulse'
  return (
    <div className={`min-h-dvh px-4 sm:px-6 py-8${cursed ? ' animate-pulse' : ''}`}>
      <div className="mx-auto max-w-6xl">
        <div className={`mb-4 h-7 w-20 rounded-full ${blockClass}`} />
        <div className="flex items-start gap-4">
          <div className={`aspect-[3/4] w-32 shrink-0 rounded-lg sm:w-40 lg:w-48 xl:w-56 ${blockClass}`} />
          <div className="flex-1 space-y-3">
            <div className={`h-8 w-2/3 rounded ${blockClass}`} />
            <div className={`h-4 w-1/3 rounded ${blockClass}`} />
            <div className={`h-4 w-1/2 rounded ${blockClass}`} />
          </div>
        </div>
        <div className={`mt-8 h-3 w-full rounded ${blockClass}`} />
        <div className={`mt-3 h-3 w-5/6 rounded ${blockClass}`} />
      </div>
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
