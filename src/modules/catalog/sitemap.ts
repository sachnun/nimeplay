import { desc } from 'drizzle-orm'
import { anime } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { CATALOG_READY } from '@/modules/catalog/catalog-filters'

interface CatalogEntry {
  malId: number
  updatedAt: Date
}

export async function listCatalogEntries(): Promise<CatalogEntry[]> {
  return db()
    .select({ malId: anime.malId, updatedAt: anime.updatedAt })
    .from(anime)
    .where(CATALOG_READY)
    .orderBy(desc(anime.updatedAt), desc(anime.malId))
}
