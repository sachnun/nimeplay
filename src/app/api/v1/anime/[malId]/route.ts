import { getAnimeDetail } from '#lib/server/utils/db/queries/detail'
import { cacheKey, withKeyedEdgeCache } from '#lib/server/cached-route'
import { jsonError } from '#lib/server/http'


export async function GET(request: Request, { params }: { params: Promise<{ malId: string }> }): Promise<Response> {
  const malId = Number((await params).malId)
  if (!Number.isInteger(malId) || malId <= 0) return jsonError(400, 'Invalid MAL id')

  return withKeyedEdgeCache(cacheKey(request), 'public, max-age=60, s-maxage=60', async () => {
    const detail = await getAnimeDetail(malId)
    if (!detail) return jsonError(404, 'Anime not found')
    return Response.json(detail)
  })
}
