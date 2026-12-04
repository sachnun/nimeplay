import { getGenreList } from '#lib/server/utils/db/queries/genres'
import { withEdgeCache } from '#lib/server/cached-route'


export async function GET(request: Request): Promise<Response> {
  return withEdgeCache(request, 'public, max-age=3600, s-maxage=3600', async () =>
    Response.json({ data: await getGenreList() }),
  )
}
