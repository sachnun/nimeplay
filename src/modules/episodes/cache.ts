import { Effect } from 'effect'
import { eq, inArray } from 'drizzle-orm'
import { episodes } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { decodeSourceRef } from '@/modules/sources/ref'
import type { Http } from '@/server/net/http'
import { scrapeEpisode } from '@/modules/sources/registry'
import type { ScrapedEpisode } from '@/modules/sources/types'

export async function mirrorsArePlayable(mirrors: ScrapedEpisode['mirrors']): Promise<boolean> {
  for (const mirror of mirrors) {
    for (const source of mirror.sources) {
      if (await decodeSourceRef(source.dataContent)) return true
    }
  }
  return false
}

async function getPlayableEpisodes(slugs: string[]): Promise<Map<string, ScrapedEpisode>> {
  const usable = new Map<string, ScrapedEpisode>()
  if (slugs.length === 0) return usable
  const rows = await db()
    .select({ slug: episodes.slug, cache: episodes.cache })
    .from(episodes)
    .where(inArray(episodes.slug, [...new Set(slugs)]))
  await Promise.all(
    rows.map(async row => {
      const cache = row.cache
      if (!cache || cache.mirrors.length === 0) return
      if (await mirrorsArePlayable(cache.mirrors)) usable.set(row.slug, cache)
    }),
  )
  return usable
}

async function saveScrapedEpisode(slug: string, data: ScrapedEpisode): Promise<void> {
  await db().update(episodes).set({ cache: data, cachedAt: new Date() }).where(eq(episodes.slug, slug))
}

export function loadScrapedEpisode(slug: string): Effect.Effect<ScrapedEpisode | null, never, Http> {
  return Effect.gen(function* () {
    const caches = yield* Effect.promise(() => getPlayableEpisodes([slug]))
    const cached = caches.get(slug)
    if (cached) return cached

    const scraped = yield* scrapeEpisode(slug).pipe(Effect.catch(() => Effect.succeed(null)))
    if (!scraped || scraped.mirrors.length === 0) return scraped

    yield* Effect.promise(() => saveScrapedEpisode(slug, scraped)).pipe(Effect.catch(() => Effect.void))
    return scraped
  })
}
