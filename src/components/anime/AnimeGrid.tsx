'use client'

import { animePath, episodePath } from '@/shared/navigation'
import { usePathname } from 'next/navigation'
import { useInfiniteQuery } from '@tanstack/react-query'
import { fetchAnimePage } from '@/actions/catalog'
import { useSeededProgress } from '@/shared/progress-map'
import { hasNewEpisode, resumeTarget } from '@/shared/progress-resume'
import type { AnimeCard, AnimeStatus, PageData } from '@/shared/types/player'
import { useCatalogScrollRestore } from '@/hooks/use-catalog-scroll-restore'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll'
import { AnimeGridSkeleton } from '@/components/anime/AnimeGridSkeleton'
import { AnimePosterCard } from '@/components/anime/AnimePosterCard'
import { EmptyState } from '@/components/ui/EmptyState'

interface AnimeGridProps {
  pageType: AnimeStatus
  initialData?: PageData<AnimeCard>
  showDay?: boolean
  nextPageType?: AnimeStatus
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
  nextShowDay = false,
}: AnimeGridProps) {
  const { progress: progressMap } = useSeededProgress()
  const pathname = usePathname()

  const primary = useInfiniteQuery({
    queryKey: ['anime', pageType],
    queryFn: ({ pageParam }) => fetchAnimePage(pageType, pageParam),
    initialPageParam: 1,
    initialData: initialData ? { pages: [initialData], pageParams: [1] } : undefined,
    getNextPageParam: nextPageParam,
  })

  const primaryEnd = primary.isSuccess && !primary.hasNextPage

  const next = useInfiniteQuery({
    queryKey: ['anime', nextPageType],
    queryFn: ({ pageParam }) => fetchAnimePage(nextPageType ?? pageType, pageParam),
    initialPageParam: 1,
    enabled: Boolean(nextPageType) && primaryEnd,
    getNextPageParam: nextPageParam,
  })

  const primaryAnime = primary.data?.pages.flatMap(page => page.anime) ?? []
  const nextAnime = primaryEnd ? (next.data?.pages.flatMap(page => page.anime) ?? []) : []
  const hasAnyCard = primaryAnime.length > 0 || nextAnime.length > 0
  const loading = primary.isFetching || next.isFetching
  const hasError = primary.isError || next.isError
  const showPlane = hasError && !hasAnyCard
  const showSkeleton = !hasAnyCard && loading

  const loadMore = () => {
    if (primary.hasNextPage) {
      void primary.fetchNextPage({ cancelRefetch: false })
      return
    }
    if (nextPageType && next.hasNextPage) void next.fetchNextPage({ cancelRefetch: false })
  }

  const canLoadNext = Boolean(nextPageType) && primaryEnd && Boolean(next.hasNextPage)
  const hasMore = Boolean(primary.hasNextPage) || canLoadNext
  const canLoadMore = !loading && !hasError && hasMore

  const sentinelRef = useInfiniteScroll(loadMore, canLoadMore)

  const displayCards = [
    ...primaryAnime.map(anime => ({ anime, isFromNext: false })),
    ...nextAnime.map(anime => ({ anime, isFromNext: true })),
  ].map(({ anime, isFromNext }, index) => {
    const progress = progressMap.get(anime.malId)
    const latest = Number(anime.episode.match(/\d+/)?.[0])
    const resume = progress
      ? resumeTarget(progress, {
          status: anime.status,
          latestEpisode: Number.isFinite(latest) ? latest : undefined,
        })
      : null
    const resumeTo = resume ? episodePath(anime.malId, resume.episodeNumber) : undefined
    const showDate = anime.day && (isFromNext ? nextShowDay : showDay)
    const num = anime.episode.match(/\d+/)?.[0]
    return {
      key: `${anime.malId}-${index}`,
      anime,
      badge: num ? `${num} Eps` : '',
      newEpisode: hasNewEpisode(progress, latest),
      to: animePath(anime.malId),
      resumeTo,
      subtitle: resume
        ? resume.label
        : showDate
          ? anime.date
            ? `${anime.day} · ${anime.date}`
            : anime.day
          : anime.date,
      progressPct: resume ? resume.progressPct : undefined,
    }
  })

  const { containerRef, onCardClickCapture } = useCatalogScrollRestore({
    pathname,
    cardCount: displayCards.length,
    hasMore,
    fetching: loading,
    failed: hasError,
    active: primary.data !== undefined,
    loadMore,
  })

  return (
    <div ref={containerRef} onClickCapture={onCardClickCapture}>
      {showSkeleton ? (
        <AnimeGridSkeleton />
      ) : (
        <div className="anime-grid">
          {displayCards.map((card, index) => (
            <AnimePosterCard
              key={card.key}
              malId={card.anime.malId}
              to={card.to}
              thumbnail={card.anime.thumbnail}
              title={card.anime.title}
              badge={card.badge}
              newEpisode={card.newEpisode}
              subtitle={card.subtitle}
              resumeTo={card.resumeTo}
              progressPct={card.progressPct}
              priority={index === 0}
            />
          ))}
        </div>
      )}
      {showPlane ? <EmptyState /> : null}
      <div ref={sentinelRef} className="py-4">
        {hasError && !showPlane ? (
          <button type="button" className="retry-link" onClick={loadMore}>
            Gagal memuat anime. Coba lagi
          </button>
        ) : null}
      </div>
    </div>
  )
}
