import type { SkipTime } from '@/shared/types/player'
import { fetchSkipTimes as requestSkipTimes } from '@/shared/api'

export function fetchSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  return requestSkipTimes(malId, episode, episodeLength)
}
