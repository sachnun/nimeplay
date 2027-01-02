'use client'

import { animePath } from '@/shared/navigation'
import { usePathname, useRouter } from 'next/navigation'
import { useInfiniteQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { useEffect, useMemo } from 'react'
import { fetchRecommendations } from '@/actions/catalog'
import { useSeededProgress } from '@/shared/progress-map'
import {
  RECOMMENDATION_HISTORY_LIMIT,
  recommendationHistorySignature,
  type RecommendationHistoryItem,
} from '@/shared/recommendations'
import type { GenreAnimeCard, PageData } from '@/shared/types/player'
import { useCatalogScrollRestore } from '@/hooks/use-catalog-scroll-restore'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll'
import { AnimeGridSkeleton } from '@/components/anime/AnimeGridSkeleton'
import { AnimePosterCard } from '@/components/anime/AnimePosterCard'
import { EmptyState } from '@/components/ui/EmptyState'

function nextPageParam(last: PageData<GenreAnimeCard>, all: PageData<GenreAnimeCard>[]) {
  return all.length < last.totalPages ? all.length + 1 : undefined
}

export function ForYouGrid() {
  const router = useRouter()
  const pathname = usePathname()
  const { progress: progressMap, ready } = useSeededProgress()

  const history = useMemo<RecommendationHistoryItem[]>(
    () =>
      Array.from(progressMap.values())
        .toSorted((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, RECOMMENDATION_HISTORY_LIMIT)
        .map(({ malId, episodeNumber, currentTime, duration, updatedAt }) => ({
          malId,
          episodeNumber,
          currentTime,
          duration,
          updatedAt,
        })),
    [progressMap],
  )

  const signature = useMemo(() => recommendationHistorySignature(history), [history])

  const query = useInfiniteQuery({
    queryKey: ['recommendations', signature],
    queryFn: ({ pageParam }) => fetchRecommendations(history, pageParam),
    initialPageParam: 1,
    enabled: ready && history.length > 0,
    getNextPageParam: nextPageParam,
  })

  useEffect(() => {
    if (ready && history.length === 0) router.replace('/')
  }, [history.length, ready, router])

  const cards = query.data?.pages.flatMap(page => page.anime) ?? []
  const loadMore = () => void query.fetchNextPage({ cancelRefetch: false })
  const canLoadMore = Boolean(query.hasNextPage) && !query.isFetching && !query.isError
  const sentinelRef = useInfiniteScroll(loadMore, canLoadMore)
  const { containerRef, onCardClickCapture } = useCatalogScrollRestore({
    pathname,
    cardCount: cards.length,
    hasMore: Boolean(query.hasNextPage),
    fetching: query.isFetching,
    failed: query.isError,
    active: ready && history.length > 0 && query.data !== undefined,
    loadMore,
  })

  if (!ready || history.length === 0 || query.isPending) return <AnimeGridSkeleton />

  if (query.isError && cards.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <p className="text-sm text-zinc-400">Gagal memuat rekomendasi.</p>
        <button type="button" className="retry-link" onClick={() => void query.refetch()}>
          Coba lagi
        </button>
      </div>
    )
  }

  if (cards.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <EmptyState compact />
        <p className="text-sm text-zinc-400">Belum ada rekomendasi yang cocok.</p>
        <Link
          href="/"
          prefetch={false}
          className="chip gloss bg-zinc-800 text-zinc-300 hover:bg-zinc-700 hover:text-zinc-100 cursor-pointer"
        >
          Jelajahi anime
        </Link>
      </div>
    )
  }

  return (
    <div ref={containerRef} onClickCapture={onCardClickCapture}>
      <div className="anime-grid">
        {cards.map((anime, index) => (
          <AnimePosterCard
            key={`${anime.malId}-${index}`}
            malId={anime.malId}
            to={animePath(anime.malId)}
            thumbnail={anime.thumbnail}
            title={anime.title}
            badge={anime.episodes}
            subtitle={anime.date}
            priority={index === 0}
          />
        ))}
      </div>
      <div ref={sentinelRef} className="py-4">
        {query.isError ? (
          <button type="button" className="retry-link" onClick={loadMore}>
            Gagal memuat rekomendasi. Coba lagi
          </button>
        ) : null}
      </div>
    </div>
  )
}
