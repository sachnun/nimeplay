import { Effect, Schema } from 'effect'
import type { EpisodeStream } from '@/shared/types/player'
import { qualityRank } from '@/shared/utils/quality'
import { decode, decodeQuery, EpisodeParam, MalIdParam } from '@/server/http/validate'
import { getEpisodeNumbers, resolveEpisode } from '@/modules/episodes/queries'
import { loadEpisodeData } from '@/modules/episodes/cache'
import { resolveStreamFromMirrors } from '@/modules/media/stream-resolve'
import { runApp } from '@/server/runtime'
import { jsonError } from '@/server/http/responses'

const EpisodeQuery = Schema.Struct({
  quality: Schema.optionalKey(Schema.String),
  stream: Schema.optionalKey(Schema.String),
})

export async function GET(
  request: Request,
  { params }: { params: Promise<{ malId: string; episode: string }> },
): Promise<Response> {
  const { malId: rawMalId, episode: rawEpisode } = await params
  const malId = decode(MalIdParam, rawMalId)
  const episodeNumber = decode(EpisodeParam, rawEpisode)
  if (malId === null || episodeNumber === null) return jsonError(400, 'Invalid MAL id or episode number')

  const query = decodeQuery(EpisodeQuery, request)
  if (!query) return jsonError(400, 'Invalid query')
  const preferredQuality = query.quality?.trim() ?? ''
  const resolveStream = !['0', 'false'].includes((query.stream ?? '').toLowerCase())

  const resolved = await resolveEpisode(malId, episodeNumber)
  if (!resolved) return jsonError(404, 'Episode not found')

  const episodeNumbers = await runApp(Effect.promise(() => getEpisodeNumbers(resolved.animeId)))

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

  if (!scrapedAny) return jsonError(404, 'Episode unavailable')

  return Response.json({
    anime: { malId, title: resolved.anime.title, thumbnail: resolved.anime.thumbnail },
    episodeNumber,
    title: `${resolved.anime.title} Episode ${episodeNumber}`,
    episodes: episodeNumbers,
    qualities,
    stream,
  })
}
