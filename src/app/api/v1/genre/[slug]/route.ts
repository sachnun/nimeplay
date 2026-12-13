import { Schema } from 'effect'
import { jsonError } from '@/server/http/responses'
import { decodeQuery, PageParam } from '@/server/http/validate'
import { getGenreAnimePage } from '@/modules/catalog/genres'

const GenreQuery = Schema.Struct({ page: Schema.optionalKey(PageParam) })

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const query = decodeQuery(GenreQuery, request)
  if (!query) return jsonError(400, 'Invalid query')

  const slug = (await params).slug || ''
  const page = query.page ?? 1
  const result = await getGenreAnimePage(slug, page)
  if (!result) return jsonError(404, 'Genre not found')
  return Response.json({ data: result.anime, page, totalPages: result.totalPages })
}
