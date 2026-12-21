'use client'

import { episodePath } from '@/shared/navigation'
import Link from 'next/link'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useLongPress } from '@/hooks/use-long-press'
import { useEpisodeProgress } from '@/shared/progress-map'
import { episodeOpacity, markWatched, progressKey, removeEpisodeProgress, statusFromRatio } from '@/shared/progress-storage'

const EPISODE_CELL_HEIGHT = 36
const EPISODE_GAP = 8
const EPISODE_MIN_WIDTH = 48
const SSR_EPISODE_LIMIT = 100
const subscribeHydration = () => () => {}
const getHydratedSnapshot = () => true
const getServerSnapshot = () => false

function loadPlayerChunk() {
  void import('@/components/player/EpisodePlayer').catch(() => {})
}

interface EpisodeLinkProps {
  malId: number
  number: number
  ratio: number
  latestEpisode: number
}

function EpisodeLink({ malId, number, ratio, latestEpisode }: EpisodeLinkProps) {
  const status = statusFromRatio(ratio)
  const handlers = useLongPress(() => {
    if (status === 'completed') {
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
  })
  const statusClass =
    status === 'completed'
      ? 'bg-white/10 text-white/35'
      : status === 'in_progress'
        ? 'bg-white/10 text-white/50'
        : 'bg-white/15 text-white hover:bg-white/25 active:bg-white/25'

  return (
    <Link
      href={episodePath(malId, number)}
      prefetch={false}
      draggable={false}
      className={`episode-cell select-none touch-manipulation [-webkit-touch-callout:none] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${statusClass}`}
      style={{ opacity: episodeOpacity(ratio) }}
      onPointerEnter={loadPlayerChunk}
      onFocus={loadPlayerChunk}
      onTouchStart={loadPlayerChunk}
      {...handlers}
    >
      {number}
    </Link>
  )
}

export function EpisodeList({ episodes, malId }: { episodes: number[]; malId: number }) {
  const episodeProgress = useEpisodeProgress(malId)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const [intrinsicHeight, setIntrinsicHeight] = useState<number | null>(null)
  const hydrated = useSyncExternalStore(subscribeHydration, getHydratedSnapshot, getServerSnapshot)

  useEffect(() => {
    const el = gridRef.current
    if (!el || episodes.length === 0) return
    const update = () => {
      const width = el.clientWidth - 12
      const columns = Math.max(1, Math.floor((width + EPISODE_GAP) / (EPISODE_MIN_WIDTH + EPISODE_GAP)))
      const rows = Math.ceil(episodes.length / columns)
      setIntrinsicHeight(rows * EPISODE_CELL_HEIGHT + Math.max(0, rows - 1) * EPISODE_GAP)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [episodes.length])

  if (episodes.length === 0) return <p className="text-zinc-500 text-sm">No episodes available yet.</p>

  const latestEpisode = Math.max(...episodes)
  const orderedEpisodes = episodes.toReversed()
  const renderedEpisodes = hydrated ? orderedEpisodes : orderedEpisodes.slice(0, SSR_EPISODE_LIMIT)

  return (
    <div>
      <div
        ref={gridRef}
        className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2 py-2 -mx-1.5 px-1.5 [content-visibility:auto]"
        style={intrinsicHeight === null ? undefined : { containIntrinsicSize: `auto ${intrinsicHeight}px` }}
        data-episode-grid
      >
        {renderedEpisodes.map(number => (
          <EpisodeLink
            key={number}
            malId={malId}
            number={number}
            ratio={episodeProgress[progressKey(malId, number)] ?? 0}
            latestEpisode={latestEpisode}
          />
        ))}
      </div>
    </div>
  )
}
