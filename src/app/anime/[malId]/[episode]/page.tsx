import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EpisodePlayer } from '@/components/player/EpisodePlayer'
import { JsonLd } from '@/components/ui/JsonLd'
import { ProgressProvider } from '@/components/ui/ProgressProvider'
import { gphotoStreamForVideo } from '@/modules/episodes/player'
import { getSessionAnimeProgress } from '@/modules/progress/progress-session'
import { readPlayableEpisodeNumbers, readReadyVideo, readResolvedEpisode } from '@/modules/read-model'
import { preloadPoster } from '@/server/preload'
import { breadcrumbJsonLd } from '@/modules/catalog/structured-data'
import { buildPageMetadata } from '@/modules/catalog/metadata'
import { episodeDescription, episodeTitle, SITE_NAME } from '@/shared/site'
import { animePath, episodePath } from '@/shared/navigation'

type EpisodePageProps = { params: Promise<{ malId: string; episode: string }> }

async function loadEpisodeHeader(rawMalId: string, rawEpisode: string) {
  const malId = Number(rawMalId) || 0
  const episodeNumber = Number(rawEpisode) || 0
  if (malId <= 0) return { malId, episodeNumber, data: null }
  const resolved = await readResolvedEpisode(malId, episodeNumber)
  if (!resolved) return { malId, episodeNumber, data: null }
  const [episodes, video] = await Promise.all([
    readPlayableEpisodeNumbers(resolved.animeId).catch((): number[] => []),
    readReadyVideo(resolved.animeId, episodeNumber).catch(() => null),
  ])
  if (!episodes.includes(episodeNumber) || !video) return { malId, episodeNumber, data: null }
  const stream = await gphotoStreamForVideo(video)
  if (!stream) return { malId, episodeNumber, data: null }
  return {
    malId,
    episodeNumber,
    data: {
      anime: { malId, title: resolved.anime.title, thumbnail: resolved.anime.thumbnail },
      episodeNumber,
      episode: {
        title: episodeTitle(resolved.anime.title, episodeNumber),
        qualities: [stream.quality],
      },
      episodes: episodes.length > 0 ? episodes : [],
      stream,
    },
  }
}

export async function generateMetadata({ params }: EpisodePageProps): Promise<Metadata> {
  const { malId, episode } = await params
  const malIdNumber = Number(malId) || 0
  const episodeNumber = Number(episode) || 0
  if (malIdNumber <= 0 || episodeNumber <= 0) return { title: SITE_NAME }

  const resolved = await readResolvedEpisode(malIdNumber, episodeNumber).catch(() => null)
  if (!resolved) return { title: SITE_NAME }
  const playable = await readPlayableEpisodeNumbers(resolved.animeId).catch((): number[] => [])
  if (!playable.includes(episodeNumber)) return { title: SITE_NAME }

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

export default async function EpisodePage({ params }: EpisodePageProps) {
  const { malId, episode } = await params
  const header = await loadEpisodeHeader(malId, episode)
  if (!header.data) redirect(header.malId > 0 ? animePath(header.malId) : '/')
  preloadPoster(header.data.anime.thumbnail)
  const progress = await getSessionAnimeProgress(header.data.anime.malId)

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Beranda', path: '/' },
          { name: header.data.anime.title, path: animePath(header.data.anime.malId) },
          { name: `Episode ${header.data.episodeNumber}`, path: episodePath(header.data.anime.malId, header.data.episodeNumber) },
        ])}
      />
      <ProgressProvider episodeSeed={progress}>
        <EpisodePlayer
          key={`${header.data.anime.malId}-${header.data.episodeNumber}`}
          malId={header.data.anime.malId}
          episodeNumber={header.data.episodeNumber}
          episode={header.data.episode}
          episodes={header.data.episodes}
          animeTitle={header.data.anime.title}
          animeThumbnail={header.data.anime.thumbnail}
          initialStream={header.data.stream}
        />
      </ProgressProvider>
    </>
  )
}
