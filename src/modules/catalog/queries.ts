import { and, inArray, sql } from 'drizzle-orm'
import type { AnimeCharacter, AnimeDetail, AnimeRelation, Genre } from '@/shared/types'
import type { AnimeSummary } from '@/shared/types/player'
import { anime, animeGenres, animeSources, characters, episodes, genres } from '@/server/db/schema'
import { db } from '@/server/db/client'
import { resultRows } from '@/server/db/rows'
import { posterSrc } from '@/modules/media/object-storage'
import { cleanSynopsis } from '@/modules/metadata/synopsis'
import { sourceRank } from '@/modules/sources/registry'
import { CATALOG_READY } from '@/modules/catalog/catalog-filters'
import { formatSeason } from '@/modules/catalog/catalog-format'
import { listReadyEpisodeNumbers } from '@/modules/videos/store'

interface AnimeRecord {
  id: number
  malId: number
  title: string
  posterKey: string | null
  synopsis: string | null
  rating: number | null
  season: string | null
  year: number | null
  status: string | null
  type: string | null
  studio: string | null
  genres: Genre[]
  characters: RawCharacter[]
  episodes: RawEpisode[]
}

interface RawCharacter {
  name: string
  role: string | null
  imageKey: string | null
  voiceActorName: string | null
  voiceActorKey: string | null
}

interface RawEpisode {
  number: number
  releaseLabel: string | null
  source: string
}

async function getAnimeByMalId(malId: number): Promise<AnimeRecord | null> {
  const rows = resultRows<AnimeRecord>(
    await db().execute(sql`
      select
        ${anime.id} as id,
        ${anime.malId} as "malId",
        coalesce(${anime.title}, '') as title,
        ${anime.posterKey} as "posterKey",
        ${anime.synopsis} as synopsis,
        ${anime.rating} as rating,
        ${anime.season} as season,
        ${anime.year} as year,
        ${anime.status} as status,
        ${anime.type} as type,
        ${anime.studio} as studio,
        coalesce((
          select json_agg(json_build_object('name', ${genres.name}, 'slug', ${genres.slug}))
          from ${animeGenres}
          inner join ${genres} on ${genres.id} = ${animeGenres.genreId}
          where ${animeGenres.animeId} = ${anime.id}
        ), '[]'::json) as genres,
        coalesce((
          select json_agg(json_build_object(
            'name', ${characters.name},
            'role', ${characters.role},
            'imageKey', ${characters.imageKey},
            'voiceActorName', ${characters.voiceActorName},
            'voiceActorKey', ${characters.voiceActorKey}
          ) order by ${characters.sortOrder})
          from ${characters}
          where ${characters.animeId} = ${anime.id}
        ), '[]'::json) as characters,
        coalesce((
          select json_agg(json_build_object(
            'number', ${episodes.number},
            'releaseLabel', ${episodes.releaseLabel},
            'source', ${animeSources.source}
          ))
          from ${episodes}
          inner join ${animeSources} on ${animeSources.id} = ${episodes.sourceId}
          where ${animeSources.animeId} = ${anime.id}
        ), '[]'::json) as episodes
      from ${anime}
      where ${anime.malId} = ${malId} and ${CATALOG_READY}
      limit 1
    `),
  )
  return rows[0] ?? null
}

export async function getAnimeSummaries(malIds: number[]): Promise<AnimeSummary[]> {
  const ids = [...new Set(malIds)].filter(id => Number.isInteger(id) && id > 0)
  if (ids.length === 0) return []
  const rows = await db()
    .select({
      malId: anime.malId,
      title: sql<string>`coalesce(${anime.title}, '')`,
      posterKey: anime.posterKey,
      status: anime.status,
      latestEpisode: sql<number | null>`coalesce(${anime.latestEpisode}, ${anime.episodeCount})`,
    })
    .from(anime)
    .where(and(inArray(anime.malId, ids), CATALOG_READY))
  return rows.map(row => ({
    malId: row.malId,
    title: row.title,
    thumbnail: posterSrc(row.posterKey),
    status: row.status === 'COMPLETED' ? 'COMPLETED' : 'ONGOING',
    latestEpisode: row.latestEpisode ?? 0,
  }))
}

