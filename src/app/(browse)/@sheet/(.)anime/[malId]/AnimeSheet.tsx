'use client'

import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { fetchAnimeDetail } from '@/shared/api'
import { AnimeDetailContent } from '@/components/anime/AnimeDetailContent'
import { AnimeDetailSheet } from '@/components/anime/AnimeDetailSheet'
import { formatAnimeTitle } from '@/shared/site'

export function AnimeSheet() {
  const params = useParams<{ malId: string }>()
  const malId = Number(params.malId) || 0

  const { data: anime } = useQuery({
    queryKey: ['anime-detail', malId],
    queryFn: () => fetchAnimeDetail(malId),
    enabled: malId > 0,
    staleTime: 300_000,
  })

  return (
    <AnimeDetailSheet
      malId={malId}
      thumbnail={anime?.thumbnail}
      title={anime ? formatAnimeTitle(anime.title, anime.japanese) : undefined}
    >
      {anime ? <AnimeDetailContent anime={anime} hideBack /> : <SheetSkeleton />}
    </AnimeDetailSheet>
  )
}

function SheetSkeleton() {
  return (
    <div className="px-4 py-6">
      <div className="flex items-start gap-4">
        <div className="aspect-[3/4] w-32 shrink-0 rounded-lg bg-white/10 animate-pulse" />
        <div className="flex-1 space-y-3">
          <div className="h-7 w-2/3 rounded bg-white/10 animate-pulse" />
          <div className="h-4 w-1/3 rounded bg-white/10 animate-pulse" />
          <div className="h-4 w-1/2 rounded bg-white/10 animate-pulse" />
        </div>
      </div>
    </div>
  )
}
