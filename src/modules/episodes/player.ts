import { Effect } from 'effect'
import { getEpisodeNumbers, resolveEpisode } from '@/modules/episodes/queries'
import { loadEpisodeData } from '@/modules/episodes/cache'
import { resolveStreamFromMirrors } from '@/modules/media/stream-resolve'
import { runApp } from '@/server/runtime'
import { qualityRank } from '@/shared/utils/quality'
import type { EpisodeInfo, EpisodeStream } from '@/shared/types/player'

interface EpisodeData {
  anime: { title: string; thumbnail: string }
  episodeNumber: number
  episodes: number[]
  qualities: string[]
  stream: EpisodeStream | null
}

async function loadEpisodeDataFor(
  malId: number,
  episodeNumber: number,
  resolveStream: boolean,
  preferredQuality: string,
): Promise<EpisodeData | null> {
  const resolved = await resolveEpisode(malId, episodeNumber)
  if (!resolved) return null

  const episodes = await runApp(Effect.promise(() => getEpisodeNumbers(resolved.animeId)))
  let qualities: string[] = []
  let stream: EpisodeStream | null = null
  let scrapedAny = false

  for (const candidate of resolved.candidates) {
    const scraped = await runApp(loadEpisodeData(candidate.episodeSlug))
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
  const data = await loadEpisodeDataFor(malId, episodeNumber, false, '')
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
): Promise<EpisodeStream | null> {
  const data = await loadEpisodeDataFor(malId, episodeNumber, true, quality)
  return data?.stream ?? null
}
