import { animeSummaries } from '@/modules/read-model'
import { decode, MalIdParam } from '@/server/http/validate'

const MAX_IDS = 100

export async function GET(request: Request): Promise<Response> {
  const ids = [...new URL(request.url).searchParams.getAll('malId')]
    .flatMap(value => value.split(','))
    .flatMap(value => {
      const malId = decode(MalIdParam, value.trim())
      return malId === null ? [] : [malId]
    })
    .slice(0, MAX_IDS)

  return Response.json({ data: await animeSummaries(ids) })
}
