import { Schema } from 'effect'
import { listAnimePage } from '@/modules/catalog/pages'
import { searchAnime } from '@/modules/catalog/search'
import { jsonError } from '@/server/http/responses'
import { decodeQuery, PageParam } from '@/server/http/validate'

const AnimeQuery = Schema.Struct({
  q: Schema.optionalKey(Schema.String),
  genre: Schema.optionalKey(Schema.String),
  type: Schema.optionalKey(Schema.String),
  page: Schema.optionalKey(PageParam),
})

export async function GET(request: Request): Promise<Response> {
  const query = decodeQuery(AnimeQuery, request)
  if (!query) return jsonError(400, 'Invalid query')

  const q = query.q?.trim()
  if (q) {
    const genreSlug = query.genre?.trim().toLowerCase() || undefined
    const rows = await searchAnime({ query: q, genreSlug })
    return Response.json({ data: rows, page: 1, totalPages: 1 })
  }

  const status = (query.type ?? 'ongoing').toUpperCase() === 'COMPLETED' ? 'COMPLETED' : 'ONGOING'
  const page = query.page ?? 1
  const result = await listAnimePage(status, page)
  return Response.json({ data: result.anime, page, totalPages: result.totalPages })
}
