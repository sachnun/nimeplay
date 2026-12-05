import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { EpisodePlayer } from '#lib/components/EpisodePlayer'
import { LoadingShell } from '#lib/components/player/LoadingShell'
import { episodeInfo, episodeNumbers as loadEpisodeNumbers, resolvedEpisode } from '#lib/server/data'

async function loadEpisodeHeader(rawMalId: string, rawEpisode: string) {
  const malId = Number(rawMalId) || 0
  const episodeNumber = Number(rawEpisode) || 0
  if (malId <= 0) return { malId, episodeNumber, data: null }
  const resolved = await resolvedEpisode(malId, episodeNumber).catch(() => null)
  if (!resolved) return { malId, episodeNumber, data: null }
  const [info, episodes] = await Promise.all([
    episodeInfo(malId, episodeNumber).catch(() => null),
    loadEpisodeNumbers(resolved.animeId).catch(() => []),
  ])
  return {
    malId,
    episodeNumber,
    data: {
      anime: { malId, title: resolved.anime.title, thumbnail: resolved.anime.thumbnail },
      episodeNumber,
      episode: {
        title: info?.title ?? `${resolved.anime.title} Episode ${episodeNumber}`,
        thumbnail: info?.thumbnail || resolved.anime.thumbnail,
        sources: info?.servers ?? [],
      },
      episodes: info?.episodes.length ? info.episodes : episodes,
    },
  }
}

export async function generateMetadata({ params }: PageProps<'/anime/[malId]/[episode]'>): Promise<Metadata> {
  const { malId, episode } = await params
  const malIdNumber = Number(malId) || 0
  const episodeNumber = Number(episode) || 0
  if (malIdNumber <= 0 || episodeNumber <= 0) return { title: 'Nimeplay' }
  const resolved = await resolvedEpisode(malIdNumber, episodeNumber).catch(() => null)
  return { title: resolved ? `${resolved.anime.title} Episode ${episodeNumber}` : 'Nimeplay' }
}

export default function EpisodePage({ params }: PageProps<'/anime/[malId]/[episode]'>) {
  return (
    <Suspense fallback={<LoadingShell message="Menyiapkan player..." />}>
      <EpisodePageContent params={params} />
    </Suspense>
  )
}

async function EpisodePageContent({ params }: { params: PageProps<'/anime/[malId]/[episode]'>['params'] }) {
  const { malId, episode } = await params
  const header = await loadEpisodeHeader(malId, episode)
  if (!header.data) redirect(`/anime/${header.malId}`)

  return (
    <EpisodePlayer
      key={`${header.data.anime.malId}-${header.data.episodeNumber}`}
      malId={header.data.anime.malId}
      episodeNumber={header.data.episodeNumber}
      episode={header.data.episode}
      episodes={header.data.episodes}
      animeTitle={header.data.anime.title}
      animeThumbnail={header.data.anime.thumbnail}
    />
  )
}
