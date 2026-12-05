import { Effect } from 'effect'
import { cacheKey, withKeyedEdgeCache } from '#lib/server/cached-route'
import { getEpisodeNumbers, resolveEpisode } from '#lib/server/utils/db/queries/episodes'
import { loadEpisodeData } from '#lib/server/utils/db/episode-cache'
import { resolveStreamFromMirrors } from '#lib/server/utils/media/stream-resolve'
import { runApp } from '#lib/server/utils/runtime'
import { jsonError } from '#lib/server/http'

const EPISODE_CACHE = 'public, max-age=60, s-maxage=300'
const EPISODE_STREAM_CACHE = 'public, max-age=30, s-maxage=60'


export async function GET(
  request: Request,
  { params }: { params: Promise<{ malId: string; episode: string }> },
): Promise<Response> {
  const { malId: rawMalId, episode: rawEpisode } = await params
  const malId = Number(rawMalId)
  const episodeNumber = Number(rawEpisode)
  if (!Number.isInteger(malId) || malId <= 0 || !Number.isInteger(episodeNumber) || episodeNumber < 0) {
    return jsonError(400, 'Invalid MAL id or episode number')
  }

  const url = new URL(request.url)
  const preferredServer = (url.searchParams.get('server') || '').toLowerCase().trim()
  const preferredQuality = (url.searchParams.get('quality') || '').trim()
  const resolveStream = !['0', 'false'].includes((url.searchParams.get('stream') ?? '').toLowerCase())

  async function produce(): Promise<Response> {
    const resolved = await resolveEpisode(malId, episodeNumber)
    if (!resolved) return jsonError(404, 'Episode not found')

    const [scraped, episodeNumbers] = await runApp(
      Effect.all(
        [
          loadEpisodeData(resolved.candidates.map(candidate => candidate.episodeSlug)),
          Effect.promise(() => getEpisodeNumbers(resolved.animeId)),
        ],
        { concurrency: 'unbounded' },
      ),
    )
    if (!scraped) return jsonError(404, 'Episode unavailable')

    const servers = scraped.mirrors.flatMap(mirror =>
      mirror.sources.map(source => ({ server: source.name, quality: mirror.quality })),
    )
    const stream = resolveStream
      ? await runApp(resolveStreamFromMirrors(scraped.mirrors, preferredServer, preferredQuality))
      : null

    return Response.json({
      anime: { malId, title: resolved.anime.title, thumbnail: resolved.anime.thumbnail },
      episodeNumber,
      title: `${resolved.anime.title} Episode ${episodeNumber}`,
      thumbnail: scraped.thumbnail || resolved.anime.thumbnail,
      episodes: episodeNumbers,
      servers,
      stream,
    })
  }

  const key = cacheKey(request)
  key.searchParams.set('stream', resolveStream ? '1' : '0')
  if (resolveStream && preferredServer) key.searchParams.set('server', preferredServer)
  if (resolveStream && preferredQuality) key.searchParams.set('quality', preferredQuality)

  return withKeyedEdgeCache(key, resolveStream ? EPISODE_STREAM_CACHE : EPISODE_CACHE, produce)
}
