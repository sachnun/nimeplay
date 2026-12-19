'use client'

import { episodePath } from '@/shared/navigation'
import Link from 'next/link'
import { useLongPress } from '@/hooks/use-long-press'
import { useEpisodeProgress } from '@/shared/progress-map'
import { episodeOpacity, markWatched, progressKey, removeEpisodeProgress, statusFromRatio } from '@/shared/storage'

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
      className={`episode-cell gloss select-none touch-manipulation [-webkit-touch-callout:none] ${statusClass}`}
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

  if (episodes.length === 0) return <p className="text-zinc-500 text-sm">No episodes available yet.</p>

  const latestEpisode = Math.max(...episodes)

  return (
    <div>
      <div
        className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2 py-2 -mx-1.5 px-1.5 [content-visibility:auto] [contain-intrinsic-size:auto_200px]"
        data-episode-grid
      >
        {episodes.toReversed().map(number => (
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
