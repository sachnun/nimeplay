import { getGenreAnimePage } from '#lib/server/utils/db/queries/genres'
import { withEdgeCache } from '#lib/server/cached-route'
import { jsonError } from '#lib/server/http'


export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const slug = (await params).slug || ''
  const page = Math.max(1, Number(new URL(request.url).searchParams.get('page')) || 1)

  return withEdgeCache(request, 'public, max-age=300, s-maxage=300', async () => {
    const result = await getGenreAnimePage(slug, page)
    if (!result) return jsonError(404, 'Genre not found')
    return Response.json({ data: result.anime, page, totalPages: result.totalPages })
  })
}
