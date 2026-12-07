import { desc } from 'drizzle-orm'
import { anime } from '../../../database/schema'
import { db } from '../../db'
import { CATALOG_READY } from './shared'

export interface CatalogEntry {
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
