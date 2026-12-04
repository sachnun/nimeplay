import { animeSummaries } from '#lib/server/data'


const MAX_IDS = 100

export async function GET(request: Request): Promise<Response> {
  const ids = new URL(request.url).searchParams
    .getAll('malId')
    .flatMap(value => value.split(','))
    .map(value => Number(value.trim()))
    .filter(value => Number.isInteger(value) && value > 0)
    .slice(0, MAX_IDS)

  return Response.json({ data: await animeSummaries(ids) })
}