async function getAnimeRelations(animeId: number, malId: number): Promise<AnimeRelation[]> {
  const rows = resultRows<{
    malId: number
    title: string
    posterKey: string | null
    relation: AnimeRelation['relation']
    season: string | null
    year: number | null
    episodeCount: number
    status: string | null
  }>(
    await db().execute(sql`
      with recursive prequels(mal_id) as (
        select r.related_mal_id
        from anime_relations r
        where r.anime_id = ${animeId} and r.relation = 'prequel'
        union
        select r.related_mal_id
        from prequels p
        inner join anime src on src.mal_id = p.mal_id
        inner join anime_relations r on r.anime_id = src.id
        where r.relation = 'prequel'
      ),
      sequels(mal_id) as (
        select r.related_mal_id
        from anime_relations r
        where r.anime_id = ${animeId} and r.relation = 'sequel'
        union
        select r.related_mal_id
        from sequels s
        inner join anime src on src.mal_id = s.mal_id
        inner join anime_relations r on r.anime_id = src.id
        where r.relation = 'sequel'
      ),
      direct_related(mal_id) as (
        select r.related_mal_id
        from anime_relations r
        where r.anime_id = ${animeId} and r.relation = 'related'
      ),
      direct_recommendations(mal_id, sort_order) as (
        select r.related_mal_id, r.id
        from anime_relations r
        where r.anime_id = ${animeId} and r.relation = 'recommendation'
      )
      select
        anime.mal_id as "malId",
        coalesce(anime.title, '') as title,
        anime.poster_key as "posterKey",
        sets.relation as relation,
        anime.season as season,
        anime.year as year,
        anime.status as status,
        coalesce(anime.latest_episode, anime.episode_count, 0) as "episodeCount"
      from (
        select mal_id, 'prequel'::text as relation, 0 as grp, 0::bigint as sort_order from prequels
        union all
        select mal_id, 'sequel'::text as relation, 1 as grp, 0::bigint as sort_order from sequels
        union all
        select mal_id, 'related'::text as relation, 2 as grp, 0::bigint as sort_order from direct_related
        union all
        select mal_id, 'recommendation'::text as relation, 3 as grp, sort_order from direct_recommendations
      ) sets
      inner join anime on anime.mal_id = sets.mal_id
      where sets.mal_id <> ${malId}
        and ${CATALOG_READY}
      order by sets.grp, sets.sort_order, anime.year nulls last, anime.mal_id
    `),
  )
  const seen = new Set<number>()
  const relations: AnimeRelation[] = []
  for (const row of rows) {
    if (seen.has(row.malId)) continue
    seen.add(row.malId)
    relations.push({
      malId: row.malId,
      title: row.title,
      thumbnail: posterSrc(row.posterKey),
      relation: row.relation,
      season: formatSeason(row.season, row.year),
      episodeCount: row.episodeCount,
      status: row.status === 'COMPLETED' ? 'COMPLETED' : 'ONGOING',
    })
  }
  return relations
}

export async function getAnimeDetail(malId: number): Promise<AnimeDetail | null> {
  const row = await getAnimeByMalId(malId)
  if (!row) return null

  const episodeByNumber = new Map<number, { number: number; date: string }>()
  const chosenPriority = new Map<number, number>()
  for (const entry of row.episodes) {
    const priority = sourceRank(entry.source)
    const current = chosenPriority.get(entry.number)
    if (current === undefined || priority < current) {
      chosenPriority.set(entry.number, priority)
      episodeByNumber.set(entry.number, { number: entry.number, date: entry.releaseLabel ?? '' })
    }
  }
  const episodeRows = [...episodeByNumber.values()].toSorted((a, b) => a.number - b.number)
  const readyEpisodes = new Set(await listReadyEpisodeNumbers(row.id))
  const playableEpisodeRows = episodeRows.filter(entry => readyEpisodes.has(entry.number))
  const characterRows: AnimeCharacter[] = row.characters.map(entry => ({
    name: entry.name,
    imageUrl: posterSrc(entry.imageKey),
    role: entry.role === 'Main' ? 'Main' : 'Supporting',
    voiceActor: entry.voiceActorName
      ? { name: entry.voiceActorName, imageUrl: posterSrc(entry.voiceActorKey) }
      : undefined,
  }))

  return {
    malId: row.malId,
    title: row.title,
    japanese: '',
    score: row.rating != null ? String(row.rating) : '',
    producer: '',
    type: row.type ?? '',
    status: row.status === 'COMPLETED' ? 'Completed' : row.status === 'UPCOMING' ? 'Not yet aired' : 'Ongoing',
    totalEpisode: String(playableEpisodeRows.length),
    duration: '',
    releaseDate: '',
    studio: row.studio ?? '',
    genres: row.genres,
    thumbnail: posterSrc(row.posterKey),
    synopsis: cleanSynopsis(row.synopsis ?? ''),
    season: formatSeason(row.season, row.year),
    episodes: playableEpisodeRows,
    characters: characterRows,
    relations: await getAnimeRelations(row.id, row.malId),
  }
}
