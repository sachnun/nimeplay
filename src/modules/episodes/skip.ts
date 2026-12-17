import { fetchText } from '@/server/net/http'
import type { SkipTime } from '@/shared/types/player'

const ANISKIP_BASE_URL = 'https://api.aniskip.com'
const ANISKIP_TIMEOUT_MS = 6000
const SKIP_TYPES = ['op', 'ed', 'mixed-op', 'mixed-ed', 'recap'] as const

interface AniskipResponse {
  found?: boolean
  results?: SkipTime[]
}

export async function fetchSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  const params = new URLSearchParams()
  for (const type of SKIP_TYPES) params.append('types', type)
  params.append('episodeLength', String(Math.floor(episodeLength)))
  const url = `${ANISKIP_BASE_URL}/v2/skip-times/${malId}/${episode}?${params.toString()}`
  const response = await fetchText(url, { timeoutMs: ANISKIP_TIMEOUT_MS }).catch(() => null)
  if (response?.status !== 200) return []
  try {
    const data = JSON.parse(response.text) as AniskipResponse
    return data.found && Array.isArray(data.results) ? data.results : []
  } catch {
    return []
  }
}
