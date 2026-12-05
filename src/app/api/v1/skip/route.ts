import { withKeyedEdgeCache } from '#lib/server/cached-route'
import { jsonError } from '#lib/server/http'
import { isValidSkipInput, requestSkipTimes } from '#lib/server/utils/aniskip'

const SKIP_CACHE = 'public, max-age=86400, s-maxage=86400'

interface SkipTimesBody {
  malId?: number
  episode?: number
  episodeLength?: number
}

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => null)) as SkipTimesBody | null
  const malId = Number(body?.malId)
  const episode = Number(body?.episode)
  const episodeLength = Number(body?.episodeLength)
  if (!isValidSkipInput(malId, episode, episodeLength)) {
    return jsonError(400, 'Invalid malId, episode or episodeLength')
  }

  const cacheKey = new URL(request.url)
  cacheKey.search = ''
  cacheKey.searchParams.set('malId', String(malId))
  cacheKey.searchParams.set('episode', String(episode))
  cacheKey.searchParams.set('episodeLength', String(Math.floor(episodeLength)))

  return withKeyedEdgeCache(cacheKey, SKIP_CACHE, async () => {
    const results = await requestSkipTimes(malId, episode, episodeLength)
    return Response.json({ found: results.length > 0, results })
  })
}
