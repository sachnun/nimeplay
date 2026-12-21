'use client'

import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useLongPress } from '@/hooks/use-long-press'
import { useEpisodeProgress } from '@/shared/progress-map'
import { markWatched, progressKey, removeEpisodeProgress, statusFromRatio } from '@/shared/progress-storage'

interface EpisodeDrawerProps {
  malId: number
  episodes: number[]
  currentEpisodeNumber: number
  onClose: () => void
  onNavigate: (episodeNumber: number) => void
}

interface EpisodeButtonProps {
  malId: number
  number: number
  current: boolean
  ratio: number
  latestEpisode: number
  onNavigate: (episodeNumber: number) => void
}

function EpisodeButton({ malId, number, current, ratio, latestEpisode, onNavigate }: EpisodeButtonProps) {
  const completed = statusFromRatio(ratio) === 'completed'
  const handlers = useLongPress(
    () => {
      if (completed) {
        void removeEpisodeProgress(malId, number).catch(() => {})
        return
      }
      void markWatched(progressKey(malId, number), {
        currentTime: 1,
        duration: 1,
        malId,
        episodeNumber: number,
        latestEpisode,
      }).catch(() => {})
    },
    () => {
      if (!current) onNavigate(number)
    },
  )
  const stateClass = current
    ? 'bg-white/25 text-white font-semibold'
    : completed
      ? 'bg-white/5 text-white/30 hover:bg-white/10'
      : 'bg-white/5 text-zinc-300 hover:bg-white/15'

  return (
    <button
      type="button"
      data-current={current ? 'true' : undefined}
      className={`relative flex items-center justify-center text-sm font-medium tabular-nums py-2.5 rounded-lg transition-colors cursor-pointer select-none touch-manipulation [-webkit-touch-callout:none] [content-visibility:auto] [contain-intrinsic-size:auto_40px] ${stateClass}`}
      {...handlers}
    >
      {number}
    </button>
  )
}

export function EpisodeDrawer({ malId, episodes, currentEpisodeNumber, onClose, onNavigate }: EpisodeDrawerProps) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const episodeProgress = useEpisodeProgress(malId)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = listRef.current?.querySelector<HTMLElement>('[data-current="true"]')
      active?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  const latestEpisode = episodes.length > 0 ? Math.max(...episodes) : 0

  return (
    <>
      <div
        className="absolute inset-0 z-[25] cursor-pointer"
        role="button"
        tabIndex={-1}
        aria-label="Close"
        onClick={onClose}
        onKeyDown={event => {
          if (event.key === 'Enter') onClose()
        }}
      />
      <div className="absolute top-0 right-0 bottom-0 z-30 w-64 md:w-72 bg-zinc-950/90 border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h2 className="text-sm font-semibold tracking-[-0.006em] text-white">Episodes</h2>
          <button
            type="button"
            aria-label="Close"
            className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer"
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div ref={listRef} className="flex-1 overflow-y-auto p-3 scrollbar-thin">
          <div className="grid grid-cols-4 md:grid-cols-5 gap-2">
            {episodes.toReversed().map(number => (
              <EpisodeButton
                key={number}
                malId={malId}
                number={number}
                current={number === currentEpisodeNumber}
                ratio={episodeProgress[progressKey(malId, number)] ?? 0}
                latestEpisode={latestEpisode}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
