import type { SkipTime } from '#lib/types'
import { fetchSkipTimes as requestSkipTimes } from '#lib/api'

export function fetchSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  return requestSkipTimes(malId, episode, episodeLength)
}
