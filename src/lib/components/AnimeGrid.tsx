'use client'

import { useInfiniteQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { fetchAnimePage, type AnimeStatus } from '#lib/api'
import { syncProgressMap, useProgressMap } from '#lib/progress-map'
import type { AnimeCard, PageData } from '#lib/types'
import { AnimePosterCard } from './AnimePosterCard'
import { EmptyState } from './EmptyState'

interface AnimeGridProps {
  pageType: AnimeStatus
  initialData: PageData<AnimeCard>
  showDay?: boolean
  nextPageType?: AnimeStatus
  nextInitialData?: PageData<AnimeCard>
  nextShowDay?: boolean
}

function nextPageParam(last: PageData<AnimeCard>, all: PageData<AnimeCard>[]) {
  return all.length < last.totalPages ? all.length + 1 : undefined
}

export function AnimeGrid({
  pageType,
  initialData,
  showDay = true,
  nextPageType,
  nextInitialData,
  nextShowDay = false,
}: AnimeGridProps) {
  const progressMap = useProgressMap()
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const primary = useInfiniteQuery({
    queryKey: ['anime', pageType],
    queryFn: ({ pageParam }) => fetchAnimePage(pageType, pageParam),
    initialPageParam: 1,
    initialData: { pages: [initialData], pageParams: [1] },
    getNextPageParam: nextPageParam,
  })

  const next = useInfiniteQuery({
    queryKey: ['anime', nextPageType],
    queryFn: ({ pageParam }) => fetchAnimePage(nextPageType ?? pageType, pageParam),
    initialPageParam: 1,
    initialData: nextInitialData ? { pages: [nextInitialData], pageParams: [1] } : undefined,
    enabled: Boolean(nextPageType),
    getNextPageParam: nextPageParam,
  })

  const primaryEnd = !primary.hasNextPage
  const nextEnd = !nextPageType || !next.hasNextPage
  const isEnd = primaryEnd && nextEnd
  const isEndRef = useRef(isEnd)

  const primaryAnime = primary.data?.pages.flatMap(page => page.anime) ?? []
  const nextAnime = primaryEnd ? (next.data?.pages.flatMap(page => page.anime) ?? []) : []
  const hasAnyCard = primaryAnime.length > 0 || nextAnime.length > 0
  const loading = primary.isFetching || next.isFetching
  const hasError = primary.isError || next.isError
  const showPlane = hasError && !hasAnyCard

  const loadMoreRef = useRef<() => void>(() => {})

  useEffect(() => {
    isEndRef.current = isEnd
    loadMoreRef.current = () => {
      if (loading || isEnd) return
      if (primary.hasNextPage) void primary.fetchNextPage()
      else if (nextPageType && next.hasNextPage) void next.fetchNextPage()
    }
  }, [isEnd, loading, primary, next, nextPageType])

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
    return () => observer.disconnect()
  }, [])

  const displayCards = [
    ...primaryAnime.map(anime => ({ anime, isFromNext: false })),
    ...nextAnime.map(anime => ({ anime, isFromNext: true })),
  ].map(({ anime, isFromNext }, index) => {
    const progress = progressMap.get(anime.malId)
    const resumeTo = progress ? `/anime/${anime.malId}/${progress.episodeNumber}` : undefined
    const showDate = anime.day && (isFromNext ? nextShowDay : showDay)
    const latest = Number(anime.episode.match(/\d+/)?.[0])
    const num = anime.episode.match(/\d+/)?.[0]
    return {
      key: `${anime.malId}-${index}`,
      anime,
      badge: num ? `${num} Eps` : '',
      newEpisode: progress?.latestEpisode !== undefined && Number.isFinite(latest) && latest > progress.latestEpisode,
      to: `/anime/${anime.malId}`,
      resumeTo,
      subtitle: progress
        ? `Lanjutkan EP ${progress.episodeNumber}`
        : showDate
          ? anime.date
            ? `${anime.day} · ${anime.date}`
            : anime.day
          : anime.date,
      progressPct: progress && progress.duration > 0 ? (progress.currentTime / progress.duration) * 100 : undefined,
    }
  })

  return (
    <div>
      <div className="anime-grid">
        {displayCards.map((card, index) => (
          <AnimePosterCard
            key={card.key}
            to={card.to}
            thumbnail={card.anime.thumbnail}
            title={card.anime.title}
            badge={card.badge}
            newEpisode={card.newEpisode}
            subtitle={card.subtitle}
            resumeTo={card.resumeTo}
            progressPct={card.progressPct}
            priority={index < 6}
          />
        ))}
      </div>
      {showPlane ? <EmptyState /> : null}
      <div ref={sentinelRef} className="py-4">
        {hasError && !showPlane ? (
          <button type="button" className="retry-link" onClick={() => loadMoreRef.current()}>
            Gagal memuat anime. Coba lagi
          </button>
        ) : null}
      </div>
    </div>
  )
}
