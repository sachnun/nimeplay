import { Effect } from 'effect'
import { and, isNull } from 'drizzle-orm'
import { anime } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { CATALOG_READY } from '@/modules/catalog/catalog-filters'
import type { AniList } from '@/modules/metadata/anilist'
import { fetchMalAnimeEffect } from '@/modules/metadata/lookup'
import { ok } from '@/server/logger'
import { saveAnimeRelations } from './relation-persistence'
import { RELATIONS_BACKFILL_CONCURRENCY } from '@/jobs/config'

export function backfillMissingRelations(): Effect.Effect<void, never, AniList> {
  return Effect.gen(function* () {
    const rows = yield* Effect.promise(() =>
      db()
        .select({ id: anime.id, malId: anime.malId })
        .from(anime)
        .where(and(isNull(anime.relationsSyncedAt), CATALOG_READY)),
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
          yield* Effect.promise(() => saveAnimeRelations(row.id, row.malId, mal.relations))
          saved++
        }),
      { concurrency: RELATIONS_BACKFILL_CONCURRENCY, discard: true },
    )
    yield* Effect.sync(() => ok('[relations] backfill done', { saved, failed }))
  })
}
