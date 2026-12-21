import { Effect } from 'effect'
import type { Http } from '@/server/net/http'
import { scrapeEpisode } from '@/modules/sources/registry'
import type { ScrapedEpisode } from '@/modules/sources/types'

export function loadScrapedEpisode(slug: string): Effect.Effect<ScrapedEpisode | null, never, Http> {
  return scrapeEpisode(slug).pipe(Effect.catch(() => Effect.succeed(null)))
}
