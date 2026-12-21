import { eq, inArray, sql } from 'drizzle-orm'
import { episodes } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { chunkValues } from '@/shared/utils/chunk'
import type { AnimeSource } from '@/modules/sources/types'
import { resolveEpisodeNumber } from './episode-number'

const EPISODE_JUNK = /pembatas|^\s*[=\-–—|+]+/i
const EPISODE_GAP = 3

interface EpisodeRow {
  entry: { title: string; slug: string; date: string }
  number: number
  slug: string
}

interface StoredEpisode {
  id: number
  slug: string
  number: number
  title: string
}

function episodeRows(source: AnimeSource, list: { title: string; slug: string; date: string }[]): EpisodeRow[] {
  const seenNumbers = new Set<number>()
  const seenSlugs = new Set<string>()
  const rows: EpisodeRow[] = []
  for (const entry of list) {
    const number = resolveEpisodeNumber(entry)
    if (number === null || EPISODE_JUNK.test(entry.title)) continue
    const slug = `${source.id}:${entry.slug}`
    if (seenNumbers.has(number) || seenSlugs.has(slug)) continue
    seenNumbers.add(number)
    seenSlugs.add(slug)
    rows.push({ entry, number, slug })
  }
  return rows
}

export function staleEpisodeIds(stored: StoredEpisode[], rows: EpisodeRow[]): number[] {
  if (rows.length === 0) return []
  const numberBySlug = new Map(rows.map(row => [row.slug, row.number]))
  const slugByNumber = new Map(rows.map(row => [row.number, row.slug]))
  const maxListed = rows.reduce((max, row) => Math.max(max, row.number), 0)
  const stale: number[] = []
  for (const row of stored) {
    const listed = numberBySlug.get(row.slug)
    if (listed === row.number) continue
    const owner = slugByNumber.get(row.number)
    if (listed !== undefined) stale.push(row.id)
    else if (owner !== undefined && owner !== row.slug) stale.push(row.id)
    else if (row.number > maxListed + EPISODE_GAP) stale.push(row.id)
  }
  return stale
}

async function pruneEpisodes(sourceId: number, rows: EpisodeRow[]): Promise<void> {
  if (rows.length === 0) return
  const stored = await db()
    .select({ id: episodes.id, slug: episodes.slug, number: episodes.number, title: episodes.title })
    .from(episodes)
    .where(eq(episodes.sourceId, sourceId))
  for (const chunk of chunkValues(staleEpisodeIds(stored, rows), 200)) {
    await db().delete(episodes).where(inArray(episodes.id, chunk))
  }
}

export async function upsertEpisodes(
  source: AnimeSource,
  sourceId: number,
  list: { title: string; slug: string; date: string }[],
): Promise<void> {
  const rows = episodeRows(source, list)
  await pruneEpisodes(sourceId, rows)

  const client = db()
  for (const chunk of chunkValues(rows, 15)) {
    await client
      .insert(episodes)
      .values(
        chunk.map(row => ({
          sourceId,
          slug: row.slug,
          number: row.number,
          title: row.entry.title,
          releaseLabel: row.entry.date || null,
        })),
      )
      .onConflictDoNothing()
  }
}

export async function syncAnimeAggregate(animeId: number): Promise<void> {
  const client = db()
  await client.execute(sql`
    update anime a set
      episode_count = coalesce(e.count, 0),
      latest_episode = e.max,
      updated_at = now()
    from (
      select count(distinct ep.number) as count, max(ep.number) as max
      from episodes ep
      join anime_sources s on s.id = ep.source_id
      where s.anime_id = ${animeId}
    ) e
    where a.id = ${animeId}
  `)
  await client.execute(sql`
    update anime a set
      latest_episode_at = greatest(a.latest_episode_at, s.latest_at),
      updated_at = now()
    from (
      select max(latest_episode_at) as latest_at
      from anime_sources
      where anime_id = ${animeId}
    ) s
    where a.id = ${animeId}
  `)
}
