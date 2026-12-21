import { notInArray, sql, type SQL } from 'drizzle-orm'
import type { GenreAnimeCard } from '@/shared/types'
import type { RecommendationHistoryItem } from '@/shared/recommendations'
import { db } from '@/server/db/client'
import { anime } from '@/server/db/schema'
import { resultRows } from '@/server/db/rows'
import { posterSrc } from '@/modules/media/object-storage'
import { PAGE_SIZE } from '@/modules/catalog/catalog-constants'
import { CATALOG_READY } from '@/modules/catalog/catalog-filters'
import { formatDay, formatSeason } from '@/modules/catalog/catalog-format'

const DAY_MS = 86_400_000
const RECENCY_HALF_LIFE_DAYS = 30
const MIN_RECENCY = 0.05
const DROPPED_AFTER_DAYS = 14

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
    when 'sequel' then 1.0
    when 'prequel' then 0.8
    when 'related' then 0.5
    when 'recommendation' then 0.35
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
  const completion = 0.2 + ratio * 0.8
  const depth = 1 + Math.min(item.episodeNumber, 24) / 48
  const dropped = ratio < 0.1 && ageDays > DROPPED_AFTER_DAYS ? 0.35 : 1
  return recency * completion * depth * dropped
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
      watched as (
        select anime.id, anime.mal_id, anime.studio, anime.type, anime.year, anime.status,
          anime.episode_count, history.weight
        from history
        join anime on anime.mal_id = history.mal_id
      ),
      catalog_size as (
        select count(*)::double precision as count
        from anime
        where anime.mal_id is not null
      ),
      genre_counts as (
        select ag.genre_id, count(*)::double precision as count
        from anime_genres ag
        join anime on anime.id = ag.anime_id
        where anime.mal_id is not null
        group by ag.genre_id
      ),
      genre_idf as (
        select genre_counts.genre_id, ln((select count from catalog_size) / (1 + genre_counts.count)) + 1 as idf
        from genre_counts
      ),
      profile_genres as (
        select ag.genre_id, sum(watched.weight) as weight
        from watched
        join anime_genres ag on ag.anime_id = watched.id
        group by ag.genre_id
      ),
      profile as (
        select sqrt(sum((profile_genres.weight * genre_idf.idf) ^ 2)) as norm
        from profile_genres
        join genre_idf on genre_idf.genre_id = profile_genres.genre_id
      ),
      candidate_genres as (
        select ag.anime_id,
          sum(profile_genres.weight * genre_idf.idf) as dot,
          sum(genre_idf.idf * genre_idf.idf) as norm_sq
        from anime_genres ag
        join profile_genres on profile_genres.genre_id = ag.genre_id
        join genre_idf on genre_idf.genre_id = ag.genre_id
        group by ag.anime_id
      ),
      all_genres as (
        select ag.anime_id, string_agg(distinct genres.name, ', ') as genres
        from anime_genres ag
        join genres on genres.id = ag.genre_id
        group by ag.anime_id
      ),
      studio_profile as (
        select lower(studio) as studio, sum(weight) as weight
        from watched
        where studio is not null and studio <> ''
        group by lower(studio)
      ),
      studio_total as (
        select sum(weight) as total from studio_profile
      ),
      type_profile as (
        select type, sum(weight) as weight
        from watched
        where type is not null
        group by type
      ),
      type_total as (
        select sum(weight) as total from type_profile
      ),
      status_profile as (
        select status, sum(weight) as weight
        from watched
        where status is not null
        group by status
      ),
      status_total as (
        select sum(weight) as total from status_profile
      ),
      year_mean as (
        select sum(weight * year) / nullif(sum(weight), 0) as mean
        from watched
        where year is not null
      ),
      year_stats as (
        select year_mean.mean,
          sqrt(sum(watched.weight * (watched.year - year_mean.mean) ^ 2) / nullif(sum(watched.weight), 0)) as stddev
        from watched
        cross join year_mean
        where watched.year is not null
        group by year_mean.mean
      ),
      episode_mean as (
        select sum(weight * ln(episode_count + 1)) / nullif(sum(weight), 0) as mean
        from watched
        where episode_count > 0
      ),
      episode_stats as (
        select episode_mean.mean,
          sqrt(sum(watched.weight * (ln(watched.episode_count + 1) - episode_mean.mean) ^ 2) / nullif(sum(watched.weight), 0)) as stddev
        from watched
        cross join episode_mean
        where watched.episode_count > 0
        group by episode_mean.mean
      ),
      relation_scores as (
        select relations.related_mal_id as mal_id,
          sum(watched.weight * ${relationWeight(sql`relations.relation`)}) as weight
        from watched
        join anime_relations relations on relations.anime_id = watched.id
        group by relations.related_mal_id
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
          coalesce(all_genres.genres, '') as genres,
          (
            case
              when coalesce(candidate_genres.norm_sq, 0) > 0 and profile.norm > 0
                then candidate_genres.dot / (profile.norm * sqrt(candidate_genres.norm_sq))
              else 0
            end * 0.45
            + least(
                coalesce(relation_scores.weight, 0) / greatest((select max(weight) from history), 0.000001),
                1.0
              ) * 0.30
            + coalesce(studio_profile.weight / nullif(studio_total.total, 0), 0) * 0.08
            + case
                when anime.year is not null and year_stats.mean is not null
                  then exp(-0.5 * ((anime.year - year_stats.mean) / greatest(coalesce(year_stats.stddev, 8), 5)) ^ 2)
                else 0
              end * 0.06
            + case
                when anime.episode_count > 0 and episode_stats.mean is not null
                  then exp(-0.5 * ((ln(anime.episode_count + 1) - episode_stats.mean) / greatest(coalesce(episode_stats.stddev, 0.8), 0.5)) ^ 2)
                else 0
              end * 0.05
            + coalesce(type_profile.weight / nullif(type_total.total, 0), 0) * 0.08
            + coalesce(status_profile.weight / nullif(status_total.total, 0), 0) * 0.03
            + (
                0.6 * least(greatest((coalesce(anime.rating, 6.5) - 6.5) / 2.5, 0), 1)
                + 0.4 * least(greatest((ln(coalesce(anime.popularity, 1000) + 1) - ln(1000)) / (ln(1000000) - ln(1000)), 0), 1)
              ) * 0.07
          ) as score,
          cast(count(*) over() as integer) as total
        from anime
        cross join profile
        left join candidate_genres on candidate_genres.anime_id = anime.id
        left join all_genres on all_genres.anime_id = anime.id
        left join studio_profile on studio_profile.studio = lower(anime.studio)
        cross join studio_total
        left join type_profile on type_profile.type = anime.type
        cross join type_total
        left join status_profile on status_profile.status = anime.status
        cross join status_total
        left join year_stats on true
        left join episode_stats on true
        left join relation_scores on relation_scores.mal_id = anime.mal_id
        where ${CATALOG_READY}
          and ${notInArray(anime.malId, ids)}
          and (coalesce(candidate_genres.dot, 0) > 0 or coalesce(relation_scores.weight, 0) > 0)
      )
      select
        "malId", title, "posterKey", "episodeCount", "latestEpisode", rating, season, year, status, day, genres, total
      from scored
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
      status: row.status === 'COMPLETED' ? 'COMPLETED' : 'ONGOING',
    }
  })

  return {
    anime: cards,
    totalPages: rows[0] ? Math.max(1, Math.ceil(rows[0].total / PAGE_SIZE)) : 1,
  }
}
