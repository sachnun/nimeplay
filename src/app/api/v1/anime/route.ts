import { searchAnime } from '#lib/server/utils/db/queries/search'
import { listAnimePage } from '#lib/server/utils/db/queries/catalog'

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const q = (url.searchParams.get('q') ?? '').trim()
  if (q) {
    const genreSlug = (url.searchParams.get('genre') ?? '').trim().toLowerCase() || undefined
    const rows = await searchAnime({ query: q, genreSlug })
    return Response.json({ data: rows, page: 1, totalPages: 1 })
  }

  const rawType = (url.searchParams.get('type') || 'ongoing').toUpperCase()
  const status = rawType === 'COMPLETED' ? 'COMPLETED' : 'ONGOING'
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
  const result = await listAnimePage(status, page)
  return Response.json({ data: result.anime, page, totalPages: result.totalPages })
}
