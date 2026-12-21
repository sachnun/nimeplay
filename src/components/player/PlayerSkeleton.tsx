'use client'

import { ChevronLeft } from 'lucide-react'

interface PlayerHeaderSkeletonProps {
  title?: string | null
  malId?: number | null
  showBack?: boolean
  onBack?: () => void
}

export function PlayerHeaderSkeleton({ title = null, malId = null, showBack = false, onBack }: PlayerHeaderSkeletonProps) {
  return (
    <div className="absolute top-0 left-0 right-0 z-20 px-4 md:px-8 pt-4 pb-12 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
      <div className="flex items-center gap-3 min-w-0">
        {showBack ? (
          <button
            type="button"
            className="gloss w-9 h-9 player-btn shrink-0 rounded-full bg-white/15 hover:bg-white/25"
            aria-label="Back"
            onClick={onBack}
          >
            <ChevronLeft className="w-5 h-5 text-white" />
          </button>
        ) : (
          <div className="w-9 h-9 shrink-0 rounded-full bg-white/15 animate-pulse" />
        )}
        {title ? (
          <h1 className="min-w-0 flex-1 text-sm md:text-base font-semibold tracking-[-0.006em] text-white/90 truncate">
            {title}
          </h1>
        ) : (
          <div className="h-4 w-48 max-w-[60vw] rounded bg-white/10 animate-pulse" />
        )}
        {malId != null ? <div className="flex-1" /> : null}
      </div>
    </div>
  )
}

export function PlayerControlsSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`${className} bg-gradient-to-t from-black/90 via-black/50 to-transparent`}>
      <div className="px-4 md:px-8 pb-4 [@media_(hover:none)_and_(pointer:coarse)]:pb-[max(1rem,env(safe-area-inset-bottom))] pt-20">
        <div className="flex h-7 items-center">
          <div className="h-1 w-full rounded-full bg-white/15" />
        </div>
        <div className="flex items-center gap-1 md:gap-2">
          <div className="w-9 h-9 skeleton" />
          <div className="w-8 h-8 skeleton" />
          <div className="w-8 h-8 skeleton" />
          <div className="h-3 w-24 rounded bg-white/10 animate-pulse" />
          <div className="flex-1" />
          <div className="hidden md:block h-7 w-14 rounded-lg bg-white/10 animate-pulse" />
          <div className="h-7 w-8 md:w-10 rounded bg-white/10 animate-pulse" />
          <div className="w-9 h-9 skeleton" />
          <div className="w-9 h-9 skeleton" />
        </div>
      </div>
    </div>
  )
}

export function PlayerFallback() {
  return (
    <div className="fixed inset-0 z-50 bg-black" role="status" aria-busy="true">
      <span className="sr-only">Memuat pemutar</span>
      <PlayerHeaderSkeleton />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-white/10 animate-pulse" />
      </div>
      <PlayerControlsSkeleton className="absolute bottom-0 left-0 right-0 z-20" />
    </div>
  )
}
