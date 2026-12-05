import { animeSummaries } from '#lib/server/data'
import { cacheKey, withKeyedEdgeCache } from '#lib/server/cached-route'


const MAX_IDS = 100

export async function GET(request: Request): Promise<Response> {
  const ids = new URL(request.url).searchParams
    .getAll('malId')
    .flatMap(value => value.split(','))
    .map(value => Number(value.trim()))
    .filter(value => Number.isInteger(value) && value > 0)
    .slice(0, MAX_IDS)

  const key = cacheKey(request)
  for (const id of [...new Set(ids)].toSorted((a, b) => a - b)) key.searchParams.append('malId', String(id))

  return withKeyedEdgeCache(key, 'public, max-age=3600, s-maxage=3600', async () =>
    Response.json({ data: await animeSummaries(ids) }),
  )
}
