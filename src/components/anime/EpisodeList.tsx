'use client'

import { episodePath } from '@/shared/navigation'
import Link from 'next/link'
import { useEpisodeProgress } from '@/shared/progress-map'
import { episodeOpacity, progressKey, statusFromRatio } from '@/shared/storage'

function loadPlayerChunk() {
  void import('@/components/player/EpisodePlayer').catch(() => {})
}

export function EpisodeList({ episodes, malId }: { episodes: number[]; malId: number }) {
  const episodeProgress = useEpisodeProgress(malId)
  const reversed = episodes.toReversed()

  function ratio(number: number): number {
    return episodeProgress[progressKey(malId, number)] ?? 0
  }

  function episodeClass(number: number): string {
    const status = statusFromRatio(ratio(number))
    if (status === 'completed') return 'bg-white/10 text-white/35'
    if (status === 'in_progress') return 'bg-white/10 text-white/50'
    return 'bg-white/15 text-white hover:bg-white/25 active:bg-white/25'
  }

  if (episodes.length === 0) return <p className="text-zinc-500 text-sm">No episodes available yet.</p>

  return (
    <div>
      <div
        className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2 py-2 [content-visibility:auto] [contain-intrinsic-size:auto_200px]"
        data-episode-grid
      >
        {reversed.map(number => (
          <Link
            key={number}
            href={episodePath(malId, number)}
            prefetch={false}
            draggable={false}
            className={`episode-cell gloss ${episodeClass(number)}`}
            style={{ opacity: episodeOpacity(ratio(number)) }}
            onPointerEnter={loadPlayerChunk}
            onFocus={loadPlayerChunk}
            onTouchStart={loadPlayerChunk}
          >
            {number}
          </Link>
        ))}
      </div>
    </div>
  )
}
