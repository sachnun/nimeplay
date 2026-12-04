'use client'

import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useEpisodeProgress } from '#lib/progress-map'
import { episodeOpacity, progressKey, statusFromRatio, type WatchProgressStatus } from '#lib/storage'

interface EpisodeDrawerProps {
  malId: number
  episodes: number[]
  currentEpisodeNumber: number
  onclose: () => void
  onnavigate: (episodeNumber: number) => void
}

export function EpisodeDrawer({ malId, episodes, currentEpisodeNumber, onclose, onnavigate }: EpisodeDrawerProps) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const episodeProgress = useEpisodeProgress(malId)

  function ratio(number: number): number {
    return episodeProgress[progressKey(malId, number)] ?? 0
  }

  function status(number: number): WatchProgressStatus {
    return statusFromRatio(ratio(number))
  }

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const active = listRef.current?.querySelector<HTMLElement>('[data-current="true"]')
      active?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return (
    <>
      <div
        className="absolute inset-0 z-[25] cursor-pointer"
        role="button"
        tabIndex={-1}
        aria-label="Close"
        onClick={onclose}
        onKeyDown={event => {
          if (event.key === 'Enter') onclose()
        }}
      />
      <div className="absolute top-0 right-0 bottom-0 z-30 w-64 md:w-72 backdrop-blur-2xl bg-black/50 border-l border-white/10 flex flex-col">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <h2 className="text-sm font-semibold tracking-[-0.006em] text-white">Episodes</h2>
          <button
            type="button"
            aria-label="Tutup"
            className="gloss w-7 h-7 flex items-center justify-center rounded-full hover:bg-white/10 text-white/60 hover:text-white transition-colors cursor-pointer"
            onClick={onclose}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div ref={listRef} className="flex-1 overflow-y-auto p-3 scrollbar-thin">
          <div className="grid grid-cols-4 md:grid-cols-5 gap-2">
            {episodes.toReversed().map(number => {
              const current = number === currentEpisodeNumber
              const episodeStatus = status(number)
              return (
                <button
                  key={number}
                  type="button"
                  data-current={current ? 'true' : undefined}
                  className={`gloss relative flex items-center justify-center text-sm font-medium tabular-nums py-2.5 rounded-lg transition-all cursor-pointer ${
                    current
                      ? 'bg-white/25 text-white font-semibold'
                      : episodeStatus === 'completed'
                        ? 'bg-white/5 text-zinc-600'
                        : episodeStatus === 'in_progress'
                          ? 'bg-white/5 text-zinc-400'
                          : 'bg-white/5 text-zinc-300 hover:bg-white/15'
                  }`}
                  style={{ opacity: current ? 1 : episodeOpacity(ratio(number)) }}
                  onClick={() => !current && onnavigate(number)}
                >
                  {number}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}
