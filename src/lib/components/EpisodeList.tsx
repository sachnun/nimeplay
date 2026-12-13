'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { plainClick, useFocusTarget } from '#lib/focus-target'
import { useEpisodeProgress } from '#lib/progress-map'
import { episodeOpacity, progressKey, statusFromRatio } from '#lib/storage'

function loadPlayerChunk() {
  void import('#lib/components/EpisodePlayer').catch(() => {})
}

export function EpisodeList({
  episodes,
  malId,
  layout = 'default',
}: {
  episodes: number[]
  malId: number
  layout?: 'mobile' | 'desktop' | 'default'
}) {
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
        className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2 p-2 [content-visibility:auto] [contain-intrinsic-size:auto_200px]"
        data-episode-grid
      >
        {reversed.map(number => (
          <EpisodeCell
            key={number}
            malId={malId}
            number={number}
            layout={layout}
            className={`episode-cell gloss ${episodeClass(number)}`}
            opacity={episodeOpacity(ratio(number))}
          />
        ))}
      </div>
    </div>
  )
}

interface EpisodeCellProps {
  malId: number
  number: number
  layout: 'mobile' | 'desktop' | 'default'
  className: string
  opacity: number
}

function EpisodeCell({ malId, number, layout, className, opacity }: EpisodeCellProps) {
  const router = useRouter()
  const href = `/anime/${malId}/${number}`
  const open = () => {
    loadPlayerChunk()
    router.push(href)
  }
  const focusKey = `episode-${layout}-${malId}-${number}`
  const { ref } = useFocusTarget({ focusKey, onEnterPress: open })

  return (
    <Link
      ref={ref}
      href={href}
      prefetch={false}
      data-focus-key={focusKey}
      className={className}
      style={{ opacity }}
      onPointerEnter={loadPlayerChunk}
      onTouchStart={loadPlayerChunk}
      onClick={event => {
        if (!plainClick(event)) return
        event.preventDefault()
        open()
      }}
    >
      {number}
    </Link>
  )
}
