import { Schema } from 'effect'
import { fetchText } from '@/server/net/http'
import { envUrl } from '@/server/config'
import { jsonError } from '@/server/http/responses'
import { decode } from '@/server/http/validate'

const ANISKIP_FALLBACK_URL = 'https://api.aniskip.com'

const ANISKIP_TIMEOUT_MS = 6000
const SKIP_TYPES = ['op', 'ed', 'mixed-op', 'mixed-ed', 'recap'] as const

interface SkipInterval {
  startTime: number
  endTime: number
}

interface SkipTime {
  interval: SkipInterval
  skipType: 'op' | 'ed' | 'mixed-op' | 'mixed-ed' | 'recap'
  skipId: string
  episodeLength: number
}

const coercedNumber = Schema.Union([Schema.Finite, Schema.FiniteFromString])

const positiveInt = coercedNumber.pipe(Schema.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(1)))

const skipTimesBody = Schema.Struct({
  malId: positiveInt,
  episode: positiveInt,
  episodeLength: coercedNumber.pipe(Schema.check(Schema.isGreaterThan(0))),
})

interface AniskipResponse {
  found?: boolean
  results?: SkipTime[]
}

async function requestSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  const params = new URLSearchParams()
  for (const type of SKIP_TYPES) params.append('types', type)
  params.append('episodeLength', String(Math.floor(episodeLength)))
  const baseUrl = envUrl('ANISKIP_BASE_URL', ANISKIP_FALLBACK_URL)
  const url = `${baseUrl}/v2/skip-times/${malId}/${episode}?${params.toString()}`
  const response = await fetchText(url, { timeoutMs: ANISKIP_TIMEOUT_MS })
  if (response?.status !== 200) return []
  try {
    const data = JSON.parse(response.text) as AniskipResponse
    return data.found && Array.isArray(data.results) ? data.results : []
  } catch {
    return []
  }
}

export async function POST(request: Request): Promise<Response> {
  const body = decode(skipTimesBody, await request.json().catch(() => null))
  if (!body) return jsonError(400, 'Invalid malId, episode or episodeLength')

  const results = await requestSkipTimes(body.malId, body.episode, body.episodeLength)
  return Response.json({ found: results.length > 0, results })
}
