'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { fetchEpisodeInfo } from '#lib/api'
import { useEpisodeProgress } from '#lib/progress-map'
import { episodeOpacity, progressKey, statusFromRatio } from '#lib/storage'

export function EpisodeList({ episodes, malId }: { episodes: number[]; malId: number }) {
  const episodeProgress = useEpisodeProgress(malId)
  const prefetchedRef = useRef(new Set<number>())
  const [intentEpisode, setIntentEpisode] = useState<number | null>(null)
  const reversed = episodes.toReversed()

  function prefetchEpisode(number: number) {
    if (prefetchedRef.current.has(number)) return
    prefetchedRef.current.add(number)
    void fetchEpisodeInfo(malId, number).catch(() => {
      prefetchedRef.current.delete(number)
    })
  }

  function showIntent(number: number) {
    setIntentEpisode(number)
    prefetchEpisode(number)
  }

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
        className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2 [content-visibility:auto] [contain-intrinsic-size:auto_200px]"
        data-episode-grid
      >
        {reversed.map(number => (
          <Link
            key={number}
            href={`/anime/${malId}/${number}`}
            prefetch={intentEpisode === number ? true : 'auto'}
            className={`episode-cell ${episodeClass(number)}`}
            style={{ opacity: episodeOpacity(ratio(number)) }}
            onMouseEnter={() => showIntent(number)}
            onFocus={() => showIntent(number)}
            onTouchStart={() => showIntent(number)}
          >
            {number}
          </Link>
        ))}
      </div>
    </div>
  )
}
