'use client'

import { animePath, episodePath } from '@/shared/navigation'
import { useInfiniteQuery } from '@tanstack/react-query'
import { fetchGenrePage } from '@/actions/catalog'
import { useProgressMap } from '@/shared/progress-map'
import { resumeTarget } from '@/shared/progress-resume'
import type { GenreAnimeCard, PageData } from '@/shared/types/player'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll'
import { AnimeGridSkeleton } from '@/components/anime/AnimeGridSkeleton'
import { AnimePosterCard } from '@/components/anime/AnimePosterCard'
import { EmptyState } from '@/components/ui/EmptyState'

function nextPageParam(last: PageData<GenreAnimeCard>, all: PageData<GenreAnimeCard>[]) {
  return all.length < last.totalPages ? all.length + 1 : undefined
}

export function GenreGrid({ genreSlug, initialData }: { genreSlug: string; initialData?: PageData<GenreAnimeCard> }) {
  const progressMap = useProgressMap()

  const query = useInfiniteQuery({
    queryKey: ['genre', genreSlug],
    queryFn: ({ pageParam }) => fetchGenrePage(genreSlug, pageParam),
    initialPageParam: 1,
    initialData: initialData ? { pages: [initialData], pageParams: [1] } : undefined,
    getNextPageParam: nextPageParam,
  })

  const cards = query.data?.pages.flatMap(page => page.anime) ?? []
  const showSkeleton = query.isPending && cards.length === 0
  const showPlane = query.isError && cards.length === 0

  const loadMore = () => void query.fetchNextPage({ cancelRefetch: false })
  const canLoadMore = Boolean(query.hasNextPage) && !query.isFetching && !query.isError

  const sentinelRef = useInfiniteScroll(loadMore, canLoadMore)

  const animeCards = cards.map(anime => {
    const progress = progressMap.get(anime.malId)
    const latest = Number(anime.episodes?.match(/\d+/)?.[0])
    const resume = progress
      ? resumeTarget(progress, {
          status: anime.status,
          latestEpisode: Number.isFinite(latest) ? latest : undefined,
        })
      : null
    return {
      anime,
      to: animePath(anime.malId),
      badge: anime.episodes && /\d/.test(anime.episodes) ? anime.episodes : '',
      newEpisode: progress?.latestEpisode !== undefined && Number.isFinite(latest) && latest > progress.latestEpisode,
      resumeTo: resume ? episodePath(anime.malId, resume.episodeNumber) : undefined,
      subtitle: resume ? resume.label : anime.date,
      progressPct: resume ? resume.progressPct : undefined,
    }
  })

  return (
    <div>
      {showSkeleton ? (
        <AnimeGridSkeleton />
      ) : (
        <div className="anime-grid">
          {animeCards.map((card, index) => (
            <AnimePosterCard
              key={`${card.anime.malId}-${index}`}
              malId={card.anime.malId}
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
      )}
      {showPlane ? <EmptyState /> : null}
      <div ref={sentinelRef} className="py-4">
        {query.isError && !showPlane ? (
          <button type="button" className="retry-link" onClick={loadMore}>
            Gagal memuat anime. Coba lagi
          </button>
        ) : null}
      </div>
    </div>
  )
}
