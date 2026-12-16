import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { EpisodePlayer } from '@/components/player/EpisodePlayer'
import { JsonLd } from '@/components/ui/JsonLd'
import { LoadingShell } from '@/components/player/LoadingShell'
import { episodeNumbers as loadEpisodeNumbers, resolvedEpisode } from '@/modules/read-model'
import { preloadPoster } from '@/server/preload'
import { breadcrumbJsonLd } from '@/modules/catalog/structured-data'
import { LOADING_PREPARE_PLAYER } from '@/player/messages'
import { buildPageMetadata } from '@/modules/catalog/metadata'
import { episodeDescription, episodeTitle, SITE_NAME } from '@/shared/site'
import { animePath, episodePath } from '@/shared/navigation'

type EpisodePageProps = { params: Promise<{ malId: string; episode: string }> }

async function loadEpisodeHeader(rawMalId: string, rawEpisode: string) {
  const malId = Number(rawMalId) || 0
  const episodeNumber = Number(rawEpisode) || 0
  if (malId <= 0) return { malId, episodeNumber, data: null }
  const resolved = await resolvedEpisode(malId, episodeNumber)
  if (!resolved) return { malId, episodeNumber, data: null }
  const episodes = await loadEpisodeNumbers(resolved.animeId).catch(() => [])
  return {
    malId,
    episodeNumber,
    data: {
      anime: { malId, title: resolved.anime.title, thumbnail: resolved.anime.thumbnail },
      episodeNumber,
      episode: {
        title: episodeTitle(resolved.anime.title, episodeNumber),
        qualities: [],
      },
      episodes: episodes.length > 0 ? episodes : [],
    },
  }
}

export async function generateMetadata({ params }: EpisodePageProps): Promise<Metadata> {
  const { malId, episode } = await params
  const malIdNumber = Number(malId) || 0
  const episodeNumber = Number(episode) || 0
  if (malIdNumber <= 0 || episodeNumber <= 0) return { title: SITE_NAME }

  const resolved = await resolvedEpisode(malIdNumber, episodeNumber).catch(() => null)
  if (!resolved) return { title: SITE_NAME }

  return buildPageMetadata({
    title: episodeTitle(resolved.anime.title, episodeNumber),
    description: episodeDescription(resolved.anime.title, episodeNumber),
    path: episodePath(malIdNumber, episodeNumber),
    type: 'video.episode',
    ...(resolved.anime.thumbnail
      ? { image: { url: resolved.anime.thumbnail, alt: resolved.anime.title } }
      : {}),
  })
}

export default function EpisodePage({ params }: EpisodePageProps) {
  return (
    <Suspense fallback={<LoadingShell message={LOADING_PREPARE_PLAYER} />}>
      <EpisodePageContent params={params} />
    </Suspense>
  )
}

async function EpisodePageContent({ params }: { params: EpisodePageProps['params'] }) {
  const { malId, episode } = await params
  const header = await loadEpisodeHeader(malId, episode)
  if (!header.data) redirect(animePath(header.malId))
  preloadPoster(header.data.anime.thumbnail)

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: header.data.anime.title, path: animePath(header.data.anime.malId) },
          { name: `Episode ${header.data.episodeNumber}`, path: episodePath(header.data.anime.malId, header.data.episodeNumber) },
        ])}
      />
      <EpisodePlayer
        key={`${header.data.anime.malId}-${header.data.episodeNumber}`}
        malId={header.data.anime.malId}
        episodeNumber={header.data.episodeNumber}
        episode={header.data.episode}
        episodes={header.data.episodes}
        animeTitle={header.data.anime.title}
        animeThumbnail={header.data.anime.thumbnail}
      />
    </>
  )
}
