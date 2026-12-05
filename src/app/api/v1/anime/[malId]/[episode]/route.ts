import { withEdgeCache } from '#lib/server/cached-route'
import { getEpisodeData } from '#lib/server/episode-data'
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

  return withEdgeCache(request, resolveStream ? EPISODE_STREAM_CACHE : EPISODE_CACHE, async () => {
    const data = await getEpisodeData(malId, episodeNumber, {
      server: preferredServer,
      quality: preferredQuality,
      stream: resolveStream,
    })
    if (!data) return jsonError(404, 'Episode not found')
    return Response.json(data)
  })
}
