import { notInArray, sql, type SQL } from 'drizzle-orm'
import type { GenreAnimeCard } from '@/shared/types'
import type { RecommendationHistoryItem } from '@/shared/recommendations'
import { db } from '@/server/db/client'
import { anime } from '@/server/db/schema'
import { resultRows } from '@/server/db/rows'
import { posterSrc } from '@/modules/media/storage'
import { CATALOG_READY, PAGE_SIZE, formatDay, formatSeason } from '@/modules/catalog/shared'

const DAY_MS = 86_400_000
const RECENCY_HALF_LIFE_DAYS = 45
const MIN_RECENCY = 0.1

interface RecommendationRow {
  malId: number
  title: string
  posterKey: string | null
  episodeCount: number
  latestEpisode: number | null
  rating: number | null
  season: string | null
  year: number | null
  status: string | null
  day: number | null
  genres: string
  total: number
}

function relationWeight(column: SQL): SQL {
  return sql`case ${column}
    when 'sequel' then 6.0
    when 'prequel' then 4.0
    when 'related' then 2.5
    when 'recommendation' then 1.5
    else 0 end`
}

export function normalizeHistory(history: readonly RecommendationHistoryItem[]): RecommendationHistoryItem[] {
  const byMalId = new Map<number, RecommendationHistoryItem>()
  for (const item of history) {
    const current = byMalId.get(item.malId)
    if (!current || item.updatedAt > current.updatedAt) byMalId.set(item.malId, item)
  }
  return [...byMalId.values()]
}

export function historyWeight(item: RecommendationHistoryItem, now = Date.now()): number {
  const updatedAt = Number.isFinite(item.updatedAt) ? item.updatedAt : 0
  const ageDays = Math.max(0, (now - updatedAt) / DAY_MS)
  const recency = Math.max(MIN_RECENCY, 0.5 ** (ageDays / RECENCY_HALF_LIFE_DAYS))
  const ratio = item.duration > 0 ? Math.min(Math.max(item.currentTime / item.duration, 0), 1) : 0
  const completion = 0.5 + ratio * 0.5
  const depth = 1 + Math.min(item.episodeNumber, 24) / 60
  return recency * completion * depth
}

export async function getRecommendations(
  history: RecommendationHistoryItem[],
  page: number,
): Promise<{ anime: GenreAnimeCard[]; totalPages: number }> {
  const unique = normalizeHistory(history)
  if (unique.length === 0) return { anime: [], totalPages: 1 }

  const now = Date.now()
  const signals = unique.map(item => ({ mal_id: item.malId, weight: historyWeight(item, now) }))
  const ids = unique.map(item => item.malId)

  const rows = resultRows<RecommendationRow>(
    await db().execute(sql`
      with history as (
        select mal_id, weight
        from jsonb_to_recordset(${JSON.stringify(signals)}::jsonb) as h(mal_id integer, weight double precision)
      ),
      genre_scores as (
        select ag.genre_id, sum(h.weight) as weight
        from history h
        join anime watched on watched.mal_id = h.mal_id
        join anime_genres ag on ag.anime_id = watched.id
        group by ag.genre_id
      ),
      relation_scores as (
        select r.related_mal_id as mal_id, sum(h.weight * ${relationWeight(sql`r.relation`)}) as weight
        from history h
        join anime watched on watched.mal_id = h.mal_id
        join anime_relations r on r.anime_id = watched.id
        group by r.related_mal_id
      ),
      scored as (
        select
          anime.mal_id as "malId",
          coalesce(anime.title, '') as title,
          anime.poster_key as "posterKey",
          anime.episode_count as "episodeCount",
          anime.latest_episode as "latestEpisode",
          anime.rating as rating,
          anime.season as season,
          anime.year as year,
          anime.status as status,
          anime.day as day,
          coalesce(string_agg(distinct genres.name, ', ') filter (where genre_scores.weight is not null), '') as genres,
          coalesce(sum(genre_scores.weight), 0) as genre_score,
          coalesce(max(relation_scores.weight), 0) as relation_score
        from anime
        left join anime_genres ag on ag.anime_id = anime.id
        left join genre_scores on genre_scores.genre_id = ag.genre_id
        left join genres on genres.id = ag.genre_id
        left join relation_scores on relation_scores.mal_id = anime.mal_id
        where ${CATALOG_READY}
          and ${notInArray(anime.malId, ids)}
        group by anime.id
        having coalesce(sum(genre_scores.weight), 0) > 0 or coalesce(max(relation_scores.weight), 0) > 0
      ),
      ranked as (
        select
          scored.*,
          genre_score * (0.7 + 0.3 * coalesce(rating, 7.0) / 10.0) + relation_score as score,
          cast(count(*) over() as integer) as total
        from scored
      )
      select
        "malId", title, "posterKey", "episodeCount", "latestEpisode", rating, season, year, status, day, genres, total
      from ranked
      order by score desc, rating desc nulls last, "malId"
      limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}
    `),
  )

  const cards: GenreAnimeCard[] = rows.map(row => {
    const episodes = row.latestEpisode ?? row.episodeCount
    const season = formatSeason(row.season, row.year)
    const day = row.status === 'ONGOING' ? formatDay(row.day) : ''
    return {
      malId: row.malId,
      title: row.title,
      thumbnail: posterSrc(row.posterKey),
      episodes: episodes > 0 ? `${episodes} Eps` : '',
      rating: row.rating != null ? String(row.rating) : '',
      genres: row.genres,
      date: day ? (season ? `${day} · ${season}` : day) : season,
    }
  })

  return {
    anime: cards,
    totalPages: rows[0] ? Math.max(1, Math.ceil(rows[0].total / PAGE_SIZE)) : 1,
  }
}
