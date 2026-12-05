import type { SkipTime } from '#lib/types'
import { plainGet } from './net/fetch'

const ANISKIP_TIMEOUT_MS = 6000
const SKIP_TYPES = ['op', 'ed', 'mixed-op', 'mixed-ed', 'recap'] as const

interface AniskipResponse {
  found?: boolean
  results?: SkipTime[]
}

export function isValidSkipInput(malId: number, episode: number, episodeLength: number): boolean {
  return (
    Number.isInteger(malId) &&
    malId > 0 &&
    Number.isInteger(episode) &&
    episode > 0 &&
    Number.isFinite(episodeLength) &&
    episodeLength > 0
  )
}

export async function requestSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  const params = new URLSearchParams()
  for (const type of SKIP_TYPES) params.append('types', type)
  params.append('episodeLength', String(Math.floor(episodeLength)))
  const url = `https://api.aniskip.com/v2/skip-times/${malId}/${episode}?${params.toString()}`
  const response = await plainGet(url, { timeoutMs: ANISKIP_TIMEOUT_MS })
  if (response?.status !== 200) return []
  try {
    const data = JSON.parse(response.text) as AniskipResponse
    return data.found && Array.isArray(data.results) ? data.results : []
  } catch {
    return []
  }
}
