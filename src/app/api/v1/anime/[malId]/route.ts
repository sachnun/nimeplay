import { getAnimeDetail } from '#lib/server/utils/db/queries/detail'
import { jsonError } from '#lib/server/http'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ malId: string }> },
): Promise<Response> {
  const malId = Number((await params).malId)
  if (!Number.isInteger(malId) || malId <= 0) return jsonError(400, 'Invalid MAL id')

  const detail = await getAnimeDetail(malId)
  if (!detail) return jsonError(404, 'Anime not found')
  return Response.json(detail)
}
