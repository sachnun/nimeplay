import { delay } from '@/player/delay'
import type { EpisodeInfo } from '@/shared/types/player'

const INFO_ATTEMPTS = 2
const INFO_RETRY_DELAY_MS = 1200

export interface EpisodeInfoRetryOptions {
  attempts?: number
  retryDelayMs?: number
  sleep?: (ms: number) => Promise<void>
}

export async function fetchEpisodeInfoWithRetry(
  fetchInfo: () => Promise<EpisodeInfo | null>,
  options: EpisodeInfoRetryOptions = {},
): Promise<EpisodeInfo | null> {
  const attempts = options.attempts ?? INFO_ATTEMPTS
  const retryDelayMs = options.retryDelayMs ?? INFO_RETRY_DELAY_MS
  const sleep = options.sleep ?? delay

  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await sleep(retryDelayMs)
    try {
      const data = await fetchInfo()
      if (data) return data
    } catch {}
  }
  return null
}
