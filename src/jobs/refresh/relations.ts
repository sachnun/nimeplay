import { Effect } from 'effect'
import { and, sql } from 'drizzle-orm'
import { anime } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { CATALOG_READY } from '@/modules/catalog/shared'
import type { AniList } from '@/modules/metadata/anilist'
import { fetchMalAnimeEffect } from '@/modules/metadata/lookup'
import { ok } from '@/server/logger'
import { saveAnimeRelations } from './persist'

const BACKFILL_CONCURRENCY = 30

export function backfillMissingRelations(): Effect.Effect<void, never, AniList> {
  return Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db()
        .select({ id: anime.id, malId: anime.malId })
        .from(anime)
        .where(and(sql`not jsonb_exists(${anime.extra}, 'relations')`, CATALOG_READY)),
    )
    if (rows.length === 0) return

    yield* Effect.sync(() => ok(`[relations] backfill ${rows.length} anime`))
    let saved = 0
    let failed = 0
    yield* Effect.forEach(
      rows,
      row =>
        Effect.gen(function* () {
          const mal = yield* fetchMalAnimeEffect(row.malId)
          if (!mal) {
            failed++
            return
          }
          yield* Effect.promise(() => saveAnimeRelations(row.id, mal.relations))
          saved++
        }),
      { concurrency: BACKFILL_CONCURRENCY, discard: true },
    )
    yield* Effect.sync(() => ok('[relations] backfill done', { saved, failed }))
  })
}
