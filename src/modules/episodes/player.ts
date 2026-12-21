import { Effect } from 'effect'
import { getEpisodeNumbers, resolveEpisode } from '@/modules/episodes/queries'
import { loadScrapedEpisode } from '@/modules/episodes/scraped'
import { resolveStreamFromMirrors } from '@/modules/media/stream-resolve'
import { gphotoPlayPath } from '@/modules/media/stream'
import { findReadyVideo } from '@/modules/videos/store'
import { runApp } from '@/server/runtime'
import { qualityRank } from '@/shared/utils/quality'
import type { EpisodeInfo, EpisodeStream } from '@/shared/types/player'

interface ResolvedEpisode {
  anime: { title: string; thumbnail: string }
  episodeNumber: number
  episodes: number[]
  qualities: string[]
  stream: EpisodeStream | null
}

interface ResolveOptions {
  forceMirror?: boolean
}

async function loadResolvedEpisode(
  malId: number,
  episodeNumber: number,
  resolveStream: boolean,
  preferredQuality: string,
  options: ResolveOptions = {},
): Promise<ResolvedEpisode | null> {
  const resolved = await resolveEpisode(malId, episodeNumber)
  if (!resolved) return null

  const episodes = await runApp(Effect.promise(() => getEpisodeNumbers(resolved.animeId)))

  if (!options.forceMirror) {
    const video = await findReadyVideo(resolved.animeId, episodeNumber)
    if (video?.gphotoMediaKey) {
      const label = video.qualityLabel || (video.height ? `${video.height}p` : 'auto')
      const stream = resolveStream
        ? {
            playUrl: await gphotoPlayPath(video.gphotoMediaKey, video.gphotoContentVersion, video.height),
            kind: 'file' as const,
            quality: label,
          }
        : null
      return {
        anime: resolved.anime,
        episodeNumber,
        episodes,
        qualities: [label],
        stream,
      }
    }
  }

  let qualities: string[] = []
  let stream: EpisodeStream | null = null
  let scrapedAny = false

  for (const candidate of resolved.candidates) {
    const scraped = await runApp(
      loadScrapedEpisode(candidate.episodeSlug).pipe(Effect.catchTag('NetError', () => Effect.succeed(null))),
    )
    if (!scraped) continue
    scrapedAny = true
    if (scraped.mirrors.length === 0) continue

    if (qualities.length === 0) {
      qualities = [...new Set(scraped.mirrors.map(mirror => mirror.quality))].toSorted(
        (a, b) => qualityRank(a) - qualityRank(b),
      )
    }
    if (!resolveStream) break

    stream = await runApp(resolveStreamFromMirrors(scraped.mirrors, preferredQuality))
    if (stream) break
  }

  if (!scrapedAny) return null
  return { anime: resolved.anime, episodeNumber, episodes, qualities, stream }
}

export async function getEpisodeInfo(malId: number, episodeNumber: number): Promise<EpisodeInfo | null> {
  const data = await loadResolvedEpisode(malId, episodeNumber, false, '')
  if (!data) return null
  return {
    anime: { malId, ...data.anime },
    episodeNumber: data.episodeNumber,
    episode: {
      title: `${data.anime.title} Episode ${data.episodeNumber}`,
      qualities: data.qualities,
    },
    episodes: data.episodes,
  }
}

export async function getEpisodeStream(
  malId: number,
  episodeNumber: number,
  quality: string,
  options: ResolveOptions = {},
): Promise<EpisodeStream | null> {
  const data = await loadResolvedEpisode(malId, episodeNumber, true, quality, options)
  return data?.stream ?? null
}
