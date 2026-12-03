'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { fetchGenrePage } from '#lib/api'
import { syncProgressMap, useProgressMap } from '#lib/progress-map'
import type { GenreAnimeCard, PageData } from '#lib/types'
import { AnimePosterCard } from './AnimePosterCard'
import { EmptyState } from './EmptyState'

function nextPageParam(last: PageData<GenreAnimeCard>, all: PageData<GenreAnimeCard>[]) {
  return all.length < last.totalPages ? all.length + 1 : undefined
}

export function GenreGrid({ genreSlug, initialData }: { genreSlug: string; initialData?: PageData<GenreAnimeCard> }) {
  const progressMap = useProgressMap()
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const query = useInfiniteQuery({
    queryKey: ['genre', genreSlug],
    queryFn: ({ pageParam }) => fetchGenrePage(genreSlug, pageParam),
    initialPageParam: 1,
    initialData: initialData ? { pages: [initialData], pageParams: [1] } : undefined,
    getNextPageParam: nextPageParam,
  })

  const isEnd = !query.hasNextPage
  const isEndRef = useRef(isEnd)
  const cards = query.data?.pages.flatMap(page => page.anime) ?? []
  const showPlane = query.isError && cards.length === 0

  const loadMoreRef = useRef<() => void>(() => {})

  useEffect(() => {
    isEndRef.current = isEnd
    loadMoreRef.current = () => {
      if (query.isFetching || isEndRef.current) return
      void query.fetchNextPage()
    }
  }, [isEnd, query])

  useEffect(() => {
    void syncProgressMap()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void syncProgressMap()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) loadMoreRef.current()
      },
      { rootMargin: '400% 0px' },
    )
    if (sentinelRef.current) observer.observe(sentinelRef.current)
    if (cards.length === 0) loadMoreRef.current()
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const animeCards = cards.map(anime => {
    const progress = progressMap.get(anime.malId)
    const latest = Number(anime.episodes?.match(/\d+/)?.[0])
    return {
      anime,
      to: `/anime/${anime.malId}`,
      badge: anime.episodes && /\d/.test(anime.episodes) ? anime.episodes : '',
      newEpisode: progress?.latestEpisode !== undefined && Number.isFinite(latest) && latest > progress.latestEpisode,
      resumeTo: progress ? `/anime/${anime.malId}/${progress.episodeNumber}` : undefined,
      subtitle: progress ? `Lanjutkan EP ${progress.episodeNumber}` : anime.date,
      progressPct: progress && progress.duration > 0 ? (progress.currentTime / progress.duration) * 100 : undefined,
    }
  })

  return (
    <div>
      <div className="anime-grid">
        {animeCards.map((card, index) => (
          <AnimePosterCard
            key={`${card.anime.malId}-${index}`}
            to={card.to}
            thumbnail={card.anime.thumbnail}
            title={card.anime.title}
            badge={card.badge}
            newEpisode={card.newEpisode}
            subtitle={card.subtitle}
            resumeTo={card.resumeTo}
            progressPct={card.progressPct}
            priority={index < 10}
          />
        ))}
      </div>
      {showPlane ? <EmptyState /> : null}
      <div ref={sentinelRef} className="py-4">
        {query.isError && !showPlane ? (
          <button type="button" className="retry-link" onClick={() => loadMoreRef.current()}>
            Gagal memuat anime. Coba lagi
          </button>
        ) : null}
      </div>
    </div>
  )
}
