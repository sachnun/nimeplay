import { jsonError } from '@/server/http/responses'
import { decode, MalIdParam } from '@/server/http/validate'
import { getAnimeDetail } from '@/modules/catalog/queries'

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
