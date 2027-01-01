import { Effect } from 'effect'
import { inArray, sql } from 'drizzle-orm'
import { media } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { warn } from '@/server/logger'
import type { MediaRef } from '@/modules/media/object-storage'
import { fetchRemoteMedia, storeMedia } from './remote'

async function ingestOne(ref: MediaRef): Promise<string | null> {
  try {
    const { contentType, bytes } = await fetchRemoteMedia(ref.sourceUrl)
    await storeMedia(ref.key, bytes, contentType)
    const [row] = await db()
      .insert(media)
      .values({ key: ref.key, sourceUrl: ref.sourceUrl })
      .onConflictDoUpdate({
        target: media.sourceUrl,
        set: { sourceUrl: sql`excluded.source_url` },
      })
      .returning({ key: media.key })
    if (!row) throw new Error('media upsert returned no row')
    return row.key
  } catch (error) {
    warn(`[ingest] failed ${ref.key}`, { error: error instanceof Error ? error.message : String(error) })
    return null
  }
}

async function fallbackKey(ref: MediaRef): Promise<string | null> {
  try {
    await db()
      .insert(media)
      .values({ key: ref.sourceUrl, sourceUrl: `fallback:${ref.sourceUrl}` })
      .onConflictDoNothing()
    return ref.sourceUrl
  } catch (error) {
    warn('[ingest] fallback failed', {
      url: ref.sourceUrl,
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

export async function ingestMedia(refs: MediaRef[]): Promise<Map<string, string>> {
  const unique = [...new Map(refs.map(ref => [ref.sourceUrl, ref])).values()]
  const keys = new Map<string, string>()
  if (unique.length === 0) return keys

  const existing = await db()
    .select({ sourceUrl: media.sourceUrl, key: media.key })
    .from(media)
    .where(
      inArray(
        media.sourceUrl,
        unique.map(ref => ref.sourceUrl),
      ),
    )
  for (const row of existing) keys.set(row.sourceUrl, row.key)

  const missing = unique.filter(ref => !keys.has(ref.sourceUrl))
  await Effect.runPromise(
    Effect.forEach(
      missing,
      ref =>
        Effect.promise(async () => {
          const key = (await ingestOne(ref)) ?? (await fallbackKey(ref))
          if (key) keys.set(ref.sourceUrl, key)
        }),
      { concurrency: 4, discard: true },
    ),
  )
  return keys
}
