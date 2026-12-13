import { jsonError } from '#lib/server/http'
import { decode, MalIdParam } from '#lib/server/request'
import { getAnimeDetail } from '#lib/server/utils/db/queries/detail'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ malId: string }> },
): Promise<Response> {
  const malId = decode(MalIdParam, (await params).malId)
  if (malId === null) return jsonError(400, 'Invalid MAL id')

  const detail = await getAnimeDetail(malId)
  if (!detail) return jsonError(404, 'Anime not found')
  return Response.json(detail)
}
