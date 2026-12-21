import { scrapeEpisode } from '@/modules/sources/registry'
import type { ScrapedEpisode, SourceEffect } from '@/modules/sources/types'

export function loadScrapedEpisode(slug: string): SourceEffect<ScrapedEpisode | null> {
  return scrapeEpisode(slug)
}
