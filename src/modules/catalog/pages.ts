import { and, asc, desc, sql } from 'drizzle-orm'
import type { AnimeCard } from '@/shared/types'
import { anime } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { posterSrc } from '@/modules/media/object-storage'
import { PAGE_SIZE } from '@/modules/catalog/catalog-constants'
import { CATALOG_READY, SEASON_RANK, statusCondition } from '@/modules/catalog/catalog-filters'
import { formatDay, formatSeason } from '@/modules/catalog/catalog-format'

async function getStatusCount(status: 'ONGOING' | 'COMPLETED'): Promise<number> {
  const [row] = await db()
    .select({ count: sql<number>`cast(count(*) as integer)` })
    .from(anime)
    .where(and(statusCondition(status), CATALOG_READY))
  return row?.count ?? 0
}

export async function listAnimePage(
  status: 'ONGOING' | 'COMPLETED',
  page: number,
): Promise<{ anime: AnimeCard[]; totalPages: number }> {
  const filter = and(statusCondition(status), CATALOG_READY)

  const orderBy =
    status === 'ONGOING'
      ? [sql`coalesce(${anime.lastNewEpisodeAt}, ${anime.createdAt}) desc`, sql`${anime.malId} desc`]
      : [sql`${anime.year} desc nulls last`, desc(SEASON_RANK), asc(anime.title), asc(anime.id)]

  const rows = await db()
    .select({
      malId: anime.malId,
      title: sql<string>`coalesce(${anime.title}, '')`,
      posterKey: anime.posterKey,
      rating: anime.rating,
      day: anime.day,
      season: anime.season,
      year: anime.year,
      status: anime.status,
      maxEpisode: sql<number | null>`coalesce(${anime.latestEpisode}, ${anime.episodeCount})`,
      total: sql<number>`cast(count(*) over() as integer)`,
    })
    .from(anime)
    .where(filter)
    .orderBy(...orderBy)
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)

  if (rows.length === 0) {
    const total = await getStatusCount(status)
    return { anime: [], totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) }
  }

  return {
    anime: rows.map(row => ({
      malId: row.malId,
      title: row.title,
      thumbnail: posterSrc(row.posterKey),
      episode: row.maxEpisode ? `Episode ${row.maxEpisode}` : '',
      day: formatDay(row.day),
      date: formatSeason(row.season, row.year),
      rating: row.rating != null ? String(row.rating) : undefined,
      status: row.status === 'COMPLETED' ? 'COMPLETED' : 'ONGOING',
    })),
    totalPages: Math.max(1, Math.ceil((rows[0]?.total ?? 0) / PAGE_SIZE)),
  }
}
