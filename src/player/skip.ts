import { fetchSkipTimes as fetchSkipTimesAction } from '@/actions/player'
import type { SkipTime } from '@/shared/types/player'

export async function fetchSkipTimes(malId: number, episode: number, episodeLength: number): Promise<SkipTime[]> {
  try {
    return await fetchSkipTimesAction(malId, episode, episodeLength)
  } catch {
    return []
  }
}
