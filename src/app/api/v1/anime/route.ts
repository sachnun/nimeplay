import { Schema } from 'effect'
import { listAnimePage } from '#lib/server/utils/db/queries/catalog'
import { searchAnime } from '#lib/server/utils/db/queries/search'
import { jsonError } from '#lib/server/http'
import { decodeQuery, PageParam } from '#lib/server/request'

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
