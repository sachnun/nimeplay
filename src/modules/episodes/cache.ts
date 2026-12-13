import { Effect } from 'effect'
import { eq, inArray } from 'drizzle-orm'
import { episodes } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { decodeSourceRef } from '@/modules/sources/ref'
import type { Http } from '@/server/net/http'
import { scrapeEpisode } from '@/modules/sources/registry'
import type { EpisodeData } from '@/modules/sources/types'

export async function mirrorsArePlayable(mirrors: EpisodeData['mirrors']): Promise<boolean> {
  for (const mirror of mirrors) {
    for (const source of mirror.sources) {
      if (await decodeSourceRef(source.dataContent)) return true
    }
  }
  return false
}

async function getPlayableCaches(slugs: string[]): Promise<Map<string, EpisodeData>> {
  const usable = new Map<string, EpisodeData>()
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

async function putEpisodeData(slug: string, data: EpisodeData): Promise<void> {
  await db().update(episodes).set({ cache: data, cachedAt: new Date() }).where(eq(episodes.slug, slug))
}

export function loadEpisodeData(slug: string): Effect.Effect<EpisodeData | null, never, Http> {
  return Effect.gen(function* () {
    const caches = yield* Effect.promise(() => getPlayableCaches([slug]))
    const cached = caches.get(slug)
    if (cached) return cached

    const scraped = yield* scrapeEpisode(slug).pipe(Effect.catch(() => Effect.succeed(null)))
    if (!scraped || scraped.mirrors.length === 0) return scraped

    yield* Effect.promise(() => putEpisodeData(slug, scraped)).pipe(Effect.catch(() => Effect.void))
    return scraped
  })
}
