import { eq, inArray, sql } from 'drizzle-orm'
import { anime, animeRelations } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { fetchMalAnime } from '@/modules/metadata/lookup'
import type { MalAnimeRelation } from '@/modules/metadata/types'

const RELATION_INVERSE: Record<MalAnimeRelation['relation'], MalAnimeRelation['relation'] | null> = {
  prequel: 'sequel',
  sequel: 'prequel',
  related: 'related',
  recommendation: null,
}

export async function animeRelationsSynced(animeId: number): Promise<boolean> {
  const [row] = await db()
    .select({ syncedAt: anime.relationsSyncedAt })
    .from(anime)
    .where(eq(anime.id, animeId))
    .limit(1)
  return row?.syncedAt != null
}

export async function saveAnimeRelations(
  animeId: number,
  malId: number,
  relations: MalAnimeRelation[],
): Promise<void> {
  const rows = relations
    .filter(relation => relation.malId !== malId)
    .map(relation => ({ animeId, relatedMalId: relation.malId, relation: relation.relation }))
  await db().transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('anime_relations'))`)
    await tx.delete(animeRelations).where(eq(animeRelations.animeId, animeId))
    if (rows.length > 0) await tx.insert(animeRelations).values(rows).onConflictDoNothing()
    if (rows.length > 0) {
      const targets = await tx
        .select({ id: anime.id, malId: anime.malId })
        .from(anime)
        .where(
          inArray(
            anime.malId,
            rows.map(row => row.relatedMalId),
          ),
        )
      const inverse = targets.flatMap(target =>
        rows.flatMap(row => {
          if (row.relatedMalId !== target.malId) return []
          const relation = RELATION_INVERSE[row.relation]
          if (relation === null) return []
          return [{ animeId: target.id, relatedMalId: malId, relation }]
        }),
      )
      if (inverse.length > 0) await tx.insert(animeRelations).values(inverse).onConflictDoNothing()
    }
    await tx.update(anime).set({ relationsSyncedAt: new Date() }).where(eq(anime.id, animeId))
  })
}

export async function refreshCanonicalRelations(animeId: number): Promise<boolean> {
  const [row] = await db().select({ malId: anime.malId }).from(anime).where(eq(anime.id, animeId)).limit(1)
  if (!row) return false
  const mal = await fetchMalAnime(row.malId)
  if (!mal) return false
  await saveAnimeRelations(animeId, row.malId, mal.relations)
  return true
}
