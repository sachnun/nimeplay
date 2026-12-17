import { Schema } from 'effect'
import { jsonError } from '@/server/http/responses'
import { decode } from '@/server/http/validate'
import { getRecommendations, normalizeHistory } from '@/modules/catalog/recommendations'
import { RECOMMENDATION_HISTORY_LIMIT } from '@/shared/recommendations'

const MAX_SECONDS = 1e7
const NO_STORE = { 'cache-control': 'private, no-store' } as const

const positiveInt = Schema.Finite.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)))

const nonNegativeNumber = Schema.Finite.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThanOrEqualTo(MAX_SECONDS)),
)

const positiveNumber = Schema.Finite.pipe(
  Schema.check(Schema.isGreaterThan(0), Schema.isLessThanOrEqualTo(MAX_SECONDS)),
)

const pageNumber = Schema.Finite.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)))

const historyItem = Schema.Struct({
  malId: positiveInt,
  episodeNumber: positiveInt,
  currentTime: nonNegativeNumber,
  duration: positiveNumber,
  updatedAt: Schema.Finite.pipe(
    Schema.check(Schema.isGreaterThanOrEqualTo(1), Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER)),
  ),
})

const recommendationBody = Schema.Struct({
  history: Schema.Array(historyItem),
  page: Schema.optionalKey(pageNumber),
})

export async function POST(request: Request): Promise<Response> {
  const body = decode(recommendationBody, await request.json().catch(() => null))
  if (!body) return jsonError(400, 'Invalid body')
  if (body.history.length > RECOMMENDATION_HISTORY_LIMIT) return jsonError(400, 'Too many items')

  try {
    const history = normalizeHistory(body.history)
    const page = body.page ?? 1
    const result = await getRecommendations(history, page)
    return Response.json({ data: result.anime, page, totalPages: result.totalPages }, { headers: NO_STORE })
  } catch {
    return Response.json({ error: 'Failed to load recommendations' }, { status: 500, headers: NO_STORE })
  }
}
