import { Effect } from 'effect'
import { inArray } from 'drizzle-orm'
import { media } from '#lib/server/database/schema'
import { db } from '#lib/server/utils/db'
import { warn } from '#lib/server/utils/log'
import type { MediaRef } from '#lib/server/utils/media/index'
import { fetchRemoteMedia, storeMedia } from './store'

async function ingestOne(ref: MediaRef): Promise<string | null> {
  try {
    const { contentType, bytes } = await fetchRemoteMedia(ref.sourceUrl)
    await storeMedia(ref.key, bytes, contentType)
    await db().insert(media).values({ key: ref.key, sourceUrl: ref.sourceUrl }).onConflictDoNothing()
    return ref.key
  } catch (error) {
    warn(`[ingest] failed ${ref.key}`, { error: error instanceof Error ? error.message : String(error) })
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
          const key = await ingestOne(ref)
          if (key) keys.set(ref.sourceUrl, key)
        }),
      { concurrency: 4, discard: true },
    ),
  )
  return keys
}
