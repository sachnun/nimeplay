import { Effect } from 'effect'
import type { EpisodeResponse, EpisodeStream } from '#lib/types'
import { getEpisodeNumbers, resolveEpisode } from './utils/db/queries/episodes'
import { loadEpisodeData } from './utils/db/episode-cache'
import { resolveStreamFromMirrors } from './utils/media/stream-resolve'
import { runApp } from './utils/runtime'

interface EpisodeRequest {
  server?: string
  quality?: string
  stream: boolean
}

export async function getEpisodeData(
  malId: number,
  episodeNumber: number,
  options: EpisodeRequest,
): Promise<EpisodeResponse | null> {
  const resolved = await resolveEpisode(malId, episodeNumber)
  if (!resolved) return null

  const [scraped, episodeNumbers] = await runApp(
    Effect.all(
      [
        loadEpisodeData(resolved.candidates.map(candidate => candidate.episodeSlug)),
        Effect.promise(() => getEpisodeNumbers(resolved.animeId)),
      ],
      { concurrency: 'unbounded' },
    ),
  )
  if (!scraped) return null

  const servers = scraped.mirrors.flatMap(mirror =>
    mirror.sources.map(source => ({ server: source.name, quality: mirror.quality })),
  )
  const stream = options.stream
    ? await runApp(resolveStreamFromMirrors(scraped.mirrors, options.server ?? '', options.quality ?? ''))
    : null

  return {
    anime: { malId, title: resolved.anime.title, thumbnail: resolved.anime.thumbnail },
    episodeNumber,
    title: `${resolved.anime.title} Episode ${episodeNumber}`,
    thumbnail: scraped.thumbnail || resolved.anime.thumbnail,
    episodes: episodeNumbers,
    servers,
    stream,
  }
}

export async function getEpisodeStream(
  malId: number,
  episodeNumber: number,
  server?: string,
  quality?: string,
): Promise<EpisodeStream | null> {
  const resolved = await resolveEpisode(malId, episodeNumber)
  if (!resolved) return null

  const scraped = await runApp(loadEpisodeData(resolved.candidates.map(candidate => candidate.episodeSlug)))
  if (!scraped) return null

  return runApp(resolveStreamFromMirrors(scraped.mirrors, server ?? '', quality ?? ''))
}
